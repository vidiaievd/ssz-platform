import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ERASURE_REPOSITORY, type IErasureRepository } from '../../domain/erasure.repository.js';
import { OpenErasureCommand } from './open-erasure.command.js';

@CommandHandler(OpenErasureCommand)
export class OpenErasureHandler implements ICommandHandler<OpenErasureCommand, void> {
  constructor(@Inject(ERASURE_REPOSITORY) private readonly erasures: IErasureRepository) {}

  async execute(command: OpenErasureCommand): Promise<void> {
    await this.erasures.open(command.userId, command.deletedAt);
  }
}
