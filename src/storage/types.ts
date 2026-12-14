import type { BankOption, Difficulty, QuestionType } from '../schema/bank';

/** A lecture stored in the app. */
export interface Lecture {
  id: string;
  title: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** A question stored in the app. */
export interface Question {
  id: string;
  lectureId: string;
  type: QuestionType;
  difficulty: Difficulty;
  question: string;
  options?: BankOption[];
  answer: boolean | string;
  explanation: string;
  /** Hash of the content fields, used to tell "identical" from "changed" on import. */
  contentHash: string;
  importedFromBankId: string;
  createdAt: string;
  updatedAt: string;
}

/** Per-question learning progress. */
export interface Progress {
  questionId: string;
  timesSeen: number;
  timesCorrect: number;
  timesWrong: number;
  lastAnsweredAt: string;
  lastResult: 'correct' | 'wrong';
  inReview: boolean;
  reviewStreak: number;
  firstMissedAt?: string;
}

/** Settings the user picked when building a session. */
export interface SessionSettings {
  lectureIds: string[];
  count: number;
  types: 'both' | 'tf' | 'mcq';
  /** Notes to show on the first question (fallback fill, small pool). */
  notes: string[];
}

/** One answer given during a session. */
export interface SessionAnswer {
  questionId: string;
  given: boolean | string;
  correct: boolean;
  answeredAt: string;
}

/** A quiz or review session. Saved after every answer so it survives reloads. */
export interface Session {
  id: string;
  mode: 'quiz' | 'review';
  createdAt: string;
  finishedAt?: string;
  settings: SessionSettings;
  questionIds: string[];
  answers: SessionAnswer[];
  currentIndex: number;
  /** Shuffled MCQ option order per question id, so a reload keeps the same order. */
  optionOrder?: Record<string, string[]>;
}

/** One entry in the import history. */
export interface ImportRecord {
  id: string;
  bankId: string;
  title?: string;
  importedAt: string;
  added: number;
  updated: number;
  skipped: number;
}

/** App settings (single record). */
export interface Settings {
  examDate?: string;
  lastBackupAt?: string;
}
