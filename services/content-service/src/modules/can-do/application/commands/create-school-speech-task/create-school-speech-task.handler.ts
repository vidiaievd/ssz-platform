import { ConflictException, Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import {
  ORGANIZATION_CLIENT,
  type IOrganizationClient,
} from '../../../../../shared/access-control/domain/ports/organization-client.port.js';
import { assertSchoolContentAuthor } from '../../services/assert-school-content-author.js';
import { CreateSchoolSpeechTaskCommand } from './create-school-speech-task.command.js';

/**
 * A school's own speech task, `egen.<name>` (plan 103, step 8). It has no source for its level, so
 * it is never counted into a level — only listed (plan 103, §3 rule 4).
 */
@CommandHandler(CreateSchoolSpeechTaskCommand)
export class CreateSchoolSpeechTaskHandler implements ICommandHandler<
  CreateSchoolSpeechTaskCommand,
  { key: string }
> {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ORGANIZATION_CLIENT) private readonly organizations: IOrganizationClient,
  ) {}

  async execute(command: CreateSchoolSpeechTaskCommand): Promise<{ key: string }> {
    await assertSchoolContentAuthor(this.organizations, command, command.schoolId);

    const key = `egen.${command.name}`;
    const taken = await this.prisma.canDoDescriptor.findFirst({
      where: { key, ownerSchoolId: command.schoolId },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException({ code: 'SPEECH_TASK_EXISTS', message: `${key} already exists` });
    }

    // A keyed row needs a place (a check constraint): the school's own tasks count from 1.
    const own = await this.prisma.canDoDescriptor.count({
      where: { ownerSchoolId: command.schoolId, key: { not: null } },
    });

    await this.prisma.canDoDescriptor.create({
      data: {
        key,
        line: 'egen',
        position: own + 1,
        cefrLevel: command.level,
        skill: 'SPOKEN',
        scope: 'SCHOOL',
        ownerSchoolId: command.schoolId,
        spokenOnly: command.spokenOnly,
        createdByUserId: command.userId,
        localizations: { create: command.titles.map((t) => ({ ...t })) },
      },
    });
    return { key };
  }
}
