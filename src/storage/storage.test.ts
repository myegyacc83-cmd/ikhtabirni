import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storage } from './index';
import { closeDB } from './db';
import { planImport } from '../import/merge';
import { sampleBank } from '../test-helpers';
import { backupSchema } from '../schema/backup';

async function importSample() {
  const plan = planImport(sampleBank(), await storage.getLectures(), await storage.getQuestions(), new Date().toISOString());
  return storage.commitImport(plan);
}

beforeEach(async () => {
  await storage.clearAll();
});
afterEach(async () => {
  await closeDB();
});

describe('storage', () => {
  it('imports the sample bank, then a second import adds 0', async () => {
    const first = await importSample();
    expect(first).toMatchObject({ added: 42, updated: 0, skipped: 0 });
    const second = await importSample();
    expect(second).toMatchObject({ added: 0, updated: 0, skipped: 42 });
    expect(await storage.getQuestions()).toHaveLength(42);
    expect(await storage.getImports()).toHaveLength(2);
  });

  it('saveAnswer updates progress and the session together, ignoring repeats', async () => {
    await importSample();
    const qid = 'DEMO-L01-Q001';
    await storage.createSession({
      id: 's1', mode: 'quiz', createdAt: new Date().toISOString(),
      settings: { lectureIds: [], count: 1, types: 'both', notes: [] }, questionIds: [qid], answers: [], currentIndex: 0,
    });
    const a = { questionId: qid, given: false, correct: false, answeredAt: new Date().toISOString() };
    await storage.saveAnswer('s1', a);
    await storage.saveAnswer('s1', a);
    const s = await storage.getSession('s1');
    expect(s?.answers).toHaveLength(1);
    const [p] = await storage.getAllProgress();
    expect(p).toMatchObject({ questionId: qid, inReview: true, timesSeen: 1 });
    expect((await storage.getActiveSession())?.id).toBe('s1');
    await storage.finishSession('s1');
    expect(await storage.getActiveSession()).toBeUndefined();
  });

  it('export → clear → restore brings everything back', async () => {
    await importSample();
    await storage.saveSettings({ examDate: '2027-01-10' });
    await storage.createSession({
      id: 's1', mode: 'quiz', createdAt: new Date().toISOString(),
      settings: { lectureIds: [], count: 1, types: 'both', notes: [] }, questionIds: ['DEMO-L01-Q001'], answers: [], currentIndex: 0,
    });
    await storage.saveAnswer('s1', { questionId: 'DEMO-L01-Q001', given: false, correct: false, answeredAt: new Date().toISOString() });
    const backup = await storage.exportBackup();
    const json = JSON.parse(JSON.stringify(backup));
    expect(backupSchema.safeParse(json).success).toBe(true);

    await storage.clearAll();
    expect(await storage.getQuestions()).toHaveLength(0);
    expect(await storage.getSettings()).toEqual({});

    await storage.restoreBackup(backupSchema.parse(json));
    expect(await storage.getQuestions()).toHaveLength(42);
    expect(await storage.getAllProgress()).toHaveLength(1);
    expect((await storage.getSettings()).examDate).toBe('2027-01-10');
    expect(await storage.getImports()).toHaveLength(1);
  });

  it('saveSettings can clear a field', async () => {
    await storage.saveSettings({ examDate: '2027-01-10' });
    await storage.saveSettings({ examDate: undefined });
    expect(await storage.getSettings()).toEqual({});
  });
});
