import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  SCHOOL_REPOSITORY,
  type ISchoolRepository,
} from '../../../domain/repositories/school.repository.interface.js';
import type { SchoolLifecycleView } from '../../../domain/entities/school.entity.js';
import { SchoolNotFoundException } from '../../../domain/exceptions/school-not-found.exception.js';
import { GetSchoolLifecycleQuery } from './get-school-lifecycle.query.js';

export interface SchoolLifecycleDto extends SchoolLifecycleView {
  schoolId: string;
}

/**
 * The status of a school and its two dates — nothing else: no name, contacts or people, so it
 * needs no membership. Every status is answered (`closed` and `purged` too, so a course of a
 * gone school can say so); an unknown school is 404.
 */
@QueryHandler(GetSchoolLifecycleQuery)
export class GetSchoolLifecycleHandler
  implements IQueryHandler<GetSchoolLifecycleQuery, SchoolLifecycleDto>
{
  constructor(@Inject(SCHOOL_REPOSITORY) private readonly schools: ISchoolRepository) {}

  async execute({ schoolId }: GetSchoolLifecycleQuery): Promise<SchoolLifecycleDto> {
    const lifecycle = await this.schools.findLifecycle(schoolId);
    if (!lifecycle) throw new SchoolNotFoundException(schoolId);
    return { schoolId, ...lifecycle };
  }
}
