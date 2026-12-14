import type { Question } from '../storage/types';

/**
 * Formats a ratio as a whole percentage, or «—» when there is no data.
 * @param correct - correct answers
 * @param total - total answers
 */
export function percent(correct: number, total: number): string {
  if (!total) return '—';
  return `${Math.round((correct / total) * 100)}%`;
}

/**
 * Formats an ISO date/time for display (Arabic month names, Western digits).
 * @param iso - ISO string
 * @param withTime - include hours and minutes
 */
export function formatDate(iso: string, withTime = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

/**
 * Whole days from today (local) until a `YYYY-MM-DD` date. Negative if it has passed.
 * @param ymd - date string
 * @param today - reference date (defaults to now)
 */
export function daysUntil(ymd: string, today: Date = new Date()): number {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / 86_400_000);
}

/** Today's local date as `YYYY-MM-DD`. */
export function todayYMD(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/**
 * Human-readable text of an answer: «صح»/«خطأ» for tf, the option text for mcq.
 * @param q - question
 * @param given - answer value
 */
export function answerText(q: Pick<Question, 'type' | 'options'>, given: boolean | string): string {
  if (q.type === 'tf') return given === true ? 'صح' : 'خطأ';
  return q.options?.find((o) => o.id === given)?.text ?? String(given);
}

/**
 * Reads a user-picked file as text, enforcing a size limit.
 * @param file - picked file
 * @param maxBytes - maximum size
 * @throws Error with an Arabic message when too big or unreadable
 */
export async function readFileText(file: File, maxBytes: number): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error(`الملف كبير (${(file.size / 1024 / 1024).toFixed(1)} MB). الحد الأقصى ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }
  try {
    return await file.text();
  } catch {
    throw new Error('ما قدرنا نقرأ الملف. تأكد إنه ملف نصي وحاول مرة ثانية.');
  }
}

/** Maximum size of an imported file (10 MB). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Parses JSON text with an Arabic error message.
 * @param text - raw text
 * @throws Error when the text is not valid JSON
 */
export function parseJson(text: string): unknown {
  if (text.length > MAX_FILE_BYTES) throw new Error('النص كبير جداً. الحد الأقصى 10 MB.');
  try {
    return JSON.parse(text);
  } catch (e) {
    const detail = e instanceof Error ? e.message : '';
    throw new Error(`هذا مو JSON صحيح. تأكد إن الملف كامل وما فيه فواصل ناقصة أو زائدة.${detail ? ` (${detail})` : ''}`);
  }
}
