import type { BankQuestion } from '../schema/bank';

/**
 * Normalizes Arabic text for duplicate detection only (never for display):
 * trims, collapses spaces, removes diacritics and tatweel, unifies alef forms,
 * and maps ى → ي and ة → ه.
 * @param text - original text
 */
export function normalizeArabic(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ]/g, '') // diacritics
    .replace(/ـ/g, '') // tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Builds a stable string from the content fields of a question. Two questions with
 * the same id and the same content hash are treated as identical on import.
 * @param q - bank question
 */
export function contentHash(q: Pick<BankQuestion, 'lectureId' | 'type' | 'difficulty' | 'question' | 'options' | 'answer' | 'explanation'>): string {
  const key = JSON.stringify([
    q.lectureId,
    q.type,
    q.difficulty,
    q.question,
    q.options ? q.options.map((o) => [o.id, o.text]) : null,
    q.answer,
    q.explanation,
  ]);
  // FNV-1a 32-bit, twice with different seeds for fewer collisions.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ key.length;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
