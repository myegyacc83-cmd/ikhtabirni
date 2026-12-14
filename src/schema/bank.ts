import { z } from 'zod';

/** Difficulty levels, in order from easiest to hardest. */
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'very_hard'] as const;

/** Question difficulty as it appears in a bank file. */
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Arabic labels for each difficulty. */
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
  very_hard: 'صعب جداً',
};

/** Question types supported by the app. */
export type QuestionType = 'tf' | 'mcq';

/** Maximum length of an explanation, in characters. */
export const MAX_EXPLANATION_LENGTH = 400;

const nonEmpty = (what: string) =>
  z
    .string({ error: `${what} لازم يكون نص` })
    .trim()
    .min(1, { error: `${what} مطلوب وما يصير يكون فاضي` });

/** Schema for one lecture entry in a bank file. */
export const lectureSchema = z.object({
  id: nonEmpty('رقم المحاضرة (id)'),
  title: nonEmpty('عنوان المحاضرة'),
  order: z
    .number({ error: 'ترتيب المحاضرة (order) لازم يكون رقم' })
    .int({ error: 'ترتيب المحاضرة (order) لازم يكون رقم صحيح' }),
});

/** Schema for one MCQ option. */
export const optionSchema = z.object({
  id: nonEmpty('رقم الخيار (id)'),
  text: nonEmpty('نص الخيار'),
});

/** Schema for one question, before cross-field checks. */
export const questionSchema = z
  .object({
    id: nonEmpty('رقم السؤال (id)'),
    lectureId: nonEmpty('رقم المحاضرة للسؤال (lectureId)'),
    type: z.enum(['tf', 'mcq'], { error: 'نوع السؤال لازم يكون "tf" أو "mcq"' }),
    difficulty: z.enum(DIFFICULTIES, {
      error: 'الصعوبة لازم تكون واحدة من: easy, medium, hard, very_hard',
    }),
    question: nonEmpty('نص السؤال'),
    options: z.array(optionSchema, { error: 'الخيارات لازم تكون قائمة' }).optional(),
    answer: z.union([z.boolean(), z.string()], {
      error: 'الإجابة لازم تكون true/false لسؤال صح وخطأ، أو رقم خيار لسؤال الاختيار',
    }),
    explanation: nonEmpty('الشرح').max(MAX_EXPLANATION_LENGTH, {
      error: `الشرح طويل، الحد الأقصى ${MAX_EXPLANATION_LENGTH} حرف`,
    }),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'tf') {
      if (q.options !== undefined) {
        ctx.addIssue({ code: 'custom', path: ['options'], message: 'سؤال صح وخطأ ما يكون له خيارات، احذف options' });
      }
      if (typeof q.answer !== 'boolean') {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: 'إجابة صح وخطأ لازم تكون true أو false' });
      }
      return;
    }
    // mcq
    if (!q.options) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'سؤال الاختيار لازم يكون له خيارات (options)' });
      return;
    }
    if (q.options.length < 3 || q.options.length > 5) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'سؤال الاختيار لازم يكون له من 3 إلى 5 خيارات' });
    }
    const seen = new Set<string>();
    q.options.forEach((o, i) => {
      if (seen.has(o.id)) {
        ctx.addIssue({ code: 'custom', path: ['options', i, 'id'], message: `رقم الخيار "${o.id}" مكرر في نفس السؤال` });
      }
      seen.add(o.id);
    });
    if (typeof q.answer !== 'string') {
      ctx.addIssue({ code: 'custom', path: ['answer'], message: 'إجابة سؤال الاختيار لازم تكون رقم أحد الخيارات (نص)' });
    } else if (!seen.has(q.answer)) {
      ctx.addIssue({ code: 'custom', path: ['answer'], message: 'الإجابة لازم تكون واحد من الخيارات' });
    }
  });

/** Schema for a whole question bank file (structure only; see {@link validateBank} for cross-checks). */
export const bankSchema = z.object({
  schemaVersion: z.literal(1, { error: 'إصدار الملف (schemaVersion) لازم يكون 1. هذا الملف من إصدار ما يدعمه التطبيق' }),
  bankId: nonEmpty('رقم البنك (bankId)'),
  title: z.string({ error: 'العنوان لازم يكون نص' }).optional(),
  createdAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'التاريخ (createdAt) لازم يكون بصيغة YYYY-MM-DD' })
    .optional(),
  lectures: z.array(lectureSchema, { error: 'المحاضرات (lectures) لازم تكون قائمة' }),
  questions: z.array(questionSchema, { error: 'الأسئلة (questions) لازم تكون قائمة' }),
});

/** A lecture as written in a bank file. */
export type BankLecture = z.infer<typeof lectureSchema>;
/** An MCQ option as written in a bank file. */
export type BankOption = z.infer<typeof optionSchema>;
/** A question as written in a bank file. */
export type BankQuestion = z.infer<typeof questionSchema>;
/** A whole, validated bank file. */
export type Bank = z.infer<typeof bankSchema>;

/** One readable validation problem. */
export interface ValidationError {
  /** Path inside the file, for example `questions[12].answer`. */
  path: string;
  /** Arabic explanation of the problem. */
  message: string;
}

/** Result of validating a bank file. */
export type ValidationResult =
  | { ok: true; bank: Bank }
  | { ok: false; errors: ValidationError[] };

/**
 * Turns a zod path into a readable string such as `questions[12].answer`.
 * @param path - zod issue path
 */
export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = '';
  for (const p of path) {
    if (typeof p === 'number') out += `[${p}]`;
    else out += out ? `.${String(p)}` : String(p);
  }
  return out || '(الملف)';
}

function translateIssue(issue: z.core.$ZodIssue): string {
  // Messages we wrote ourselves are already Arabic.
  if (/[؀-ۿ]/.test(issue.message)) return issue.message;
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'الحقل مطلوب وناقص' : 'نوع القيمة غلط';
    case 'too_small':
      return 'القيمة أقصر من المطلوب';
    case 'too_big':
      return 'القيمة أطول من المسموح';
    case 'invalid_value':
      return 'القيمة غير مسموحة';
    default:
      return 'قيمة غير صالحة';
  }
}

/**
 * Validates untrusted bank data: structure, field rules and cross-references.
 * Nothing is saved here; this is a pure check.
 *
 * @param data - parsed JSON (unknown shape)
 * @param knownLectureIds - lecture ids already stored in the app
 * @returns the typed bank, or a list of Arabic errors with exact paths
 */
export function validateBank(data: unknown, knownLectureIds: Iterable<string> = []): ValidationResult {
  const parsed = bankSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => decorate(data, i.path, translateIssue(i))) };
  }
  const bank = parsed.data;
  const errors: ValidationError[] = [];

  const lectureIds = new Set<string>();
  bank.lectures.forEach((l, i) => {
    if (lectureIds.has(l.id)) errors.push({ path: `lectures[${i}].id`, message: `رقم المحاضرة "${l.id}" مكرر في الملف` });
    lectureIds.add(l.id);
  });
  const known = new Set([...lectureIds, ...knownLectureIds]);

  const questionIds = new Set<string>();
  bank.questions.forEach((q, i) => {
    if (questionIds.has(q.id)) {
      errors.push({ path: `questions[${i}] (${q.id}).id`, message: `رقم السؤال "${q.id}" مكرر في الملف` });
    }
    questionIds.add(q.id);
    if (!known.has(q.lectureId)) {
      errors.push({
        path: `questions[${i}] (${q.id}).lectureId`,
        message: `المحاضرة "${q.lectureId}" غير موجودة في الملف ولا في التطبيق`,
      });
    }
  });

  return errors.length ? { ok: false, errors } : { ok: true, bank };
}

/** Adds the question id to a `questions[i]` path when the raw data has one, so errors name the exact question. */
function decorate(data: unknown, path: ReadonlyArray<PropertyKey>, message: string): ValidationError {
  if (path[0] === 'questions' && typeof path[1] === 'number') {
    const raw = (data as { questions?: unknown[] })?.questions?.[path[1]] as { id?: unknown } | undefined;
    if (raw && typeof raw.id === 'string' && raw.id) {
      const rest = formatPath(path.slice(2));
      return { path: `questions[${path[1]}] (${raw.id})${path.length > 2 ? '.' + rest : ''}`, message };
    }
  }
  return { path: formatPath(path), message };
}
