/**
 * How a type action went.
 * - `done`: it happened (or the system UI took over); `notice` is a short line to show.
 * - `cancelled`: the user backed out; show nothing.
 * - `unsupported`: this platform can't do it; the caller falls back (Scan opens Detail).
 * - `failed`: it went wrong; show `notice`.
 */
export type ActionResult =
  | { kind: 'done'; notice?: string }
  | { kind: 'cancelled' }
  | { kind: 'unsupported' }
  | { kind: 'failed'; notice: string };
