import { describe, expect, it } from "vitest";
import {
  CAPTURE_INSTANT,
  CAPTURE_SPRING,
  captureMotion,
} from "./captureMotion";

describe("captureMotion", () => {
  it("springs the shared layout transition by default", () => {
    const motion = captureMotion(false);

    expect(motion.layout).toBe(true);
    expect(motion.positionLayout).toBe("position");
    expect(motion.transition).toEqual(CAPTURE_SPRING);
    expect(motion.fadeDuration).toBeGreaterThan(0);
  });

  it("disables all movement when the user prefers reduced motion", () => {
    const motion = captureMotion(true);

    // layout: false means Framer applies no transform at all, so the idle and
    // recording states swap instantly instead of sliding.
    expect(motion.layout).toBe(false);
    expect(motion.positionLayout).toBe(false);
    expect(motion.transition).toEqual(CAPTURE_INSTANT);
    expect(motion.fadeDuration).toBe(0);
  });

  it("treats an unknown preference as motion allowed", () => {
    expect(captureMotion(null).layout).toBe(true);
  });
});
