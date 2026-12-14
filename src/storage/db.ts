import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ImportRecord, Lecture, Progress, Question, Session, Settings } from './types';

/** IndexedDB database name. */
export const DB_NAME = 'ikhtabirni';
/** IndexedDB schema version. */
export const DB_VERSION = 1;
/** Key of the single settings record. */
export const SETTINGS_KEY = 'app';

/** Typed IndexedDB layout. */
export interface IkhtabirniDB extends DBSchema {
  lectures: { key: string; value: Lecture };
  questions: { key: string; value: Question; indexes: { lectureId: string; difficulty: string } };
  progress: { key: string; value: Progress };
  sessions: { key: string; value: Session };
  imports: { key: string; value: ImportRecord };
  settings: { key: string; value: Settings };
}

/** Thrown when IndexedDB is not usable (for example private browsing). The message is Arabic and user-facing. */
export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
  }
}

/** Every object store, for clear/restore. */
export const ALL_STORES = ['lectures', 'questions', 'progress', 'sessions', 'imports', 'settings'] as const;

let dbPromise: Promise<IDBPDatabase<IkhtabirniDB>> | null = null;

/**
 * Opens (and if needed creates) the database. The connection is shared.
 * @throws StorageError with an Arabic message when storage is blocked
 */
export function getDB(): Promise<IDBPDatabase<IkhtabirniDB>> {
  if (!dbPromise) {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new StorageError('المتصفح ما يدعم التخزين المحلي. جرّب متصفح حديث مثل Safari أو Chrome.'));
    }
    dbPromise = openDB<IkhtabirniDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('lectures', { keyPath: 'id' });
        const q = db.createObjectStore('questions', { keyPath: 'id' });
        q.createIndex('lectureId', 'lectureId');
        q.createIndex('difficulty', 'difficulty');
        db.createObjectStore('progress', { keyPath: 'questionId' });
        db.createObjectStore('sessions', { keyPath: 'id' });
        db.createObjectStore('imports', { keyPath: 'id' });
        db.createObjectStore('settings');
      },
      blocking() {
        // Another tab wants a newer version: close so it can upgrade.
        dbPromise?.then((d) => d.close());
        dbPromise = null;
      },
    }).catch((err: unknown) => {
      dbPromise = null;
      throw new StorageError(
        'ما قدرنا نفتح التخزين في المتصفح. إذا كنت في وضع التصفح الخاص، افتح التطبيق في نافذة عادية وحاول مرة ثانية.',
        { cause: err },
      );
    });
  }
  return dbPromise;
}

/** Closes the shared connection (used by tests). */
export async function closeDB(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
}
