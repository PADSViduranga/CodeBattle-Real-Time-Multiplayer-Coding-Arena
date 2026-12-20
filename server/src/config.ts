import "dotenv/config";

export const config = {
  port: Number(process.env.PORT) || 4000,
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  sandboxConcurrency: Number(process.env.SANDBOX_CONCURRENCY) || 4,
};
