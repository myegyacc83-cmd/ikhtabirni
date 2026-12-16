# Build prompt: «اختبرني» (Ikhtabirni) — personal study and quiz app

> Paste this whole file into Claude Code in a new, empty folder. First step: save it as `CLAUDE.md` at the repo root so every later session follows the same spec.

---

## Goal

A personal Arabic (RTL) study app for one learner preparing for the final stage of a year-long academy course. It quizzes him with true/false and multiple-choice questions that mix all lectures and follow the real exam's difficulty split (30% easy, 30% medium, 30% hard, 10% very hard), and keeps bringing back the questions he gets wrong until he answers them right.

Questions are **not** generated inside the app and the app calls **no AI or external API**. Question banks are prepared outside the app and imported as JSON files that follow the schema in this spec.

## Stack rules

- React + TypeScript + Vite, functional components only, no class components.
- TSDoc comments on every exported function and type.
- Simple, polished styling with plain CSS or CSS modules. No heavy UI framework.
- Small, well-known libraries only where they save real work: `idb` (IndexedDB wrapper), `zod` (schema validation), `vite-plugin-pwa` (manifest and service worker), `react-router-dom` with **HashRouter** (so refreshes work on GitHub Pages), `@fontsource/ibm-plex-sans-arabic` (self-hosted Arabic font so it works offline).
- Every screen that reads data has clear loading, empty and error states.
- No secrets exist in this app. Never add API keys.
- `<html lang="ar" dir="rtl">`. All UI text in Arabic. Western digits (0-9) for numbers. (Assumption.)

## Screens

1. **الرئيسية (Home)**
   - Exam countdown card if an exam date is set: «باقي X يوم على الاختبار». Hidden if no date.
   - Quick numbers: total questions, overall accuracy, questions waiting in review.
   - Buttons: «ابدأ اختبار» (go to quiz builder), «راجع أخطائي» (review session, disabled with a hint when review is empty), «استيراد أسئلة».
   - Empty state when no bank is imported yet: short explanation and a button to the import screen.

2. **إنشاء اختبار (Quiz builder)**
   - Lecture picker: all lectures checked by default, «تحديد الكل / إلغاء الكل».
   - Number of questions: 10 / 20 / 30 / 50 / custom. Default 20.
   - Question types: both / صح وخطأ فقط / اختيار من متعدد فقط. Default both.
   - Shows a live preview of the split, for example «6 سهل · 6 متوسط · 6 صعب · 2 صعب جداً».
   - «ابدأ» starts the session. See *Quiz generation rules* below.

3. **جلسة الاختبار (Quiz session)**
   - One question per screen, progress bar «سؤال 7 من 20».
   - The lecture title is shown above the question text from the start. The difficulty is **hidden** during the question (like the real exam) and shown after answering.
   - Pick an answer, then «تأكيد». After confirming: mark correct/incorrect in color, show the correct answer and the short explanation, then «التالي».
   - MCQ option order is shuffled every time. True/false always shows «صح» then «خطأ».
   - «إنهاء» with a confirm dialog; answered questions still count.
   - Session survives a page reload (save session state to IndexedDB after each answer).

4. **النتيجة (Results)**
   - Score and percentage.
   - Breakdown by difficulty and by lecture.
   - List of the questions answered wrong, each expandable to show his answer, the right answer and the explanation.
   - Buttons: «اختبار جديد», «راجع أخطائي», «الرئيسية».

5. **مراجعة الأخطاء (Review session)**
   - Same UI as the quiz session, built only from questions in the review list (oldest-missed first, up to the chosen count, default 20).

6. **الإحصائيات (Stats per lecture)**
   - One row/card per lecture: questions in bank, questions answered at least once, accuracy %, accuracy per difficulty, count in review.
   - Sort by lecture order or by lowest accuracy, so the weakest lectures are easy to spot.
   - Tap a lecture to start a quiz on that lecture only.

7. **استيراد أسئلة (Import)**
   - Pick a `.json` file **or** paste JSON text.
   - Validate against the schema below with `zod`. On errors, show a readable Arabic list with the exact path (for example «questions[12].answer: الإجابة لازم تكون واحد من الخيارات»). Import nothing if the file is invalid.
   - If valid, show a preview before saving: new lectures, new questions, updated questions, duplicates skipped (with counts, and an expandable list of the skipped ones). Then «تأكيد الاستيراد».
   - Keep an import history list: bank id, date, counts.

8. **الإعدادات (Settings)**
   - Exam date (optional date picker, clearable).
   - «تصدير نسخة احتياطية»: downloads one JSON file with all banks, progress, history and settings. Show the date of the last export.
   - «استعادة نسخة احتياطية»: imports that file, with a confirm dialog that it replaces current data.
   - «حذف كل البيانات» with a strong confirm.
   - Install section (see App Install).

Navigation: a bottom tab bar with الرئيسية، الإحصائيات، استيراد، الإعدادات. Quiz screens are full-screen without the tab bar.

## Question bank JSON schema (import format) — keep this exact

Every future bank file will follow this shape. Implement it as a `zod` schema in `src/schema/bank.ts` and export the TypeScript types from it.

```json
{
  "schemaVersion": 1,
  "bankId": "stage4-batch-01",
  "title": "المرحلة الرابعة - الدفعة الأولى",
  "createdAt": "2026-12-14",
  "lectures": [
    { "id": "S4-L01", "title": "عنوان المحاضرة الأولى", "order": 1 }
  ],
  "questions": [
    {
      "id": "S4-L01-Q001",
      "lectureId": "S4-L01",
      "type": "tf",
      "difficulty": "easy",
      "question": "نص العبارة",
      "answer": true,
      "explanation": "شرح قصير لماذا العبارة صحيحة."
    },
    {
      "id": "S4-L01-Q002",
      "lectureId": "S4-L01",
      "type": "mcq",
      "difficulty": "very_hard",
      "question": "نص السؤال",
      "options": [
        { "id": "a", "text": "الخيار الأول" },
        { "id": "b", "text": "الخيار الثاني" },
        { "id": "c", "text": "الخيار الثالث" },
        { "id": "d", "text": "الخيار الرابع" }
      ],
      "answer": "c",
      "explanation": "شرح قصير للإجابة الصحيحة."
    }
  ]
}
```

Field rules:

| Field | Type | Rule |
|---|---|---|
| `schemaVersion` | number | Must be `1`. Reject other values with a clear message. |
| `bankId` | string | Required, non-empty. Used in import history. |
| `title` | string | Optional. |
| `createdAt` | string | Optional, `YYYY-MM-DD`. |
| `lectures[].id` | string | Required, unique in the file. Stable across files (the same lecture always has the same id). |
| `lectures[].title` | string | Required. |
| `lectures[].order` | number | Required integer, used for sorting. |
| `questions[].id` | string | Required, unique in the file, stable across files. |
| `questions[].lectureId` | string | Must match a lecture in this file **or** one already stored in the app. |
| `questions[].type` | `"tf"` \| `"mcq"` | Required. |
| `questions[].difficulty` | `"easy"` \| `"medium"` \| `"hard"` \| `"very_hard"` | Required. |
| `questions[].question` | string | Required, non-empty. |
| `questions[].options` | array of `{id, text}` | `mcq` only: 3 to 5 options, option ids unique within the question. Must be absent for `tf`. |
| `questions[].answer` | boolean (tf) or string (mcq) | `tf`: `true` = صح, `false` = خطأ. `mcq`: must equal one of the option ids. |
| `questions[].explanation` | string | Required, short (max 400 characters). |

Unknown extra fields: ignore them (don't fail), so later banks can add optional fields without breaking old app versions.

### Merge rules on import

1. **Lecture** with a known id: update its title/order; keep its stats.
2. **Question** with a known id:
   - identical content → skip, count as duplicate;
   - changed content → update the content, keep its progress, count as updated.
3. **Question** with a new id but the same normalized text as an existing question in the same lecture (trim, collapse spaces, remove Arabic diacritics/tatweel, unify أ/إ/آ → ا and ى → ي and ة → ه for comparison only) → skip as duplicate and list it in the preview.
4. The whole import runs in one IndexedDB transaction: all or nothing.

## Data model (IndexedDB via `idb`, database name `ikhtabirni`)

Wrap all storage access in one module `src/storage/` with a typed interface (`getQuestions`, `saveAnswer`, etc.) so a sync backend can be added later without touching screens.

- `lectures`: `{ id, title, order, createdAt, updatedAt }`
- `questions`: `{ id, lectureId, type, difficulty, question, options?, answer, explanation, contentHash, importedFromBankId, createdAt, updatedAt }` — index on `lectureId`, `difficulty`.
- `progress` (one per question, key = questionId): `{ questionId, timesSeen, timesCorrect, timesWrong, lastAnsweredAt, lastResult: "correct" | "wrong", inReview: boolean, reviewStreak: number, firstMissedAt? }`
- `sessions`: `{ id, mode: "quiz" | "review", createdAt, finishedAt?, settings, questionIds[], answers: { questionId, given, correct, answeredAt }[], currentIndex }`
- `imports`: `{ id, bankId, title?, importedAt, added, updated, skipped }`
- `settings` (single record): `{ examDate?: string, lastBackupAt?: string }`

### Wrong-answer tracking rules

- Wrong answer → `inReview = true`, `reviewStreak = 0`, set `firstMissedAt` if empty.
- Correct answer on a question that is in review → `reviewStreak += 1`. When `reviewStreak` reaches **2**, `inReview = false`. (Assumption: two correct answers in a row count as "learned". Put this number in one constant `REVIEW_STREAK_TO_CLEAR`.)
- Wrong again while in review → `reviewStreak = 0`.
- These rules apply in both normal quizzes and review sessions.

### Quiz generation rules (`src/quiz/buildQuiz.ts`, pure function with unit tests)

1. Candidate pool = questions from the selected lectures and types.
2. Target per difficulty = N × {easy 0.30, medium 0.30, hard 0.30, very_hard 0.10}, rounded with the largest-remainder method so the total is exactly N.
3. Inside each difficulty, pick in this priority:
   1. questions **in review** (up to 30% of that difficulty's target, oldest missed first);
   2. questions **never seen**;
   3. the rest, weighted toward lower accuracy and older `lastAnsweredAt`.
4. Spread across lectures: round-robin over the selected lectures inside each difficulty so one lecture doesn't dominate.
5. If a difficulty has too few questions, fill the gap from the nearest difficulty (very_hard ↔ hard ↔ medium ↔ easy) and show a small note on the session's first screen, for example «ما فيه أسئلة صعبة جداً كفاية، كمّلنا من الصعبة».
6. If the pool is smaller than N, use the whole pool and say so.
7. Final order is fully shuffled (difficulties and lectures mixed).
8. Never repeat a question inside one session.

Unit tests (Vitest) for: the 30/30/30/10 split for N = 10, 20, 30, 50 and odd N; the fallback fill; no duplicates; review priority; the schema validator (valid file, wrong answer id, tf with options, duplicate ids, unknown lecture); the merge rules.

## Data sources and APIs

- **None at runtime.** No network calls except loading the app itself. Everything works offline after the first load.
- The only inputs are JSON files he imports (question banks and backups). Treat them as untrusted: validate fully, never `eval`, render text as plain text (no `dangerouslySetInnerHTML`).
- Errors: file too big (limit 10 MB), not JSON, schema errors, IndexedDB failures (for example private-mode storage blocked) — each shows a clear Arabic message with what to do next.
- Add a small fictional `src/fixtures/sample-bank.json` (3 lectures, ~40 questions covering all four difficulties and both types) for tests and for a «جرّب بأسئلة تجريبية» button in the empty state. Sample data must be clearly fake.
- Real question banks must **never** be committed to the repo. Add `banks/` and `*.bank.json` to `.gitignore`.

Optional later step (do **not** build now): a Supabase sync adapter behind the same `storage` interface, so progress syncs across devices.

## App Install (PWA)

- Use `vite-plugin-pwa` with `registerType: "autoUpdate"`.
- Web app manifest:
  - `name`: «اختبرني», `short_name`: «اختبرني»
  - `lang`: `ar`, `dir`: `rtl`
  - `display`: `standalone`, `orientation`: `portrait`
  - `start_url` and `scope`: the Vite base path (`/ikhtabirni/`)
  - `theme_color` and `background_color`: pick a calm study color (for example deep teal `#0f5e5a` and off-white `#f7f6f2`) and use the same values in `<meta name="theme-color">`.
  - Icons: 192×192 and 512×512 PNG, plus a 512 **maskable** icon. Make a simple original icon (a check mark inside a speech bubble or a card) as SVG in `public/`, and generate the PNGs from it with `@vite-pwa/assets-generator` or a small script. Also `apple-touch-icon` 180×180.
- Service worker: precache the app shell, JS, CSS, fonts and icons so the app opens and runs fully offline. No runtime caching of external URLs (there are none).
- Update flow: when a new version is ready, show a small toast «فيه تحديث جديد» with «حدّث الآن».
- Install prompt handling:
  - **Android Chrome / desktop Chrome**: capture `beforeinstallprompt`, prevent the default mini-bar, and show an «ثبّت التطبيق» button on Home (dismissible) and in Settings. Hide it after `appinstalled` or when running in standalone mode.
  - **iOS Safari** (no install prompt API): detect iOS + Safari + not standalone, and show a one-time dismissible card with the steps: اضغط زر المشاركة ⬆️ ← «إضافة إلى الشاشة الرئيسية» ← «إضافة». Keep the same steps in Settings.
- Install steps to include in the README:
  - **iPhone (Safari):** open the site → Share → Add to Home Screen → Add.
  - **Android (Chrome):** open the site → tap «ثبّت التطبيق» in the app, or Chrome menu ⋮ → Install app / Add to Home screen.
- Note in the README: on iPhone, data lives inside the installed app separately from Safari, so export a backup before deleting the app.

## Deploy: GitHub Pages (free, static)

- Repo name: `ikhtabirni`. Vite `base: "/ikhtabirni/"` (read it from one constant so it is easy to change if the repo name changes).
- Use `HashRouter` so deep links and refreshes don't 404 on Pages.
- Add `.github/workflows/deploy.yml`: on push to `main` → checkout → setup Node 22 → `npm ci` → `npm test -- --run` → `npm run build` → `actions/configure-pages` → `actions/upload-pages-artifact` (path `dist`) → `actions/deploy-pages`. Permissions: `contents: read`, `pages: write`, `id-token: write`.
- README steps for me: create the repo, push, then GitHub → Settings → Pages → Source: **GitHub Actions**. The site will be at `https://<username>.github.io/ikhtabirni/`.
- Note in the README: on a free GitHub plan, Pages only works for **public** repos. That's fine here because the code has no secrets and the lecture questions are never in the repo; they live only on the device.

## Output format

1. A short plan first: folder structure, the main modules, and the order you will build them in. Wait for nothing; continue straight to the code.
2. Then the code, built in this order: schema + types → storage module → import screen → quiz builder logic + tests → quiz/results/review screens → stats → settings/backup → PWA → deploy workflow → README.
3. Run `npm run build` and `npm test -- --run` and fix everything until both pass.
4. End with a summary of what was built, any assumptions you made, and the exact next steps for me (push, enable Pages, install on the phone).

## Acceptance checks

- [ ] `npm run build` and the tests pass; the GitHub Actions workflow deploys to Pages.
- [ ] The whole UI is Arabic and right-to-left, readable on a phone.
- [ ] Importing the sample bank works; importing it a second time adds 0 and skips all as duplicates.
- [ ] An invalid file (for example an MCQ whose `answer` is not an option id) is rejected with a clear Arabic message naming the exact question, and nothing is saved.
- [ ] A 20-question quiz from all lectures has exactly 6 easy, 6 medium, 6 hard, 2 very hard when the bank has enough of each, mixed across lectures in random order, with no repeats.
- [ ] The lecture title shows above the question from the start; the difficulty is hidden until the answer is confirmed, then it shows with the right answer and explanation.
- [ ] A wrong answer puts the question in review; two correct answers in a row take it out; «راجع أخطائي» only shows review questions.
- [ ] Stats show accuracy per lecture and per difficulty, sortable by weakest lecture.
- [ ] Setting an exam date shows the countdown on Home; clearing it hides the card.
- [ ] Export backup → delete all data → restore backup brings everything back, including progress.
- [ ] Reloading in the middle of a quiz resumes at the same question.
- [ ] After the first load, the app works with the network off (airplane mode).
- [ ] Installable: Android shows «ثبّت التطبيق»; iOS Safari shows the Add to Home Screen steps; the installed app opens standalone with the right name and icon.
- [ ] No network requests at runtime, no API keys anywhere, no real question banks in the repo.
