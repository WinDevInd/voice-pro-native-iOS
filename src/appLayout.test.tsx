import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import App from "./App";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

vi.mock("./lib/speechCapture", () => ({
  createSpeechCapture: () => ({
    start: vi.fn(),
    stop: vi.fn(),
    onResult: () => () => undefined,
    onInterimResult: () => () => undefined,
    onError: () => () => undefined,
    onVolumeLevel: () => () => undefined,
    onListeningChange: () => () => undefined,
  }),
}));

vi.mock("./components/Waveform", () => ({
  Waveform: () => <div data-testid="waveform" />,
}));

const rule = (selector: string) => {
  const match = css.match(
    new RegExp(`(^|\\})\\s*${selector}\\s*\\{([^}]*)\\}`, "m"),
  );
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[2];
};

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = css.replace(/@tailwind[^;]*;/g, "");
  document.head.appendChild(style);
});

describe("app layout", () => {
  it("gives the tone selector an iOS-sized tap target", () => {
    render(<App />);
    const tone = screen.getByRole("button", { name: /^tone/i });
    const computed = window.getComputedStyle(tone);

    expect(Number.parseFloat(computed.minHeight)).toBeGreaterThanOrEqual(44);
    // 16px stops iOS from zooming the page when the control is focused.
    expect(computed.fontSize).toBe("1rem");
  });

  it("pins the header below the iOS safe area", () => {
    const { container } = render(<App />);
    const header = container.querySelector("header");
    const computed = window.getComputedStyle(header as HTMLElement);

    expect(computed.position).toBe("sticky");
    expect(computed.top).toBe("0px");
    expect(rule("header")).toContain("var(--cp-safe-top)");
    expect(rule(":root")).toContain("env(safe-area-inset-top, 0px)");
  });

  it("keeps the shell free of a scroll container that would break stickiness", () => {
    expect(rule("\\.app-shell")).not.toMatch(/overflow\s*:/);
  });
});

describe("capture stage idle/recording transition", () => {
  const startRecording = async () => {
    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    await screen.findByRole("button", { name: /stop dictation/i });
  };

  it("stacks the waveform above a centered mic while idle", () => {
    const { container } = render(<App />);
    const stage = container.querySelector(".capture-stage");

    expect(stage).not.toBeNull();
    expect(stage).not.toHaveClass("is-recording");
    // column-reverse puts the DOM-first mic button below the waveform.
    expect(rule("\\.capture-stage")).toMatch(
      /flex-direction:\s*column-reverse/,
    );
  });

  it("moves the mic beside the waveform in a compact row while recording", async () => {
    const { container } = render(<App />);
    const stage = container.querySelector(".capture-stage") as HTMLElement;

    await startRecording();

    await waitFor(() => expect(stage).toHaveClass("is-recording"));
    expect(rule("\\.capture-stage\\.is-recording")).toMatch(
      /flex-direction:\s*row/,
    );
    // Mic first in the DOM, so a row lays it out to the left of the waveform.
    const children = Array.from(stage.children);
    expect(children[0]).toBe(
      screen.getByRole("button", { name: /stop dictation/i }),
    );
    expect(children[1]).toHaveClass("waveform-shell");
  });

  it("keeps a 44px tap target on the record button after it shrinks", async () => {
    render(<App />);
    const idle = window.getComputedStyle(
      screen.getByRole("button", { name: /start dictation/i }),
    );
    expect(Number.parseFloat(idle.width)).toBeGreaterThanOrEqual(44);
    expect(Number.parseFloat(idle.height)).toBeGreaterThanOrEqual(44);

    await startRecording();

    const recording = window.getComputedStyle(
      screen.getByRole("button", { name: /stop dictation/i }),
    );
    expect(Number.parseFloat(recording.width)).toBeGreaterThanOrEqual(44);
    expect(Number.parseFloat(recording.height)).toBeGreaterThanOrEqual(44);
    expect(Number.parseFloat(recording.width)).toBeLessThan(
      Number.parseFloat(idle.width),
    );
  });

  it("returns to the idle layout when recording stops", async () => {
    const { container } = render(<App />);
    const stage = container.querySelector(".capture-stage") as HTMLElement;

    await startRecording();
    await waitFor(() => expect(stage).toHaveClass("is-recording"));

    fireEvent.click(screen.getByRole("button", { name: /stop dictation/i }));

    await waitFor(() => expect(stage).not.toHaveClass("is-recording"));
    expect(
      screen.getByRole("button", { name: /start dictation/i }),
    ).toBeInTheDocument();
  });

  it("lets the transcript card absorb the space the capture card frees", () => {
    // Flex growth, not fixed heights: the transcript grows into the slack the
    // shrunken capture card leaves behind.
    expect(rule("\\.workspace")).toMatch(/flex:\s*1 1 auto/);
    expect(rule("\\.editor-card")).toMatch(/flex:\s*1 1 auto/);
    expect(rule("\\.transcript-wrap")).toMatch(/flex:\s*1 1 auto/);
    expect(rule("\\.transcript-stream")).toMatch(/flex:\s*1 1 auto/);
    // The stream must still scroll internally rather than growing the page.
    expect(rule("\\.transcript-stream")).toMatch(/overflow-y:\s*auto/);
    expect(rule("\\.transcript-wrap")).toMatch(/max-height:/);
  });
});
