# Code Battle — Real-Time Multiplayer Coding Arena

Two players get the same programming problem at the same moment. Write the solution, run it against hidden tests in a locked-down Docker sandbox, and race your rival in real time. Quick 1-question duels or 10-round marathons where faster solves earn more points.

Built to show **WebSockets**, **Docker sandboxing**, **Redis** and **concurrency** working together in one real app.

---

## Features

- **Two battle modes**
  - **Quick duel**: 1 question, 10 minutes, the first correct solve wins
  - **Marathon**: 10 questions, **one answer per player per question**. The first correct answer wins the round and the next question starts straight away. A wrong answer costs **20 points** and locks you out, so your rival gets their chance. Each question has 2 minutes, and **leftover time carries over** to the next question. The most points wins.
- **Speed-based points**: 100 points for an instant solve, down to 10 at the buzzer. In Quick duel each wrong submit lowers the prize by 5 (never below 10); in Marathon a wrong answer costs 20 points.
- **4 languages**: Python, JavaScript, Java and C++, with a Monaco editor
- **Run before you submit**: try your code on your own input without being judged
- **Live battle feed**: see when your rival runs code, submits, and how many tests they pass
- **Secure sandbox**: every run gets its own throw-away container with no network, a read-only filesystem and strict CPU, memory, process and time limits
- **Accounts**: sign up with username and email, email confirmation, login by username or email, password reset by email
- **ELO rating**: rated matches between logged-in players, leaderboard and personal match history
- **Fun cartoon UI**: animations, splash screens, a robot mascot and sound effects (with a mute button)

---

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Next.js 16, React, Tailwind CSS v4, Monaco Editor, Socket.IO client |
| Backend | Node.js 22, TypeScript, Express 5, Socket.IO |
| Real-time state | Redis 7 (rooms, matchmaking queues, locks, round state) |
| Job queue | BullMQ (submissions judged by a worker pool) |
| Database | PostgreSQL 17 with Drizzle ORM |
| Sandbox | Docker (python, node, eclipse-temurin and a custom g++ image) |
| Auth | JWT, bcrypt, email tokens via Nodemailer (Mailpit in development) |

---

## Architecture

~~~mermaid
flowchart LR
  subgraph Browser
    UI[Next.js app]
  end
  subgraph Server[Node.js server]
    API[Express REST API]
    WS[Socket.IO battle server]
    W[BullMQ worker pool]
  end
  R[(Redis)]
  P[(PostgreSQL)]
  D[[Docker sandbox containers]]
  M[Mail server / Mailpit]

  UI -- HTTP: auth, leaderboard, history --> API
  UI <-- WebSocket: matchmaking, battle events --> WS
  API --> P
  API --> M
  WS --> R
  WS -- add job --> R
  R -- jobs --> W
  W -- docker run --> D
  WS -- match result + ELO --> P
~~~

### What happens when you press Submit

~~~mermaid
sequenceDiagram
  participant A as Player A
  participant S as Battle server
  participant Q as BullMQ (Redis)
  participant W as Worker
  participant D as Docker sandbox
  participant B as Player B

  A->>S: battle:submit (code, language)
  S->>S: take per-player lock (SET NX EX)
  S-->>B: battle:opponent_submitted
  S->>Q: add judge job
  Q->>W: job
  loop each hidden test
    W->>D: docker run --network none ...
    D-->>W: stdout / exit code / timeout
  end
  W-->>S: verdict + passed/total
  S-->>A: battle:result
  S-->>A: battle:progress
  S-->>B: battle:progress
  S->>S: award points atomically (Lua script)
  S-->>A: battle:round_solved / battle:end
  S-->>B: battle:round_solved / battle:end
~~~

---

## Concurrency: how race conditions are handled

| Problem | Solution |
|---|---|
| Two players join the queue at the same moment | Matchmaking is one **atomic Redis Lua script**: leave every queue, then take an opponent or wait |
| Players picking different modes | One queue per mode (`mm:queue:quick`, `mm:queue:marathon`) |
| A solve and the round timer firing together | The round is closed with **`HSETNX`**, so only the first one counts |
| Scoring the same round twice | Points and penalties are applied by **Lua scripts** that check the round is still open and the player hasn't answered yet |
| Two answers from one player in Marathon | The player's single answer is claimed with **`HSETNX`** before judging |
| Spamming Submit / Run | Per-player **`SET NX EX`** locks |
| Too many submissions at once | A **BullMQ** worker pool with fixed concurrency (`SANDBOX_CONCURRENCY`) |
| Two matches updating the same player's rating | One **PostgreSQL transaction** with `SELECT … FOR UPDATE`, rows always locked in the same order to avoid deadlocks |
| Two clicks on the same password-reset link | The update only succeeds while the token is still present, so it can be used once |

---

## Sandbox security

Each run is a fresh container started like this:

~~~
docker run --rm -i --network none --read-only --tmpfs /tmp:rw,exec,size=64m
  --memory <limit> --memory-swap <limit> --cpus <limit> --pids-limit <limit>
  --user 65534:65534 --cap-drop ALL --security-opt no-new-privileges
~~~

- **No network**: code can't call out to the internet
- **Read-only filesystem**, with only a small temporary `/tmp`
- **Nobody user**, all Linux capabilities dropped
- **Limits** on memory, CPU, number of processes, run time and output size
- Verdicts: `passed`, `wrong_answer`, `compile_error`, `runtime_error`, `time_limit_exceeded`, `output_limit_exceeded`

| Language | Image | Time limit | Memory |
|---|---|---|---|
| Python | python:3.13-alpine | 3 s | 128 MB |
| JavaScript | node:22-alpine | 3 s | 128 MB |
| Java | eclipse-temurin:21-jdk-alpine | 10 s | 384 MB |
| C++ | codebattle-cpp (alpine + g++) | 10 s | 512 MB |

---

## Getting started

### Requirements

- Node.js 22+
- Docker with Docker Compose

### 1. Start Postgres, Redis and Mailpit

~~~bash
docker compose up -d
~~~

### 2. Prepare the sandbox images

~~~bash
docker pull python:3.13-alpine
docker pull node:22-alpine
docker pull eclipse-temurin:21-jdk-alpine
docker build -t codebattle-cpp:latest sandbox/cpp
~~~

### 3. Backend

~~~bash
cd server
cp .env.example .env      # then set JWT_SECRET to a long random string
npm install
npm run db:migrate
npm run db:seed           # loads the 17 problems
npm run dev               # http://localhost:4000
~~~

### 4. Frontend

~~~bash
cd client
npm install
npm run dev               # http://localhost:3000
~~~

### 5. Play

Open http://localhost:3000/play in two browser windows (one private), pick the same mode in both, and click **Find match**.

In development, confirmation and password-reset emails are caught by **Mailpit** at http://localhost:8025.

---

## Testing

The server has scripted end-to-end checks. Run them while the backend is running:

~~~bash
cd server
npx tsx src/scripts/try-sandbox.ts        # sandbox verdicts and security
npx tsx src/scripts/try-queue.ts          # 12 parallel jobs through BullMQ
npx tsx src/scripts/try-modes.ts          # matchmaking modes, leaving the queue, disconnects
npx tsx src/scripts/try-battle-checks.ts  # run, verdicts, double-submit lock, solve, forfeit
npx tsx src/scripts/try-marathon.ts       # one answer per question, penalties, time bank
npx tsx src/scripts/try-rated-battle.ts   # ELO changes, leaderboard and history
npx tsx src/scripts/try-auth-flows.ts     # sign-up, email confirmation, login, password reset
~~~

---

## API

### REST

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account and send a confirmation email |
| POST | `/api/auth/verify-email` | Confirm an email with the token from the link |
| POST | `/api/auth/resend-verification` | Send the confirmation email again (once per minute) |
| POST | `/api/auth/login` | Log in with username or email |
| POST | `/api/auth/forgot-password` | Send a reset link (same answer whether or not the email exists) |
| POST | `/api/auth/reset-password` | Set a new password with a single-use, 1-hour token |
| GET | `/api/auth/me` | The current user |
| GET | `/api/leaderboard` | Top 20 confirmed players with games |
| GET | `/api/matches/me` | Your last 20 matches |
| GET | `/health` | Server and Redis status |

### Socket.IO events

| Direction | Event | Meaning |
|---|---|---|
| client → server | `queue:join` `{ name, mode }` | Look for an opponent in a mode |
| client → server | `queue:leave` | Stop searching |
| client → server | `battle:run` | Run code on custom input |
| client → server | `battle:submit` | Judge code against the hidden tests |
| client → server | `battle:forfeit` | Give up |
| server → client | `match:found`, `battle:start` | Match made, first round begins |
| server → client | `battle:progress`, `battle:opponent_submitted`, `battle:opponent_ran` | Live feed |
| server → client | `battle:round_solved`, `battle:round_end`, `battle:round_start` | Round flow and points |
| server → client | `battle:end` | Final result, scores and rating changes |

---

## Project structure

~~~
code-battle/
├── client/                 Next.js frontend
│   └── src/
│       ├── app/            pages: /, /play, /leaderboard, /history, /verify-email, /reset-password
│       ├── components/     Lobby, BattleScreen, ResultScreen, Splash, VersusIntro, UI kit
│       └── lib/            socket, auth, sounds, types, preferences
├── server/                 Node.js backend
│   ├── drizzle/            database migrations
│   └── src/
│       ├── auth/           register, login, email confirmation, password reset, JWT
│       ├── battle/         battle rounds, points, problems
│       ├── db/             schema and queries
│       ├── queue/          BullMQ queue and worker
│       ├── sandbox/        Docker runner and judge
│       ├── rating/         ELO
│       ├── stats/          leaderboard and history
│       ├── matchmaking.ts  Redis matchmaking per mode
│       └── scripts/        seed and test scripts
├── sandbox/cpp/            Dockerfile for the C++ image
└── docker-compose.yml      Postgres, Redis, Mailpit
~~~

---

## Author

**Sachintha Viduranga** · [GitHub @PADSViduranga](https://github.com/PADSViduranga)
