import { Link } from "react-router-dom";
import "./notfound.css";

export default function NotFoundPage() {
  return (
    <div className="mg-nf">
      <span className="mg-nf-blob a" /><span className="mg-nf-blob b" />
      <div className="mg-nf-inner">
        <div className="mg-nf-brand">
          <svg width="28" height="28" viewBox="0 0 34 34" fill="none" aria-hidden="true">
            <rect x="5" y="3" width="20" height="26" rx="3" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
            <rect x="9" y="9" width="12" height="2.4" rx="1.2" fill="var(--yellow)" />
            <rect x="9" y="14" width="12" height="2.4" rx="1.2" fill="var(--pink)" />
            <rect x="9" y="19" width="8" height="2.4" rx="1.2" fill="var(--aqua)" />
            <path d="M20 24l9-9 4 4-9 9-5 1z" fill="var(--grape)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          Marginal
        </div>
        <h1>404</h1>
        <h2>This page wandered off.</h2>
        <p>The link may be broken, or the page may have moved. Let&apos;s get you back to something that works.</p>
        <div className="mg-nf-btns">
          <Link className="mg-nf-pill grape" to="/">Back to home</Link>
          <Link className="mg-nf-pill ghost" to="/try">Try it free</Link>
        </div>
      </div>
    </div>
  );
}