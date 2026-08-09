import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { ToneSheet } from "./ToneSheet";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

const rule = (selector: string) => {
  const match = css.match(
    new RegExp(`(^|\\})\\s*${selector}\\s*\\{([^}]*)\\}`, "m"),
  );
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[2];
};

const tones = ["Default", "Casual", "Formal"] as const;

function Harness() {
  return (
    <ToneSheet
      open
      options={tones}
      selected="Casual"
      onSelect={() => undefined}
      onClose={() => undefined}
    />
  );
}

describe("ToneSheet", () => {
  beforeAll(() => {
    const style = document.createElement("style");
    style.textContent = css.replace(/@tailwind[^;]*;/g, "");
    document.head.appendChild(style);
  });

  it("exposes a labelled dialog with a listbox of tone options", () => {
    render(<Harness />);
    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAccessibleName("Tone");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(tones.length);
    expect(screen.getByRole("option", { name: /casual/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
  });

  it("focuses the selected option and moves focus with the arrow keys", async () => {
    render(<Harness />);
    const options = screen.getAllByRole("option");

    await waitFor(() => expect(options[1]).toHaveFocus());

    fireEvent.keyDown(options[1], { key: "ArrowDown" });
    expect(options[2]).toHaveFocus();

    fireEvent.keyDown(options[2], { key: "ArrowDown" });
    expect(options[0]).toHaveFocus();

    fireEvent.keyDown(options[0], { key: "End" });
    expect(options[2]).toHaveFocus();

    fireEvent.keyDown(options[2], { key: "Home" });
    expect(options[0]).toHaveFocus();
  });

  it("dismisses on backdrop tap, cancel, and Escape", () => {
    const closes: string[] = [];
    const { container, rerender } = render(
      <ToneSheet
        open
        options={tones}
        selected="Casual"
        onSelect={() => undefined}
        onClose={() => closes.push("closed")}
      />,
    );

    fireEvent.click(container.querySelector(".sheet-backdrop") as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(closes).toHaveLength(3);

    rerender(
      <ToneSheet
        open
        options={tones}
        selected="Casual"
        onSelect={() => undefined}
        onClose={() => closes.push("closed")}
      />,
    );
    // Tapping inside the sheet must not dismiss it.
    fireEvent.click(screen.getByRole("dialog"));
    expect(closes).toHaveLength(3);
  });

  it("reports the picked tone and then closes", () => {
    const picked: string[] = [];
    let closed = false;
    render(
      <ToneSheet
        open
        options={tones}
        selected="Casual"
        onSelect={(value) => picked.push(value)}
        onClose={() => {
          closed = true;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("option", { name: /formal/i }));
    expect(picked).toEqual(["Formal"]);
    expect(closed).toBe(true);
  });

  it("keeps options above the iOS minimum tap target", () => {
    render(<Harness />);
    const computed = window.getComputedStyle(screen.getAllByRole("option")[0]);

    expect(Number.parseFloat(computed.minHeight)).toBeGreaterThanOrEqual(44);
  });

  it("dims the backdrop and respects the safe area", () => {
    const backdrop = rule("\\.sheet-backdrop");

    expect(backdrop).toContain("var(--cp-overlay)");
    expect(backdrop).toContain("var(--cp-safe-bottom)");
    expect(backdrop).toContain("var(--cp-safe-top)");
  });
});
