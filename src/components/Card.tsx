import { forwardRef, type HTMLAttributes } from "react";

import { classNames } from "../lib/classNames";

export type CardProps = HTMLAttributes<HTMLDivElement>;

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={classNames(
        "rounded-xl border border-zinc-700 bg-zinc-900/80 p-6 text-zinc-100 shadow-xl backdrop-blur-xl",
        className,
      )}
      {...props}
    />
  ),
);

Card.displayName = "Card";
