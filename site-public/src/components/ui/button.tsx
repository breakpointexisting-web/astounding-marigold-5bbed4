import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant =
  "primary" | "secondary" | "outline" | "ghost" | "gold" | "red" | "white";
type Size = "sm" | "md" | "lg";
type Appearance = { variant?: Variant; size?: Size; className?: string };

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: Appearance = {}) {
  return cn(
    "arc-button",
    `arc-button--${variant}`,
    `arc-button--${size}`,
    className,
  );
}

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & Appearance) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...props}
    />
  );
}

/** An anchor styled as a button, without nested interactive elements. */
export function ButtonLink({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof Link> & Appearance) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...props} />
  );
}
