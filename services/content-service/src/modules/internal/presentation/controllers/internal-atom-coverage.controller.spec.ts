import { Result } from '../../../../shared/kernel/result.js';
import { InternalController } from './internal.controller.js';

// Plan 101, step 12: what learning-service and analytics-service match a learner's cards against.

const entry = (atomId: string, catalogAtomId: string | null, parentId: string | null) => ({
  atomType: 'grammar_rule_atom',
  atomId,
  catalogAtomId,
  title: atomId,
  track: 'grammar',
  parentId,
  introducedBy: ['relation'],
  focusItems: 1,
  contextItems: 0,
  byModality: {},
});

describe('InternalController.getContainerAtomCoverage', () => {
  it('answers a row per course atom, under the address its answers are kept by', async () => {
    const queryBus = {
      execute: jest.fn().mockResolvedValue(
        Result.ok({
          available: true,
          atoms: [
            entry('own', null, 'rule-1'),
            entry('linked-1', 'nb:passive.s-form', 'rule-1'),
            entry('linked-2', 'nb:passive.s-form', 'rule-2'),
            entry('nb:tense.perfect-form', 'nb:tense.perfect-form', null),
          ],
        }),
      ),
    };
    const controller = new InternalController(
      queryBus as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const { atoms } = await controller.getContainerAtomCoverage('unit-1');

    expect(atoms.map((a) => [a.atomId, a.courseAtomId, a.parentId])).toEqual([
      ['own', undefined, 'rule-1'],
      ['nb:passive.s-form', 'linked-1', 'rule-1'],
      ['nb:passive.s-form', 'linked-2', 'rule-2'],
      ['nb:tense.perfect-form', undefined, null],
    ]);
    expect(atoms[0]).not.toHaveProperty('courseAtomId');
  });
});
