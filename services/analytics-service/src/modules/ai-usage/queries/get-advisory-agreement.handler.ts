import { Injectable } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { aggregateAdvisoryAgreement, type AdvisoryAgreement } from '../domain/advisory-agreement.js';
import { GetAdvisoryAgreementQuery } from './get-advisory-agreement.query.js';

export interface GetAdvisoryAgreementResult extends AdvisoryAgreement {
  from: string | null;
  to: string | null;
}

/** Learners' agreement with advisory reviews, and the work left unconfirmed (plan 91, 1.8-91, step 5). */
@QueryHandler(GetAdvisoryAgreementQuery)
@Injectable()
export class GetAdvisoryAgreementHandler
  implements IQueryHandler<GetAdvisoryAgreementQuery, GetAdvisoryAgreementResult>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetAdvisoryAgreementQuery): Promise<GetAdvisoryAgreementResult> {
    const day: { gte?: Date; lte?: Date } = {};
    if (query.from) day.gte = new Date(`${query.from}T00:00:00Z`);
    if (query.to) day.lte = new Date(`${query.to}T00:00:00Z`);

    const rows = await this.prisma.aiAdvisoryAgreementDaily.findMany({
      where: query.from || query.to ? { day } : undefined,
      select: {
        templateCode: true,
        modelId: true,
        suggestedRating: true,
        chosenRating: true,
        requested: true,
        rated: true,
      },
    });
    return { from: query.from, to: query.to, ...aggregateAdvisoryAgreement(rows) };
  }
}
