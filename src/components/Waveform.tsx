import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  appendAmplitudeSample,
  createIdleHistory,
} from "../lib/waveformHistory";

interface WaveformProps {
  active: boolean;
  nativeLevel: number;
  /** Renders the short, header-height variant used beside the mic while recording. */
  compact?: boolean;
}

const rmsLevel = (data: Uint8Array) => {
  const sumOfSquares = data.reduce((sum, value) => {
    const sample = (value - 128) / 128;
    return sum + sample * sample;
  }, 0);
  return Math.min(1, Math.sqrt(sumOfSquares / data.length) * 4);
};

export function Waveform({ active, nativeLevel, compact }: WaveformProps) {
  const [levels, setLevels] = useState(createIdleHistory);
  const frame = useRef<number>();
  const isIos = Capacitor.getPlatform() === "ios";

  useEffect(() => {
    if (!active) {
      setLevels(createIdleHistory());
      return;
    }

    if (isIos) {
      setLevels((current) => appendAmplitudeSample(current, nativeLevel));
    }
  }, [active, isIos, nativeLevel]);

  useEffect(() => {
    if (!active || isIos) return;

    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let cancelled = false;
    let lastSampleTime = 0;

    const appendSample = (sample: number) => {
      setLevels((current) => appendAmplitudeSample(current, sample));
    };

    const animateIdle = (timestamp: number) => {
      if (timestamp - lastSampleTime >= 100) {
        appendSample(0);
        lastSampleTime = timestamp;
      }
      frame.current = requestAnimationFrame(animateIdle);
    };

    const begin = async () => {
      if (Capacitor.isNativePlatform()) {
        frame.current = requestAnimationFrame(animateIdle);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        frame.current = requestAnimationFrame(animateIdle);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 64;
        context.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const animate = (timestamp: number) => {
          if (timestamp - lastSampleTime >= 100) {
            analyser.getByteTimeDomainData(data);
            appendSample(rmsLevel(data));
            lastSampleTime = timestamp;
          }
          frame.current = requestAnimationFrame(animate);
        };
        frame.current = requestAnimationFrame(animate);
      } catch {
        if (!cancelled) {
          frame.current = requestAnimationFrame(animateIdle);
        }
      }
    };

    void begin();
    return () => {
      cancelled = true;
      if (frame.current) cancelAnimationFrame(frame.current);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close();
    };
  }, [active, isIos]);

  return (
    <div
      className={`waveform ${compact ? "is-compact" : ""}`.trim()}
      aria-label={active ? "Live microphone level" : "Microphone idle"}
    >
      {levels.map((level, index) => (
        <span key={index} style={{ transform: `scaleY(${level})` }} />
      ))}
    </div>
  );
}
