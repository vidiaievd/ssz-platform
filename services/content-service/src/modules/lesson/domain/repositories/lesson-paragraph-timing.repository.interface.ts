export const LESSON_PARAGRAPH_TIMING_REPOSITORY = Symbol('LESSON_PARAGRAPH_TIMING_REPOSITORY');

export interface IParagraphTimingRow {
  paragraphIndex: number;
  startMs: number;
  endMs: number;
  /** The recording the times were measured on. */
  mediaId: string;
}

export interface ILessonParagraphTimingRepository {
  findByVariantId(variantId: string): Promise<IParagraphTimingRow[]>;
}
