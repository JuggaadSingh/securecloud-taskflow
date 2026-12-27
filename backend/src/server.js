const cors = require("cors");
const express = require("express");
const { Pool } = require("pg");

const app = express();
app.disable("x-powered-by");
app.use(cors({
  origin: "http://localhost:5173"
}));
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10kb" }));

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "taskflow",
  user: process.env.DB_USER || "taskflow_user",
  password: process.env.DB_PASSWORD,
});

const allowedStatuses = ["pending", "in_progress", "completed"];

// API health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "taskflow-backend",
  });
});

// Database health check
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

// Initialize database
async function initializeDatabase() {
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

  console.log("Tasks table initialized");
}

// READ: Get all tasks
app.get("/tasks", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM tasks ORDER BY created_at DESC"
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

// CREATE: Add a task
app.post("/tasks", async (req, res) => {
  const { title, description = "" } = req.body;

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
      `INSERT INTO tasks (title, description)
       VALUES ($1, $2)
       RETURNING *`,
      [title.trim(), description]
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

// UPDATE: Modify a task
app.put("/tasks/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { title, description, status } = req.body;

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
       WHERE id = $4
       RETURNING *`,
      [title.trim(), description, status, id]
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

// DELETE: Remove a task
app.delete("/tasks/:id", async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid task ID" });
  }

  try {
    const result = await pool.query(
      "DELETE FROM tasks WHERE id = $1 RETURNING id",
      [id]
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

// Start application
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
