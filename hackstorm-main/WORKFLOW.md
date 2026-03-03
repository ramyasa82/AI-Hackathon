# Workflow and version control (multi-collaborator)

This repo is now used by **multiple people**. Follow this workflow so changes are version-controlled correctly and conflicts are handled safely.

---

## 1. Before you start working

**Always pull the latest from GitHub first:**

```bash
git pull origin main
```

If you have local commits not yet pushed, use:

```bash
git pull --rebase origin main   # optional: keeps a linear history
# or
git pull origin main            # creates a merge commit if needed
```

This reduces the chance of pushing over someone else’s work and avoids unnecessary merge conflicts.

---

## 2. When your local version differs from GitHub

### 2.1 You have uncommitted local changes

- **Option A – Stash, pull, then reapply:**  
  `git stash`, then `git pull origin main`, then `git stash pop`. Resolve any conflicts in the stashed files, then continue.

- **Option B – Commit first, then pull:**  
  `git add .`, `git commit -m "WIP: describe your change"`, then `git pull origin main`. Resolve conflicts if Git reports them, then push.

### 2.2 You and someone else both changed the same file (conflict)

After `git pull` (or `git merge` / `git rebase`), Git may show:

```
CONFLICT (content): Merge conflict in <file>
```

**What to do:**

1. Open the listed file(s). You’ll see conflict markers:
   ```
   <<<<<<< HEAD
   (your version)
   =======
   (their version)
   >>>>>>> branch-name
   ```
2. Edit the file to keep the correct content (yours, theirs, or a combination). Remove the `<<<<<<<`, `=======`, `>>>>>>>` lines.
3. Stage the resolved file: `git add <file>`
4. Finish the merge: `git commit` (Git will suggest a message) or, if you were rebasing: `git rebase --continue`.

**Tips:**

- Prefer **discussing** with the other person for heavily conflicting or design-sensitive files (e.g. `webrtc-logger/inject.js`, `logs/webrtc-waterfall.html`).
- For docs (e.g. README, MEETING-TIMELINE, CONTENT-ANALYSIS), often you can merge both sides (e.g. keep both sections).
- If you’re unsure, keep both versions in the file with a short note (e.g. “Version A (Bart) / Version B (Omer) – to reconcile”) and commit that; then fix in a follow-up.

### 2.3 Remote has commits you don’t have (push rejected)

If `git push` says the remote has new commits:

```bash
git pull origin main   # bring in their commits
# fix conflicts if any (see 2.2)
git push origin main
```

Never use `git push --force` on `main` unless everyone agrees (it rewrites history and can erase others’ work).

---

## 3. Committing and pushing

- **Commit often** with clear messages, e.g.  
  `Add participant bar colour by log in waterfall viewer`
- **Push when** your change is in a good state for others to use or review:  
  `git push origin main`

If the project later uses **branches** (e.g. `feature/waterfall-metrics`), open a PR into `main` instead of pushing straight to `main`.

---

## 4. What is “current” in this repo

- **Extension (load in Chrome):** `webrtc-logger/`  
- **Waterfall viewer:** `logs/webrtc-waterfall.html` (and root copy; keep version in sync – see CONTENT-ANALYSIS.md).  
- **Context for prompts:** `prompts for omer.md`, `CONTENT-ANALYSIS.md`, and `.cursor/rules/` (project-context, thousandeyes-agents).

When in doubt, pull first, then make changes, then commit and push.
