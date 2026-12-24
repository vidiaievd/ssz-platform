export enum ExerciseDomainError {
  EXERCISE_NOT_FOUND = 'EXERCISE_NOT_FOUND',
  INSTRUCTION_NOT_FOUND = 'INSTRUCTION_NOT_FOUND',
  INVALID_EXERCISE_CONTENT = 'INVALID_EXERCISE_CONTENT',
  INVALID_EXERCISE_ANSWERS = 'INVALID_EXERCISE_ANSWERS',
  INVALID_VISIBILITY_FOR_OWNER_TYPE = 'INVALID_VISIBILITY_FOR_OWNER_TYPE',
  DUPLICATE_INSTRUCTION_LANGUAGE = 'DUPLICATE_INSTRUCTION_LANGUAGE',
  EXERCISE_ALREADY_DELETED = 'EXERCISE_ALREADY_DELETED',
  EXERCISE_HAS_PUBLISHED_CONTAINER_REFERENCES = 'EXERCISE_HAS_PUBLISHED_CONTAINER_REFERENCES',
  // Exercise soft-delete is always allowed even when the exercise is in grammar pools.
  // Pool entries remain after deletion; the random-exercise endpoint skips deleted exercises.
  EXERCISE_IN_GRAMMAR_POOL = 'EXERCISE_IN_GRAMMAR_POOL',
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  // Someone else saved the exercise between the author's read and their write.
  // Reported rather than merged: `content` and `expected_answers` are replaced
  // wholesale on update, so the later write would silently take the earlier
  // author's text with it.
  EXERCISE_MODIFIED_ELSEWHERE = 'EXERCISE_MODIFIED_ELSEWHERE',
  // Plan 63, phase 1 — item targets.
  INVALID_TARGET_ITEM_KEY = 'INVALID_TARGET_ITEM_KEY',
  // The key names no piece of this document — either the template grades as a whole, or the
  // gap it named has been edited away.
  TARGET_ITEM_NOT_IN_DOCUMENT = 'TARGET_ITEM_NOT_IN_DOCUMENT',
  TARGET_ATOM_NOT_FOUND = 'TARGET_ATOM_NOT_FOUND',
  DUPLICATE_TARGET_ATOM = 'DUPLICATE_TARGET_ATOM',
  // Plan 103: only a free speaking or writing task can carry a speech task, and at most two.
  SPEECH_TASK_NOT_ALLOWED = 'SPEECH_TASK_NOT_ALLOWED',
  TOO_MANY_SPEECH_TASKS = 'TOO_MANY_SPEECH_TASKS',
  // Plan 100: not one of EXPLANATION_LANGUAGES.
  INVALID_SOURCE_LANGUAGE = 'INVALID_SOURCE_LANGUAGE',
}
