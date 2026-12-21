interface Point {
  at: string;
  rating: number;
}

export function RatingChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <p className="font-bold text-muted">Play a rated match to start your rating chart.</p>;
  }
  const W = 640, H = 220, PAD_X = 48, PAD_Y = 24;
  const ratings = points.map((p) => p.rating);
  const lo = Math.min(...ratings) - 10;
  const hi = Math.max(...ratings) + 10;
  const x = (i: number) => PAD_X + (i * (W - PAD_X - 16)) / (points.length - 1);
  const y = (r: number) => H - PAD_Y - ((r - lo) * (H - 2 * PAD_Y)) / (hi - lo);
  const line = points.map((p, i) => `${x(i)},${y(p.rating)}`).join(" ");
  const area = `${x(0)},${H - PAD_Y} ${line} ${x(points.length - 1)},${H - PAD_Y}`;
  const first = points[0].rating;
  const last = points[points.length - 1].rating;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
      aria-label={`Rating went from ${first} to ${last} over ${points.length - 1} rated matches`}>
      <line x1={PAD_X} y1={H - PAD_Y} x2={W - 16} y2={H - PAD_Y} stroke="#1B2A1F" strokeWidth="2" />
      <text x={PAD_X - 8} y={y(hi - 10) + 5} textAnchor="end" fontSize="14" fontWeight="800" fill="#4B5A4F">{hi - 10}</text>
      <text x={PAD_X - 8} y={y(lo + 10) + 5} textAnchor="end" fontSize="14" fontWeight="800" fill="#4B5A4F">{lo + 10}</text>
      <polygon points={area} fill="#E5F6DC" />
      <polyline points={line} fill="none" stroke="#1E7A35" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.rating)} r="5.5" fill="#3CCB5A" stroke="#1B2A1F" strokeWidth="2.5">
          <title>{`${p.rating} · ${new Date(p.at).toLocaleDateString()}`}</title>
        </circle>
      ))}
    </svg>
  );
}
