import { describe, expect, it } from "vitest";
import { pace } from "../src/app/map/pace";

/** How many of `seconds` worth of screen refreshes at `hz` draw with a cap of `fps`. */
function drawn(hz: number, fps: number, seconds = 2, wobble = 0): number {
  let last = -Infinity, n = 0;
  for (let i = 0; i < hz * seconds; i++) {
    const now = 1000 + (i * 1000) / hz + (wobble ? Math.sin(i * 1.7) * wobble : 0);
    const p = pace(now, last, fps);
    if (p.draw) n++;
    last = p.last;
  }
  return n / seconds;
}

describe("frame pacing", () => {
  it("draws every refresh without a cap", () => {
    expect(drawn(60, 0)).toBe(60);
    expect(drawn(120, 0)).toBe(120);
  });

  it("holds phones at 60 whatever their screen", () => {
    expect(drawn(60, 60)).toBe(60);
    expect(drawn(120, 60)).toBe(60);
    expect(Math.abs(drawn(90, 60) - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(drawn(144, 60) - 60)).toBeLessThanOrEqual(1);
    // Timestamps that wobble by a millisecond change nothing.
    expect(Math.abs(drawn(120, 60, 2, 1) - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(drawn(60, 60, 2, 1) - 60)).toBeLessThanOrEqual(1);
  });

  it("draws the menu at 30", () => {
    expect(drawn(60, 30)).toBe(30);
    expect(drawn(120, 30)).toBe(30);
  });

  it("starts again after a stall instead of catching up", () => {
    let p = pace(0, -Infinity, 60);
    expect(p.draw).toBe(true);
    p = pace(5000, p.last, 60);
    expect(p).toEqual({ draw: true, last: 5000 });
    expect(pace(5008, p.last, 60).draw).toBe(false);
    expect(pace(5016.7, p.last, 60).draw).toBe(true);
  });
});
