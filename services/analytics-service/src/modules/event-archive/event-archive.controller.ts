import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../common/guards/internal-auth.guard.js';
import { ReplayEventsQuery as ReplayEventsQueryClass } from './queries/replay-events.query.js';
import { ReplayEventsQuery as ReplayEventsQueryDto, ReplayEventsResponseDto } from './dto/replay-events.dto.js';

/**
 * `@Public()` only takes the route out of the global JWT guard; `InternalAuthGuard` takes over.
 * The archive holds the events of every user, addresses included, so it is never answered without
 * the service token (plan 91, 1.8-188); links, codes and tokens are not kept (`archivedPayload`).
 */
@ApiTags('event-archive')
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/events')
export class EventArchiveController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'Replay archived events',
    description:
      'Returns domain events in ascending sequence order. Use nextSeq as fromSeq on subsequent requests to paginate. Internal endpoint — requires `x-internal-token`, not routed by the gateway.',
  })
  @ApiResponse({ status: 200, type: ReplayEventsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or wrong x-internal-token' })
  async replay(@Query() query: ReplayEventsQueryDto): Promise<ReplayEventsResponseDto> {
    const types = query.types
      ? query.types.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    return this.queryBus.execute(
      new ReplayEventsQueryClass(query.fromSeq ?? 0, types, query.limit ?? 100),
    );
  }
}
