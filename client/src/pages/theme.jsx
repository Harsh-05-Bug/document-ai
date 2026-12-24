import { useEffect, useState } from "react";

/**
 * One source of truth for light/dark across the public pages
 * (landing, free lane, auth). The choice is stored in localStorage
 * under "mg-theme", so it follows the visitor from page to page.
 */

export function readTheme() {
  try {
    if (localStorage.getItem("mg-theme") === "dark") return true;
    if (localStorage.getItem("mg-theme") === "light") return false;
  } catch (e) { /* ignore */ }
  // Fall back to the OS preference the first time.
  try {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch (e) { return false; }
}

export function useTheme() {
  const [dark, setDark] = useState(readTheme);
  useEffect(() => {
    try { localStorage.setItem("mg-theme", dark ? "dark" : "light"); } catch (e) { /* ignore */ }
  }, [dark]);
  return [dark, setDark];
}

/** The moon/sun glyph used by the toggle button, as inline SVG markup. */
export function ThemeIcon({ dark }) {
  return dark ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="2" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}