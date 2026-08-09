import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

import { classNames } from "../lib/classNames";

export type InputValidationState = "default" | "valid" | "invalid";

export interface InputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "size"
> {
  label?: ReactNode;
  helperText?: ReactNode;
  validationState?: InputValidationState;
}

const validationClasses: Record<InputValidationState, string> = {
  default:
    "border-zinc-700 focus:border-rose-300 focus:ring-rose-300 disabled:bg-zinc-950",
  valid: "border-emerald-500 focus:border-emerald-400 focus:ring-emerald-400",
  invalid: "border-red-500 focus:border-red-400 focus:ring-red-400",
};

const messageClasses: Record<InputValidationState, string> = {
  default: "text-zinc-400",
  valid: "text-emerald-300",
  invalid: "text-red-300",
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      "aria-describedby": ariaDescribedBy,
      className,
      helperText,
      id,
      label,
      validationState = "default",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const helperId = helperText ? `${inputId}-helper` : undefined;
    const describedBy =
      [ariaDescribedBy, helperId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex w-full flex-col gap-1.5">
        {label ? (
          <label
            className="text-sm font-medium text-zinc-100"
            htmlFor={inputId}
          >
            {label}
          </label>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={validationState === "invalid" || undefined}
          className={classNames(
            "w-full rounded-md border bg-zinc-900 px-3 py-2 text-sm text-zinc-100 shadow-sm outline-none placeholder:text-zinc-500 focus:ring-1 disabled:cursor-not-allowed",
            validationClasses[validationState],
            className,
          )}
          {...props}
        />
        {helperText ? (
          <p
            id={helperId}
            className={classNames("text-sm", messageClasses[validationState])}
          >
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = "Input";
