/**
 * A tiny in-memory hand-off used when a guest clicks "Save it".
 *
 * It holds the file the guest uploaded in the free lane so the register
 * page can push it into the user's brand-new workspace right after signup.
 * It lives at module scope, so it survives client-side navigation between
 * /try and /register (no page reload) but is naturally gone on a refresh —
 * which is fine, that's the "nothing is stored" promise.
 */
let pending = null; // { file: File, name: string } | null

export function setGuestHandoff(data) {
  pending = data || null;
}

export function takeGuestHandoff() {
  const p = pending;
  pending = null; // one-shot: consume it so a later signup doesn't re-save
  return p;
}