jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { PrismaExerciseItemTargetRepository } from './prisma-exercise-item-target.repository.js';

// Plan 86, step 8.2: a sound target is described from the sound catalogue.

function makeRepository(
  sounds: unknown[] = [],
  courseAtoms: unknown[] = [],
  catalog: unknown[] = [],
) {
  const prisma = {
    grammarRuleAtom: { findMany: jest.fn().mockResolvedValue(courseAtoms) },
    grammarCatalogAtom: { findMany: jest.fn().mockResolvedValue(catalog) },
    vocabularyItem: { findMany: jest.fn().mockResolvedValue([]) },
    soundAtom: { findMany: jest.fn().mockResolvedValue(sounds) },
  };
  return { repository: new PrismaExerciseItemTargetRepository(prisma as any), prisma };
}

describe('PrismaExerciseItemTargetRepository.describeAtoms', () => {
  it('names a sound by its English title, with no track and no parent', async () => {
    const { repository, prisma } = makeRepository([
      { id: 'nb:kj', ipa: 'ç', texts: [{ locale: 'en', title: 'kj sound' }] },
    ]);

    const atoms = await repository.describeAtoms([{ atomType: 'sound', atomId: 'nb:kj' }]);

    expect(prisma.soundAtom.findMany.mock.calls[0][0].where).toEqual({ id: { in: ['nb:kj'] } });
    expect(prisma.grammarRuleAtom.findMany).not.toHaveBeenCalled();
    expect(atoms).toEqual([
      { atomType: 'sound', atomId: 'nb:kj', title: 'kj sound', track: null, parentId: null },
    ]);
  });

  it('falls back to the IPA for a sound with no English text', async () => {
    const { repository } = makeRepository([{ id: 'nb:r', ipa: 'ɾ', texts: [] }]);

    const [atom] = await repository.describeAtoms([{ atomType: 'sound', atomId: 'nb:r' }]);

    expect(atom?.title).toBe('ɾ');
  });

  it('leaves out a sound the catalogue does not have — the caller reports it as not found', async () => {
    const { repository } = makeRepository([]);

    expect(await repository.describeAtoms([{ atomType: 'sound', atomId: 'nb:xx' }])).toEqual([]);
  });

  it('does not read the sound catalogue when no sound is asked about', async () => {
    const { repository, prisma } = makeRepository();

    await repository.describeAtoms([{ atomType: 'vocabulary_item', atomId: 'w-1' }]);

    expect(prisma.soundAtom.findMany).not.toHaveBeenCalled();
  });

  describe('grammar atoms (plan 101)', () => {
    const UUID = 'a1000000-0000-5000-8000-000000000001';
    const KEY = 'nb:passive.s-form';
    const course = {
      id: UUID,
      title: 's-passiv om rutiner',
      track: 'GRAMMAR',
      grammarRuleId: 'r1',
    };
    const texts = [
      { locale: 'en', title: 'The s-passive' },
      { locale: 'uk', title: 'Пасив на -s' },
    ];
    const refs = [UUID, KEY].map((atomId) => ({ atomType: 'grammar_rule_atom', atomId }));

    it('answers a uuid in the author words and a key in the asked language', async () => {
      const { repository, prisma } = makeRepository([], [course], [{ id: KEY, texts }]);

      expect(await repository.describeAtoms(refs, 'uk-UA')).toEqual([
        {
          atomType: 'grammar_rule_atom',
          atomId: UUID,
          title: 's-passiv om rutiner',
          track: 'grammar',
          parentId: 'r1',
        },
        {
          atomType: 'grammar_rule_atom',
          atomId: KEY,
          title: 'Пасив на -s',
          track: 'grammar',
          parentId: null,
        },
      ]);
      // A key never reaches the uuid column, and a replaced key is not filtered out.
      expect(prisma.grammarRuleAtom.findMany.mock.calls[0][0].where.id).toEqual({ in: [UUID] });
      expect(prisma.grammarCatalogAtom.findMany.mock.calls[0][0].where).toEqual({
        id: { in: [KEY] },
      });
    });

    it('falls back to English', async () => {
      const { repository } = makeRepository([], [], [{ id: KEY, texts }]);
      expect((await repository.describeAtoms([refs[1]], 'pl'))[0]?.title).toBe('The s-passive');
    });
  });
});
