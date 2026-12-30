import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { ILearnerCardReader, LearnerCards } from '../application/ports/learner-card-reader.port.js';

@Injectable()
export class LearnerCardPrismaReader implements ILearnerCardReader {
  constructor(private readonly prisma: PrismaService) {}

  async cardsOf(userId: string): Promise<LearnerCards> {
    const rows = await this.prisma.srsReviewCard.findMany({
      where: {
        userId,
        contentType: { in: ['GRAMMAR_ATOM', 'VOCABULARY_WORD'] },
        mergedInto: null,
      },
      select: {
        contentType: true,
        contentId: true,
        stability: true,
        lastReviewedAt: true,
        lastRecalledAt: true,
        lastRecallMissedAt: true,
      },
    });
    const of = (type: string) =>
      rows.filter((row) => row.contentType === type).map(({ contentType: _type, ...card }) => card);
    return { rules: of('GRAMMAR_ATOM'), words: of('VOCABULARY_WORD') };
  }
}
