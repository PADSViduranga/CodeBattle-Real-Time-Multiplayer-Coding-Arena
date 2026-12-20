import type { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: "white" | "green" | "sun" | "rival";
  shadow?: "sm" | "md" | "lg";
}

const TONES = {
  white: "bg-white",
  green: "bg-green-tint",
  sun: "bg-sun-tint",
  rival: "bg-rival-tint",
};

const SHADOWS = {
  sm: "shadow-chunky-sm",
  md: "shadow-chunky",
  lg: "shadow-chunky-lg",
};

export function Card({ tone = "white", shadow = "md", className = "", ...props }: CardProps) {
  return (
    <div
      className={`rounded-[26px] border-[3px] border-ink ${TONES[tone]} ${SHADOWS[shadow]} ${className}`}
      {...props}
    />
  );
}
