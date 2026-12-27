
import { useEffect, useState } from "react";
import axios from "axios";
import "./App.css";

const API = "http://localhost:3000";

function App() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const totalTasks = tasks.length;

  const completedTasks = tasks.filter(
    (task) => task.status === "completed"
  ).length;

  const pendingTasks = tasks.filter(
    (task) => task.status === "pending"
  ).length;

  const filteredTasks =
    filter === "all"
      ? tasks
      : tasks.filter((task) => task.status === filter);

  async function fetchTasks() {
    try {
      setError("");
      const response = await axios.get(`${API}/tasks`);
      setTasks(response.data.tasks);
    } catch (err) {
      setError("Could not load tasks. Check whether the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTasks();
  }, []);

  async function addTask(e) {
    e.preventDefault();

    if (!title.trim()) return;

    try {
      setError("");

      await axios.post(`${API}/tasks`, {
        title: title.trim(),
        description: description.trim(),
      });

      setTitle("");
      setDescription("");
      await fetchTasks();
    } catch (err) {
      setError("Could not create task.");
    }
  }

  async function updateStatus(task, nextStatus) {
    try {
      setError("");

      await axios.put(`${API}/tasks/${task.id}`, {
        title: task.title,
        description: task.description,
        status: nextStatus,
      });

      await fetchTasks();
    } catch (err) {
      setError("Could not update task.");
    }
  }

  function startEdit(task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description || "");
  }

  async function saveEdit(e, task) {
    e.preventDefault();

    if (!editTitle.trim()) return;

    try {
      setError("");

      await axios.put(`${API}/tasks/${task.id}`, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        status: task.status,
      });

      setEditingId(null);
      await fetchTasks();
    } catch (err) {
      setError("Could not update task.");
    }
  }

  async function deleteTask(id) {
    try {
      setError("");

      await axios.delete(`${API}/tasks/${id}`);
      await fetchTasks();
    } catch (err) {
      setError("Could not delete task.");
    }
  }

  return (
    <main className="container">
      <header>
        <p className="eyebrow">SECURECLOUD PROJECT</p>
        <h1>TaskFlow</h1>
        <p className="subtitle">
          Organise your work, one task at a time.
        </p>
      </header>

      <section className="panel">
        <h2>Create a task</h2>

        <form onSubmit={addTask}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            maxLength={200}
            required
          />

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            maxLength={5000}
          />

          <button type="submit">Add task</button>
        </form>
      </section>

      <section className="stats">
        <div className="stat-card">
          <p>Total Tasks</p>
          <h2>{totalTasks}</h2>
        </div>

        <div className="stat-card">
          <p>Completed</p>
          <h2>{completedTasks}</h2>
        </div>

        <div className="stat-card">
          <p>Pending</p>
          <h2>{pendingTasks}</h2>
        </div>
      </section>

      <section className="task-section">
        <div className="section-heading">
          <h2>Your tasks</h2>
          <span>{tasks.length} total</span>
        </div>

        <div className="filters">
          {["all", "pending", "in_progress", "completed"].map(
            (status) => (
              <button
                key={status}
                type="button"
                className={
                  filter === status
                    ? "active-filter"
                    : "filter-button"
                }
                onClick={() => setFilter(status)}
              >
                {status === "all"
                  ? "All"
                  : status
                      .replace("_", " ")
                      .replace(/\b\w/g, (char) =>
                        char.toUpperCase()
                      )}
              </button>
            )
          )}
        </div>

        {error && <p className="error">{error}</p>}

        {loading ? (
          <p>Loading tasks...</p>
        ) : filteredTasks.length === 0 ? (
          <p className="empty">
            No tasks found in this category.
          </p>
        ) : (
          <div className="task-list">
            {filteredTasks.map((task) => (
              <div key={task.id}>
                {editingId === task.id ? (
                  <form
                    className="panel"
                    onSubmit={(e) => saveEdit(e, task)}
                  >
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Task title"
                      maxLength={200}
                      required
                    />

                    <textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      aria-label="Task description"
                      maxLength={5000}
                    />

                    <button type="submit">Save changes</button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <article className="task-card">
                    <div>
                      <h3>{task.title}</h3>
                      <p>{task.description}</p>

                      <span className={`status ${task.status}`}>
                        {task.status.replace("_", " ")}
                      </span>
                    </div>

                    <div className="actions">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          updateStatus(task, e.target.value)
                        }
                        aria-label={`Status of ${task.title}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>

                      <button
                        type="button"
                        className="secondary"
                        onClick={() => startEdit(task)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="danger"
                        onClick={() => deleteTask(task.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default App;