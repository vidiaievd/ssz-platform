import type { Result } from '../../../../shared/kernel/result.js';

/** A service a word check depends on did not answer usably; `statusCode` is its, or 503 when it was away. */
export class WordCheckSourceError extends Error {
  constructor(
    public readonly source: 'content' | 'ai',
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'WordCheckSourceError';
  }
}

export const READABLE_WORDS = Symbol('IReadableWords');

/** A dictionary entry as written, and the language of its list. */
export interface ReadableWord {
  word: string;
  language: string;
}

/**
 * content-service `GET internal/vocabulary-items/:id/readable?userId=` (plan 106, К3). Null — no
 * such word for this learner: unknown, deleted, or in somebody else's personal list.
 */
export interface IReadableWords {
  read(itemId: string, userId: string): Promise<Result<ReadableWord | null, WordCheckSourceError>>;
}

export const WORD_CHECK_DOOR = Symbol('IWordCheckDoor');

/** ai-service `POST internal/word-checks/access` — every outcome is its 200. */
export type WordCheckStanding =
  | { status: 'available'; languages: string[] }
  | { status: 'refused'; reason: 'not_available' | 'pool_empty' | 'learner_limit'; periodEnd?: string }
  | { status: 'failed'; errorCode: string };

export interface IWordCheckDoor {
  standing(request: {
    userId: string;
    /** The school whose `ai.practice` pays; null — the learner's own plan. */
    schoolId: string | null;
    perLearnerMonthlyCredits: number | null;
  }): Promise<Result<WordCheckStanding, WordCheckSourceError>>;
}
