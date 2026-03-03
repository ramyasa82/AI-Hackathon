# Move this project to a Git repo (and optionally to GitHub)

Your folder is already a Git repo (initialized, files staged). Follow these steps to create the first commit and, if you want, push to GitHub.

---

## 1. Set your Git identity (one-time per machine)

Git needs your name and email to create commits:

```bash
git config --global user.email "your@email.com"
git config --global user.name "Your Name"
```

---

## 2. Create the first commit

From the project root:

```bash
cd "/Users/bmenkvel/Documents/WebRTC timeline"
git add .
git commit -m "Initial commit: WebRTC Logger extension and waterfall viewer"
```

You now have a local Git repo with one commit. You can keep working and use `git add` / `git commit` as usual.

---

## 3. (Optional) Push to GitHub

If you want the repo on GitHub:

1. **Create an empty repo on GitHub**  
   Go to https://github.com/new, pick a name (e.g. `webrtc-logger`), and create the repo **without** adding a README or .gitignore.

2. **Add the remote and push**  
   Replace `YOUR_USERNAME` and `YOUR_REPO` with your GitHub username and repo name:

   **HTTPS:**
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git branch -M main
   git push -u origin main
   ```

   **SSH:**
   ```bash
   git remote add origin git@github.com:YOUR_USERNAME/YOUR_REPO.git
   git branch -M main
   git push -u origin main
   ```

After this, your project (extension in `webrtc-logger/`, viewer in `logs/webrtc-waterfall.html`) is in a Git repo and, if you did step 3, on GitHub.
