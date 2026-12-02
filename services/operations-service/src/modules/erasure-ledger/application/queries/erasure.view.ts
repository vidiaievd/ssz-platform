import { USER_DATA_SERVICES } from '@ssz/contracts';
import { erasureStatus, missingServices, type ErasureStatus, type UserErasure } from '../../domain/erasure.js';

export interface ErasureListItemView {
  userId: string;
  status: ErasureStatus;
  openedAt: string;
  deletedAt: string | null;
  completedAt: string | null;
  /** How many of `expected` confirmed. */
  reported: number;
  expected: number;
  missing: string[];
}

export interface ErasureServiceView {
  service: string;
  reported: boolean;
  outcome: 'erased' | 'nothing_to_erase' | null;
  counts: Record<string, number>;
  erasedAt: string | null;
  receivedAt: string | null;
}

export interface ErasureDetailView extends Omit<ErasureListItemView, 'missing'> {
  /** Every service of the list, in its order — the silent ones with `reported: false`. */
  services: ErasureServiceView[];
}

export function toErasureListItem(e: UserErasure, now: Date, overdueHours: number): ErasureListItemView {
  const reported = new Set(e.reports.map((r) => r.service));
  return {
    userId: e.userId,
    status: erasureStatus(e, now, overdueHours),
    openedAt: e.openedAt.toISOString(),
    deletedAt: e.deletedAt?.toISOString() ?? null,
    completedAt: e.completedAt?.toISOString() ?? null,
    reported: USER_DATA_SERVICES.filter((s) => reported.has(s)).length,
    expected: USER_DATA_SERVICES.length,
    missing: missingServices(reported),
  };
}

export function toErasureDetail(e: UserErasure, now: Date, overdueHours: number): ErasureDetailView {
  const { missing: _missing, ...head } = toErasureListItem(e, now, overdueHours);
  const byService = new Map(e.reports.map((r) => [r.service as string, r]));
  return {
    ...head,
    services: USER_DATA_SERVICES.map((service) => {
      const r = byService.get(service);
      return {
        service,
        reported: r !== undefined,
        outcome: r?.outcome ?? null,
        counts: r?.counts ?? {},
        erasedAt: r?.erasedAt.toISOString() ?? null,
        receivedAt: r?.receivedAt.toISOString() ?? null,
      };
    }),
  };
}
