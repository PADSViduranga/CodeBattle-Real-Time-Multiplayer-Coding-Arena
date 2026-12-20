import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "sun" | "green" | "white" | "ink";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  sun: "bg-sun text-ink",
  green: "bg-green text-ink",
  white: "bg-white text-ink",
  ink: "bg-ink text-white",
};

const SIZES: Record<Size, string> = {
  sm: "px-4 py-2 text-base rounded-xl shadow-chunky-sm",
  md: "px-6 py-3 text-xl rounded-2xl shadow-chunky",
  lg: "px-8 py-4 text-2xl rounded-[18px] shadow-chunky",
};

function classes(variant: Variant, size: Size, extra = "") {
  return [
    "cb-press inline-flex items-center justify-center gap-2.5 border-[3px] border-ink",
    "font-display font-semibold no-underline cursor-pointer",
    "disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    extra,
  ].join(" ");
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = "sun", size = "md", className = "", ...props }: ButtonProps) {
  return <button className={classes(variant, size, className)} {...props} />;
}

interface LinkButtonProps {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export function LinkButton({ href, variant = "sun", size = "md", className = "", children }: LinkButtonProps) {
  return (
    <Link href={href} className={classes(variant, size, className)}>
      {children}
    </Link>
  );
}
