export const WAVEFORM_SAMPLE_COUNT = 36;
export const WAVEFORM_IDLE_LEVEL = 0.12;

export const createIdleHistory = () =>
  Array.from({ length: WAVEFORM_SAMPLE_COUNT }, () => WAVEFORM_IDLE_LEVEL);

export const appendAmplitudeSample = (
  history: number[],
  sample: number,
): number[] => [
  ...history.slice(-(WAVEFORM_SAMPLE_COUNT - 1)),
  Math.max(WAVEFORM_IDLE_LEVEL, Math.min(1, sample)),
];
