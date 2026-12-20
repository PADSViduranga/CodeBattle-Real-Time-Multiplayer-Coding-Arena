# Code Battle

Real-time 1v1 coding battles. Two players get the same problem, write code live, and submissions run in isolated Docker containers. The first player to pass all test cases wins.

## Tech stack
- **Frontend:** Next.js, TypeScript, Tailwind CSS, Monaco Editor
- **Backend:** Node.js, TypeScript, Express, Socket.IO (WebSockets)
- **Code execution:** Docker sandboxing (no network, CPU/memory limits, timeouts)
- **Queues & state:** Redis + BullMQ (matchmaking, room state, job queue)
- **Database:** PostgreSQL + Prisma

## Project structure
- `client/` – Next.js frontend
- `server/` – Node.js + Socket.IO backend
- `sandbox/` – Docker images for running submitted code
- `docs/` – Architecture notes and diagrams

## Status
🚧 In development
