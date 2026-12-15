# GCP PMLE Prep (`PR000269`)

An interactive, offline-first study workspace and exam simulator for the **Google Cloud Certified Professional Machine Learning Engineer (`PR000269`)** certification (aligned to the June 1, 2026 exam blueprint).

Built by **Mohd Azril Amil** (Google Cloud Certified PMLE, Dec 2026) and deployed at [`https://pmle.azril.io`](https://pmle.azril.io).

> **Public Portfolio Snapshot:** This repository contains the full application source code and a small set of 8 original sample questions (`src/data/questions.json`) so you can run, test, and inspect the app locally. The personal 556-question study bank lives in a private repository and is not mirrored here.

## Features

1. **SM-2 Spaced Repetition (`Study` Tab):**
   - Covers all 6 official PMLE blueprint sections (`1 Low-Code` 13%, `2 Data/Feat` 16%, `3 Training` 21%, `4 Serving` 20%, `5 MLOps` 18%, `6 Monitor` 13%).
   - Deep Work (25m Pomodoro), Commute (5m quick review), Weakest Section drill, Missed/Hard drill, and Custom Session builder.
   - Non-destructive Question Bookmarks (`F` shortcut or Bookmark toggle) with a dedicated **Bookmarked Questions** drill deck.
   - Optional Target Exam Date pill with local countdown and inline date picker.
   - Direct link to the official Google Cloud PMLE Exam Guide PDF.
2. **6-Domain Stratified Mock Exam Simulator:**
   - Timed 120-minute simulations weighted to the June 2026 blueprint with delayed answer reveal, question navigator, answer elimination strike-through, pause/resume, and >= 85% readiness-goal scoring.
3. **Search & Browse (`Browse` Tab):**
   - Filter questions by section, progress status (`New`, `Reviewed`, `Due`, `Bookmarked`, `Hard`), topic (`GenAI / June 2026`, `Classical ML / MLOps`, `Official Sample 8`, `Multi-Select`), or set, and launch custom quizzes from matching results.
4. **Google Cloud & Agent Platform Offerings (`Services` & `Flashcards` Tabs):**
   - Study sheets with real scenarios and verified `gcloud` / SQL / SDK commands across 200+ Google Cloud and Agent Platform offerings, paired with 3D SM-2 flashcards.
5. **6-Pillar PMLE Architecture & Decision Framework (`Framework` Tab):**
   - The ML Effort Staircase, GenAI RAG & Tuning progression (Gemini, Vector Search, Model Armor, Model Garden open-weight serving with vLLM and DeepSeek-V3.2), Feature Store skew prevention, distributed training, MLOps pipelines, and Model Monitoring v2.
6. **Zero-Signup SHA-256 Cloud Sync & JSON Backups (`SyncModal`):**
   - Local-first browser storage by default (`localStorage`).
   - One-click 100-bit Crockford Base32 sync key generation (`PMLE-XXXX-...`) and shareable `#sync=` magic links.
   - Client-side SHA-256 key hashing (`keyHash`) with Convex backend schema validation, prototype-pollution guards, payload bounds, and per-key rate limiting.
   - Export/Import JSON backup merge and two-step progress reset.
7. **Security & Offline PWA:**
   - DOMPurify HTML sanitization, strict Content Security Policy headers, Light/Dark themes, reading font scaling, and service worker offline caching.

## Stack

- React 19 and TypeScript
- Vite
- Vitest and ESLint
- Docker (multi-stage Node build, Nginx Alpine serve)
- GitHub Actions for lint, test, and build
- Optional self-hosted [Convex](https://www.convex.dev/) for cross-device progress sync

## Local Development & Verification

```bash
# Install dependencies
npm install --include=dev

# Run development server
npm run dev

# Run lint, unit/component tests, and production build
npm run lint && npm test && npm run build
```

With Docker:

```bash
docker build -t pmle-quiz-app .
docker run --rm -p 8080:80 pmle-quiz-app
```

Then open `http://localhost:8080`.

## Sample Dataset

`src/data/questions.json` in this public repository contains 8 original sample questions written for demonstration, spanning the 6 official exam sections. They are not taken from third-party practice providers. Service encyclopedia sheets in `public/data/details/` are study notes grounded in public Google Cloud documentation.

## Disclaimer

Independent community study resource. Not affiliated with or endorsed by Google Cloud.
