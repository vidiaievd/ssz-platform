import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import {
  ILessonParagraphTimingRepository,
  IParagraphTimingRow,
} from '../../domain/repositories/lesson-paragraph-timing.repository.interface.js';

@Injectable()
export class PrismaLessonParagraphTimingRepository implements ILessonParagraphTimingRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByVariantId(variantId: string): Promise<IParagraphTimingRow[]> {
    return this.prisma.lessonParagraphTiming.findMany({
      where: { lessonContentVariantId: variantId },
      orderBy: { paragraphIndex: 'asc' },
      select: { paragraphIndex: true, startMs: true, endMs: true, mediaId: true },
    });
  }
}
