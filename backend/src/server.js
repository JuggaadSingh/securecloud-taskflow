const cors = require("cors");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
app.disable("x-powered-by");
app.use(cors({
  origin: "http://localhost:5173"
}));
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("JWT_SECRET is missing or shorter than 32 characters");
  process.exit(1);
}

app.use(express.json({ limit: "10kb" }));

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "taskflow",
  user: process.env.DB_USER || "taskflow_user",
  password: process.env.DB_PASSWORD,
});

const allowedStatuses = ["pending", "in_progress", "completed"];

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "taskflow-backend",
  });
});

app.get("/db-health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS database_time");

    res.json({
      status: "connected",
      database: "taskflow",
      databaseTime: result.rows[0].database_time,
    });
  } catch (error) {
    console.error(error.message);
    res.status(503).json({ error: "Database unavailable" });
  }
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id BIGSERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS user_id BIGINT
    REFERENCES users(id) ON DELETE CASCADE;
  `);

  console.log("Database tables initialized");
}

function readCredentials(body) {
  const { email, password } = body || {};

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.includes("@") ||
    email.length > 254 ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  ) {
    return null;
  }

  return { email: email.trim().toLowerCase(), password };
}

function createToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "1h" });
}

app.post("/auth/register", async (req, res) => {
  const credentials = readCredentials(req.body);

  if (!credentials) {
    return res.status(400).json({
      error: "Enter a valid email and a password of 8 to 72 characters",
    });
  }

  try {
    const passwordHash = await bcrypt.hash(credentials.password, 12);
    const result = await pool.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [credentials.email, passwordHash]
    );

    res.status(201).json({ token: createToken(result.rows[0].id) });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Email already registered" });
    }

    console.error(error.message);
    res.status(500).json({ error: "Could not register" });
  }
});

app.post("/auth/login", async (req, res) => {
  const credentials = readCredentials(req.body);

  if (!credentials) {
    return res.status(401).json({ error: "Wrong email or password" });
  }

  try {
    const result = await pool.query(
      "SELECT id, password_hash FROM users WHERE email = $1",
      [credentials.email]
    );
    const user = result.rows[0];

    if (
      !user ||
      !(await bcrypt.compare(credentials.password, user.password_hash))
    ) {
      return res.status(401).json({ error: "Wrong email or password" });
    }

    res.json({ token: createToken(user.id) });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not log in" });
  }
});

function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Login required" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    req.userId = payload.userId;
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid or expired login" });
  }
}

app.use("/tasks", requireAuth);

app.get("/tasks", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC",
      [req.userId]
    );

    res.json({
      count: result.rowCount,
      tasks: result.rows,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not fetch tasks" });
  }
});

app.post("/tasks", async (req, res) => {
  const { title, description = "" } = req.body || {};

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 200
  ) {
    return res.status(400).json({ error: "Invalid task title" });
  }

  if (typeof description !== "string" || description.length > 5000) {
    return res.status(400).json({ error: "Invalid description" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO tasks (title, description, user_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [title.trim(), description, req.userId]
    );

    res.status(201).json({
      message: "Task created",
      task: result.rows[0],
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create task" });
  }
});

app.put("/tasks/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { title, description, status } = req.body || {};

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid task ID" });
  }

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 200
  ) {
    return res.status(400).json({ error: "Invalid task title" });
  }

  if (typeof description !== "string" || description.length > 5000) {
    return res.status(400).json({ error: "Invalid description" });
  }

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: "Invalid task status" });
  }

  try {
    const result = await pool.query(
      `UPDATE tasks
       SET title = $1,
           description = $2,
           status = $3,
           updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING *`,
      [title.trim(), description, status, id, req.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Task not found" });
    }

    res.json({
      message: "Task updated",
      task: result.rows[0],
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not update task" });
  }
});

app.delete("/tasks/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid task ID" });
  }

  try {
    const result = await pool.query(
      "DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, req.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Task not found" });
    }

    res.json({
      message: "Task deleted",
      id: result.rows[0].id,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not delete task" });
  }
});

async function startServer() {
  try {
    await initializeDatabase();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Application startup failed:", error);
    process.exit(1);
  }
}

startServer();