import { ALL_STORES, SETTINGS_KEY, StorageError, getDB } from './db';
import type { ImportRecord, Lecture, Progress, Question, Session, SessionAnswer, Settings } from './types';
import type { ImportPlan } from '../import/merge';
import { applyAnswer } from '../quiz/review';
import { BACKUP_FORMAT, BACKUP_VERSION, type Backup } from '../schema/backup';

export * from './types';
export { StorageError } from './db';

/**
 * Everything the screens need from storage. Screens only use this interface,
 * so a sync backend (for example Supabase) can be added later behind it.
 */
export interface AppStorage {
  /** All lectures, sorted by `order`. */
  getLectures(): Promise<Lecture[]>;
  /** All questions. */
  getQuestions(): Promise<Question[]>;
  /** Questions by id, in the order given (missing ids are dropped). */
  getQuestionsByIds(ids: string[]): Promise<Question[]>;
  /** Progress for every question that has been answered at least once. */
  getAllProgress(): Promise<Progress[]>;
  /** Saves a new session. */
  createSession(session: Session): Promise<void>;
  /** Loads one session. */
  getSession(id: string): Promise<Session | undefined>;
  /** The most recent unfinished session, if any. */
  getActiveSession(): Promise<Session | undefined>;
  /** Records an answer: updates progress and the session in one transaction. */
  saveAnswer(sessionId: string, answer: SessionAnswer): Promise<Session>;
  /** Moves the session to a given question index. */
  setSessionIndex(sessionId: string, index: number): Promise<void>;
  /** Marks a session as finished. */
  finishSession(sessionId: string): Promise<Session>;
  /** Applies an import plan in one transaction (all or nothing) and records it in history. */
  commitImport(plan: ImportPlan): Promise<ImportRecord>;
  /** Import history, newest first. */
  getImports(): Promise<ImportRecord[]>;
  /** App settings. */
  getSettings(): Promise<Settings>;
  /** Merges and saves settings. */
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  /** Builds a full backup of all stores. Does not change `lastBackupAt`. */
  exportBackup(): Promise<Backup>;
  /** Replaces all data with a validated backup, in one transaction. */
  restoreBackup(backup: Backup): Promise<void>;
  /** Deletes all data. */
  clearAll(): Promise<void>;
}

/** Creates a random id. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

async function wrap<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof StorageError) throw err;
    const name = (err as { name?: string })?.name;
    if (name === 'QuotaExceededError') {
      throw new StorageError('مساحة التخزين ممتلئة. صدّر نسخة احتياطية واحذف بيانات ما تحتاجها، ثم حاول مرة ثانية.', { cause: err });
    }
    throw new StorageError('صار خطأ في التخزين وما انحفظ شيء. حدّث الصفحة وحاول مرة ثانية.', { cause: err });
  }
}

/** IndexedDB implementation of {@link AppStorage}. */
export const storage: AppStorage = {
  getLectures: () =>
    wrap(async () => {
      const db = await getDB();
      const all = await db.getAll('lectures');
      return all.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    }),

  getQuestions: () => wrap(async () => (await getDB()).getAll('questions')),

  getQuestionsByIds: (ids) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction('questions');
      const found = await Promise.all(ids.map((id) => tx.store.get(id)));
      await tx.done;
      return found.filter((q): q is Question => !!q);
    }),

  getAllProgress: () => wrap(async () => (await getDB()).getAll('progress')),

  createSession: (session) =>
    wrap(async () => {
      await (await getDB()).put('sessions', session);
    }),

  getSession: (id) => wrap(async () => (await getDB()).get('sessions', id)),

  getActiveSession: () =>
    wrap(async () => {
      const all = await (await getDB()).getAll('sessions');
      return all
        .filter((s) => !s.finishedAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    }),

  saveAnswer: (sessionId, answer) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction(['sessions', 'progress'], 'readwrite');
      const sessions = tx.objectStore('sessions');
      const progress = tx.objectStore('progress');
      const session = await sessions.get(sessionId);
      if (!session) throw new StorageError('الجلسة غير موجودة.');
      // Ignore a second answer to the same question (double tap, reload race).
      if (!session.answers.some((a) => a.questionId === answer.questionId)) {
        session.answers.push(answer);
        const prev = await progress.get(answer.questionId);
        await progress.put(applyAnswer(prev, answer.questionId, answer.correct, answer.answeredAt));
        await sessions.put(session);
      }
      await tx.done;
      return session;
    }),

  setSessionIndex: (sessionId, index) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction('sessions', 'readwrite');
      const s = await tx.store.get(sessionId);
      if (s) {
        s.currentIndex = index;
        await tx.store.put(s);
      }
      await tx.done;
    }),

  finishSession: (sessionId) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction('sessions', 'readwrite');
      const s = await tx.store.get(sessionId);
      if (!s) throw new StorageError('الجلسة غير موجودة.');
      if (!s.finishedAt) s.finishedAt = new Date().toISOString();
      await tx.store.put(s);
      await tx.done;
      return s;
    }),

  commitImport: (plan) =>
    wrap(async () => {
      const db = await getDB();
      const record: ImportRecord = {
        id: newId(),
        bankId: plan.bankId,
        ...(plan.title ? { title: plan.title } : {}),
        importedAt: new Date().toISOString(),
        added: plan.newQuestions.length,
        updated: plan.updatedQuestions.length,
        skipped: plan.skipped.length,
      };
      const tx = db.transaction(['lectures', 'questions', 'imports'], 'readwrite');
      const ops: Promise<unknown>[] = [];
      for (const l of [...plan.newLectures, ...plan.updatedLectures]) ops.push(tx.objectStore('lectures').put(l));
      for (const q of [...plan.newQuestions, ...plan.updatedQuestions]) ops.push(tx.objectStore('questions').put(q));
      ops.push(tx.objectStore('imports').put(record));
      await Promise.all([...ops, tx.done]);
      return record;
    }),

  getImports: () =>
    wrap(async () => {
      const all = await (await getDB()).getAll('imports');
      return all.sort((a, b) => b.importedAt.localeCompare(a.importedAt));
    }),

  getSettings: () => wrap(async () => (await (await getDB()).get('settings', SETTINGS_KEY)) ?? {}),

  saveSettings: (patch) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction('settings', 'readwrite');
      const current = (await tx.store.get(SETTINGS_KEY)) ?? {};
      const next: Settings = { ...current, ...patch };
      for (const k of Object.keys(next) as (keyof Settings)[]) if (next[k] === undefined) delete next[k];
      await tx.store.put(next, SETTINGS_KEY);
      await tx.done;
      return next;
    }),

  exportBackup: () =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction([...ALL_STORES]);
      const [lectures, questions, progress, sessions, imports, settings] = await Promise.all([
        tx.objectStore('lectures').getAll(),
        tx.objectStore('questions').getAll(),
        tx.objectStore('progress').getAll(),
        tx.objectStore('sessions').getAll(),
        tx.objectStore('imports').getAll(),
        tx.objectStore('settings').get(SETTINGS_KEY),
      ]);
      await tx.done;
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        lectures,
        questions,
        progress,
        sessions,
        imports,
        settings: settings ?? {},
      } satisfies Backup;
    }),

  restoreBackup: (backup) =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction([...ALL_STORES], 'readwrite');
      const ops: Promise<unknown>[] = ALL_STORES.map((s) => tx.objectStore(s).clear());
      for (const l of backup.lectures) ops.push(tx.objectStore('lectures').put(l));
      for (const q of backup.questions) ops.push(tx.objectStore('questions').put(q));
      for (const p of backup.progress) ops.push(tx.objectStore('progress').put(p));
      for (const s of backup.sessions) ops.push(tx.objectStore('sessions').put(s));
      for (const i of backup.imports) ops.push(tx.objectStore('imports').put(i));
      ops.push(tx.objectStore('settings').put(backup.settings, SETTINGS_KEY));
      await Promise.all([...ops, tx.done]);
    }),

  clearAll: () =>
    wrap(async () => {
      const db = await getDB();
      const tx = db.transaction([...ALL_STORES], 'readwrite');
      await Promise.all([...ALL_STORES.map((s) => tx.objectStore(s).clear()), tx.done]);
    }),
};
