import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  databaseUrl:
    process.env.DATABASE_URL || "postgresql://codebattle:codebattle_dev@localhost:5432/codebattle",
  jwtSecret: required("JWT_SECRET"),
  sandboxConcurrency: Number(process.env.SANDBOX_CONCURRENCY) || 4,
  smtp: {
    host: process.env.SMTP_HOST || "localhost",
    port: Number(process.env.SMTP_PORT) || 1025,
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "Code Battle <no-reply@codebattle.local>",
  },
};
