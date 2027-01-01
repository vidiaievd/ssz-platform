/**
 * Whether an exercise can show that a learner did something with words of their own (plan 103,
 * Р9): a writing task, or a `read_aloud` monologue or dialogue. Reading a given text aloud
 * cannot — the words there are someone else's.
 */
export function takesSpeechTasks(templateCode: string, content: unknown): boolean {
  if (templateCode === 'writing_task') return true;
  if (templateCode !== 'read_aloud') return false;
  const mode = (content as { mode?: unknown } | null | undefined)?.mode;
  return mode === 'monologue' || mode === 'dialogue';
}
