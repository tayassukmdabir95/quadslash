# QuadClash

A responsive 7×7 tic-tac-toe arena for two players. Built with Next.js App Router, React, JavaScript, CSS, Lucide icons and MongoDB Atlas. No TypeScript, authentication provider or separate backend server required.

## 1. Run on your computer

Install Node.js 20.9 or newer (a supported LTS version such as Node 22 is recommended). Extract the ZIP, open the `quadclash` folder in VS Code, and open its terminal.

```bash
npm install
npm run dev
```

Visit http://localhost:3000. Choose **Same device**, enter both nicknames, select rounds, and start playing. This mode requires no MongoDB configuration. To check game rules with Node's built-in test runner: `npm test`.

## 2. Enable online rooms

1. Create or use a MongoDB Atlas cluster. Create a database user with `readWrite` permissions on the `quadclash` database. Use a strong password.
2. Under Network Access, allow your current IP address for local development.
3. In Atlas, select Connect → Drivers → Node.js. Copy the connection string and replace the password placeholder with the real database user's password (URL-encode special characters).
4. Create `.env.local` in the project root (next to `package.json`). You can copy `.env.example` and rename it.

```env
MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=quadclash
```

5. Stop and restart the Next.js server (`Ctrl+C`, then `npm run dev`). The `rooms` collection and expiry index are created automatically when you use online mode.
6. Open the site in one browser, select Online room → Create room and enter a nickname. Open the site in an incognito window or a second browser and select Join room with the six-character code. Do not use two ordinary tabs in the same browser profile: they share a stored seat.

For phone testing before deployment, run `npm run dev -- --hostname 0.0.0.0`, then use your PC's LAN IPv4 address with port 3000 from a phone on the same Wi-Fi (allow the development server through the firewall on your private network if necessary). Do not expose the development server publicly. Clipboard copying may require HTTPS; you can type the room code manually. After Vercel deployment, both phones/computers can use the public HTTPS link, including on separate networks.

## 3. GitHub and Vercel

Create an empty GitHub repository (without a README or initial commit), then run the following from the project folder:

```bash
git init
git add .
git commit -m "Initial QuadClash game"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/quadclash.git
git push -u origin main
```

Never commit `.env.local`. The `.gitignore` excludes it.

In Vercel, choose Add New → Project, import your GitHub repository, and keep the Next.js framework preset. Under Environment Variables, add `MONGODB_URI` and `MONGODB_DB` for the environments you want to use. Set a supported Node.js version in project settings, then deploy. If you add environment variables after deployment, redeploy.

MongoDB Atlas must allow connections from Vercel's outgoing IP addresses. Vercel deployments without fixed egress IPs may require Atlas's `0.0.0.0/0` network rule; this permits connection attempts from anywhere, so use a strong, unique, least-privilege database credential and restrict access if fixed IPs/private networking are available. Never expose the MongoDB URI in a `NEXT_PUBLIC_` variable. The official Atlas integration is another option: https://www.mongodb.com/docs/atlas/reference/partner-integrations/vercel/.

## Rules and design choices

- 49 squares, place X or O anywhere empty. Four or more consecutive marks horizontally, vertically or on either diagonal wins the round.
- A full board without a winning line is a draw. Play all selected rounds (1–20, default 10); most round wins takes the match. Equal wins means a tied match.
- X starts odd rounds and O starts even rounds. The room creator is X and controls round count, next round and rematch.
- Online clients fetch authoritative state approximately every 2 seconds while visible and every 8 seconds in a background tab (browser throttling and network latency may make it slower). Moves, scores, chat and turn rules are validated on the server. Version checks protect against concurrent updates and stale moves. This is polling, not WebSockets.
- Your room code and randomly generated seat token are stored in the browser. Refreshing or closing and reopening the same browser restores your seat while the room is available. Clearing browser storage, intentionally leaving the lobby, or using a different device loses that seat; there is no account recovery. One room per browser profile.
- Online rooms expire 24 hours after their last successful write (creation, join, move, chat or round action). Reading or refreshing does not extend expiry. MongoDB's TTL cleanup may happen slightly later. The app refuses access to expired rooms. Chat is limited to 60 recent messages and is deleted from the database with the room. Local mode saves its state and chat in the browser until you leave it or clear storage. Chat is not end-to-end encrypted; do not share sensitive information.
- This is a small private-room game, not a hardened public matchmaking service. It has no accounts, moderation or general API rate limiting; chat has a per-player cooldown. Add request rate limits and monitoring before advertising it to a large public audience. Polling can consume Vercel usage quota.

## Source files

- `app/page.js`: lobby, game board, scoreboard, chat, results, browser persistence.
- `app/globals.css`: responsive styles and animations.
- `app/api/room/route.js`: create/join room, read state, submit moves, chat and manage rounds.
- `lib/game.js`: pure game rules and validation shared by both modes.
- `lib/db.js`: cached MongoDB connection and TTL index.
- `tests/game.test.js`: game engine tests.

## Verification

The 11 game-logic tests passed during preparation. Dependency installation was blocked by the preparation environment's npm registry DNS failure, so the actual Next.js build, browser rendering, and two-device MongoDB integration could not be verified there. Run `npm install`, `npm test`, `npm run build` and the two-browser room test locally before deploying.
