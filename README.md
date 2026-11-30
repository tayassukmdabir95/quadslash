#  QuadClash — Four in a Row

**Four in a row. One champion. Endless rivalries.**

QuadClash is a modern, responsive 7×7 multiplayer tic-tac-toe game where players compete across multiple rounds, challenge friends from different devices, exchange messages, and battle for the championship.

##  Live Demo

**[Play QuadClash Now](https://quadslash.vercel.app/)**

[![Live Demo](https://img.shields.io/badge/PLAY-QUADCLASH-89E051?style=for-the-badge)](https://quadslash.vercel.app/)

##  Features

- **7×7 Game Board** — Choose Connect 4 or Connect 5 before starting the match. Connect the selected number of consecutive symbols to win.
- **Online Multiplayer** — Create private rooms and challenge friends from different devices.
- **Local Multiplayer** — Play with a friend on the same device.
- **Customizable Rounds** — Choose between 1 and 20 rounds, with 10 rounds by default.
- **Live Scoreboard** — Track current-match wins, draws and match progress, plus each player's cumulative round wins and losses across rematches in the same room or local session. Draws are tracked separately.
- **Private Room Codes** — Easily invite friends.
- **In-Game Chat** — Chat and exchange friendly trash talk.
- **Persistent Game State** — Resume an available game after refreshing.
- **Victory Celebrations** — Animated winner announcements and confetti.
- **Funny Defeat Messages** — Randomized messages for the losing player.
- **Rematch System** — Challenge your opponent again.
- **Responsive Design** — Supports desktop, tablet and mobile devices.

##  Technologies Used

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

##  How to Play

1. Visit the live game.
2. Select Online Room or Same Device.
3. Enter your nickname.
4. Create a room or join using a room code. The host selects Connect 4 or Connect 5 (default: 4); the rule stays the same for all rounds and rematches.
5. Place X or O on an empty square.
6. Connect at least the selected number of consecutive symbols horizontally, vertically or diagonally.
7. Complete all selected rounds to determine the champion.

The player with the most round victories wins the match. Equal scores result in a draw.

##  Installation and Setup

Clone the repository:

```bash
git clone https://github.com/tayassukmdabir95/quadslash.git
cd quadslash
```

Install dependencies:

```bash
npm install
```

Create a `.env.local` file in the root directory for online multiplayer:

```env
MONGODB_URI=your_mongodb_connection_string
MONGODB_DB=quadclash
```

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

Local multiplayer does not require MongoDB configuration.

##  Project Structure

```text
quadslash/
├── app/
│   ├── api/
│   │   └── room/
│   │       └── route.js
│   ├── page.js
│   ├── layout.js
│   └── globals.css
├── lib/
│   ├── game.js
│   └── db.js
├── tests/
│   └── game.test.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

##  Multiplayer Architecture

QuadClash uses Next.js API routes and MongoDB Atlas to manage multiplayer sessions, validate moves, store scores and synchronize game states between devices through periodic polling.

Browser local storage preserves player sessions. Online rooms, including completed matches awaiting a rematch, expire after two hours without a successful gameplay or chat update (room creation, joining and rematches also renew expiration). Heartbeat polling does not normally renew expiration; an observed five-minute reconnection window is protected until it can be resolved. The connected player can keep waiting or leave at any time; a successful reconnection resumes the same game. Rooms marked abandoned by an explicit departure or disconnection timeout expire after two minutes, and temporary chat and scores expire with their rooms. MongoDB TTL cleanup runs asynchronously, so physical deletion may occur shortly after expiration.

##  Testing

```bash
npm test
npm run build
```

## Deployment

The application is deployed on Vercel, with MongoDB Atlas providing persistent multiplayer storage.

**Live URL:** https://quadslash.vercel.app/

##  Developer

**Tayassuk Md Abir**

Computer Science Student | Full-Stack Developer

- [GitHub Profile](https://github.com/tayassukmdabir95)

---

**Think strategically. Play competitively. Win proudly.**

