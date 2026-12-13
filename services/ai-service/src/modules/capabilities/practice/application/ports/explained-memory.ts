export const EXPLAINED_MEMORY = Symbol('EXPLAINED_MEMORY');

/**
 * Which misses the model has already explained on one attempt (plan 91, W9). A session keeps this in
 * the take's `target.explained`; the reading trainer's takes carry no target, so the memory is here.
 * Fails open: a store that cannot be read remembers nothing and the miss is explained again.
 */
export interface IExplainedMemory {
  /** The keys of `keys` already explained on the attempt. */
  recall(attemptId: string, keys: readonly string[]): Promise<ReadonlySet<string>>;
  remember(attemptId: string, keys: readonly string[]): Promise<void>;
}
