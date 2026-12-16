# اختبرني (Ikhtabirni)

A personal Arabic (RTL) study app. It quizzes you with true/false and multiple-choice questions mixed across all lectures, using the exam's difficulty split (30% easy, 30% medium, 30% hard, 10% very hard), and keeps bringing back the questions you get wrong until you answer them right twice in a row.

- Works fully offline after the first load and installs as an app (PWA).
- Calls no AI and no external API. Everything is stored on the device (IndexedDB).
- Question banks are prepared outside the app and imported as JSON (format below).

The full spec is in [CLAUDE.md](CLAUDE.md).

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173/ikhtabirni/
npm test -- --run    # unit tests
npm run build        # production build in dist/
npm run preview      # serve dist/ (service worker active)
```

Node 22 or newer (Vitest 5 needs it).

## Deploy to GitHub Pages

1. Create a **public** repository named `ikhtabirni` on GitHub. On a free GitHub plan, Pages only works for public repos. That's fine here: the code has no secrets, and your lecture questions are never in the repo. They live only on your device.
2. Push this folder:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<username>/ikhtabirni.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Source: GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` runs the tests, builds and deploys on every push to `main`. The site will be at `https://<username>.github.io/ikhtabirni/`.

If you rename the repository, change `BASE_PATH` in [src/config.ts](src/config.ts) to match.

## Install on your phone

- **iPhone (Safari):** open the site → Share → Add to Home Screen → Add. (The app also shows these steps.)
- **Android (Chrome):** open the site → tap «ثبّت التطبيق» in the app, or Chrome menu ⋮ → Install app / Add to Home screen.

> **iPhone note:** the installed app keeps its data separately from Safari. Export a backup (Settings → «تصدير نسخة احتياطية») before deleting the app, and after you install it, restore your backup inside the installed app if you started in Safari.

## Question bank format

One JSON file per bank. Real banks must **never** be committed: keep them in `banks/` or name them `*.bank.json` (both are git-ignored).

```json
{
  "schemaVersion": 1,
  "bankId": "stage4-batch-01",
  "title": "المرحلة الرابعة - الدفعة الأولى",
  "createdAt": "2026-12-14",
  "lectures": [{ "id": "S4-L01", "title": "عنوان المحاضرة الأولى", "order": 1 }],
  "questions": [
    {
      "id": "S4-L01-Q001", "lectureId": "S4-L01", "type": "tf", "difficulty": "easy",
      "question": "نص العبارة", "answer": true, "explanation": "شرح قصير."
    },
    {
      "id": "S4-L01-Q002", "lectureId": "S4-L01", "type": "mcq", "difficulty": "very_hard",
      "question": "نص السؤال",
      "options": [{ "id": "a", "text": "..." }, { "id": "b", "text": "..." }, { "id": "c", "text": "..." }],
      "answer": "c", "explanation": "شرح قصير."
    }
  ]
}
```

Rules in short:

- `schemaVersion` must be `1`. `bankId` is required.
- Lecture and question ids are unique in the file and **stable across files**. Re-importing a question with the same id updates it and keeps your progress.
- `type`: `tf` or `mcq`. `difficulty`: `easy`, `medium`, `hard` or `very_hard`.
- `mcq`: 3 to 5 options with unique ids, and `answer` is one of the option ids. `tf`: no `options`, and `answer` is `true` (صح) or `false` (خطأ).
- `explanation` is required, at most 400 characters.
- `lectureId` must exist in the same file or already be in the app.
- Unknown extra fields are ignored.

On import the app shows a preview (new, updated, duplicates) before saving. A question with a new id but the same text as an existing one in the same lecture is skipped as a duplicate (comparison ignores diacritics, tatweel, extra spaces and أ/إ/آ, ى/ي, ة/ه differences). The import is all or nothing.

A small fake bank lives at [src/fixtures/sample-bank.json](src/fixtures/sample-bank.json) (regenerate with `node scripts/make-sample-bank.mjs`). The «جرّب بأسئلة تجريبية» button on the empty Home screen loads it.

## How quizzes are built

See [src/quiz/buildQuiz.ts](src/quiz/buildQuiz.ts):

1. Pool = selected lectures and question types.
2. Per-difficulty targets of 30/30/30/10, rounded with the largest-remainder method (20 → 6/6/6/2).
3. Inside each difficulty: review questions first (up to 30% of that difficulty's target, rounded up, oldest missed first), then never-seen questions, then the rest weighted toward low accuracy and older answers. Each tier is picked round-robin across lectures.
4. Short difficulties borrow from the nearest one, with a note on the first question.
5. If the pool is smaller than the requested count, the whole pool is used.
6. The final order is shuffled. No repeats.

A wrong answer puts a question in review. `REVIEW_STREAK_TO_CLEAR` (2) correct answers in a row take it out. A wrong answer while in review resets the streak.

## Quiz screen checklist

- [ ] The lecture title shows above the question text as soon as the question appears.
- [ ] The difficulty is hidden until the answer is confirmed.
- [ ] After confirming: the difficulty, the right answer and the explanation show.
- [ ] Reloading in the middle of a quiz resumes at the same question.

The first two, and the difficulty label after answering, are covered by `src/components/QuestionMeta.test.tsx`.

## Project layout

```
src/
  schema/      zod schemas: bank import format, backup format
  storage/     IndexedDB (idb) behind one typed interface (AppStorage)
  import/      merge rules (pure) + import helpers
  quiz/        buildQuiz (pure), review rules, normalization, session start
  screens/     one file per screen
  components/  shared UI (tab bar, dialogs, states, install card, update toast)
  pwa/         install prompt + service worker registration
  fixtures/    fake sample bank
scripts/       sample bank generator
public/        icon.svg and generated PNG icons (npm run icons)
```

Screens use only the `AppStorage` interface in `src/storage/index.ts`, so a sync backend (for example Supabase) can be added later behind it without touching screens.
