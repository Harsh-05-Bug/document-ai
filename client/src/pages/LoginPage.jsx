import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../api/auth.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { PENDING_INVITE_KEY } from "./JoinPage.jsx";
import AuthLayout from "./AuthLayout.jsx";

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const pendingInvite = (() => {
    try { return sessionStorage.getItem(PENDING_INVITE_KEY); } catch { return null; }
  })();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { token, user, workspaces } = await login(form.email, form.password);
      signIn(token, user, workspaces);
      navigate(pendingInvite ? `/join/${pendingInvite}` : "/ask", { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit}>
        <h1>Welcome back</h1>
        <p className="lead">
          {pendingInvite
            ? "Sign in and we'll take you to the workspace you were invited to."
            : "Sign in to your documents and workspaces."}
        </p>

        <div className="mg-field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            className="mg-input"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </div>

        <div className="mg-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            className="mg-input"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </div>

        {error && <p className="mg-err">{error}</p>}

        <button className="mg-submit" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        {busy && (
          <p className="mg-hint" style={{ textAlign: "center", marginTop: 12 }}>
            This demo runs on free hosting and sleeps when idle. If it's been quiet, the first sign-in can take up to a minute.
          </p>
        )}

        <p className="mg-alt">New here? <Link to="/register">Create an account</Link></p>
        <p className="mg-alt" style={{ marginTop: 6 }}>Just looking? <Link to="/try">Try it free, no account →</Link></p>
      </form>
    </AuthLayout>
  );
}