import Link from "next/link";

export function LogoMark({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="11" fill="#FFD23F" stroke="#1B2A1F" strokeWidth="3" />
      <path
        d="M14 13l-6 7 6 7M26 13l6 7-6 7M22 10l-5 11h6l-4 9"
        stroke="#1B2A1F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-display text-[26px] font-bold text-ink no-underline">
      <LogoMark />
      Code Battle
    </Link>
  );
}
