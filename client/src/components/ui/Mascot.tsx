type Mood = "happy" | "wink" | "search" | "excited";

interface MascotProps {
  mood?: Mood;
  size?: number;
  className?: string;
}

// "Byte", the Code Battle robot. Pure SVG, no image files.
export function Mascot({ mood = "happy", size = 112, className = "" }: MascotProps) {
  const height = Math.round(size * (124 / 112));
  return (
    <svg width={size} height={height} viewBox="0 0 112 124" fill="none" aria-hidden="true" className={className}>
      <line x1="56" y1="8" x2="56" y2="26" stroke="#1B2A1F" strokeWidth="4" strokeLinecap="round" />
      <circle cx="56" cy="8" r="7" fill={mood === "search" ? "#FF8A3D" : "#FFD23F"} stroke="#1B2A1F" strokeWidth="3" />
      <rect x="10" y="26" width="92" height="74" rx="24" fill="#3CCB5A" stroke="#1B2A1F" strokeWidth="4" />
      <rect x="22" y="38" width="68" height="46" rx="14" fill="#FFFFFF" stroke="#1B2A1F" strokeWidth="3" />

      {mood === "wink" && (
        <>
          <circle cx="42" cy="58" r="6" fill="#1B2A1F" />
          <path d="M64 58h12" stroke="#1B2A1F" strokeWidth="4" strokeLinecap="round" />
          <path d="M44 70q12 10 24 0" stroke="#1B2A1F" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}
      {mood === "happy" && (
        <>
          <path d="M36 58q6-7 12 0M64 58q6-7 12 0" stroke="#1B2A1F" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M44 68q12 12 24 0z" fill="#FF8A3D" stroke="#1B2A1F" strokeWidth="3" strokeLinejoin="round" />
        </>
      )}
      {mood === "excited" && (
        <>
          <circle cx="42" cy="58" r="7" fill="#1B2A1F" />
          <circle cx="70" cy="58" r="7" fill="#1B2A1F" />
          <circle cx="44" cy="55" r="2" fill="#FFFFFF" />
          <circle cx="72" cy="55" r="2" fill="#FFFFFF" />
          <path d="M46 70q10 9 20 0" stroke="#1B2A1F" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}
      {mood === "search" && (
        <>
          <circle cx="40" cy="58" r="6" fill="#1B2A1F" />
          <circle cx="68" cy="58" r="6" fill="#1B2A1F" />
          <circle cx="56" cy="72" r="5" fill="#1B2A1F" />
        </>
      )}

      <rect x="2" y="52" width="10" height="22" rx="5" fill="#FF8A3D" stroke="#1B2A1F" strokeWidth="3" />
      <rect x="100" y="52" width="10" height="22" rx="5" fill="#FF8A3D" stroke="#1B2A1F" strokeWidth="3" />
      <rect x="34" y="100" width="44" height="18" rx="8" fill="#FFD23F" stroke="#1B2A1F" strokeWidth="3" />
    </svg>
  );
}
