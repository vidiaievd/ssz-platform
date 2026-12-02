import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { UserDataExportSection } from '@ssz/contracts';
import { Public } from '../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../common/guards/internal-auth.guard.js';
import { NotificationsRepository } from '../notifications.repository.js';
import { notificationExportSection } from '../user-data-export.js';

/**
 * `USER_DATA_EXPORT_ROUTE` (plan 96, step 13): notification's part of a learner's data export, for
 * operations-service only (`x-internal-token`). Not routed by the gateway. `email` adds what was sent
 * to the address before it had an account, as the erasure does.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/users')
export class UserDataExportController {
  constructor(private readonly repository: NotificationsRepository) {}

  @Get(':userId/export')
  async export(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Query('email') email?: string,
  ): Promise<UserDataExportSection> {
    const address = email?.trim() || null;
    return notificationExportSection(userId, await this.repository.readUser(userId, address));
  }
}
