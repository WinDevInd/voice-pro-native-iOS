import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserSpeechCapture, NativeSpeechCapture } from "./speechCapture";

const nativePlugin = vi.hoisted(() => ({
  available: vi.fn(),
  requestPermissions: vi.fn(),
  addListener: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("@capacitor-community/speech-recognition", () => ({
  SpeechRecognition: nativePlugin,
}));

class MockRecognition {
  continuous = false;
  interimResults = false;
  lang = "";
  onresult: ((event: SpeechRecognitionEvent) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
}

describe("BrowserSpeechCapture", () => {
  let recognition: MockRecognition;

  beforeEach(() => {
    recognition = new MockRecognition();
    window.SpeechRecognition = vi.fn(
      () => recognition,
    ) as unknown as SpeechRecognitionConstructor;
  });

  it("configures recognition and emits final and interim results", async () => {
    const capture = new BrowserSpeechCapture();
    const onFinal = vi.fn();
    const onInterim = vi.fn();
    capture.onResult(onFinal);
    capture.onInterimResult(onInterim);

    await capture.start("en-GB");
    expect(recognition.lang).toBe("en-GB");
    expect(recognition.continuous).toBe(true);
    expect(recognition.start).toHaveBeenCalled();

    recognition.onresult?.({
      resultIndex: 0,
      results: {
        0: { 0: { transcript: "finished thought" }, isFinal: true },
        1: { 0: { transcript: "still speaking" }, isFinal: false },
        length: 2,
      },
    } as unknown as SpeechRecognitionEvent);

    expect(onFinal).toHaveBeenCalledWith("finished thought");
    expect(onInterim).toHaveBeenCalledWith("still speaking");
  });

  it("commits the in-flight partial when recognition ends", async () => {
    const capture = new BrowserSpeechCapture();
    const onFinal = vi.fn();
    capture.onResult(onFinal);
    capture.onInterimResult(vi.fn());

    await capture.start("en-US");
    recognition.onresult?.({
      resultIndex: 0,
      results: {
        0: { 0: { transcript: "unfinished thought" }, isFinal: false },
        length: 1,
      },
    } as unknown as SpeechRecognitionEvent);
    recognition.onend?.();

    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onFinal).toHaveBeenCalledWith("unfinished thought");
  });

  it("does not re-commit a partial that already arrived as a final", async () => {
    const capture = new BrowserSpeechCapture();
    const onFinal = vi.fn();
    capture.onResult(onFinal);

    await capture.start("en-US");
    recognition.onresult?.({
      resultIndex: 0,
      results: {
        0: { 0: { transcript: "settled thought" }, isFinal: false },
        length: 1,
      },
    } as unknown as SpeechRecognitionEvent);
    recognition.onresult?.({
      resultIndex: 0,
      results: {
        0: { 0: { transcript: "settled thought" }, isFinal: true },
        length: 1,
      },
    } as unknown as SpeechRecognitionEvent);
    recognition.onend?.();

    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onFinal).toHaveBeenCalledWith("settled thought");
  });
});

describe("NativeSpeechCapture", () => {
  const listeners = new Map<string, (data: never) => void>();
  const removeListeners = vi.fn();

  beforeEach(() => {
    listeners.clear();
    removeListeners.mockReset();
    nativePlugin.addListener.mockClear();
    nativePlugin.start.mockClear();
    nativePlugin.stop.mockClear();
    nativePlugin.available.mockResolvedValue({ available: true });
    nativePlugin.requestPermissions.mockResolvedValue({
      speechRecognition: "granted",
    });
    nativePlugin.addListener.mockImplementation(
      (eventName: string, listener: (data: never) => void) => {
        listeners.set(eventName, listener);
        return Promise.resolve({ remove: removeListeners });
      },
    );
    nativePlugin.start.mockResolvedValue(undefined);
    nativePlugin.stop.mockResolvedValue(undefined);
  });

  it("registers listeners before start and emits interim and final matches", async () => {
    const capture = new NativeSpeechCapture();
    const onFinal = vi.fn();
    const onInterim = vi.fn();
    capture.onResult(onFinal);
    capture.onInterimResult(onInterim);

    await expect(capture.start("en-US")).resolves.toBeUndefined();

    const partialListenerCall = nativePlugin.addListener.mock.calls.findIndex(
      ([eventName]) => eventName === "partialResults",
    );
    expect(partialListenerCall).toBeGreaterThanOrEqual(0);
    expect(
      nativePlugin.addListener.mock.invocationCallOrder[partialListenerCall],
    ).toBeLessThan(nativePlugin.start.mock.invocationCallOrder[0]);

    listeners.get("partialResults")?.({
      matches: ["  live transcript  "],
    } as never);

    expect(onInterim).toHaveBeenCalledWith("live transcript");
    expect(onFinal).not.toHaveBeenCalled();

    listeners.get("partialResults")?.({
      matches: ["  final transcript  "],
      isFinal: true,
    } as never);

    expect(onFinal).toHaveBeenCalledWith("final transcript");
    expect(onInterim).toHaveBeenLastCalledWith("");
  });

  it("commits the in-flight partial when native recognition stops", async () => {
    const capture = new NativeSpeechCapture();
    const onFinal = vi.fn();
    const onInterim = vi.fn();
    capture.onResult(onFinal);
    capture.onInterimResult(onInterim);

    await capture.start("en-US");
    listeners.get("partialResults")?.({ matches: ["half a thought"] } as never);
    listeners.get("listeningState")?.({ status: "stopped" } as never);

    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onFinal).toHaveBeenCalledWith("half a thought");
    expect(onInterim).toHaveBeenLastCalledWith("");

    await capture.stop();
    expect(onFinal).toHaveBeenCalledTimes(1);
  });

  it("commits the in-flight partial when native recognition errors", async () => {
    const capture = new NativeSpeechCapture();
    const onFinal = vi.fn();
    capture.onResult(onFinal);
    capture.onError(vi.fn());

    await capture.start("en-US");
    listeners.get("partialResults")?.({ matches: ["salvaged words"] } as never);
    listeners.get("speechError")?.({ message: "recognition failed" } as never);

    expect(onFinal).toHaveBeenCalledWith("salvaged words");
  });

  it("emits normalized native volume and removes plugin listeners on stop", async () => {
    const capture = new NativeSpeechCapture();
    const onVolume = vi.fn();
    capture.onVolumeLevel(onVolume);

    await capture.start("en-US");
    listeners.get("listeningState")?.({ status: "started" } as never);
    listeners.get("volumeLevel")?.({ level: 1.4 } as never);
    listeners.get("volumeLevel")?.({ level: -0.2 } as never);

    expect(onVolume).toHaveBeenNthCalledWith(1, 1);
    expect(onVolume).toHaveBeenNthCalledWith(2, 0);

    await capture.stop();
    expect(nativePlugin.stop).toHaveBeenCalled();
    expect(removeListeners).toHaveBeenCalledTimes(4);
    expect(onVolume).toHaveBeenLastCalledWith(0);
  });

  it("removes all plugin listeners when native recognition reports an error", async () => {
    const capture = new NativeSpeechCapture();
    const onError = vi.fn();
    const onVolume = vi.fn();
    capture.onError(onError);
    capture.onVolumeLevel(onVolume);

    await capture.start("en-US");
    listeners.get("speechError")?.({ message: "recognition failed" } as never);

    expect(onError).toHaveBeenCalledWith("recognition failed");
    expect(onVolume).toHaveBeenCalledWith(0);
    expect(removeListeners).toHaveBeenCalledTimes(4);
  });

  it("removes listeners even when native stop rejects", async () => {
    const capture = new NativeSpeechCapture();
    const onVolume = vi.fn();
    capture.onVolumeLevel(onVolume);
    nativePlugin.stop.mockRejectedValueOnce(new Error("stop failed"));

    await capture.start("en-US");

    await expect(capture.stop()).rejects.toThrow("stop failed");
    expect(removeListeners).toHaveBeenCalledTimes(4);
    expect(onVolume).toHaveBeenLastCalledWith(0);
  });
});
