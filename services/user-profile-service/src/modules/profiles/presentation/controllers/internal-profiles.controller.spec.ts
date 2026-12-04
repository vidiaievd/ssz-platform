import { NotFoundException } from '@nestjs/common';
import { ProfileNotFoundException } from '../../domain/exceptions/profile-not-found.exception.js';
import { InternalProfilesController } from './internal-profiles.controller.js';

describe('InternalProfilesController — profile summary', () => {
  const make = (answer: unknown) =>
    new InternalProfilesController({
      execute: jest.fn(async () => {
        if (answer instanceof Error) throw answer;
        return answer;
      }),
    } as never);

  it('carries the explanation language beside the interface one (plan 97, step 8)', async () => {
    const controller = make({
      userId: 'u-1',
      displayName: 'Olena',
      uiLocale: 'ru',
      explanationLanguage: 'uk',
      timezone: 'UTC',
    });
    await expect(controller.getProfileSummary('u-1')).resolves.toEqual({
      userId: 'u-1',
      displayName: 'Olena',
      firstName: undefined,
      lastName: undefined,
      avatarUrl: undefined,
      uiLocale: 'ru',
      explanationLanguage: 'uk',
    });
  });

  it('null when the learner follows the interface language', async () => {
    const summary = await make({ userId: 'u-1', displayName: 'O', uiLocale: 'nb', explanationLanguage: null }).getProfileSummary('u-1');
    expect(summary.explanationLanguage).toBeNull();
  });

  it('404 without a profile', async () => {
    await expect(make(new ProfileNotFoundException('u-1')).getProfileSummary('u-1')).rejects.toBeInstanceOf(NotFoundException);
  });
});
