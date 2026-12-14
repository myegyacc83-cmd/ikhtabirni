import { storage } from '../storage';
import { validateBank, type ValidationError } from '../schema/bank';
import { planImport, type ImportPlan } from './merge';

/** Result of preparing an import: a preview plan or a list of errors. */
export type PrepareResult = { ok: true; plan: ImportPlan } | { ok: false; errors: ValidationError[] };

/**
 * Validates parsed bank data against the schema and the stored lectures, and computes
 * the merge plan. Saves nothing.
 * @param data - parsed JSON
 */
export async function prepareImport(data: unknown): Promise<PrepareResult> {
  const [lectures, questions] = await Promise.all([storage.getLectures(), storage.getQuestions()]);
  const v = validateBank(data, lectures.map((l) => l.id));
  if (!v.ok) return v;
  return { ok: true, plan: planImport(v.bank, lectures, questions, new Date().toISOString()) };
}

/** Imports the bundled fake sample bank (for trying the app). */
export async function importSampleBank(): Promise<void> {
  const sample = (await import('../fixtures/sample-bank.json')).default;
  const r = await prepareImport(sample);
  if (!r.ok) throw new Error('البنك التجريبي فيه خطأ.');
  await storage.commitImport(r.plan);
}
