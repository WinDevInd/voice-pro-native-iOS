import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Clipboard,
  Languages,
  Mic,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { ContextEditor } from "./components/ContextEditor";
import { LanguageModal } from "./components/LanguageModal";
import { ToneSheet } from "./components/ToneSheet";
import { Waveform } from "./components/Waveform";
import { createSpeechCapture, type SpeechCapture } from "./lib/speechCapture";
import { captureMotion } from "./lib/captureMotion";
import { usePersistentState } from "./lib/usePersistentState";
import { languages } from "./lib/languages";

const tones = ["Default", "Casual", "Formal", "More Casual"] as const;
type ContextField = "presets" | "dictionary" | "snippets";

/** Concatenates new speech onto the transcript with exactly one separating space. */
function appendTranscript(current: string, addition: string) {
  const next = addition.trim();
  if (!next) return current;
  const base = current.replace(/\s+$/, "");
  return base ? `${base} ${next}` : next;
}

export default function App() {
  const speech = useRef<SpeechCapture>();
  const transcript = useRef<HTMLDivElement>(null);
  const pendingInterim = useRef("");
  const reduceMotion = useReducedMotion();
  const motionConfig = useMemo(
    () => captureMotion(reduceMotion),
    [reduceMotion],
  );
  const [text, setText] = usePersistentState("voice-pro-transcript", "");
  const [language, setLanguage] = usePersistentState(
    "voice-pro-language",
    "en-US",
  );
  const [presets, setPresets] = usePersistentState<string[]>(
    "voice-pro-presets",
    ["Concise product update"],
  );
  const [dictionary, setDictionary] = usePersistentState<string[]>(
    "voice-pro-dictionary",
    ["Voice Pro", "Capacitor"],
  );
  const [snippets, setSnippets] = usePersistentState<string[]>(
    "voice-pro-snippets",
    ["Thanks for your time."],
  );
  const [tone, setTone] = useState<(typeof tones)[number]>("Default");
  const [interim, setInterim] = useState("");
  const [refined, setRefined] = useState("");
  const [listening, setListening] = useState(false);
  const [nativeVolume, setNativeVolume] = useState(0);
  const [refining, setRefining] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [toneOpen, setToneOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const showInterim = useCallback((value: string) => {
    pendingInterim.current = value;
    setInterim(value);
  }, []);

  const commitInterim = useCallback(() => {
    const pending = pendingInterim.current;
    if (!pending.trim()) return;
    pendingInterim.current = "";
    setInterim("");
    setText((current) => appendTranscript(current, pending));
  }, [setText]);

  useEffect(() => {
    speech.current = createSpeechCapture();
    const unsubscribers = [
      speech.current.onResult((result) => {
        pendingInterim.current = "";
        setInterim("");
        setText((current) => appendTranscript(current, result));
      }),
      speech.current.onInterimResult(showInterim),
      speech.current.onError((message) => {
        commitInterim();
        setError(message);
        setListening(false);
        setNativeVolume(0);
      }),
      speech.current.onVolumeLevel(setNativeVolume),
      speech.current.onListeningChange((value) => {
        setListening(value);
        if (!value) commitInterim();
      }),
    ];
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      void speech.current?.stop();
    };
  }, [commitInterim, setText, showInterim]);

  // `listening` is a dependency because the capture card shrinking and growing
  // resizes the transcript viewport, which would otherwise strand the reader
  // above the newest words when recording stops.
  useEffect(() => {
    const viewport = transcript.current;
    if (viewport && viewport.scrollHeight > viewport.clientHeight) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [interim, listening, text]);

  const languageLabel = useMemo(
    () => languages.find(([code]) => code === language)?.[1] ?? language,
    [language],
  );

  const toggleListening = async () => {
    setError("");
    try {
      if (listening) {
        await speech.current?.stop();
        setListening(false);
        setNativeVolume(0);
      } else {
        commitInterim();
        setNativeVolume(0);
        setListening(true);
        await speech.current?.start(language);
      }
    } catch (caught) {
      setListening(false);
      setNativeVolume(0);
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to start speech recognition.",
      );
    }
  };

  const refine = async () => {
    if (!text.trim()) return;
    setRefining(true);
    setError("");
    try {
      const response = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          tone,
          context: [
            ...presets,
            `Preferred words: ${dictionary.join(", ")}`,
            `Snippets: ${snippets.join(" | ")}`,
          ].join("\n"),
        }),
      });
      const data = (await response.json()) as {
        refined?: string;
        error?: string;
      };
      if (!response.ok || !data.refined)
        throw new Error(data.error || "Refinement failed.");
      setRefined(data.refined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Refinement failed.");
    } finally {
      setRefining(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(refined || text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const updateContext = (field: ContextField, values: string[]) => {
    if (field === "presets") setPresets(values);
    if (field === "dictionary") setDictionary(values);
    if (field === "snippets") setSnippets(values);
  };

  return (
    <main className="app-shell">
      <div className="mesh mesh-one" />
      <div className="mesh mesh-two" />
      <motion.div
        className="workspace"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <header>
          <div className="brand">
            <div className="brand-mark">
              <Sparkles size={18} />
            </div>
            <div>
              <h1>Voice Pro</h1>
              <p>Think out loud. Write with clarity.</p>
            </div>
          </div>
          <button
            className="secondary-button"
            onClick={() => setContextOpen((open) => !open)}
          >
            <Settings2 size={17} />
            Context
          </button>
        </header>

        <AnimatePresence>
          {contextOpen && (
            <motion.section
              className="glass-card context-card"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <div className="row-between">
                <div>
                  <p className="eyebrow">Personalize</p>
                  <h2>Writing context</h2>
                </div>
                <button
                  className="icon-button"
                  onClick={() => setContextOpen(false)}
                  aria-label="Close context"
                >
                  <X size={18} />
                </button>
              </div>
              <ContextEditor
                presets={presets}
                dictionary={dictionary}
                snippets={snippets}
                onChange={updateContext}
              />
            </motion.section>
          )}
        </AnimatePresence>

        <motion.section
          layout={motionConfig.layout}
          transition={motionConfig.transition}
          style={{ borderRadius: 16 }}
          className={`glass-card capture-card ${listening ? "is-listening" : ""}`}
        >
          <motion.div
            className="capture-top"
            layout={motionConfig.positionLayout}
            transition={motionConfig.transition}
          >
            <button
              className="language-button"
              onClick={() => setLanguageOpen(true)}
            >
              <Languages size={17} />
              {languageLabel}
              <ChevronDown size={15} />
            </button>
            <span className={`status ${listening ? "live" : ""}`}>
              <i />
              {listening ? "Listening" : "Ready"}
            </span>
          </motion.div>

          <motion.div
            className={`capture-stage ${listening ? "is-recording" : ""}`}
            layout={motionConfig.layout}
            transition={motionConfig.transition}
          >
            <motion.button
              layout={motionConfig.layout}
              layoutId="capture-record-button"
              transition={motionConfig.transition}
              style={{ borderRadius: "50%" }}
              className={`record-button ${listening ? "stop" : ""}`}
              whileTap={{ scale: 0.96 }}
              onClick={() => void toggleListening()}
              aria-label={listening ? "Stop dictation" : "Start dictation"}
            >
              {listening ? (
                <Square size={20} fill="currentColor" />
              ) : (
                <Mic size={28} />
              )}
            </motion.button>
            <motion.div
              className="waveform-shell"
              layout={motionConfig.layout}
              layoutId="capture-waveform"
              transition={motionConfig.transition}
            >
              <Waveform
                active={listening}
                nativeLevel={nativeVolume}
                compact={listening}
              />
            </motion.div>
          </motion.div>

          <motion.div
            className="record-hint-slot"
            layout={motionConfig.positionLayout}
            transition={motionConfig.transition}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={listening ? "listening" : "idle"}
                className="record-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: motionConfig.fadeDuration }}
              >
                {listening ? "Tap to finish" : "Tap to start dictating"}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        </motion.section>

        {error && (
          <motion.div
            className="error-banner"
            role="alert"
            layout={motionConfig.positionLayout}
            transition={motionConfig.transition}
          >
            {error}
          </motion.div>
        )}

        <motion.section
          className="glass-card editor-card"
          layout={motionConfig.positionLayout}
          transition={motionConfig.transition}
        >
          <div className="row-between">
            <div>
              <p className="eyebrow">Live transcript</p>
              <h2>Your words</h2>
            </div>
            <button
              className="text-button danger"
              onClick={() => {
                pendingInterim.current = "";
                setText("");
                setInterim("");
                setRefined("");
              }}
              disabled={!text && !interim}
            >
              <Trash2 size={15} />
              Clear text
            </button>
          </div>
          <div className="transcript-wrap">
            <div
              ref={transcript}
              className="transcript-stream"
              role="textbox"
              aria-label="Transcript"
              aria-readonly="true"
              tabIndex={0}
            >
              {!text && !interim ? (
                <span className="transcript-placeholder">
                  Your words will appear here as you speak...
                </span>
              ) : (
                <>
                  {text}
                  {text && interim ? " " : ""}
                  {interim && <span className="interim">{interim}</span>}
                </>
              )}
            </div>
          </div>
          <div className="refine-controls">
            <div className="tone-field">
              <span className="tone-field-label" id="tone-field-label">
                Tone
              </span>
              <button
                type="button"
                className="tone-trigger"
                aria-haspopup="dialog"
                aria-expanded={toneOpen}
                aria-labelledby="tone-field-label tone-trigger-value"
                onClick={() => setToneOpen(true)}
              >
                <span id="tone-trigger-value">{tone}</span>
                <ChevronDown size={15} />
              </button>
            </div>
            <button
              className="primary-button"
              disabled={!text.trim() || refining}
              onClick={() => void refine()}
            >
              <Sparkles size={17} />
              {refining ? "Refining..." : "Refine with AI"}
            </button>
          </div>
        </motion.section>

        <AnimatePresence>
          {refined && (
            <motion.section
              className="glass-card result-card"
              layout={motionConfig.positionLayout}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
            >
              <div className="row-between">
                <div>
                  <p className="eyebrow">Polished</p>
                  <h2>Refined output</h2>
                </div>
                <button
                  className="secondary-button"
                  onClick={() => void copy()}
                >
                  {copied ? <Check size={17} /> : <Clipboard size={17} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <textarea
                aria-label="Refined output"
                value={refined}
                onChange={(event) => setRefined(event.target.value)}
              />
            </motion.section>
          )}
        </AnimatePresence>
      </motion.div>
      <LanguageModal
        open={languageOpen}
        selected={language}
        onSelect={setLanguage}
        onClose={() => setLanguageOpen(false)}
      />
      <ToneSheet
        open={toneOpen}
        options={tones}
        selected={tone}
        onSelect={(value) => setTone(value as (typeof tones)[number])}
        onClose={() => setToneOpen(false)}
      />
    </main>
  );
}
