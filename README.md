# DeskLane — Different places. One desk.

A real-time study workspace for university students, built by Anurag Singh (B.Tech CSE, GLA University, 2028). Small private study rooms bring together calls, a collaborative whiteboard, chat, shared Pomodoro, independent problem solving, and a phone-to-board notebook workflow.

## What makes DeskLane different

A student can pair a phone with a short-lived QR link, capture and preview a notebook page, share it into the room, annotate it on the board, and save the selected annotated page. Original room participants can reopen the saved material for seven days, even if they left before it was saved.

## Stack and architecture

React, TypeScript, Vite, Tailwind CSS; Firebase Authentication and Realtime Database (RTDB); WebRTC mesh; QRCode React. The application does **not** use Cloud Storage for notebooks: compressed, bounded JPEGs are stored privately in RTDB. Legacy bucket rules deny read/write. No paid service is required for the local demo.

```mermaid
flowchart LR
  A[Authenticated browser] --> B[Firebase Auth]
  C[Phone browser] --> B
  A --> D[RTDB rules]
  C --> D
  D --> E[Rooms: 6 atomic seats]
  D --> F[Private signal mailboxes]
  D --> G[Notebook page + single-use pairing]
  D --> H[Membership index + canonical snapshots]
  A <-->|Audio/video WebRTC| I[Other browser]
  I --> D
```

- An atomic multi-location write links each member to a single fixed seat (host + five guests), validates invites, and records immutable original membership.
- Each WebRTC connection has a session-scoped addressed signaling mailbox. Peers exchange queued messages, not overwriting one shared signal slot. Removal/closure tears down peer connections. Verified-email claims are required by backend rules.
- Heartbeats update server time every ten seconds while the room is open. An online host reclaims guests absent for at least 60 seconds through an atomic rule-checked stale lease. A brief interruption or refresh retains membership; refresh after eviction requires a valid invite.
- Shared timers and rounds use authoritative deadlines. Answers are private until the host reveals; a guest cannot submit twice or after the deadline.
- Notebook sharing consumes a high-entropy single-use token and creates a page atomically. A paired phone can upload only, not read private room content. Up to eight compressed JPEGs per room.
- The history index contains discovery metadata, not duplicate images. Each saver can create one immutable snapshot per room. Server rules authorize original participants and enforce seven-day access expiry. The saver can delete; live unselected content is removed on room closure.

## Local development

Prerequisites: Node 24, Java 21 (for Firebase CLI 14 emulator), Python 3.12 + Playwright/Chromium for browser QA. Use an isolated **demo-desklane** project for automated testing.

```bash
git clone https://github.com/singhanurag0317-bit/DeskLane.git
cd DeskLane
npm ci
```

Create `.env.local` using the demo configuration in [tests/README.md](tests/README.md). Start Firebase emulators and then `npm run dev`. For any real Firebase project, configure Firebase Auth and a locked RTDB, never use permissive test-mode rules, and never enable paid Storage for this workflow. Production deployment is not included in this local setup. Use the [zero-cost deployment runbook](docs/DEPLOYMENT.md) and guarded `npm run build:release` after verifying the target project.

```bash
npm run build
npm run lint
npm test
```

[Regression tests and local TURN setup](tests/README.md) cover real UI room creation, invite joining, authorization, media, whiteboard, timers, round reveal, phone capture, saved history, capacity and reconnect. GitHub Actions runs isolated emulator and browser suites; no deployment or real credentials are part of CI.

## Known limits and release checklist

- The local browser tests use synthetic verified-email accounts, fake cameras and a local TURN relay. A real HTTPS phone and real cross-network calling still require physical device checks, real Google sign-in/email delivery verification, and a privacy-preserving TURN strategy if direct STUN fails.
- A host who closes their tab without ending the room does not automatically close it for everyone; room invites and live data access expire after 24 hours. Guest seat cleanup runs while an authorized host is online. This avoids an expensive always-on backend but is not a guaranteed background scheduler.
- Bounded image size/pages reduce RTDB usage, but free-tier storage/bandwidth are finite. Unsaved live pages and ink are purged on room closure; expired snapshot access is denied server-side. Automatic physical purge of all expired saved copies is separate and not guaranteed without a scheduled authorized cleanup service.
- Existing older records without seats and private membership indexes need migration before production deployment; do not delete any existing data. No production deployment has been performed.
- The current UI intentionally remains basic until the stability phase is approved. No fake activity, fictional users, or unverified production claims.

## Demo script

Create a room in browser A, invite browser B, join the call, show collaborative drawing/chat/timer and private-answer reveal. Pair a phone, capture a notebook page, annotate and save a selected page. Sign into the original guest account and reopen that saved page. Demonstrate a non-member cannot access it and explain server-enforced expiry.
