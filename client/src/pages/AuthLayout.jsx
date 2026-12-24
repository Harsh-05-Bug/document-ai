import { Link } from "react-router-dom";
import { useTheme, ThemeIcon } from "./theme.jsx";
import "./auth.css";

/** The colorful split-screen shell shared by the login and register pages.
 *  Pass the form (headings, fields, button, links) as children. */

function Glyph({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <rect x="5" y="3" width="20" height="26" rx="3" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
      <rect x="9" y="9" width="12" height="2.4" rx="1.2" fill="var(--yellow)" />
      <rect x="9" y="14" width="12" height="2.4" rx="1.2" fill="var(--pink)" />
      <rect x="9" y="19" width="8" height="2.4" rx="1.2" fill="var(--aqua)" />
      <path d="M20 24l9-9 4 4-9 9-5 1z" fill="var(--grape)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export default function AuthLayout({ children }) {
  const [dark, setDark] = useTheme();
  return (
    <div className={"mg-auth" + (dark ? " mg-dark" : "")}>
      <button className="mg-themebtn mg-auth-theme" onClick={() => setDark((d) => !d)} aria-label="Toggle dark mode" title="Toggle dark mode">
        <ThemeIcon dark={dark} />
      </button>
      <aside className="mg-auth-pitch">
        <span className="mg-blob a" /><span className="mg-blob b" />
        <Link className="mg-auth-brand" to="/"><Glyph /> Marginal</Link>
        <h2>Answers you can check, from your own documents.</h2>
        <p className="sub">An account keeps your work — your files, your chat history, and the workspaces you share with others. Still free.</p>
        <ul>
          <li><span className="k"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></span><span><b>Your documents, saved</b><span>Pick up where you left off, on any device.</span></span></li>
          <li><span className="k"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" /></svg></span><span><b>Chat memory</b><span>Every conversation kept and searchable.</span></span></li>
          <li><span className="k"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></span><span><b>Workspaces &amp; roles</b><span>Organize by class or team, invite people safely.</span></span></li>
          <li><span className="k"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /></svg></span><span><b>Always grounded</b><span>Answers stay cited and permission-aware.</span></span></li>
        </ul>
      </aside>

      <main className="mg-auth-form">
        <div className="mg-auth-inner">
          <Link className="mg-auth-logo" to="/"><Glyph size={26} /> Marginal</Link>
          {children}
        </div>
      </main>
    </div>
  );
}