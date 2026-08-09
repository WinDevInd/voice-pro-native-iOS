import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

interface ToneSheetProps {
  open: boolean;
  options: readonly string[];
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

const focusable = (sheet: HTMLElement | null) =>
  Array.from(sheet?.querySelectorAll<HTMLButtonElement>("button") ?? []);

export function ToneSheet({
  open,
  options,
  selected,
  onSelect,
  onClose,
}: ToneSheetProps) {
  const reduceMotion = useReducedMotion();
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    const options = focusable(sheet.current);
    const active =
      options.find(
        (option) => option.getAttribute("aria-selected") === "true",
      ) ?? options[0];
    active?.focus();
    return () => opener.current?.focus?.();
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    const items = focusable(sheet.current);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === "Tab") {
      event.preventDefault();
      const step = event.shiftKey ? -1 : 1;
      items[(current + step + items.length) % items.length]?.focus();
      return;
    }

    const choices = items.filter((item) =>
      item.classList.contains("sheet-option"),
    );
    const index = choices.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      choices[(index + step + choices.length) % choices.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      choices[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      choices[choices.length - 1]?.focus();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.22, ease: "easeOut" }}
        >
          <motion.div
            ref={sheet}
            className="action-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleKeyDown}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }}
            transition={
              reduceMotion
                ? { duration: 0.1, ease: "easeOut" }
                : { type: "spring", stiffness: 420, damping: 38, mass: 0.9 }
            }
          >
            <span className="sheet-grabber" aria-hidden="true" />
            <p className="sheet-title" id={titleId}>
              Tone
            </p>
            <div
              className="sheet-options"
              role="listbox"
              aria-labelledby={titleId}
            >
              {options.map((option) => (
                <button
                  type="button"
                  className="sheet-option"
                  role="option"
                  aria-selected={option === selected}
                  key={option}
                  onClick={() => {
                    onSelect(option);
                    onClose();
                  }}
                >
                  <span>{option}</span>
                  {option === selected && <Check size={18} />}
                </button>
              ))}
            </div>
            <button type="button" className="sheet-cancel" onClick={onClose}>
              Cancel
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
