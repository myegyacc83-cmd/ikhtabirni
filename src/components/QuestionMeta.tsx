import { DIFFICULTY_LABELS, type Difficulty } from '../schema/bank';

/** Props for {@link QuestionMeta}. */
export interface QuestionMetaProps {
  /** Lecture title, always visible. */
  lectureTitle: string;
  difficulty: Difficulty;
  /** Whether the answer was confirmed. The difficulty stays hidden until then. */
  answered: boolean;
}

/** Tags above the question text: the lecture from the start, the difficulty only after answering. */
export function QuestionMeta({ lectureTitle, difficulty, answered }: QuestionMetaProps) {
  return (
    <div className="meta">
      <span className="tag">{lectureTitle}</span>
      {answered && <span className={`tag tag-${difficulty}`}>{DIFFICULTY_LABELS[difficulty]}</span>}
    </div>
  );
}
