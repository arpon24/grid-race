# Grid race

A real-time, two-player race to fill a 10 × 10 paper grid. Both players draw from the same shuffled deck, mark squares with a red marker cross, and the first player to mark all 100 squares wins.

Built with SolidJS, TypeScript, Vite, Vercel Serverless Functions, Upstash Redis, and Pusher Channels.

## What is included

- Lobby with create and join flows, including invite links such as `/?room=ABCD`.
- A waiting room with a copyable invite link.
- Two paper sheets: yellow for player 1 and pink for player 2.
- A CSS-drawn playing card, with Ace through 10 in four suits.
- Authoritative server-side game rules, atomic state updates, and versioned state.
- Optimistic square marks that reconcile with the server.
- Pusher live updates, automatic polling fallback, and resync on reconnect or tab focus.
- Keyboard-accessible grids with arrow-key navigation and visible focus.
- A 30-second unload grace period so a refresh restores a seat, while an explicit **Leave room** frees it immediately.
- Unit tests for the pure game rules.

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | SolidJS, TypeScript, Vite, `vite-plugin-solid` |
| API | Vercel Serverless Functions in `/api` on the Node.js runtime |
| Game state | One JSON room value in Upstash Redis with a 2-hour TTL |
| Live updates | Pusher Channels, public channel `room-<CODE>`, event `state` |
| Tests | Vitest |

## Project structure

```text
api/
  _lib/
    http.ts          JSON responses, validation errors, method handling
    pusher.ts        server-side Pusher publisher
    rate-limit.ts    Upstash rate limiters
    redis.ts         Upstash Redis client
    rooms.ts         optimistic-locking room mutations and presence
    validation.ts    input validation and HTML stripping
  create.ts
  join.ts
  leave.ts
  mark.ts
  rematch.ts
  state.ts
public/
  favicon.svg
shared/
  game.ts            pure deck, mark, win, rematch and public-state logic
src/
  components/
    ConnectionBadge.tsx
    Game.tsx
    Grid.tsx
    Lobby.tsx
    OpponentPanel.tsx
    PlayingCard.tsx
    WaitingRoom.tsx
  lib/
    api.ts
    identity.ts
    pusher.ts
  stores/
    game.ts
  App.tsx
  index.tsx
  styles.css
  vite-env.d.ts
tests/
  game.test.ts
.env.example
.gitignore
index.html
package.json
package-lock.json
tsconfig.json
vercel.json
vite.config.ts
vitest.config.ts
README.md
```

## Local development

### 1. Prerequisites

- Node.js 20 or newer.
- A free Upstash Redis database.
- A free Pusher Channels app.

### 2. Install dependencies

```bash
npm install
```

The repository includes the Vercel CLI as a development dependency, so local full-stack development uses `vercel dev`. This is necessary because a plain Vite server does not run the `/api` functions.

### 3. Create the environment file

Copy `.env.example` to `.env.local` and fill in the values.

PowerShell:

```powershell
Copy-Item .env.example .env.local
```

macOS/Linux:

```bash
cp .env.example .env.local
```

Never commit `.env.local`. It is already in `.gitignore`.

### 4. Create the Upstash Redis database

1. Open [console.upstash.com](https://console.upstash.com/) and sign in.
2. Choose **Redis**, then **Create database**.
3. Give it a name, choose a region close to your Vercel deployment, and use the free plan.
4. Open the database and go to the **REST API** section.
5. Copy the REST URL into `UPSTASH_REDIS_REST_URL`.
6. Copy the REST token into `UPSTASH_REDIS_REST_TOKEN`.

The application stores each room as a single JSON value and sets a 2-hour expiry. No table or schema setup is needed.

If you provision Redis through the Vercel Upstash integration instead, it sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. The server accepts either naming scheme, so no extra variables are required.

### 5. Create the Pusher Channels app

1. Open [dashboard.pusher.com](https://dashboard.pusher.com/) and sign in.
2. Choose **Channels**, then **Create app**.
3. Pick a cluster close to your players. The cluster name is usually something like `eu`, `us2`, or `ap1`.
4. Open the app's **App Keys** page.
5. Copy the values into:
   - `PUSHER_APP_ID`
   - `PUSHER_KEY`
   - `PUSHER_SECRET`
   - `PUSHER_CLUSTER`
6. Copy the same public key into `VITE_PUSHER_KEY`.
7. Copy the same cluster into `VITE_PUSHER_CLUSTER`.

Only `VITE_*` values are included in the browser bundle. The Pusher secret and the Upstash token stay server-side.

### 6. Run the app

```bash
npm run dev
```

That script runs `vercel dev` using the local Vercel CLI. If you prefer, run the CLI directly:

```bash
npx vercel dev
```

If prompted, log in and link the project. Vercel CLI starts the site and the `/api` routes together. Open the URL it prints, normally `http://localhost:3000`.

To test a full game locally, open the room invite link in a second browser profile or on another device on the same machine.

If the Pusher variables are missing, the UI falls back to polling every few seconds. The server still needs Upstash Redis for the API to work.

### 7. Run checks

```bash
npm test
npm run typecheck
npm run build
```

`npm run build` type-checks the client and server code, then creates `dist/`.

## Deploy to Vercel

1. Create a GitHub repository and push this project to it.
2. In [Vercel](https://vercel.com/new), import the repository.
3. Vercel detects Vite. Keep the default build command (`npm run build`) and output directory (`dist`).
4. Add every variable from `.env.example` in **Settings → Environment Variables** for Production, Preview, and Development:
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
   - `PUSHER_APP_ID`
   - `PUSHER_KEY`
   - `PUSHER_SECRET`
   - `PUSHER_CLUSTER`
   - `VITE_PUSHER_KEY`
   - `VITE_PUSHER_CLUSTER`
5. Deploy. If you add or change an environment variable later, redeploy so the client build receives the new `VITE_*` values.

If you add the Upstash integration from the Vercel Marketplace, it sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically. The server accepts those names as well, so you can skip the two `UPSTASH_*` variables in that case.

No code changes are needed beyond adding the environment variables. `vercel.json` keeps direct page loads working while leaving `/api/*` routes untouched.

## Environment variables

| Name | Visibility | Purpose |
| --- | --- | --- |
| `UPSTASH_REDIS_REST_URL` | Server only | Upstash Redis REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Server only | Upstash Redis REST token |
| `KV_REST_API_URL` | Server only | Alternative endpoint name set by the Vercel Upstash integration |
| `KV_REST_API_TOKEN` | Server only | Alternative token name set by the Vercel Upstash integration |
| `PUSHER_APP_ID` | Server only | Pusher application ID |
| `PUSHER_KEY` | Server only | Pusher key used by the publisher |
| `PUSHER_SECRET` | Server only | Pusher secret used by the publisher |
| `PUSHER_CLUSTER` | Server only | Pusher cluster for the publisher |
| `VITE_PUSHER_KEY` | Public | Pusher key used by `pusher-js` |
| `VITE_PUSHER_CLUSTER` | Public | Pusher cluster used by `pusher-js` |

Never expose `PUSHER_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, or the other non-`VITE_` values to the browser.

## How to play

1. Enter a name and create a room, or join a friend's room with its four-letter code.
2. Share the invite link with one other player. The game starts automatically when the second player joins.
3. Your card shows a number from Ace (1) to 10. Mark exactly that many unmarked squares on your sheet.
4. When the card's quota is used, the next card appears automatically.
5. The first player to mark all 100 squares wins.
6. Either player can choose **Play again** after the result. The new race starts only when both players have chosen it.

If a player closes the tab, their seat is held for 30 seconds so an accidental refresh can restore it. After that grace period the opponent sees a waiting room. Choosing **Leave room** frees the seat immediately.

## API

All endpoints return JSON. Errors have the shape `{ "error": "..." }`.

| Method | Route | Body / query | Result |
| --- | --- | --- | --- |
| `POST` | `/api/create` | `{ name }` | `{ code, playerId, slot }` |
| `POST` | `/api/join` | `{ code, name }` | `{ playerId, slot }` |
| `GET` | `/api/state` | `?code=&playerId=` | `PublicState` |
| `POST` | `/api/mark` | `{ code, playerId, index }` | `PublicState` |
| `POST` | `/api/rematch` | `{ code, playerId }` | `PublicState` |
| `POST` | `/api/leave` | `{ code, playerId, grace? }` | `{ ok: true }` |

`PublicState` contains only public data:

```ts
type PublicState = {
  code: string;
  version: number;
  status: 'waiting' | 'playing' | 'over';
  winnerSlot: 0 | 1 | null;
  players: Array<{
    slot: 0 | 1;
    name: string;
    marks: number[];
    card: { rank: number; suit: 'S' | 'H' | 'D' | 'C' } | null;
    left: number;
    wantsRematch: boolean;
  }>;
};
```

The deck order, player IDs, and presence timestamps are never included in the public state. The extra `slot` returned by create and join is kept in local storage so the browser knows which public player is its own.

## Security and correctness notes

- **The server decides everything.** Clients only request create, join, mark, rematch, and leave. The server checks room membership, game status, square bounds, duplicate squares, the current card quota, and the 100-square finish.
- **Atomic updates.** Each room has a `version`. Every change uses a Redis Lua compare-and-set. On a version conflict the server reloads and retries. If two players submit the winning mark at the same time, exactly one update commits and the other sees an ended game.
- **Versioned broadcasts.** Public states are published after commits. Clients ignore any state whose version is lower than the one they already have.
- **Identity without accounts.** A random UUID is stored per room in `localStorage`. It is an unguessable bearer token; all requests are checked against the room's seated players.
- **Input handling.** Names are trimmed, length-limited, stripped of HTML tags and control characters, and rendered as text by SolidJS. Codes and UUIDs are validated, and square indexes must be integers from 0 to 99.
- **Rate limits.** Upstash Ratelimit limits create and join attempts by IP, and game actions by player ID.
- **TTL.** Room JSON values expire after two hours. Every atomic write refreshes the TTL.
- **Unload grace.** `navigator.sendBeacon` sends a grace-mode leave on `pagehide`. A refresh clears the grace flag on its first state request; a real close is cleaned up by the opponent's next state request after 30 seconds.

## Tests

`tests/game.test.ts` covers:

- The deck contains 40 unique Ace-to-10 cards across four suits.
- Shuffling returns a copy, and both players start from the same deck order.
- Marking an already marked square is rejected.
- Using a card's full quota advances to the next card, and a zero quota cannot be used.
- The 100th mark ends the game with the correct winner.
- A rematch requires both players and starts a fresh shuffled race.
- The public state omits the deck and private player data.
- The unload grace period frees a seat after it expires.

Run them with:

```bash
npm test
```
