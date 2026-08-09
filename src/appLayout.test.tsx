import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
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

describe("app layout", () => {
  beforeAll(() => {
    const style = document.createElement("style");
    style.textContent = css.replace(/@tailwind[^;]*;/g, "");
    document.head.appendChild(style);
  });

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
