// Release-time switches. Changing a value is a code change that needs its own
// approved release. No environment variable can override them.
// safeHold: the single M1.1 fallback. When true, signed-in users see only a
// static notice; no learning data is read, written, exported or synced. It
// also suppresses every guest and tutorial entry.
// guestMode (M1.2): the signed-out Welcome screen and local guest practice.
// Public enablement approved by the PO on 2026-12-03. Rollback: set guestMode
// to false to hide Welcome and guest entry; existing guest data is retained.
// tutorial (M1.3): the memory-only interactive growth story, available from
// Welcome and the registered views. Public enablement approved in the same
// release. Rollback: set tutorial to false; no tutorial data is persisted.
export const FEATURES = { safeHold: false, guestMode: true, tutorial: true } as const
