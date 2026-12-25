---
name: freya-git
description: >-
  Runs Freya's git jobs. Use when the user says check changes, fetch origin,
  pull origin, Go, go and deploy, or go deploy. Go bumps the patch version
  and tags it. A deploy runs npm ci and the production build, then pushes main and that tag.
---

# Freya git

`git` is not on PATH. Use `C:\Program Files\Git\cmd\git.exe`. PowerShell does not accept `&&`. Run commands separately. Do not push, pull, or commit unless the trigger below says so. Do not force-push, rebase, or reset a dirty tree.

## Triggers

- **check changes** — `status -sb` and `diff`. Report only. Do not fetch, commit, or push.
- **fetch origin** — `git fetch origin`, then say how many commits local `main` is ahead or behind. Do not pull.
- **pull origin** — `git pull --ff-only origin main` only when the tree is clean. Stop if it would not fast-forward.
- **Go** — the sequence below, then the version step. Do not push. The Pages site stays unchanged.
- **Go and deploy** or **go deploy** — the same sequence, then the version step, then the Pages check, then push `main` and the new tag. That starts the Pages build. The HTML cache is about 10 minutes.

## Risk and cleanup check

On **Go** and on **go and deploy**, after the fetch and before the branch. Report both, even when clean.

1. Merge and deploy risks: conflicts or commits behind `origin/main`; unfinished work or files another session is still editing; secrets or pay figures in the changes; sheet schema changes that need a backup; new env vars or services not set up; a build that fails. If a risk is found, say so and ask before going on.
2. Irrelevant files: docs, `.md`, and anything else the main app does not use. List each with why, and ask whether it is safe to delete. Delete only what the user says yes to. Check for references first. Do not list files kept on purpose: `AGENTS.md`, `CHANGELOG.md`, the specs it names, and project skills.

## Go sequence

1. Digest: `status`, both diffs, `log -8 --oneline`, current branch. Say what changed and why. If the tree is clean, stop.
2. `git fetch origin`. Do not rebase or reset. Then run the risk and cleanup check above.
3. Always `git checkout -b <short-name>`, even when already on `main`.
4. Add a dated entry at the top of `CHANGELOG.md`: `## YYYY-MM-DD — Title` and short bullets. No secrets.
5. Stage the intended files plus `CHANGELOG.md`. Leave `.env`, credential files, and `code.gs` unstaged. `code.gs` holds an API key and is gitignored. Commit with one or two sentences on why.
6. Check out the branch from step 1 and `git merge --no-ff <name>`. Stop if it conflicts.
7. The working tree must be clean. Ignore machine-local files such as `.cursor/mcp.json`. Do not leave modified or untracked product files.

Afterward, report the branch name, commit subject, and merge result. If you did not push, say the Pages site is unchanged.

## Versioning

On **Go** and on **go and deploy**, after the merge. Skip it when the tree was clean and there was nothing to commit.

The app reads `package.json` `"version"` through Vite as `__APP_VERSION__`. The auth screen shows that number with no leading `v`. Tags look like `v0.1.2`.

1. Read the current version from `package.json`. Bump the patch number: `0.1.5` becomes `0.1.6`. Do not bump major or minor unless the user names that version.
2. Set the same version in `package.json` and in the two root `"version"` fields of `package-lock.json` (the top of the file and `packages[""]`).
3. Put the version on the changelog entry for this Go: `## YYYY-MM-DD — Title (0.1.6)`.
4. Commit that bump on `main` with the message `Release 0.1.6.`
5. Tag that commit `v0.1.6`. Do not move an existing tag.

A plain **Go** stops there. The tag stays on this machine.

## Before a deploy push

**Go and deploy** runs the Pages build on this machine after the version commit and before the push. Do not push if the build fails.

1. `npm run build` (`tsc --noEmit`, then `vite build`). This is the step Pages runs after install.
2. `npm ci` when `package-lock.json` dependencies changed. A locked file while the dev server is running (`EPERM`) is not a lockfile mismatch. The build still has to pass.

Then `git push origin main` and `git push origin v0.1.6`. A failed typecheck stays local until it is fixed and the build passes. Do not publish the tag until that build passes. If the tag was created and the build then fails, move that unpublished tag onto the fixed commit.

After a push that lands, add one dated section at the top of `history.md` in `C:\Users\armas\My Drive\Armas Obsidian Vault\10 Projects\Freya`. Short bullets of what that push contains and why. Set `updated` to today. Do not write that file on Go, commit, or a failed push.

After a push that lands, also delete the local branches it published: every branch in `git branch --merged origin/main` except `main`, with `git branch -d`. Never use `-D`. Leave branches on GitHub alone.

Report the version and the tag with the merge result.

## Also

New transaction ids are `fy-YYYY-MM-DD-xxxx` from `23456789abcdefghjkmnpqrstuvwxyz`. Keep existing ids, including `seed-…`.