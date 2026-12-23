import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register } from "../api/auth.api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { PENDING_INVITE_KEY } from "./JoinPage.jsx";
import AuthLayout from "./AuthLayout.jsx";
import { takeGuestHandoff } from "./guestHandoff.js";
import { uploadDocument } from "../api/documents.api.js";

export default function RegisterPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", workspaceName: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Arrived from an invite link: they're joining a workspace, not
  // making one, so don't ask them to name anything.
  const pendingInvite = (() => {
    try { return sessionStorage.getItem(PENDING_INVITE_KEY); } catch { return null; }
  })();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = pendingInvite ? { ...form, workspaceName: "" } : form;
      const { token, user, workspace } = await register(payload);
      signIn(token, user, [workspace]);

      // Came from the free lane via "Save it"? Push that document into the
      // brand-new workspace before landing on the documents page. The upload
      // interceptor attaches the new token + workspace automatically.
      const handoff = pendingInvite ? null : takeGuestHandoff();
      if (handoff && handoff.files && handoff.files.length) {
        for (const f of handoff.files) {
          try { await uploadDocument(f); } catch { /* non-fatal — they can re-upload from Documents */ }
        }
      }

      navigate(pendingInvite ? `/join/${pendingInvite}` : "/documents", { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={submit}>
        <h1>Create your account</h1>
        <p className="lead">
          {pendingInvite
            ? "Sign up and we'll take you straight into the workspace you were invited to."
            : "You'll get a workspace of your own — a shared space for a class, a team or a group of friends."}
        </p>

        <div className="mg-field">
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            className="mg-input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>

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
            autoComplete="new-password"
            minLength={8}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
          <p className="mg-hint">At least 8 characters.</p>
        </div>

        {!pendingInvite && (
          <div className="mg-field">
            <label htmlFor="workspaceName">Workspace name</label>
            <input
              id="workspaceName"
              className="mg-input"
              placeholder="Physics 101"
              value={form.workspaceName}
              onChange={(e) => setForm({ ...form, workspaceName: e.target.value })}
            />
            <p className="mg-hint">Optional — we'll name one after you if you leave it blank.</p>
          </div>
        )}

        {error && <p className="mg-err">{error}</p>}

        <button className="mg-submit" type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>

        {busy && (
          <p className="mg-hint" style={{ textAlign: "center", marginTop: 12 }}>
            This demo runs on free hosting and sleeps when idle. If it's been quiet, creating your account can take up to a minute.
          </p>
        )}

        <p className="mg-alt">Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </AuthLayout>
  );
}