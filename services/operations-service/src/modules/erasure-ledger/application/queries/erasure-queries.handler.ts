import { Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import type { AppConfig } from '../../../../config/configuration.js';
import { ERASURE_REPOSITORY, type IErasureRepository } from '../../domain/erasure.repository.js';
import {
  toErasureDetail,
  toErasureListItem,
  type ErasureDetailView,
  type ErasureListItemView,
} from './erasure.view.js';
import { GetErasureQuery, ListErasuresQuery } from './list-erasures.query.js';

function overdueHoursOf(config: ConfigService<AppConfig>): number {
  return config.get<AppConfig['erasure']>('erasure')?.overdueHours ?? 24;
}

export interface ErasurePage {
  items: ErasureListItemView[];
  total: number;
  page: number;
  limit: number;
  overdueHours: number;
}

@QueryHandler(ListErasuresQuery)
export class ListErasuresHandler implements IQueryHandler<ListErasuresQuery, ErasurePage> {
  constructor(
    @Inject(ERASURE_REPOSITORY) private readonly erasures: IErasureRepository,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  async execute(query: ListErasuresQuery): Promise<ErasurePage> {
    const now = new Date();
    const overdueHours = overdueHoursOf(this.config);
    const overdueBefore = new Date(now.getTime() - overdueHours * 3_600_000);
    const { items, total } = await this.erasures.list(query.status, overdueBefore, query.page, query.limit);
    return {
      items: items.map((e) => toErasureListItem(e, now, overdueHours)),
      total,
      page: query.page,
      limit: query.limit,
      overdueHours,
    };
  }
}

@QueryHandler(GetErasureQuery)
export class GetErasureHandler implements IQueryHandler<GetErasureQuery, ErasureDetailView | null> {
  constructor(
    @Inject(ERASURE_REPOSITORY) private readonly erasures: IErasureRepository,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  async execute(query: GetErasureQuery): Promise<ErasureDetailView | null> {
    const erasure = await this.erasures.find(query.userId);
    return erasure ? toErasureDetail(erasure, new Date(), overdueHoursOf(this.config)) : null;
  }
}
