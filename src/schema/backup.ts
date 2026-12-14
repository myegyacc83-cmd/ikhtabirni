import { z } from 'zod';
import { DIFFICULTIES } from './bank';

/** Identifier written into every backup file. */
export const BACKUP_FORMAT = 'ikhtabirni-backup';

/** Current backup file version. */
export const BACKUP_VERSION = 1;

const option = z.object({ id: z.string(), text: z.string() });

/** Schema for a backup file produced by «تصدير نسخة احتياطية». */
export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT, { error: 'هذا الملف مو نسخة احتياطية من اختبرني' }),
  version: z.literal(BACKUP_VERSION, { error: 'إصدار النسخة الاحتياطية غير مدعوم' }),
  exportedAt: z.string(),
  lectures: z.array(
    z.object({ id: z.string(), title: z.string(), order: z.number(), createdAt: z.string(), updatedAt: z.string() }),
  ),
  questions: z.array(
    z.object({
      id: z.string(),
      lectureId: z.string(),
      type: z.enum(['tf', 'mcq']),
      difficulty: z.enum(DIFFICULTIES),
      question: z.string(),
      options: z.array(option).optional(),
      answer: z.union([z.boolean(), z.string()]),
      explanation: z.string(),
      contentHash: z.string(),
      importedFromBankId: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  progress: z.array(
    z.object({
      questionId: z.string(),
      timesSeen: z.number(),
      timesCorrect: z.number(),
      timesWrong: z.number(),
      lastAnsweredAt: z.string(),
      lastResult: z.enum(['correct', 'wrong']),
      inReview: z.boolean(),
      reviewStreak: z.number(),
      firstMissedAt: z.string().optional(),
    }),
  ),
  sessions: z.array(
    z.object({
      id: z.string(),
      mode: z.enum(['quiz', 'review']),
      createdAt: z.string(),
      finishedAt: z.string().optional(),
      settings: z.object({
        lectureIds: z.array(z.string()),
        count: z.number(),
        types: z.enum(['both', 'tf', 'mcq']),
        notes: z.array(z.string()),
      }),
      questionIds: z.array(z.string()),
      answers: z.array(
        z.object({ questionId: z.string(), given: z.union([z.boolean(), z.string()]), correct: z.boolean(), answeredAt: z.string() }),
      ),
      currentIndex: z.number(),
      optionOrder: z.record(z.string(), z.array(z.string())).optional(),
    }),
  ),
  imports: z.array(
    z.object({
      id: z.string(),
      bankId: z.string(),
      title: z.string().optional(),
      importedAt: z.string(),
      added: z.number(),
      updated: z.number(),
      skipped: z.number(),
    }),
  ),
  settings: z.object({ examDate: z.string().optional(), lastBackupAt: z.string().optional() }),
});

/** A full backup of everything stored in the app. */
export type Backup = z.infer<typeof backupSchema>;
