# teambeamjs

CLI for TeamBeam, written in TypeScript (`src/`), tests with vitest (`test/`).

- Before committing, run `npm run format`, then `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check`, like CI does.
- Never commit `dist/`. A workflow builds and commits it on `master` only. Run `git checkout -- dist/` after a local build.
