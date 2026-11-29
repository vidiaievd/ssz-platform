import type { SelfRating } from '../../../domain/entities/attempt.entity.js';

export class SelfRateCommand {
  constructor(
    public readonly attemptId: string,
    public readonly userId: string,
    public readonly rating: SelfRating,
  ) {}
}
