import { useState } from "react";
import axios from "axios";
import App from "./App.jsx";

const API = "http://localhost:3000";

function setAuthHeader(token) {
  axios.defaults.headers.common.Authorization = `Bearer ${token}`;
}

const savedToken = sessionStorage.getItem("token");
if (savedToken) setAuthHeader(savedToken);

function logout() {
  sessionStorage.removeItem("token");
  window.location.reload();
}

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && sessionStorage.getItem("token")) {
      logout();
    }
    return Promise.reject(error);
  }
);

function Root() {
  const [token, setToken] = useState(savedToken);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    try {
      setError("");
      const response = await axios.post(`${API}/auth/${mode}`, {
        email,
        password,
      });

      sessionStorage.setItem("token", response.data.token);
      setAuthHeader(response.data.token);
      setPassword("");
      setToken(response.data.token);
    } catch (err) {
      setError(err.response?.data?.error || "Could not reach the server.");
    }
  }

  if (token) {
    return (
      <>
        <div className="container">
          <button type="button" className="secondary" onClick={logout}>
            Log out
          </button>
        </div>
        <App />
      </>
    );
  }

  return (
    <main className="container">
      <header>
        <p className="eyebrow">SECURECLOUD PROJECT</p>
        <h1>TaskFlow</h1>
      </header>

      <section className="panel">
        <h2>{mode === "login" ? "Log in" : "Create account"}</h2>

        <form onSubmit={handleSubmit}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            required
          />

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (at least 8 characters)"
            minLength={8}
            required
          />

          {error && <p className="error">{error}</p>}

          <button type="submit">
            {mode === "login" ? "Log in" : "Register"}
          </button>

          <button
            type="button"
            className="secondary"
            onClick={() => {
              setError("");
              setMode(mode === "login" ? "register" : "login");
            }}
          >
            {mode === "login"
              ? "New here? Create an account"
              : "Already registered? Log in"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default Root;