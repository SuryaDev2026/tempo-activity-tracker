# Complete Git & GitHub Tutorial (Absolute Beginner to Advanced)

This guide assumes you have **never used Git, GitHub, or a command terminal before** and teaches you how to safely upload, update, branch, and manage the **Tempo** project without risking secrets or losing code.

---

## Part 1: Core Concepts in Plain English

| Term | Plain-English Meaning | Real-World Analogy |
| :--- | :--- | :--- |
| **Version Control** | A system that records snapshots of your files over time so you can undo mistakes or compare edits. | Save checkpoints in a video game. |
| **Git** | Free software installed on your own computer that tracks file changes locally inside a hidden `.git/` folder. | Your personal local time-machine notebook. |
| **GitHub** | A website (`github.com`) that stores your Git repositories in the cloud so you have a backup or can collaborate. | Google Drive designed specifically for programmers' Git notebooks. |
| **Why Git ≠ GitHub** | Git works 100% offline on your laptop; GitHub is an online hosting platform built around Git. | Like Microsoft Word (local tool) vs. OneDrive/Google Docs (online hosting). |
| **Repository (Repo)** | One project folder plus its complete Git edit history. | A binder holding all project files and past revisions. |
| **Commit** | One permanent saved checkpoint of your staged changes with a message (`"Fix chart tooltip contrast"`). | Taking a labeled photograph of your desk after finishing a task. |
| **Branch** | An independent parallel copy of your project (`main`, `feature/focus-nudge`) so you can test new ideas safely. | Photocopying a blueprint to draw edits without ruining the original. |
| **Remote (`origin`)** | Nickname pointing to your repository URL on GitHub (`https://github.com/SuryaDev2026/tempo-activity-tracker.git`). | Speed-dial bookmark to your cloud repository. |
| **README.md** | Markdown front-page document displayed automatically when anyone opens your repository on GitHub. | The cover page and user manual of your binder. |
| **`.gitignore`** | Text file listing filenames/folders Git must **never** track or upload (such as `.zip`, `node_modules/`, `.env`, `.DS_Store`). | A "Do Not Pack" checklist on your suitcase. |
| **GitHub Profile** | Your public/private developer homepage (`github.com/YourUsername`) showcasing repositories and contribution activity. | Your engineering portfolio card. |

---

## Part 2: Security First — Protecting Secrets, Keys & `.env` Files

**CRITICAL RULE:** Never upload API keys, database passwords, OAuth tokens, private `.pem` keys, or `.env` files to GitHub—especially not to a **public** repository. Automated bots scan public GitHub pushes within seconds and steal leaked credentials!

### How to Stay Safe
1. **Check what Tempo stores:** Tempo has **no backend API keys, passwords, or `.env` files**—and user browsing logs live inside Chrome's local storage, completely outside the repository folder.
2. **If you ever add future integrations needing keys:**
   - Store secrets inside a local `.env` file (`GITHUB_TOKEN=...`, `API_KEY=...`).
   - Add `.env` and `.env.*` to `.gitignore` **before** running `git add .`.
   - Create a safe `.env.example` containing only blank placeholders (`API_KEY=your_key_here`).
3. **Always run `git status` and `git diff --staged` before `git commit`** so you visually inspect every file going into the snapshot.
4. **Never rely on "I'll delete it in the next commit":** Deleted secrets still exist forever inside Git's commit history unless scrubbed with history-rewriting tools and rotated immediately on the provider's dashboard.

---

## Part 3: Step-by-Step Practical Walkthrough (17 Steps)

### 1. Create a GitHub Account
1. Visit [https://github.com](https://github.com) and click **Sign up**.
2. Enter your email, create a strong password, pick a clean username (e.g., `SuryaDev2026`), verify, and enable Two-Factor Authentication (2FA).

### 2. Create a New Repository on GitHub
1. Click the **`+`** icon in the top-right corner of GitHub → **New repository**.
2. Repository name: `tempo-activity-tracker`.
3. Choose **Private** (personal use only) or **Public** (for portfolio/resumes).
4. Leave **"Add a README file"** unchecked when pushing an existing local project, then click **Create repository**.

### 3. Install Git on Your Computer
- **Windows:** Download & install from [https://git-scm.com/downloads/win](https://git-scm.com/downloads/win) (accept defaults; includes **Git Bash** and **Git Credential Manager**).
- **macOS:** Open Terminal and run `xcode-select --install` (or `brew install git`).
- **Ubuntu/Debian Linux:** Run `sudo apt-get update && sudo apt-get install -y git`.

Verify installation:
```bash
git --version
```
*Expected output:* `git version 2.x.x`

### 4. Configure Your Git Identity (One-Time Setup)
Tell Git what name and email to attach to every commit you author:
```bash
git config --global user.name "Your Full Name"
git config --global user.email "your-github-email@example.com"
```
*(Tip: Use your GitHub `noreply` email if you want your personal email kept private.)*

### 5. Open the Project Folder in VS Code
1. Open **Visual Studio Code**.
2. Click **File → Open Folder...** and select `tempo-activity-tracker`.
3. Press ``Ctrl + ` `` (or **Terminal → New Terminal**) to open the terminal directly inside that folder.

### 6. Initialize Git in the Project Folder
*(Skip if the folder already has `.git/` from cloning!)*
```bash
git init -b main
```
Creates a fresh local Git repository whose default branch is named `main`.

### 7. Check Status Before Adding
```bash
git status
```
Shows untracked files in red, staged changes in green, and confirms `.gitignore` is ignoring `*.zip`, `.DS_Store`, etc.

### 8. Stage Files for Snapshot
```bash
git add .
```
Or stage one specific file:
```bash
git add README.md
```
Run `git status` again to verify only intended files turned green.

### 9. Create Your First Commit
```bash
git commit -m "Initial commit: Tempo Chrome Extension (MV3) and Analytics Dashboard"
```
Records a permanent local checkpoint with your descriptive commit message.

### 10. Connect Your Local Repo to GitHub
Copy your repository HTTPS URL from GitHub and attach it as `origin`:
```bash
git remote add origin https://github.com/SuryaDev2026/tempo-activity-tracker.git
git remote -v
```

### 11. Push Your Project to GitHub
```bash
git push -u origin main
```
- `-u` remembers `origin main` so future uploads only need `git push`.
- On first push, Git Credential Manager opens your browser to sign in to GitHub securely (never paste passwords/tokens into source files!).

### 12. Verify All Files Uploaded
Refresh `https://github.com/SuryaDev2026/tempo-activity-tracker` in your browser and confirm `manifest.json`, `dashboard.html`, `popup.html`, `src/`, `styles/`, `icons/`, `tests/`, and `README.md` are visible.

### 13. Update the Project Later (Everyday Workflow)
Whenever you edit a file (for instance adding a new website to `src/shared/categorizer.js`):
```bash
node --test tests/*.test.mjs        # 1. Verify all 23 unit tests still pass
git status                          # 2. Check which files changed
git add .                           # 3. Stage your edits
git commit -m "Add custom work domains to categorizer"
git push                            # 4. Upload to GitHub
```

### 14. Create a Feature Branch (Safe Experimentation)
Never test risky changes directly on `main`:
```bash
git checkout -b feature/focus-nudge
```
*(Or in newer Git: `git switch -c feature/focus-nudge`)*

### 15. Merge a Branch Back into `main`
After finishing and testing your branch:
```bash
git switch main
git pull origin main
git merge feature/focus-nudge
git push
git branch -d feature/focus-nudge
```

### 16. Resolve a Merge Conflict
If two branches edited the exact same lines in a file, Git pauses and writes conflict markers inside the file:
```text
<<<<<<< HEAD
  idleTimeoutSec: 60,
=======
  idleTimeoutSec: 120,
>>>>>>> feature/idle-change
```
**How to fix:**
1. Open the file in VS Code, choose which version (or combination) you want, and **delete** `<<<<<<<`, `=======`, and `>>>>>>>`.
2. Run tests: `node --test tests/*.test.mjs`.
3. Stage and finish the merge commit:
   ```bash
   git add src/shared/constants.js
   git commit -m "Resolve idle timeout merge conflict"
   ```

### 17. Use GitHub Issues & README Effectively
- **Issues tab:** Open tasks for yourself like *"Add weekly CSV summary email/download"* or *"Add dark/light contrast check"* to organize future features.
- **README.md:** Keep screenshots, installation steps, and `node --test` commands up to date so anyone (or future you) understands the project in 30 seconds.
