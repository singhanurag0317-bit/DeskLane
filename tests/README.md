# DeskLane Gate 1 regression tests
Use an isolated demo Firebase project only. No billing or production write.

## Setup
- Node 20+ and Java 21; install dependencies with npm ci.
- Install Firebase CLI 14, Python Playwright and Chromium. Run `python -m playwright install chromium`, or set CHROMIUM_PATH to an installed Chromium.
- Create a local .env.local (never commit real config):
```
VITE_FIREBASE_API_KEY=fake-api-key
VITE_FIREBASE_AUTH_DOMAIN=demo-desklane.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=http://127.0.0.1:9000?ns=demo-desklane-default-rtdb
VITE_FIREBASE_PROJECT_ID=demo-desklane
VITE_FIREBASE_STORAGE_BUCKET=demo-desklane.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456
VITE_FIREBASE_APP_ID=1:123456:web:demo
VITE_USE_EMULATORS=true
```

Run `firebase emulators:exec --project demo-desklane --only auth,database,storage "node tests/gate1-rules.mjs"`.
For browser tests, start fresh emulators and Vite, then run `python tests/gate1-browser.py`.
Both test scripts fail on real assertion failures and use synthetic test users. No admin seeded membership is required. The browser script tests the normal UI, not media exchange. A permission-denied warning from an occupied seat is expected when the client tries the next seat.

## Design
Room + invite creation is a single atomic multi-path update. A room contains exactly six possible slot keys, slot 0 reserved for its host. Guest admission claims a free slot and creates its UID-keyed member record in one update. Each rule cross-validates the proposed slot and participant; a seventh slot and two owners for the same slot are impossible. An outsider does not need to read other users' membership. Leaving atomically deletes the slot and member, and transfers presenter back to host if necessary. Host closing a room updates status and end time. Existing members can reload without adding duplicate members. New members require a matching unexpired code and an active room. Old rooms without slots are incompatible with the new model: use new rooms in the demo, and do not deploy against existing real records without a migration plan.

The Gate 2 media signaling protocol, timer/round correctness, abrupt disconnect/presence, and Gate 3 phone pairing/history/storage authorization are still separate work; passing these tests is not a production deployment sign-off.

## Gate 2
Run `node tests/gate2-rules.mjs` in the demo emulators; run `python tests/gate2-browser.py` with Vite and fresh emulators. Browser checks require actual playing remote camera frames and both audio/video tracks unless explicitly opting into `GATE2_SIGNALING_ONLY=1` (diagnostic only, not a pass for media).
Some sandboxed Chromium environments have no ICE candidates. A local-only TURN relay can exercise real media transport: install node-turn into a temporary testing directory, run it bound to 127.0.0.1:3478 using relay IP 127.0.0.1 and long-term demo credentials test:test, and set VITE_LOCAL_TEST_TURN=true in .env.local alongside VITE_USE_EMULATORS=true. This is strictly for the demo test configuration; production still uses STUN and must be verified across actual networks. Do not expose the local test relay or use test credentials in production.
