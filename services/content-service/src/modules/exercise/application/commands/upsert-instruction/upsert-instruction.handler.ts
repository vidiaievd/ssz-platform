import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { UpsertExerciseInstructionCommand } from './upsert-instruction.command.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { ExerciseDomainError } from '../../../domain/exceptions/exercise-domain.exceptions.js';
import { ExerciseInstructionEntity } from '../../../domain/entities/exercise-instruction.entity.js';
import { AUDIT_LOG } from '../../../../../shared/application/ports/audit-log.port.js';
import type { IAuditLog } from '../../../../../shared/application/ports/audit-log.port.js';
import { EXERCISE_REPOSITORY } from '../../../domain/repositories/exercise.repository.interface.js';
import type { IExerciseRepository } from '../../../domain/repositories/exercise.repository.interface.js';
import { EXERCISE_INSTRUCTION_REPOSITORY } from '../../../domain/repositories/exercise-instruction.repository.interface.js';
import type { IExerciseInstructionRepository } from '../../../domain/repositories/exercise-instruction.repository.interface.js';

export interface UpsertInstructionResult {
  instructionId: string;
  wasCreated: boolean;
}

@CommandHandler(UpsertExerciseInstructionCommand)
export class UpsertExerciseInstructionHandler implements ICommandHandler<
  UpsertExerciseInstructionCommand,
  Result<UpsertInstructionResult, ExerciseDomainError>
> {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly exerciseRepo: IExerciseRepository,
    @Inject(AUDIT_LOG)
    private readonly auditLog: IAuditLog,
    @Inject(EXERCISE_INSTRUCTION_REPOSITORY)
    private readonly instructionRepo: IExerciseInstructionRepository,
  ) {}

  async execute(
    command: UpsertExerciseInstructionCommand,
  ): Promise<Result<UpsertInstructionResult, ExerciseDomainError>> {
    const exercise = await this.exerciseRepo.findById(command.exerciseId);
    if (!exercise) {
      return Result.fail(ExerciseDomainError.EXERCISE_NOT_FOUND);
    }
    if (exercise.deletedAt !== null) {
      return Result.fail(ExerciseDomainError.EXERCISE_ALREADY_DELETED);
    }

    // A client that names no language writes in the exercise's own — the editor of a one-language
    // course never has to know which code that is (plan 100, Р1).
    const instructionLanguage = command.instructionLanguage ?? exercise.sourceLanguage;

    const existing = await this.instructionRepo.findByExerciseAndLanguage(
      command.exerciseId,
      instructionLanguage,
    );

    if (existing) {
      const updateResult = existing.update({
        instructionText: command.instructionText,
        hintText: command.hintText,
        textOverrides: command.textOverrides,
      });
      if (updateResult.isFail) {
        return Result.fail(updateResult.error);
      }
      const { entity } = await this.instructionRepo.upsert(existing);

      await this.recordEdit(command.exerciseId, command.userId);

      return Result.ok({ instructionId: entity.id, wasCreated: false });
    }

    const createResult = ExerciseInstructionEntity.create({
      exerciseId: command.exerciseId,
      instructionLanguage,
      instructionText: command.instructionText,
      hintText: command.hintText ?? undefined,
      textOverrides: command.textOverrides ?? undefined,
    });

    if (createResult.isFail) {
      return Result.fail(createResult.error);
    }

    const { entity, wasCreated } = await this.instructionRepo.upsert(createResult.value);

    await this.recordEdit(command.exerciseId, command.userId);

    return Result.ok({ instructionId: entity.id, wasCreated });
  }

  /**
   * Filed against the exercise, not the instruction row: a reader asking what
   * happened to an exercise wants its wording changes in the same list, and the
   * instruction's own id means nothing outside this handler.
   */
  private async recordEdit(exerciseId: string, actorUserId: string): Promise<void> {
    await this.auditLog.record({
      entityType: 'EXERCISE',
      entityId: exerciseId,
      action: 'instructions_updated',
      actorUserId,
    });
  }
}
