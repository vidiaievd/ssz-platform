import { GroupAssignedHandler } from '../../../src/modules/notifications/handlers/group-assigned.handler.js';
import { NotificationsRepository } from '../../../src/modules/notifications/notifications.repository.js';
import type { MessageMeta } from '../../../src/infrastructure/messaging/message-handler.interface.js';

const meta: MessageMeta = {
  eventId: 'evt-001',
  eventType: 'school.enrollment.group_assigned',
  occurredAt: new Date().toISOString(),
  source: 'organization-service',
};

const base = {
  membershipId: 'm-1',
  schoolId: 's-1',
  studentId: 'st-1',
  groupId: 'g-1',
  groupName: 'Probe 91',
  occurredAt: new Date().toISOString(),
};

describe('GroupAssignedHandler', () => {
  let repo: jest.Mocked<Pick<NotificationsRepository, 'create'>>;
  let handler: GroupAssignedHandler;

  beforeEach(() => {
    repo = { create: jest.fn() };
    handler = new GroupAssignedHandler(repo as any);
  });

  it('a school placement keeps its wording', async () => {
    await handler.handle({ ...base, schoolName: 'Test School' }, meta);

    const [arg] = repo.create.mock.calls[0];
    expect(arg).toMatchObject({ recipientId: 'st-1', templateKey: 'group_assigned' });
    expect(arg.subject).toBe('You\'ve been added to group "Probe 91"');
    expect(arg.templateData).not.toHaveProperty('tutorName');
  });

  // Plan 91, 1.8-49: the tutor's learner hears who put them in the group.
  it('a SOLO group names the tutor and carries the kind to the clients', async () => {
    await handler.handle({ ...base, schoolName: 'My students', schoolKind: 'SOLO', tutorName: 'Kari Nordmann' }, meta);

    const [arg] = repo.create.mock.calls[0];
    expect(arg.subject).toBe('Kari Nordmann added you to group "Probe 91"');
    expect(arg.templateData).toMatchObject({ schoolKind: 'SOLO', tutorName: 'Kari Nordmann', groupName: 'Probe 91' });
  });
});
