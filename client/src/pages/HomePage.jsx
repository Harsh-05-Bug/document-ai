import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "./theme.jsx";
import "./home.css";

/**
 * Public landing page — the first thing visitors see.
 *
 * NOTE: the "Try it free" / "Add a document" buttons point to /register
 * for now. When the free (no-signup) lane is built, change TRY_PATH to
 * "/try" and that's the only edit needed here.
 */
const TRY_PATH = "/try";

export default function HomePage() {
  const [dark, setDark] = useTheme();

  // Reveal elements as they scroll into view. Fully progressive: if the
  // browser lacks IntersectionObserver or the user prefers reduced motion,
  // nothing is hidden and the page renders normally.
  useEffect(() => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = Array.from(document.querySelectorAll(".mg-home .mg-reveal"));
    if (reduce || typeof IntersectionObserver === "undefined" || !items.length) return;
    document.querySelector(".mg-home")?.classList.add("mg-animate");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("mg-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className={"mg-home" + (dark ? " mg-dark" : "")}>
      {/* ---------- nav ---------- */}
      <header className="mg-nav">
        <div className="mg-wrap mg-row">
          <Link className="mg-brand" to="/">
            <svg className="mg-glyph" viewBox="0 0 34 34" fill="none" aria-hidden="true">
              <rect x="5" y="3" width="20" height="26" rx="3" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
              <rect x="9" y="9" width="12" height="2.4" rx="1.2" fill="var(--yellow)" />
              <rect x="9" y="14" width="12" height="2.4" rx="1.2" fill="var(--pink)" />
              <rect x="9" y="19" width="8" height="2.4" rx="1.2" fill="var(--aqua)" />
              <path d="M20 24l9-9 4 4-9 9-5 1z" fill="var(--grape)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            Marginal
          </Link>
          <nav className="mg-links">
            <a href="#how">How it works</a>
            <a href="#trust">Trust</a>
            <a href="#plans">Plans</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="mg-spacer" />
          <div className="mg-navcta">
            <button className="mg-themebtn" onClick={() => setDark((d) => !d)} aria-label="Toggle dark mode" title="Toggle dark mode">
              {dark ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="2" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 14.5A8 8 0 019.5 4 7 7 0 1020 14.5z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
              )}
            </button>
            <Link className="mg-quiet" to="/login">Sign in</Link>
            <Link className="mg-btn mg-btn-pink" to={TRY_PATH}>
              Try it free
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
          </div>
        </div>
      </header>

      {/* ---------- hero ---------- */}
      <section className="mg-hero">
        <span className="mg-blob mg-a" /><span className="mg-blob mg-b" />
        <div className="mg-wrap">
          <div className="mg-grid">
            <div>
              <span className="mg-eyebrow"><span className="mg-dot" />No signup to start · nothing stored unless you ask</span>
              <h1>Ask your documents.<br />Trust <span className="mg-mark">every answer
                <svg viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path d="M4 30 C 60 12, 240 12, 296 24" stroke="var(--yellow)" strokeWidth="20" fill="none" strokeLinecap="round" /></svg>
              </span>.</h1>
              <p className="mg-lede">Drop in a PDF, Word file or spreadsheet and chat with it. Marginal answers only from your pages — and highlights the exact passage behind every claim, so it can&apos;t make things up.</p>
              <div className="mg-cta">
                <Link className="mg-btn mg-btn-grape mg-btn-lg" to={TRY_PATH}>
                  Add a document, free
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
                <a className="mg-btn mg-btn-ghost mg-btn-lg" href="#how">See how it works</a>
              </div>
              <div className="mg-trustline">
                <span className="mg-i"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> Permission-aware</span>
                <span className="mg-i"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> Page-level citations</span>
                <span className="mg-i"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="4" y="8" width="16" height="12" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M12 2v6M9 5l3-3 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> It refuses to guess</span>
              </div>
            </div>

            {/* live demo card */}
            <div className="mg-demo" aria-label="Example answer">
              <div className="mg-bar"><span className="mg-d" /><span className="mg-d" /><span className="mg-d" /><span className="mg-t">Maple Street Lease Agreement.pdf</span></div>
              <div className="mg-cardbody">
                <div className="mg-bubble mg-q">How much is the security deposit?</div>
                <div className="mg-bubble mg-ans">
                  The security deposit is <span className="mg-hl">$2,400 — equal to one month&apos;s rent</span>, due when you sign the lease.
                  <div className="mg-srcs">
                    <div className="mg-lbl">1 source</div>
                    <div className="mg-src">
                      <span className="mg-ix">1</span>
                      <span>
                        <span className="mg-fn">Maple Street Lease Agreement.pdf</span>
                        <span className="mg-pg">page 2 · §3.1 · <b>92% match</b></span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- problem strip ---------- */}
      <section className="mg-band" id="trust">
        <div className="mg-wrap">
          <div className="mg-strip">
            <div>
              <div className="mg-big">0<small>claims Marginal can invent — every sentence is traced to a passage it actually retrieved, or it doesn&apos;t answer</small></div>
            </div>
            <div>
              <h2>Most AI chatbots will happily make things up.</h2>
              <p>Marginal can&apos;t. Answers are built only from the passages pulled out of your own documents, and the citations come from those exact passages — not parsed out of the model&apos;s reply afterwards. If nothing in your document is relevant enough, it tells you instead of guessing.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section className="mg-band" id="how">
        <div className="mg-wrap">
          <div className="mg-khead">
            <div className="mg-ktag">How it works</div>
            <h2>Three steps, from file to trusted answer.</h2>
            <p>The same pipeline runs whether you&apos;re trying it free or signed in — only where it&apos;s stored changes.</p>
          </div>
          <div className="mg-steps">
            <div className="mg-step"><span className="mg-edge" />
              <div className="mg-n">1</div>
              <h3>Drop in a document</h3>
              <p>PDF, Word or spreadsheet. The text is pulled out and the file never leaves your control — in the free lane it isn&apos;t stored at all.</p>
            </div>
            <div className="mg-step"><span className="mg-edge" />
              <div className="mg-n">2</div>
              <h3>It&apos;s split and indexed</h3>
              <p>Your document is broken into passages and turned into searchable vectors, each one remembering its page and position.</p>
            </div>
            <div className="mg-step"><span className="mg-edge" />
              <div className="mg-n">3</div>
              <h3>Ask, and see the source</h3>
              <p>Your question finds the closest passages, and the answer is written only from those — with the page and a match score shown for each.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- under the hood (tech showcase) ---------- */}
      <section className="mg-band mg-uhwrap" id="engine">
        <div className="mg-wrap">
          <div className="mg-khead">
            <div className="mg-ktag">Under the hood</div>
            <h2>Not just &ldquo;chat with your PDF.&rdquo;</h2>
            <p className="mg-ksub">Most document bots paste your file into one search and hope. Marginal runs a retrieval pipeline built the way serious RAG systems are in 2026 — so the right passage actually surfaces, and a wrong one can&apos;t sneak into the answer.</p>
          </div>
          <div className="mg-uhgrid">
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--grape)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="8" cy="8" r="4" stroke="currentColor" strokeWidth="2" /><circle cx="16" cy="16" r="4" stroke="currentColor" strokeWidth="2" /><path d="M11 11l2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></span>
              <h3>Hybrid retrieval</h3>
              <p>Meaning-based vector search <b>and</b> BM25 keyword search run together, fused with Reciprocal Rank Fusion — so it finds the passage whether you quote it or paraphrase it.</p>
            </div>
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--pink)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 7h11M4 12h7M4 17h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M17 9l3 3-3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <h3>Query rewriting</h3>
              <p>Your question is expanded into several phrasings before the search runs, so a passage worded differently from how you asked still gets found.</p>
            </div>
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--tangerine)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="7" cy="7" r="2.5" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="7" r="2.5" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="17" r="2.5" stroke="currentColor" strokeWidth="2" /></svg></span>
              <h3>Diverse sources</h3>
              <p>Maximal Marginal Relevance trims near-duplicate passages, so answers draw on distinct parts of the document instead of the same line three times.</p>
            </div>
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--aqua)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9 15l6-6M9 9l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></span>
              <h3>A refusal floor</h3>
              <p>If nothing clears a relevance threshold, Marginal says it doesn&apos;t know rather than inventing something. No match, no answer.</p>
            </div>
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--grape)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 18V9M10 18V5M16 18v-6M22 18H2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <h3>Confidence scores</h3>
              <p>Every answer carries a high / medium / low badge from its retrieval score, so you know at a glance when it&apos;s worth a second look.</p>
            </div>
            <div className="mg-uhcard mg-reveal" style={{ "--ac": "var(--pink)" }}>
              <span className="mg-uhic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M3 20h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></span>
              <h3>Measured, not vibes</h3>
              <p>A built-in evaluation harness scores retrieval hit-rate and answer accuracy on a labelled question set — the pipeline is tested, not guessed.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- spotlight ---------- */}
      <section className="mg-band">
        <div className="mg-wrap">
          <div className="mg-spot">
            <div className="mg-page">
              <span className="mg-pgtag">page 2</span>
              <div className="mg-ph">3. Deposit &amp; Rent</div>
              <div className="mg-ln mg-l" /><div className="mg-ln mg-s" />
              <div className="mg-hlline">3.1 — The Tenant shall pay a security deposit of $2,400, equal to one month&apos;s rent, due on signing.</div>
              <div className="mg-ln mg-m" /><div className="mg-ln mg-l" /><div className="mg-ln mg-s" />
              <div className="mg-citechip">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /></svg>
                cited as <b>[1] · 92% match</b>
              </div>
            </div>
            <div>
              <div className="mg-ktag">Every answer, highlighted to its source</div>
              <h2 style={{ fontSize: "clamp(28px,4vw,42px)" }}>You can always see where it got that.</h2>
              <ul>
                <li><span className="mg-tick"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span><span><b>The real passage, not a paraphrase.</b> <span className="mg-dim">Each citation opens the exact text the model was handed.</span></span></li>
                <li><span className="mg-tick"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span><span><b>Page numbers and a match score.</b> <span className="mg-dim">Know how relevant each source was before you trust it.</span></span></li>
                <li><span className="mg-tick"><svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span><span><b>Follow-ups just work.</b> <span className="mg-dim">&quot;Tell me more about that&quot; is understood in context, without losing the thread.</span></span></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- permission band ---------- */}
      <section className="mg-band">
        <div className="mg-wrap">
          <div className="mg-perm">
            <div>
              <div className="mg-ktag" style={{ color: "var(--aqua)" }}>Built for groups, when you&apos;re ready</div>
              <h2>A document you can&apos;t read never even gets searched.</h2>
              <p>Signed-in workspaces keep each group&apos;s documents separate, and the permission check happens <b>inside</b> the search — so restricted text is never ranked, never reaches the model, and can&apos;t leak through its wording. Share a workspace, invite people with a role, and everyone sees exactly what they should.</p>
            </div>
            <div className="mg-roles">
              <div className="mg-role"><span className="mg-rk">Owner</span><span className="mg-rd">Everything, plus members &amp; billing</span><span className="mg-pill">full</span></div>
              <div className="mg-role"><span className="mg-rk">Admin</span><span className="mg-rd">Manage documents, share, invite</span><span className="mg-pill">manage</span></div>
              <div className="mg-role"><span className="mg-rk">Member</span><span className="mg-rd">Upload &amp; ask</span><span className="mg-pill">write</span></div>
              <div className="mg-role mg-locked"><span className="mg-rk">Viewer</span><span className="mg-rd">Read &amp; ask only</span><span className="mg-pill">read</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- tiers ---------- */}
      <section className="mg-band" id="plans">
        <div className="mg-wrap">
          <div className="mg-khead">
            <div className="mg-ktag">Start free, keep what matters</div>
            <h2>No account to try. An account to remember.</h2>
            <p>The free lane is instant and private. Make an account when you want Marginal to hold on to your work.</p>
          </div>
          <div className="mg-tiers">
            <div className="mg-tier mg-free">
              <div className="mg-tname">Free lane</div>
              <div className="mg-tsub">No signup · start in one click</div>
              <ul>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Add a document and chat with it right now</li>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Grounded answers with page-level citations</li>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Your own private session — just for you</li>
                <li className="mg-mutedli"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg> Gone when you close the tab — nothing stored</li>
              </ul>
              <Link className="mg-btn mg-btn-pink mg-btn-block mg-btn-lg" to={TRY_PATH}>Try it now</Link>
            </div>
            <div className="mg-tier mg-save">
              <div className="mg-flag">Keeps your work</div>
              <div className="mg-tname">Create an account</div>
              <div className="mg-tsub">Free · your memory, saved</div>
              <ul>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Your documents stay, ready next time</li>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Full chat history — Marginal remembers the thread</li>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Workspaces to organize by class, team or project</li>
                <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> Invite people with roles, share by link</li>
              </ul>
              <Link className="mg-btn mg-btn-grape mg-btn-block mg-btn-lg" to="/register">Create free account</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- faq ---------- */}
      <section className="mg-band" id="faq">
        <div className="mg-wrap">
          <div className="mg-khead">
            <div className="mg-ktag">Questions</div>
            <h2>Good to know.</h2>
          </div>
          <div className="mg-faq">
            <details>
              <summary>Do I need an account to try it?</summary>
              <p>No. The free lane lets you drop in a document and chat with it right away — no sign-up, and nothing is stored.</p>
            </details>
            <details>
              <summary>How do I know the answers are accurate?</summary>
              <p>Every answer is built only from passages in your document and cites the exact page. If nothing is relevant enough, Marginal says so instead of guessing.</p>
            </details>
            <details>
              <summary>Is my document saved anywhere?</summary>
              <p>In the free lane, no — it&apos;s read in memory for your session and gone when you close the tab. Create an account and your documents are kept in your private workspace.</p>
            </details>
            <details>
              <summary>What kinds of files can I use?</summary>
              <p>Text-based PDFs, Word (.docx), plus plain text and CSV files. A scanned PDF that&apos;s only images of pages has no readable text, so it won&apos;t work.</p>
            </details>
            <details>
              <summary>Can I share with my team?</summary>
              <p>Yes. Create a workspace and invite people with a role — owner, admin, member or viewer. Everyone sees only what they&apos;re allowed to.</p>
            </details>
          </div>
        </div>
      </section>

      {/* ---------- footer ---------- */}
      <footer className="mg-foot">
        <div className="mg-wrap mg-frow">
          <div>
            <div className="mg-fbrand">
              <svg width="26" height="26" viewBox="0 0 34 34" fill="none" aria-hidden="true"><rect x="5" y="3" width="20" height="26" rx="3" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" /><rect x="9" y="9" width="12" height="2.4" rx="1.2" fill="var(--yellow)" /><rect x="9" y="14" width="12" height="2.4" rx="1.2" fill="var(--pink)" /><rect x="9" y="19" width="8" height="2.4" rx="1.2" fill="var(--aqua)" /><path d="M20 24l9-9 4 4-9 9-5 1z" fill="var(--grape)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" /></svg>
              Marginal
            </div>
            <p style={{ fontSize: "13px", marginTop: "10px", maxWidth: "34ch" }}>A permission-aware knowledge base for your documents. Answers you can check.</p>
          </div>
          <nav className="mg-fnav">
            <a href="#how">How it works</a>
            <a href="#trust">Trust</a>
            <a href="#plans">Plans</a>
            <Link to={TRY_PATH}>Try it free</Link>
            <Link to="/login">Sign in</Link>
          </nav>
        </div>
        <div className="mg-wrap mg-sigbar">
          <span className="mg-sig">
            <span className="mg-sig-spark" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.2 5.8L20 10l-5.8 2.2L12 18l-2.2-5.8L4 10l5.8-2.2L12 2z" fill="currentColor" /></svg>
            </span>
            Designed &amp; built by <strong>Harsh</strong>
          </span>
        </div>
      </footer>
    </div>
  );
}