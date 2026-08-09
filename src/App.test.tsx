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
  errorHandler: undefined as ((message: string) => void) | undefined,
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
    onError: (handler: (message: string) => void) => {
      speechMock.errorHandler = handler;
      return () => undefined;
    },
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
    speechMock.errorHandler = undefined;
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

  it("appends a second recording session onto the first", async () => {
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");

    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("first pass"));

    fireEvent.click(screen.getByRole("button", { name: /stop dictation/i }));
    await waitFor(() => expect(speechMock.stop).toHaveBeenCalled());
    act(() => speechMock.listeningHandler?.(false));

    expect(transcript).toHaveTextContent("first pass");

    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("second pass"));
    act(() => speechMock.resultHandler?.("second pass"));
    act(() => speechMock.listeningHandler?.(false));

    expect(transcript).toHaveTextContent("first pass second pass");
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem("voice-pro-transcript") ?? '""'),
      ).toBe("first pass second pass"),
    );
  });

  it("does not duplicate text when a partial is followed by its final result", () => {
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");

    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("hello there"));
    act(() => speechMock.resultHandler?.("hello there"));
    act(() => speechMock.interimHandler?.(""));
    act(() => speechMock.listeningHandler?.(false));

    expect(transcript.textContent).toBe("hello there");
  });

  it("keeps the transcript when recognition errors mid-session", () => {
    localStorage.setItem("voice-pro-transcript", JSON.stringify("committed"));
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");

    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("lost words"));
    act(() => speechMock.errorHandler?.("recognition failed"));

    expect(screen.getByRole("alert")).toHaveTextContent("recognition failed");

    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("retry words"));

    expect(transcript.textContent).toBe("committed lost words retry words");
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

  it("re-pins the transcript when stopping shrinks the transcript viewport", async () => {
    render(<App />);
    const transcript = screen.getByLabelText("Transcript");
    // While recording the capture card is compact, so the transcript is taller.
    Object.defineProperties(transcript, {
      clientHeight: { configurable: true, value: 280 },
      scrollHeight: { configurable: true, value: 400 },
    });

    fireEvent.click(screen.getByRole("button", { name: /start dictation/i }));
    act(() => speechMock.listeningHandler?.(true));
    act(() => speechMock.interimHandler?.("a long dictated passage"));
    act(() => speechMock.resultHandler?.("a long dictated passage"));
    expect(transcript.scrollTop).toBe(400);

    transcript.scrollTop = 120;
    // Stopping restores the full-size capture card, shrinking the transcript.
    Object.defineProperty(transcript, "clientHeight", {
      configurable: true,
      value: 190,
    });

    fireEvent.click(screen.getByRole("button", { name: /stop dictation/i }));
    await waitFor(() => expect(speechMock.stop).toHaveBeenCalled());
    act(() => speechMock.listeningHandler?.(false));

    // No new text arrived, so only the resize can drive this.
    expect(transcript).toHaveTextContent("a long dictated passage");
    expect(transcript.scrollTop).toBe(400);
  });
});
