# teambeamjs

CLI for TeamBeam, written in TypeScript (`src/`), tests with vitest (`test/`).

- Before committing, run `npm test`, `npm run typecheck` and `npm run lint`, like CI does.
- Format only the files you change with `npx prettier --write <files>`. Not all files follow Prettier yet, and reformatting them would bloat the diff.
- Never commit `dist/`. A workflow builds and commits it on `master` only. Run `git checkout -- dist/` after a local build.
- Command output follows the rules at the top of `src/utils/ui.ts`. Keep them when adding or changing a command.
- The README shows sample output of the commands. Update it when the output changes.
