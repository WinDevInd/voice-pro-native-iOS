export const WAVEFORM_SAMPLE_COUNT = 36;
export const WAVEFORM_IDLE_LEVEL = 0.12;

export const createIdleHistory = () =>
  Array.from({ length: WAVEFORM_SAMPLE_COUNT }, () => WAVEFORM_IDLE_LEVEL);

// Index 0 is the newest sample and renders as the left-most bar, so the
// waveform scrolls left to right with the oldest sample falling off the right.
export const appendAmplitudeSample = (
  history: number[],
  sample: number,
): number[] => [
  Math.max(WAVEFORM_IDLE_LEVEL, Math.min(1, sample)),
  ...history.slice(0, WAVEFORM_SAMPLE_COUNT - 1),
];
