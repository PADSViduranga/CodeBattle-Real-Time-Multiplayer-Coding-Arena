# Code Battle — Real-Time Multiplayer Coding Arena

[![CI](https://github.com/PADSViduranga/CodeBattle-Real-Time-Multiplayer-Coding-Arena/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/PADSViduranga/CodeBattle-Real-Time-Multiplayer-Coding-Arena/actions/workflows/ci.yml)

Two players get the same programming problem at the same moment. Write the solution, run it against hidden tests in a locked-down Docker sandbox, and race your rival in real time: a quick one-question duel, a ten-question marathon, or a private match against a friend.

Built to show **WebSockets**, **Docker sandboxing**, **Redis** and **concurrency** working together in one complete app, with accounts, an admin panel and automated tests.

---

## Features

### Playing
- **Three levels**: **Beginner**, **Intermediate** and **Advanced**. You are only matched with players at the same level.
- **4,185 questions in five formats**, picked at random for every round:
  - 💻 **Write code**: 3,165 problems in any of the 4 languages: the 42 classics plus 3,123 more (1,023 Beginner, 1,059 Intermediate, 1,041 Advanced)
  - 🐞 **Fix the bug**: 213 programs with one wrong line
  - ✏️ **Fill the blank**: 251 programs with one missing line
  - 🔮 **Predict the output**: 409 short programs, type exactly what they print
  - ❓ **Quiz**: 147 multiple-choice questions on Big-O, data structures and language rules

  Each round first picks a format at random, then a question, so every format shows up often. Predict-the-output and quiz questions take **one answer only**, even in a Quick duel.
- **Quick duel**: 1 question, the first correct solve wins. 10, 12 or 15 minutes depending on the level.
- **Marathon**: 10 questions, **one answer per player per question**. The first correct answer wins the round and the next question starts straight away. A wrong answer costs **20 points** and locks you out, so your rival gets their chance. Each question has 2, 3 or 4 minutes depending on the level, and **leftover time carries over** to the next one. Winning rounds back to back builds a **combo**: +10, then +20, up to +30 bonus points. The most points wins.
- **Speed-based points**: 100 for an instant solve, down to 10 at the buzzer.
- **Hints**: up to 2 per question, each costing 15 points. Only you see the hint; your rival is told you used one.
- **Emoji reactions**: 👏 🔥 😮 😅 🤔 GG during a battle, with a short cooldown.
- **Practice**: solo questions at any level with free hints, no rating. Pick one format or a random mix; after a quiz or output question you see the right answer.
- **Daily Challenge**: one Intermediate coding problem a day for everyone, timed from the moment you open it, with a daily leaderboard, a daily streak and +25 XP.
- **Play a friend**: create a private room, share the 6-character code or invite link, and play in your chosen mode. Friendly matches are unrated.
- **Rejoin after a refresh**: if you refresh or lose connection, you have 20 seconds to come back to the same battle, with your code, score and timer intact. Your rival sees a countdown.
- **4 languages**: Python, JavaScript, Java and C++, in a Monaco editor.
- **Run before you submit**: try your code on your own input without being judged.
- **Live battle feed**: see when your rival runs code, submits, or passes tests.

### Accounts
- Sign up with username, email and password (typed twice), with **email confirmation**
- Log in with username or email; **password reset** by email
- **Profile page**: rating, rank, win rate, best streak, favourite language, a rating history chart, recent matches
- **Public profiles** for every player, linked from the leaderboard
- **Settings**: change password, change email (confirmed at the new address), change username (once every 30 days), delete account
- **ELO rating**, leaderboard and match history

### Progress
- **XP and player levels**: from Level 1 Rookie to Level 10 Legend. Win 40, draw 20, loss 10, +5 per question solved, ×1.25 at Intermediate and ×1.5 at Advanced. Only rated matches give XP.
- **Ranked tiers** from your rating: Bronze, Silver, Gold, Platinum and Diamond
- **Win streaks** 🔥 and **10 achievements**: First Victory, On Fire, Unstoppable, Speed Demon, Pure Skill, Marathon Runner, Combo King, Polyglot, Rising Star and Daily Habit

### Admin panel
- **Dashboard**: players, sign-ups today, players online, live battles, queues, sandbox jobs, recent admin actions
- **Users**: search, ban with a reason (kicks them out immediately), unban, confirm email, reset rating, make or remove admins
- **Problems**: add, edit, hide and delete problems and hidden tests, with a **"Test the tests"** button that runs a reference solution in the sandbox
- **Matches**: recent matches and live battles, with **Force end** for stuck battles

### Safety
- Every run gets a fresh **sandbox container**: no network, read-only filesystem, strict limits
- **Redis rate limits** on login, sign-up, email sending, the API and WebSocket spam
- **Bans** take effect everywhere at once: login, saved sessions, admin access and battles

---

## Tech stack

| Part | Tools |
|---|---|
| Frontend | Next.js 16, React, Tailwind CSS v4, Monaco Editor, Socket.IO client |
| Backend | Node.js 22, TypeScript, Express 5, Socket.IO |
| Real-time state | Redis 7 (rooms, matchmaking queues, invite codes, locks, rate limits) |
| Job queue | BullMQ (submissions judged by a worker pool) |
| Database | PostgreSQL 17 with Drizzle ORM |
| Sandbox | Docker (python, node, eclipse-temurin and a custom g++ image) |
| Auth | JWT, bcrypt, email tokens via Nodemailer (Mailpit in development) |
| CI | GitHub Actions: type checks, lint, production build and end-to-end tests on every push |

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

  UI -- HTTP: auth, profiles, admin, leaderboard --> API
  UI <-- WebSocket: matchmaking, private rooms, battles --> WS
  API --> P
  API --> M
  API -- rate limits --> R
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
  S->>S: per-player lock (SET NX EX)
  S-->>B: battle:opponent_submitted
  S->>Q: add judge job
  Q->>W: job
  loop each hidden test
    W->>D: docker run --network none ...
    D-->>W: stdout / exit code / timeout
  end
  W-->>S: verdict + passed/total
  S-->>A: battle:result
  S-->>B: battle:progress
  S->>S: award points or penalty atomically (Lua)
  S-->>A: battle:round_end / battle:end
  S-->>B: battle:round_end / battle:end
~~~

---

## Concurrency: how race conditions are handled

| Problem | Solution |
|---|---|
| Two players join the queue at the same moment | Matchmaking is one **atomic Redis Lua script**: leave every queue, then take an opponent or wait |
| Players picking different modes or levels | One queue per mode and level (for example `mm:queue:marathon:advanced`) |
| Asking for more hints than allowed | A **Lua script** counts hints per player per round and refuses past the limit, only while the round is open |
| Spamming emoji reactions | A per-player **`SET NX PX`** cooldown |
| A solve and the round timer firing together | The round is closed with **`HSETNX`**, so only the first one counts |
| Scoring or penalising a round twice | Points and penalties are applied by **Lua scripts** that check the round is still open and the player hasn't answered yet |
| Two answers from one player in Marathon | The player's single answer is claimed with **`HSETNX`** before judging |
| Two friends using the same invite code | Codes are taken with **`GETDEL`**, so each code works exactly once |
| A refresh looking like a new player | Players have a **stable id** (account id, or a guest id kept in the browser); a 20-second grace timer holds their seat |
| Spamming Submit, Run or the queue | Per-player **`SET NX EX`** locks and Redis rate limits (atomic `INCR` + expiry) |
| Too many submissions at once | A **BullMQ** worker pool with fixed concurrency (`SANDBOX_CONCURRENCY`) |
| Two matches updating the same player's rating | One **PostgreSQL transaction** with `SELECT … FOR UPDATE`, rows always locked in the same order; XP and win streaks are saved in the same transaction |
| Earning an achievement twice | A primary key on (player, achievement) with `ON CONFLICT DO NOTHING` |
| Solving the Daily Challenge twice | A primary key on (day, player): only the first solve counts; the start time is saved once with `HSETNX` |
| Two clicks on the same reset or email-change link | The update only succeeds while the token is still present |

---

## Sandbox security

Each run is a fresh container started like this:

~~~
docker run --rm -i --network none --read-only --tmpfs /tmp:rw,exec,size=64m
  --memory <limit> --memory-swap <limit> --cpus <limit> --pids-limit <limit>
  --user 65534:65534 --cap-drop ALL --security-opt no-new-privileges
~~~

| Language | Image | Time limit | Memory |
|---|---|---|---|
| Python | python:3.13-alpine | 3 s | 128 MB |
| JavaScript | node:22-alpine | 3 s | 128 MB |
| Java | eclipse-temurin:21-jdk-alpine | 10 s | 384 MB |
| C++ | codebattle-cpp (alpine + g++) | 10 s | 512 MB |

Verdicts: `passed`, `wrong_answer`, `compile_error`, `runtime_error`, `time_limit_exceeded`, `output_limit_exceeded`.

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
cp .env.example .env      # set JWT_SECRET to a long random string
npm install
npm run db:migrate
npm run db:seed           # adds the problems and the question bank (never overwrites admin edits)
npm run dev               # http://localhost:4000
~~~

Useful settings in `.env`:
- `SMTP_*`: Mailpit by default; use a real SMTP server (for example a Gmail app password) to send real emails
- `RATE_LIMIT_SCALE`: `1` in production, a bigger number loosens limits while developing
- `TRUST_PROXY=1` when running behind a reverse proxy, so rate limits see the real visitor IP
- `BATTLE_KINDS`: which question formats battles and Practice pick, for example `code,choice`. Leave it empty for all five

### 4. Make yourself an admin

~~~bash
cd server
npx tsx src/scripts/admin.ts make-admin <your-username>
npx tsx src/scripts/admin.ts list
~~~

The same command can `ban`, `unban` and `remove-admin`. After that, use the **Admin** link in the app.

### 5. Frontend

~~~bash
cd client
npm install
npm run dev               # http://localhost:3000
~~~

Open http://localhost:3000/play in two windows (one private), pick the same mode, and click **Find match**, or use **Play a friend**. In development, emails go to **Mailpit** at http://localhost:8025.

---

## Testing

The project has scripted end-to-end tests. They send known answers, so run the backend with coding questions only, plus a second backend on port 4001 with the other formats for the question bank test:

~~~bash
cd server
BATTLE_KINDS=code npm run dev                                   # terminal 1
PORT=4001 BATTLE_KINDS=fix,blank,output,choice npm run dev      # terminal 2
cd .. && bash scripts/run-tests.sh                              # terminal 3: all of them, about 7 minutes
bash scripts/run-tests.sh try-phase4                            # only some
~~~

| Script | Covers |
|---|---|
| `try-sandbox`, `try-queue` | Sandbox verdicts and security, parallel jobs through BullMQ |
| `try-modes`, `try-battle-checks`, `try-marathon` | Matchmaking, run/submit/verdicts, locks, Marathon rules and time bank |
| `try-auth-flows` | Sign-up, email confirmation, login, password reset |
| `try-phase1` | Roles, bans, rate limits |
| `try-phase2` | Profiles, settings, email change, account deletion |
| `try-phase3` | Admin dashboard, users, problems editor, live battles |
| `try-phase4` | Rejoin after refresh, private rooms |
| `try-v21-phase1` | The 42 problems and their hints; every new problem checked with a reference solution |
| `try-v21-phase2` | Levels in matchmaking and private rooms |
| `try-v21-phase3` | Hints, emoji reactions, Marathon combos |
| `try-v21-phase4` | XP, player levels, tiers, win streaks, achievements |
| `try-v21-phase5` | Practice and the Daily Challenge |
| `try-v22-question-bank` | The question bank: 1,000+ coding problems per level, no answers leak, sample questions checked in the sandbox, every format in Practice and in battles |

**GitHub Actions** runs type checks, lint and the production build for the client, and builds and starts the compiled backend (exactly as in production), then runs the full end-to-end suite against fresh Postgres, Redis, Mailpit and Docker sandbox containers on every push.

---

## API

### REST

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account and send a confirmation email |
| POST | `/api/auth/verify-email` | Confirm an email |
| POST | `/api/auth/resend-verification` | Send the confirmation email again |
| POST | `/api/auth/login` | Log in with username or email |
| POST | `/api/auth/forgot-password` | Send a reset link (same answer whether or not the email exists) |
| POST | `/api/auth/reset-password` | Set a new password with a single-use, 1-hour token |
| GET | `/api/auth/me` | The current user |
| GET | `/api/profile/me` | Your profile and stats |
| GET | `/api/users/:username` | A public profile |
| POST | `/api/account/password` · `/email` · `/username` · `/delete` | Account settings |
| POST | `/api/account/confirm-email` | Confirm a new email address |
| GET | `/api/leaderboard` | Top 20 confirmed players with games |
| GET | `/api/matches/me` | Your last 20 matches |
| GET | `/api/daily` | Today's Daily Challenge leaderboard |
| GET | `/api/admin/*` | Admin panel (dashboard, users, problems, matches, live battles) |
| GET | `/health` | Server and Redis status |

### Socket.IO events

| Direction | Event | Meaning |
|---|---|---|
| client → server | `queue:join` `{ name, mode, level }` / `queue:leave` | Matchmaking |
| client → server | `room:create` `{ mode, level }` / `room:join` `{ code }` / `room:cancel` | Private rooms |
| client → server | `battle:run` / `battle:submit` `{ roomId, language, code, answer }` / `battle:forfeit` | Battle actions (`answer` is the line, the output or the option number) |
| client → server | `battle:hint` / `battle:react` `{ emoji }` | Hints and reactions |
| client → server | `solo:start` `{ kind, level, questionKind }` / `solo:hint` / `solo:run` / `solo:submit` | Practice and the Daily Challenge |
| server → client | `welcome` | Your stable player id |
| server → client | `room:created` / `room:error` | Private room code or problem |
| server → client | `match:found`, `battle:start`, `battle:resume` | Battle starts, or you rejoin one |
| server → client | `battle:progress`, `battle:opponent_submitted`, `battle:opponent_ran` | Live feed |
| server → client | `battle:opponent_disconnected` / `battle:opponent_reconnected` | Rival connection status |
| server → client | `battle:round_solved`, `battle:round_failed`, `battle:round_end`, `battle:round_start` | Round flow and points |
| server → client | `battle:hint`, `battle:opponent_hint`, `battle:reaction` | Hints and reactions |
| server → client | `battle:end` | Final result, scores, rating changes, XP, streaks and new achievements |
| server → client | `solo:problem`, `solo:hint`, `solo:run_result`, `solo:result`, `solo:error` | Practice and the Daily Challenge |

---

## Project structure

~~~
code-battle/
├── .github/workflows/ci.yml   GitHub Actions
├── scripts/run-tests.sh       end-to-end test runner
├── client/                    Next.js frontend
│   └── src/
│       ├── app/               pages: /, /play, /practice, /daily, /leaderboard, /history, /profile, /u/[username],
│       │                      /settings, /admin, /verify-email, /reset-password, /confirm-email
│       ├── components/        lobby, battle, results, private rooms, profile, admin panel, UI kit
│       └── lib/               socket, auth, account, admin, sounds, types, preferences
├── server/                    Node.js backend
│   ├── drizzle/               database migrations
│   ├── data/questions/        the question bank: code, fix, blank, output and choice questions (JSON)
│   └── src/
│       ├── admin/             admin API
│       ├── account/           account settings and email change
│       ├── auth/              register, login, email confirmation, password reset, JWT, guards
│       ├── battle/            rounds, points, levels, hints, reactions, rejoin, problems, question formats
│       ├── progress/          XP, player levels, tiers, achievements
│       ├── db/                schema and queries
│       ├── lib/               Redis, rate limits, player ids, mailer
│       ├── queue/             BullMQ queue and worker
│       ├── sandbox/           Docker runner and judge
│       ├── rating/            ELO
│       ├── stats/             leaderboard, history, profiles
│       ├── matchmaking.ts     Redis matchmaking per mode
│       ├── friends.ts         private rooms with invite codes
│       ├── solo.ts            Practice and the Daily Challenge
│       └── scripts/           seed, admin command and test scripts
├── sandbox/cpp/               Dockerfile for the C++ image
└── docker-compose.yml         Postgres, Redis, Mailpit
~~~

---

## Author

**Sachintha Viduranga** · [GitHub @PADSViduranga](https://github.com/PADSViduranga)
