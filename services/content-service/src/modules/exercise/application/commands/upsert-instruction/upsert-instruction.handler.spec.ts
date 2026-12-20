import { UpsertExerciseInstructionHandler } from './upsert-instruction.handler.js';
import { UpsertExerciseInstructionCommand } from './upsert-instruction.command.js';
import { ExerciseEntity } from '../../../domain/entities/exercise.entity.js';
import type { ExerciseInstructionEntity } from '../../../domain/entities/exercise-instruction.entity.js';
import { DifficultyLevel } from '../../../../container/domain/value-objects/difficulty-level.vo.js';
import { Visibility } from '../../../../container/domain/value-objects/visibility.vo.js';
import type { IExerciseRepository } from '../../../domain/repositories/exercise.repository.interface.js';
import type { IExerciseInstructionRepository } from '../../../domain/repositories/exercise-instruction.repository.interface.js';
import type { IAuditLog } from '../../../../../shared/application/ports/audit-log.port.js';

const AT = new Date('2026-12-20T10:00:00.000Z');

function setup() {
  const exercise = ExerciseEntity.reconstitute('ex-1', {
    exerciseTemplateId: 'template-1',
    templateCode: 'multiple_choice',
    title: null,
    targetLanguage: 'nb',
    sourceLanguage: 'ru',
    difficultyLevel: DifficultyLevel.A1,
    content: {},
    expectedAnswers: {},
    answerCheckSettings: null,
    ownerUserId: 'user-1',
    ownerSchoolId: null,
    visibility: Visibility.PUBLIC,
    estimatedDurationSeconds: null,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
    draft: null,
    skillOverride: null,
    instructions: null,
  });
  const asked: string[] = [];
  const saved: ExerciseInstructionEntity[] = [];
  const instructions = {
    findByExerciseAndLanguage: (_id: string, language: string) => {
      asked.push(language);
      return Promise.resolve(null);
    },
    upsert: (entity: ExerciseInstructionEntity) => {
      saved.push(entity);
      return Promise.resolve({ entity, wasCreated: true });
    },
  } as unknown as IExerciseInstructionRepository;
  const handler = new UpsertExerciseInstructionHandler(
    { findById: () => Promise.resolve(exercise) } as unknown as IExerciseRepository,
    { record: () => Promise.resolve() } as unknown as IAuditLog,
    instructions,
  );
  return { handler, asked, saved };
}

describe('UpsertExerciseInstructionHandler — language (plan 100, step 3)', () => {
  it('writes in the language the exercise is written in when the client names none', async () => {
    const { handler, asked, saved } = setup();

    const result = await handler.execute(
      new UpsertExerciseInstructionCommand('user-1', 'ex-1', undefined, 'Выберите слово.'),
    );

    expect(result.isOk).toBe(true);
    expect(asked).toEqual(['ru']);
    expect(saved[0].instructionLanguage).toBe('ru');
  });

  it('keeps the language a client names', async () => {
    const { handler, saved } = setup();

    await handler.execute(
      new UpsertExerciseInstructionCommand('user-1', 'ex-1', 'uk', 'Виберіть слово.'),
    );

    expect(saved[0].instructionLanguage).toBe('uk');
  });
});
