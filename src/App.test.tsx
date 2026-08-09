import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const speechMock = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  resultHandler: undefined as ((text: string) => void) | undefined,
  interimHandler: undefined as ((text: string) => void) | undefined,
  listeningHandler: undefined as ((listening: boolean) => void) | undefined,
}));

vi.mock("./lib/speechCapture", () => ({
  createSpeechCapture: () => ({
    start: speechMock.start,
    stop: speechMock.stop,
    onResult: (handler: (text: string) => void) => {
      speechMock.resultHandler = handler;
      return () => undefined;
    },
    onInterimResult: (handler: (text: string) => void) => {
      speechMock.interimHandler = handler;
      return () => undefined;
    },
    onError: () => () => undefined,
    onVolumeLevel: () => () => undefined,
    onListeningChange: (handler: (listening: boolean) => void) => {
      speechMock.listeningHandler = handler;
      return () => undefined;
    },
  }),
}));

vi.mock("./components/Waveform", () => ({
  Waveform: ({ active }: { active: boolean }) => (
    <div data-testid="waveform">{active ? "active" : "idle"}</div>
  ),
}));

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    speechMock.start.mockReset();
    speechMock.stop.mockReset();
    speechMock.resultHandler = undefined;
    speechMock.interimHandler = undefined;
    speechMock.listeningHandler = undefined;
  });

  it("renders a read-only transcript and replaces its placeholder with speech", () => {
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");

    expect(transcript).toHaveAttribute("aria-readonly", "true");
    expect(transcript).not.toHaveAttribute("contenteditable");
    expect(transcript).toHaveTextContent(
      "Your words will appear here as you speak...",
    );

    act(() => speechMock.interimHandler?.("A dictated note"));
    expect(transcript).toHaveTextContent("A dictated note");
    expect(transcript).not.toHaveTextContent("Your words will appear here");

    act(() => speechMock.resultHandler?.("A dictated note"));
    act(() => speechMock.resultHandler?.("with a final thought"));
    expect(transcript).toHaveTextContent(
      "A dictated note with a final thought",
    );
  });

  it("refines text with the selected tone", async () => {
    localStorage.setItem("voice-pro-transcript", JSON.stringify("um a note"));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ refined: "A polished note." }),
      }),
    );
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /^tone/i }));
    fireEvent.click(screen.getByRole("option", { name: "Formal" }));
    fireEvent.click(screen.getByRole("button", { name: /refine with ai/i }));

    expect(await screen.findByLabelText("Refined output")).toHaveValue(
      "A polished note.",
    );
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/refine",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    expect(
      JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body)
        .tone,
    ).toBe("Formal");
  });

  it("preserves session text on stop and clears it only with Clear Text", async () => {
    localStorage.setItem(
      "voice-pro-transcript",
      JSON.stringify("Persistent final"),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ refined: "Persistent refined" }),
      }),
    );
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");

    act(() => speechMock.interimHandler?.("live interim"));
    fireEvent.click(screen.getByRole("button", { name: /refine with ai/i }));
    expect(await screen.findByLabelText("Refined output")).toHaveValue(
      "Persistent refined",
    );

    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    act(() => speechMock.listeningHandler?.(true));
    fireEvent.click(screen.getByRole("button", { name: /stop dictation/i }));
    await waitFor(() => expect(speechMock.stop).toHaveBeenCalled());

    expect(transcript).toHaveTextContent("Persistent final live interim");
    expect(screen.getByLabelText("Refined output")).toHaveValue(
      "Persistent refined",
    );

    fireEvent.click(screen.getByRole("button", { name: /clear text/i }));
    expect(transcript).toHaveTextContent(
      "Your words will appear here as you speak...",
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Refined output")).not.toBeInTheDocument(),
    );
  });

  it("persists final transcript updates", async () => {
    localStorage.setItem(
      "voice-pro-transcript",
      JSON.stringify("Earlier session"),
    );
    render(<App />);

    expect(screen.getByLabelText("Transcript")).toHaveTextContent(
      "Earlier session",
    );
    act(() => speechMock.resultHandler?.("new final"));

    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem("voice-pro-transcript") ?? '""'),
      ).toBe("Earlier session new final"),
    );
  });

  it("scrolls to new speech only after the transcript overflows", () => {
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");
    Object.defineProperties(transcript, {
      clientHeight: { configurable: true, value: 180 },
      scrollHeight: { configurable: true, value: 160 },
    });

    act(() => speechMock.interimHandler?.("Short interim"));
    expect(transcript.scrollTop).toBe(0);

    Object.defineProperty(transcript, "scrollHeight", {
      configurable: true,
      value: 240,
    });
    act(() => speechMock.interimHandler?.("Long overflowing interim"));
    expect(transcript.scrollTop).toBe(240);
  });
});
