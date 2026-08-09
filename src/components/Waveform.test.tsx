import { describe, expect, it } from "vitest";
import {
  appendAmplitudeSample,
  createIdleHistory,
  WAVEFORM_IDLE_LEVEL,
  WAVEFORM_SAMPLE_COUNT,
} from "../lib/waveformHistory";

describe("waveform amplitude history", () => {
  it("appends newest samples on the right and drops the oldest", () => {
    const history = Array.from(
      { length: WAVEFORM_SAMPLE_COUNT },
      (_, index) => index / WAVEFORM_SAMPLE_COUNT,
    );

    const updated = appendAmplitudeSample(history, 0.9);

    expect(updated).toHaveLength(WAVEFORM_SAMPLE_COUNT);
    expect(updated[0]).toBe(history[1]);
    expect(updated.at(-1)).toBe(0.9);
  });

  it("stays bounded when samples are appended repeatedly", () => {
    const updated = Array.from(
      { length: WAVEFORM_SAMPLE_COUNT * 2 },
      (_, index) => index / 100,
    ).reduce(appendAmplitudeSample, createIdleHistory());

    expect(updated).toHaveLength(WAVEFORM_SAMPLE_COUNT);
  });

  it("uses idle bars for silence and clamps excessive levels", () => {
    expect(appendAmplitudeSample(createIdleHistory(), 0).at(-1)).toBe(
      WAVEFORM_IDLE_LEVEL,
    );
    expect(appendAmplitudeSample(createIdleHistory(), 2).at(-1)).toBe(1);
  });
});
