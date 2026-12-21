// How often the map draws. The screen calls in at its own rate (60, 90, 120 or 144 times a second);
// with a cap, some of those calls are left out, keeping to a steady grid so 120 Hz becomes an even 60.

/** Up to this much early (ms), a call still counts as on time: screens' timestamps wobble a little. */
const EARLY = 4;

/**
 * Whether a screen refresh at `now` should draw, and the time the next one is measured from.
 * `last` is what the previous drawing returned (start with -Infinity); `fps` 0 or less draws every time.
 */
export function pace(now: number, last: number, fps: number): { draw: boolean; last: number } {
  if (!(fps > 0)) return { draw: true, last: now };
  const iv = 1000 / fps;
  if (now - last < iv - EARLY) return { draw: false, last };
  // On the grid while it keeps up; after a stall (a hidden tab, a long task) it starts again from now.
  return { draw: true, last: now - last > 2 * iv ? now : last + iv };
}
