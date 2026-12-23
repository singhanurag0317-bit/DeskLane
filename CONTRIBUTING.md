# Contributing to DeskLane

Thanks for considering a contribution! DeskLane is a student portfolio project built to demonstrate full-stack engineering skills.

## How to Contribute

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Make your changes
4. Test locally: `npm run dev`
5. Commit: `git commit -m "feat: description of change"`
6. Push: `git push origin feature/your-feature-name`
7. Open a Pull Request

## Development Setup

```bash
git clone https://github.com/singhanurag0317-bit/DeskLane.git
cd DeskLane
npm install
cp .env.example .env.local
# Fill in your Firebase config in .env.local
npm run dev
```

## Code Style

- TypeScript for all new files
- Tailwind CSS for styling
- Functional components with hooks
- Firebase for backend (Auth, RTDB, Storage)
- WebRTC for real-time calls

## Areas for Contribution

- Bug fixes
- UI/UX improvements
- Accessibility (a11y)
- Test coverage
- Documentation

## License

MIT
