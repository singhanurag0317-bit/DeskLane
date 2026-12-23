# DeskLane

**Different places. One desk.**

A real-time collaborative study platform for university students — built as a flagship portfolio project by Anurag Singh (B.Tech CSE, GLA University, Class of 2028).

## 🎯 What It Does

DeskLane lets small study groups (up to 6) meet in private virtual rooms to:
- **Talk** — Audio/video calls with lobby device check
- **Draw together** — Fixed-canvas whiteboard, presenter-only drawing
- **Share handwritten notes** — Pair your phone via QR code, capture pages, share to board
- **Chat** — Group text chat during sessions
- **Timebox study** — Shared Pomodoro timer
- **Solve problems** — Timed question rounds with answer reveal
- **Save work** — Session snapshots with 7-day history

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + TypeScript + Vite |
| Styling | Tailwind CSS v4 |
| Auth | Firebase Auth (Email/Password + Google) |
| Database | Firebase Realtime Database |
| Storage | Firebase Storage |
| Real-time calls | WebRTC (mesh, ≤6 peers) + Firebase RTDB signaling |
| QR codes | qrcode.react |
| Deployment | Firebase Hosting / Vercel |

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Firebase project (free Spark plan)

### 1. Clone & Install
```bash
git clone https://github.com/singhanurag0317-bit/DeskLane.git
cd DeskLane
npm install
```

### 2. Configure Firebase
Create `.env.local` in the project root:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://your_project-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

Get these from **Firebase Console → Project Settings → General → Your apps → Web app config**.

### 3. Set Up Firebase Services
1. **Authentication**: Enable Email/Password and Google sign-in
2. **Realtime Database**: Create in test mode
3. **Storage**: Create bucket
4. **Deploy rules**:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase init
   firebase deploy --only database,storage
   ```

### 4. Run Locally
```bash
npm run dev
```
Open `http://localhost:5173`

### 5. Build for Production
```bash
npm run build
```

## 📁 Project Structure

```
src/
├── App.tsx              # Routing
├── main.tsx             # Entry point (AuthProvider + RoomProvider)
├── components/
│   ├── Chat.tsx         # Group text chat
│   ├── PairingQR.tsx    # Phone pairing QR code modal
│   ├── ProtectedRoute.tsx # Auth route guard
│   ├── SharedTimer.tsx  # Shared Pomodoro timer
│   ├── SolveTogether.tsx# Timed question rounds
│   └── Whiteboard.tsx   # Fixed-canvas presenter whiteboard
├── context/
│   ├── AuthContext.tsx  # Firebase Auth state
│   └── RoomContext.tsx  # Room state (host, presenter, participants)
├── lib/
│   └── firebase.ts      # Firebase SDK initialization
├── pages/
│   ├── Auth.tsx         # Login / Sign up
│   ├── CreateRoom.tsx   # Create study room
│   ├── Dashboard.tsx    # User dashboard
│   ├── JoinRoom.tsx     # Join by invite code
│   ├── Room.tsx         # Live study room (call + whiteboard + sidebar)
│   └── SessionHistory.tsx # 7-day session history
├── services/
│   ├── chatService.ts   # Chat messages via RTDB
│   ├── pairingService.ts# Phone pairing codes + shared pages
│   ├── roomService.ts   # Room CRUD + participant management
│   ├── sessionService.ts# Session snapshots + history
│   └── webrtcService.ts # WebRTC mesh signaling
└── types/
    └── index.ts         # TypeScript interfaces
```

## 🔒 Security Rules

### Realtime Database (`database.rules.json`)
- Only authenticated users can read/write rooms
- Only presenter can write to `boardState` (drawing)
- Host controls room status (active/closed/locked)
- Max 6 participants enforced server-side

### Storage (`storage.rules`)
- Authenticated users can read/write
- 5MB file size limit per upload

## 🎯 MVP Scope (Version 1)

**Included:**
- Auth (email/password + Google, email verification)
- Private rooms (max 6, invite code only)
- Audio/video calls (WebRTC mesh)
- Fixed-canvas whiteboard (presenter-only)
- Notebook camera (QR pairing, photo capture)
- Group chat, shared timer, Solve Together
- Session snapshots (7-day history)

**Deferred to V2:**
- Screen sharing
- Infinite canvas
- Draggable panels
- Friend system
- Email/push notifications
- AI assistant
- Advanced academic tools

## 📱 How It Works

1. **Register** — Email/password or Google, verify email
2. **Create Room** — Set name, subject, duration; get invite code
3. **Join** — Friend enters invite code, checks devices in lobby
4. **Study** — Draw on whiteboard, chat, time study sessions
5. **Share Notes** — Pair phone, capture handwritten page, share to board
6. **Save** — Select materials to keep, access for 7 days
7. **Recreate** — Start a fresh room with new invite code

## 💰 Cost

**₹0 / $0** — All services use free tiers:
- Firebase Spark plan: Auth, Realtime Database, Storage, Hosting
- WebRTC: Peer-to-peer, no server costs
- GitHub: Free public repository

**Limits:** Free tiers have usage caps. See Firebase pricing page for details.

## 🤝 Contributing

This is a student portfolio project. Issues and PRs welcome!

## 📄 License

MIT

---

**Built by Anurag Singh** — GLA University, Mathura | Class of 2028  
Portfolio project for software engineering placements
