import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  appendAmplitudeSample,
  createIdleHistory,
  WAVEFORM_IDLE_LEVEL,
  WAVEFORM_SAMPLE_COUNT,
} from "../lib/waveformHistory";
import { Waveform } from "./Waveform";

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    getPlatform: () => "ios",
    isNativePlatform: () => true,
  },
}));

describe("waveform amplitude history", () => {
  it("appends newest samples on the left and drops the oldest", () => {
    const history = Array.from(
      { length: WAVEFORM_SAMPLE_COUNT },
      (_, index) => index / WAVEFORM_SAMPLE_COUNT,
    );

    const updated = appendAmplitudeSample(history, 0.9);

    expect(updated).toHaveLength(WAVEFORM_SAMPLE_COUNT);
    expect(updated[0]).toBe(0.9);
    expect(updated[1]).toBe(history[0]);
    expect(updated.at(-1)).toBe(history.at(-2));
  });

  it("keeps samples ordered newest first as they age", () => {
    const updated = [0.2, 0.4, 0.6].reduce(
      appendAmplitudeSample,
      createIdleHistory(),
    );

    expect(updated.slice(0, 3)).toEqual([0.6, 0.4, 0.2]);
  });

  it("stays bounded when samples are appended repeatedly", () => {
    const updated = Array.from(
      { length: WAVEFORM_SAMPLE_COUNT * 2 },
      (_, index) => index / 100,
    ).reduce(appendAmplitudeSample, createIdleHistory());

    expect(updated).toHaveLength(WAVEFORM_SAMPLE_COUNT);
  });

  it("uses idle bars for silence and clamps excessive levels", () => {
    expect(appendAmplitudeSample(createIdleHistory(), 0)[0]).toBe(
      WAVEFORM_IDLE_LEVEL,
    );
    expect(appendAmplitudeSample(createIdleHistory(), 2)[0]).toBe(1);
  });
});

describe("Waveform rendering order", () => {
  const barLevels = (container: HTMLElement) =>
    Array.from(
      container.querySelectorAll<HTMLSpanElement>(".waveform span"),
    ).map((bar) => Number(bar.style.transform.replace(/[^0-9.]/g, "")));

  it("renders the newest sample as the left-most bar and shifts older bars right", () => {
    const { container, rerender } = render(
      <Waveform active nativeLevel={0.9} />,
    );

    expect(barLevels(container)).toHaveLength(WAVEFORM_SAMPLE_COUNT);
    expect(barLevels(container)[0]).toBe(0.9);

    rerender(<Waveform active nativeLevel={0.4} />);

    const levels = barLevels(container);
    expect(levels[0]).toBe(0.4);
    expect(levels[1]).toBe(0.9);
    expect(levels.at(-1)).toBe(WAVEFORM_IDLE_LEVEL);
  });

  it("keeps the newest sample on the left in the compact recording variant", () => {
    const { container, rerender } = render(
      <Waveform active nativeLevel={0.9} compact />,
    );
    const waveform = container.querySelector(".waveform") as HTMLElement;

    expect(waveform).toHaveClass("is-compact");

    rerender(<Waveform active nativeLevel={0.4} compact />);

    const levels = barLevels(container);
    expect(levels[0]).toBe(0.4);
    expect(levels[1]).toBe(0.9);
  });

  it("drops the compact class in the idle layout", () => {
    const { container } = render(<Waveform active={false} nativeLevel={0} />);

    expect(container.querySelector(".waveform")).not.toHaveClass("is-compact");
  });
});
