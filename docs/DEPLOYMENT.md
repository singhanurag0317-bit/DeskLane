# DeskLane zero-cost staging/production runbook

Use a Firebase project on the Spark plan. Hosting is static HTTPS and the app uses Auth and Realtime Database, not Cloud Storage. No paid feature is required to deploy this testable demo; free quotas are finite, and real cross-network media may require TURN. Never add billing or expose a hard-coded relay password.

## 1. Confirm the target before changing anything
- Authenticate the Firebase CLI locally using `firebase login` (or `firebase login --no-localhost` on a remote machine). Do not paste account passwords, service-account private keys, or CLI tokens into chat or GitHub.
- `firebase projects:list` and `firebase apps:list WEB --project <PROJECT_ID>` must confirm the correct project and Web app; get its client SDK config from the Firebase console.
- Verify the Spark plan, Auth email/password & Google providers, and the existing database instance and current rules. Do not use public test-mode rules. Check shallow keys only; if old records exist, preserve them and use a clean staging project or separately approved migration. The slots/history rules are deliberately incompatible with obsolete records that have no authoritative membership index; never delete real user data just to deploy.
- Production-origin sign-in requires the actual Hosting domain in Firebase Auth authorized domains. Do not assume Google or email verification worked until tested on the deployed origin.

## 2. Build release
Copy `.env.example` to `.env.local` and populate with the target project's Web SDK client values. Remove any demo flags.
```bash
npm ci
npm run build:release
```
The release guard rejects demo or incomplete Firebase config and emulator/local TURN flags. Verify the reported project matches the target. The CI/local test build uses `npm run build` with synthetic demo config separately.

## 3. Staging-first publish
After inspecting legacy data and confirming a safe target, deploy the tested RTDB rules. Firebase CLI deployment replaces current rules. Save the current rules in a private backup before replacing. Then deploy the HTTPS static site:
```bash
firebase deploy --only database --project <PROJECT_ID>
firebase hosting:channel:deploy qa --expires 7d --project <PROJECT_ID>
```
Preview channels share the target Firebase backend — they are not a database sandbox. Use a separate empty staging project when legacy/production data is present. Do not deploy Storage rules or initialize a bucket just for DeskLane. Notebook content is bounded RTDB JPEGs, no Cloud Storage dependency.

After real-device tests on the preview URL, the final Hosting publish is:
```bash
firebase deploy --only hosting --project <PROJECT_ID>
```
Confirm the returned HTTPS URL, direct route refresh (SPA rewrite), and deployed build. No user data is deleted by these deploy commands. If approval is required, stop before publishing. Never force-push.

## 4. Acceptance on actual physical devices (not emulator claims)
Use two distinct verified accounts and an actual phone; use Wi-Fi and mobile data to test different networks.
- Create a room, copy invite, join, start explicit lobby preview, verify two-way audio/video, mute and camera toggle. Test a brief offline/reconnect and host removal.
- Test real email delivery, verification refresh, Google sign-in and authorized domain.
- Scan the actual QR with a physical phone. Sign in if needed; allow camera, capture/retake/share, annotate on a desktop, select/save, exit and reopen selected material from the original guest. Try used/expired QR and an outsider account.
- Verify direct navigation/reload and logical seven-day access expiry via emulator regression. For actual accounts, don't wait seven days as a substitute for server-time-rule tests.
- Record the exact build commit, devices/networks and results (including failure). No actual private notebook pages or personal credentials in reports.
- If STUN cannot connect a network pair, record it as unresolved. A production TURN relay may be required; the local test relay and test credentials are not valid production infrastructure. Keep budget constraints and never expose secrets.

## Official documentation
- [Firebase CLI](https://firebase.google.com/docs/cli)
- [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart)
- [Preview channels](https://firebase.google.com/docs/hosting/test-preview-deploy)
- [Security Rules deployment](https://firebase.google.com/docs/rules/manage-deploy)
- [WebRTC TURN](https://webrtc.org/getting-started/turn-server)
