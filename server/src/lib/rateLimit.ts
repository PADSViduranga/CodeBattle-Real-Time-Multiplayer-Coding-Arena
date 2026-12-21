import type { NextFunction, Request, Response } from "express";
import { redis } from "./redis";

// RATE_LIMIT_SCALE lets development use looser limits (e.g. 5 = five times more)
const SCALE = Math.max(1, Number(process.env.RATE_LIMIT_SCALE ?? 1));

// Fixed-window counter: INCR and set the expiry in ONE atomic step
const HIT_SCRIPT = `
  local n = redis.call("INCR", KEYS[1])
  if n == 1 then redis.call("PEXPIRE", KEYS[1], ARGV[1]) end
  return { n, redis.call("PTTL", KEYS[1]) }
`;

export async function hit(key: string, windowMs: number) {
  const [count, ttl] = (await redis.eval(HIT_SCRIPT, 1, `rl:${key}`, String(windowMs))) as [number, number];
  return { count, retryMs: Math.max(0, ttl) };
}

interface LimitOptions {
  name: string;
  max: number;
  windowMs: number;
  key: (req: Request) => string;
}

export function rateLimit({ name, max, windowMs, key }: LimitOptions) {
  const limit = max * SCALE;
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { count, retryMs } = await hit(`${name}:${key(req)}`, windowMs);
      res.setHeader("RateLimit-Limit", String(limit));
      res.setHeader("RateLimit-Remaining", String(Math.max(0, limit - count)));
      if (count > limit) {
        const minutes = Math.max(1, Math.ceil(retryMs / 60_000));
        res.setHeader("Retry-After", String(Math.ceil(retryMs / 1000)));
        res.status(429).json({
          error: `Too many attempts. Try again in ${minutes} minute${minutes > 1 ? "s" : ""}.`,
          code: "RATE_LIMITED",
        });
        return;
      }
    } catch (err) {
      // If Redis is down, don't lock everyone out
      console.error(`Rate limiter "${name}" failed:`, err);
    }
    next();
  };
}
