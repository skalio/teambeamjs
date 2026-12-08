# How to release

Customers install `teambeamjs` straight from this repository
(`npm install -g skalio/teambeamjs`), so every merge into `master` ships. A
GitHub Action builds `dist/` on every push to `master` and commits it there.
Branches never contain `dist/` changes.

## Branches

- `master`: the released state, including the built `dist/`.
- `dev`: integration branch for a larger release. Pull requests for it are
  stacked on each other and merged into `dev` one by one. Small fixes can go
  straight into `master`.

## Preparing a release

1. Update `README.md`: the documentation and the release history at the bottom
   (version, date, a short summary, breaking changes).
1. Set the version in `package.json` and `package-lock.json`:
   `npm version x.y.z --no-git-tag-version`. The CLI reads `--version` from
   there at build time.
1. Commit both as "Lift version to x.y.z".

## Releasing

1. Merge `dev` into `master` with a merge commit (not squashed), so the
   commits stay as they were reviewed.
1. Wait for the "Auto-build and commit dist" action to commit `dist/` on
   `master`.
1. Tag that commit and push the tag:
   `git tag -a vx.y.z -m "version x.y.z"` and `git push origin vx.y.z`.
1. Create a GitHub release for the tag, with the release history entry as its
   notes: `gh release create vx.y.z --notes-file <file>`.
