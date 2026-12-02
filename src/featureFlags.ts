// Release-time switches. Changing a value is a code change that needs its own
// approved release. No environment variable can override them.
// safeHold: the single M1.1 fallback. When true, signed-in users see only a
// static notice; no learning data is read, written, exported or synced. It
// also suppresses every guest and tutorial entry.
// guestMode (M1.2): the signed-out Welcome screen and local guest practice.
// Enabled only in the local Vite development server (import.meta.env.DEV) for
// M1.2 development and review. Every production build (`npm run build`, used
// by the Pages deployment) has it off. Public enablement needs a separately
// authorized release that changes this value.
// tutorial (M1.3): "Try the interactive tutorial" on the Welcome screen, a
// memory-only pretend tree. It is reachable only from Welcome, so it also
// needs guestMode. Like guestMode it is on only in the local development
// server and off in every production build. Rollback: set it to false;
// nothing persistent exists to recover.
export const FEATURES = { safeHold: false, guestMode: import.meta.env.DEV, tutorial: import.meta.env.DEV } as const
