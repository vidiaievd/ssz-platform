import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import type { IOrganizationClient } from '../../../../../shared/access-control/domain/ports/organization-client.port.js';
import { CreateSchoolSpeechTaskCommand } from './create-school-speech-task.command.js';
import { CreateSchoolSpeechTaskHandler } from './create-school-speech-task.handler.js';

jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

function build(role: string | null, taken = false) {
  const create = jest.fn().mockResolvedValue({});
  const prisma = {
    canDoDescriptor: {
      findFirst: jest.fn().mockResolvedValue(taken ? { id: 'x' } : null),
      create,
      count: jest.fn().mockResolvedValue(2),
    },
  } as unknown as PrismaService;
  const organizations = {
    getMemberRole: jest.fn().mockResolvedValue(role),
  } as unknown as IOrganizationClient;
  return { handler: new CreateSchoolSpeechTaskHandler(prisma, organizations), create };
}

const command = new CreateSchoolSpeechTaskCommand(
  'user-1',
  false,
  'school-1',
  'melde-feil',
  'B1',
  [{ language: 'en', text: 'report a fault' }],
  false,
);

describe('CreateSchoolSpeechTaskHandler', () => {
  it('saves the task as the school’s own `egen.` key', async () => {
    const { handler, create } = build('owner');

    await expect(handler.execute(command)).resolves.toEqual({ key: 'egen.melde-feil' });
    expect(create.mock.calls[0][0].data).toMatchObject({
      key: 'egen.melde-feil',
      position: 3,
      scope: 'SCHOOL',
      ownerSchoolId: 'school-1',
    });
  });

  it.each(['teacher', 'student', null])('refuses a %s', async (role) => {
    const { handler, create } = build(role);

    await expect(handler.execute(command)).rejects.toThrow(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a name the school already has', async () => {
    await expect(build('owner', true).handler.execute(command)).rejects.toThrow(ConflictException);
  });
});
