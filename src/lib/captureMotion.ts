import type { Transition } from "framer-motion";

/** Matches the iOS-native spring already used by the tone sheet. */
export const CAPTURE_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 38,
  mass: 0.9,
};

export const CAPTURE_INSTANT: Transition = { duration: 0 };

export interface CaptureMotion {
  /** Value for Framer Motion's `layout` prop; `false` disables movement entirely. */
  layout: boolean;
  /** Value for Framer Motion's `layout` prop when only repositioning is wanted. */
  positionLayout: "position" | false;
  transition: Transition;
  /** Duration for cross-fades between the idle and recording hint labels. */
  fadeDuration: number;
}

/**
 * Resolves how the idle <-> recording transition should animate. Under
 * `prefers-reduced-motion` the layout animation is switched off so the states
 * swap instantly with no movement.
 */
export const captureMotion = (reduceMotion: boolean | null): CaptureMotion => {
  const reduced = reduceMotion === true;
  return {
    layout: !reduced,
    positionLayout: reduced ? false : "position",
    transition: reduced ? CAPTURE_INSTANT : CAPTURE_SPRING,
    fadeDuration: reduced ? 0 : 0.18,
  };
};
