export const K_FACTOR = 32; // max points that can change hands in one game

// Probability (0..1) that a player rated `rating` beats one rated `opponentRating`
export function expectedScore(rating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

// score: 1 = win, 0.5 = draw, 0 = loss
export function ratingChange(rating: number, opponentRating: number, score: number): number {
  return Math.round(K_FACTOR * (score - expectedScore(rating, opponentRating)));
}
