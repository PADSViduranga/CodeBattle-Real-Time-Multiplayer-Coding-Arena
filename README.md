# ⚔️ Code Battle — Real-Time Multiplayer Coding Arena

Real-time 1v1 coding battles. Two players are matched, get the same problem, and race to solve it. Every submission runs inside an **isolated, resource-limited Docker container**, and the first player to pass all hidden test cases wins and gains **ELO rating**.

Built to demonstrate **WebSockets, Docker sandboxing, Redis and concurrency control** in a realistic system.

## ✨ Features

- **Real-time matchmaking** — Redis-backed queue pairs players instantly over WebSockets
- **Live battles** — shared problem, countdown timer, live opponent progress ("Opponent passed 2/4 tests")
- **4 languages** — Python, JavaScript, Java and C++ with a VS Code–style editor (Monaco)
- **Secure code execution** — every submission runs in a locked-down, throwaway Docker container
- **Job queue** — BullMQ limits how many containers run at once so bursts of submissions can't overload the host
- **Accounts & ELO ranking** — JWT auth, bcrypt-hashed passwords, rating changes after every rated match
- **Leaderboard & match history**
- **Guest mode** — play instantly without an account (unrated)

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js + Monaco Editor"]
    end

    subgraph Server["Node.js server (TypeScript)"]
        API["Express REST API<br/>auth · leaderboard · history"]
        WS["Socket.IO<br/>WebSocket gateway"]
        MM["Matchmaking"]
        BT["Battle engine"]
        W["Worker<br/>(max N concurrent)"]
    end

    R[("Redis<br/>queue · rooms · locks")]
    Q[["BullMQ<br/>submission queue"]]
    PG[("PostgreSQL<br/>users · problems · matches")]
    D["Docker sandbox<br/>1 container per test run"]

    UI -- "HTTPS / REST" --> API
    UI <-- "WebSocket" --> WS
    WS --> MM
    WS --> BT
    MM <--> R
    BT <--> R
    BT -- "add job" --> Q
    Q <--> R
    Q -- "process" --> W
    W -- "docker run" --> D
    API --> PG
    BT --> PG
```

### How a submission flows

```mermaid
sequenceDiagram
    participant P as Player
    participant S as Socket.IO server
    participant Q as BullMQ (Redis)
    participant W as Worker
    participant D as Docker container
    participant O as Opponent

    P->>S: battle:submit (code, language)
    S->>S: validate + per-player Redis lock
    S-->>O: battle:opponent_submitted
    S->>Q: add job
    Q->>W: next job (concurrency-limited)
    loop each test case
        W->>D: docker run --network none --memory ... --read-only
        D-->>W: stdout / exit code
    end
    W-->>S: verdict (passed 4/4)
    S-->>P: battle:result (full details)
    S-->>O: battle:progress (score only)
    S->>S: HSETNX winner (atomic, first wins)
    S->>S: ELO update in row-locked transaction
    S-->>P: battle:end (+16 rating)
    S-->>O: battle:end (−16 rating)
```

## 🔒 Sandbox security

Players submit arbitrary code, so every run is treated as hostile:

| Protection | How | Stops |
|---|---|---|
| No network | `--network none` | Data exfiltration, attacking other hosts |
| Memory cap | `--memory` (128–512 MB per language) | Memory bombs |
| CPU cap | `--cpus` | One player slowing down everyone |
| Process cap | `--pids-limit` | Fork bombs |
| Read-only filesystem | `--read-only` + small `tmpfs` | Tampering with the container |
| No root, no capabilities | `--user 65534`, `--cap-drop ALL`, `no-new-privileges` | Privilege escalation |
| Time limit | Container killed after 3–10 s | Infinite loops |
| Output limit | Killed after 64 KB | Flooding server memory |
| Hidden tests | Only examples are sent to the browser | Hard-coding answers |

Code is passed into the container through an environment variable rather than a mounted volume — no host paths are exposed.

## ⚡ Concurrency decisions

| Problem | Solution |
|---|---|
| Two players grabbing the same waiting opponent | Matchmaking runs as a **Lua script inside Redis**, which executes atomically. Load test: 20 simultaneous joins → exactly 10 rooms, 0 double matches. |
| Both players solving at the same instant | Winner claimed with **`HSETNX`** — only the first write succeeds, so a battle can never have two winners. |
| Burst of submissions overloading the host | **BullMQ** worker with a fixed concurrency limit; extra jobs wait in Redis. |
| Spamming the submit button | Per-player **Redis lock** (`SET NX EX`) — one submission in flight at a time. |
| Same user finishing two battles at once (two tabs) | Rating update runs in a **PostgreSQL transaction with `SELECT … FOR UPDATE`** on both players, locked in a fixed order to avoid deadlocks. |
| Two people registering the same username at once | Enforced by a **unique constraint** in the database, not a check-then-insert. |

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React, TypeScript, Tailwind CSS, Monaco Editor, Socket.IO client |
| Backend | Node.js 22, TypeScript, Express 5, Socket.IO |
| Queue & state | Redis 7, BullMQ, ioredis |
| Database | PostgreSQL 17, Drizzle ORM |
| Auth | JWT, bcrypt |
| Code execution | Docker (Python 3.13, Node 22, Java 21, C++20 via g++) |
| Dev environment | Docker Compose |

## 🚀 Getting started

**Prerequisites:** Node.js 22+, Docker with Docker Compose.

```bash
# 1. Clone
git clone https://github.com/PADSViduranga/CodeBattle-Real-Time-Multiplayer-Coding-Arena.git
cd CodeBattle-Real-Time-Multiplayer-Coding-Arena

# 2. Start PostgreSQL and Redis
docker compose up -d

# 3. Prepare the sandbox images
docker pull python:3.13-alpine
docker pull node:22-alpine
docker pull eclipse-temurin:21-jdk-alpine
docker build -t codebattle-cpp:latest sandbox/cpp

# 4. Backend
cd server
cp .env.example .env          # then set JWT_SECRET to a long random string
npm install
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:4000

# 5. Frontend (new terminal)
cd client
cp .env.example .env.local
npm install
npm run dev                   # http://localhost:3000
```

Open http://localhost:3000 in two browser windows (one private) and battle yourself.

### Useful scripts (server)

| Command | What it does |
|---|---|
| `npm run dev` | Start the server with auto-reload |
| `npm run db:generate` | Create a migration from schema changes |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Insert / update problems |
| `npx tsx src/scripts/try-sandbox.ts` | Run good and malicious code through the sandbox |
| `npx tsx src/scripts/try-queue.ts` | Load-test the job queue |
| `npx tsx src/scripts/try-rated-battle.ts` | Simulate a full rated battle between two accounts |

## 📡 API

### REST

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | — | Create account, returns JWT |
| `POST` | `/api/auth/login` | — | Log in, returns JWT |
| `GET` | `/api/auth/me` | Bearer | Current user |
| `GET` | `/api/leaderboard` | — | Top 20 players |
| `GET` | `/api/matches/me` | Bearer | Your last 20 matches |
| `GET` | `/health` | — | Server and Redis status |

### WebSocket events

| Direction | Event | Payload |
|---|---|---|
| client → server | `queue:join` | `{ name? }` |
| client → server | `queue:leave` | — |
| client → server | `battle:submit` | `{ roomId, language, code }` |
| server → client | `queue:waiting` | — |
| server → client | `battle:start` | `{ roomId, players, problem, endsAt }` |
| server → client | `battle:opponent_submitted` | `{ playerId }` |
| server → client | `battle:result` | full judge result (submitter only) |
| server → client | `battle:progress` | `{ playerId, passed, total, verdict }` |
| server → client | `battle:end` | `{ winnerId, reason, ratingChanges }` |

## 📁 Project structure

```
client/                 Next.js frontend
  src/app/              Pages: lobby/battle, leaderboard, history
  src/components/       Lobby, BattleScreen, ResultScreen, AuthForm
  src/lib/              Socket, auth and API helpers
server/                 Node.js backend
  drizzle/              SQL migrations
  src/auth/             JWT, register/login routes
  src/battle/           Battle engine and problem definitions
  src/db/               Drizzle schema and queries
  src/queue/            BullMQ queue and worker
  src/rating/           ELO calculation
  src/sandbox/          Docker runner, judge, language configs
  src/stats/            Leaderboard and match history
  src/matchmaking.ts    Atomic Redis matchmaking
sandbox/cpp/            Custom C++ sandbox image
docker-compose.yml      PostgreSQL + Redis
```

## 🗺️ Roadmap

- [ ] Compile once per submission instead of once per test case (faster Java/C++)
- [ ] Horizontal scaling with the Socket.IO Redis adapter and a separate worker service
- [ ] Battle timers as delayed BullMQ jobs (survive server restarts)
- [ ] gVisor runtime for stronger container isolation
- [ ] Problem editor for admins, more problems and difficulty-based matchmaking
- [ ] Deployment with a live demo

## 👤 Author

**Sachintha Viduranga** — BSc (Hons) Computer Science, NSBM Green University
[GitHub](https://github.com/PADSViduranga) · [LinkedIn](https://www.linkedin.com/in/sachintha-viduranga-9963113a6)
