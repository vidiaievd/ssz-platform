import {
  planSession,
  type SessionPlan,
} from '../../../src/modules/sound-sessions/domain/session-plan.js';
import {
  currentStep,
  diagnosticWeak,
  MAX_DIAGNOSTIC_TAKES,
  MAX_FAILS_PER_ELEMENT,
  MAX_TAKES,
  MAX_UNMEASURED_PER_ELEMENT,
  nextState,
  noteIncidental,
  sessionFlags,
  soundGapResults,
  soundOutcomes,
  skipStep,
  startState,
  stopSession,
  takeIndex,
  type SessionState,
  type StepEvent,
  type TakeVerdict,
} from '../../../src/modules/sound-sessions/domain/session-step.js';
import { kj, length, material, noRecord, sj, tone, y } from './fixtures.js';

/** A draw that leaves the data's order: Fisher–Yates swaps nothing, a pick takes the last. */
const keep = (): number => 0.999;

const PASS: TakeVerdict = { measured: true, passed: true, key: null, explained: false };
const miss = (key = 'KJ:major', explained = true): TakeVerdict => ({
  measured: true,
  passed: false,
  key,
  explained,
});
const UNMEASURED: TakeVerdict = { measured: false };

const P = 'pass' as const;
const M = 'miss' as const;
const U = 'unmeasured' as const;
type Take = typeof P | typeof M | typeof U;
const verdictOf = (t: Take): TakeVerdict => (t === P ? PASS : t === M ? miss() : UNMEASURED);

function chosen(atomId: string, atoms = [kj, sj, length, tone, y]): SessionPlan {
  return planSession({ material: material(atoms), learner: noRecord, chosen: atomId, rand: keep }) as SessionPlan;
}

function record(atomIds: string[]): SessionPlan {
  return planSession({
    material: material(),
    learner: { cards: atomIds.map((atomId) => ({ atomId, due: true })), flags: [] },
    rand: keep,
  }) as SessionPlan;
}

function run(plan: SessionPlan, takes: Take[]): { state: SessionState; events: StepEvent[] } {
  let state = startState(plan);
  const events: StepEvent[] = [];
  for (const t of takes) {
    const step = nextState(plan, state, verdictOf(t));
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

describe('currentStep', () => {
  it('a word in its carrier frame, judged on itself', () => {
    const plan = chosen('nb:kj');
    expect(currentStep(plan, startState(plan))).toMatchObject({
      phase: 'drill',
      atomId: 'nb:kj',
      elementIndex: 0,
      element: { kind: 'word' },
      say: { word: 'kjenne', assetId: 'asset-kjenne' },
      judge: 'sounds',
      context: 'word',
      targetWords: ['kjenne'],
      fails: 0,
      takes: 0,
    });
  });

  it('a course line in running speech, judged on its carriers, nothing to imitate', () => {
    const plan = chosen('nb:kj');
    const { state } = run(plan, [P, P]);
    expect(currentStep(plan, state)).toMatchObject({
      element: { kind: 'phrase' },
      say: null,
      context: 'fluent',
      targetWords: ['kjenner'],
    });
  });

  it('a toneme is judged by its melody', () => {
    const plan = chosen('nb:tone');
    expect(currentStep(plan, startState(plan))).toMatchObject({ judge: 'toneme', say: { word: 'jente' } });
  });

  it('a toneme pair is said one word at a time, both judged', () => {
    const plan = chosen('nb:tone');
    const { state } = run(plan, [P]);
    expect(currentStep(plan, state)).toMatchObject({ element: { kind: 'pair' }, say: { word: 'fisken' } });
    expect(currentStep(plan, run(plan, [P, P]).state)).toMatchObject({ say: { word: 'fiske' } });
  });

  it('a length pair: the long word is said and judged, the short one is its contrast', () => {
    const plan = chosen('nb:vowel_length');
    const { state } = run(plan, [P]);
    expect(currentStep(plan, state)).toMatchObject({
      element: { kind: 'pair', judged: [0] },
      say: { word: 'tak' },
      targetWords: ['tak'],
    });
  });

  it('nothing once the session is done', () => {
    const plan = chosen('nb:y');
    expect(currentStep(plan, run(plan, [P]).state)).toBeNull();
  });
});

describe('nextState — the drill (§5.2)', () => {
  it.each<[string, string, Take[], Partial<SessionState>, string[]]>([
    ['three rungs passed — the sound passes', 'nb:kj', [P, P, P], { phase: 'done', doneReason: 'finished' }, ['passed']],
    ['a miss, then the same element passes', 'nb:kj', [M, P, P, P], { phase: 'done' }, ['passed']],
    [
      `${MAX_FAILS_PER_ELEMENT} misses on an element close the sound — no fourth try`,
      'nb:kj',
      [M, M, M],
      { phase: 'done', doneReason: 'finished' },
      ['failed'],
    ],
    ['unmeasured takes are not misses', 'nb:kj', [U, P, U, P, U, P], { phase: 'done' }, ['passed']],
    ['a rung left unmeasured is not a miss: the rest passed, the sound passes', 'nb:kj', [U, U, P, P], { phase: 'done' }, ['passed']],
    ['nothing on the ladder measured — the sound is skipped', 'nb:kj', [U, U, U, U, U, U], { phase: 'done', doneReason: 'finished' }, ['skipped']],
    ['a toneme pair needs both words', 'nb:tone', [P, P], { phase: 'drill' }, ['open']],
    ['…and passes on the second', 'nb:tone', [P, P, P], { phase: 'done' }, ['passed']],
    ['a length pair is one take', 'nb:vowel_length', [P, P], { phase: 'done' }, ['passed']],
  ])('%s', (_name, atomId, takes, expected, statuses) => {
    const plan = chosen(atomId);
    const { state } = run(plan, takes);
    expect(state).toMatchObject(expected);
    expect(state.sounds.map((s) => s.status)).toEqual(statuses);
  });

  it(`${MAX_UNMEASURED_PER_ELEMENT} takes in a row that measure nothing leave the word, and say why (1.8-123)`, () => {
    const plan = chosen('nb:kj');
    let state = startState(plan);
    state = nextState(plan, state, { measured: false, reason: 'quiet' }).state;
    const { state: after, events } = nextState(plan, state, { measured: false, reason: 'melody_unclear' });
    expect(events).toEqual([{ kind: 'element_skipped', atomId: 'nb:kj', reason: 'melody_unclear' }]);
    expect(after.sounds[0]!.elements[0]).toMatchObject({ status: 'skipped', unmeasured: 2, fails: 0 });
    expect(currentStep(plan, after)).toMatchObject({ elementIndex: 1, takes: 0 });
  });

  it('a measured take between them starts the count again', () => {
    const plan = chosen('nb:kj');
    const { state, events } = run(plan, [U, M, U]);
    expect(events.map((e) => e.kind)).toEqual(['retry', 'retry', 'retry']);
    expect(currentStep(plan, state)).toMatchObject({ elementIndex: 0, fails: 1 });
  });

  it('the second word of a pair counts on its own', () => {
    const plan = chosen('nb:tone');
    // The first word, then the pair: one unmeasured on its first word, which then passes.
    const { state } = run(plan, [P, U, P, U]);
    expect(currentStep(plan, state)).toMatchObject({ say: { word: 'fiske' }, elementIndex: 1 });
    const skipped = run(plan, [P, U, P, U, U]);
    expect(skipped.events.map((e) => e.kind)).toContain('element_skipped');
    expect(skipped.state.sounds[0]!.status).toBe('passed');
  });

  it('a word that cannot be measured no longer eats the session: the next sound is reached', () => {
    const plan = record(['nb:tone', 'nb:kj']);
    const { state } = run(plan, [U, U, U, U]);
    expect(state.sounds.map((s) => s.status)).toEqual(['skipped', 'open']);
    expect(currentStep(plan, state)).toMatchObject({ atomId: 'nb:kj', elementIndex: 0 });
  });

  it('a state stored before 1.8-123 (no count on the element) moves on the same way', () => {
    const plan = chosen('nb:kj');
    const old = startState(plan);
    delete old.sounds[0]!.elements[0]!.unmeasured;
    const once = nextState(plan, old, UNMEASURED).state;
    expect(nextState(plan, once, UNMEASURED).events[0]).toMatchObject({ kind: 'element_skipped', reason: null });
  });

  it('a miss on the second word of a pair stays on it', () => {
    const plan = chosen('nb:tone');
    const { state } = run(plan, [P, P, M]);
    expect(currentStep(plan, state)).toMatchObject({ say: { word: 'fiske' }, fails: 1 });
  });

  it('a closed sound hands over to the next one, from its first word', () => {
    const plan = record(['nb:kj', 'nb:sj']);
    const { state, events } = run(plan, [M, M, M]);
    expect(events.map((e) => e.kind)).toEqual(['retry', 'retry', 'sound_failed']);
    expect(currentStep(plan, state)).toMatchObject({ atomId: 'nb:sj', elementIndex: 0, fails: 0, takes: 0 });
  });

  it(`stops at ${MAX_TAKES} takes, measured or not`, () => {
    const plan = record(['nb:kj', 'nb:sj', 'nb:y']);
    const { state, events } = run(plan, Array<Take>(MAX_TAKES).fill(U));
    expect(state).toMatchObject({ phase: 'done', doneReason: 'take_limit', takes: MAX_TAKES });
    expect(events.at(-1)).toEqual({ kind: 'session_done', reason: 'take_limit' });
  });

  it('a done session does not move', () => {
    const plan = chosen('nb:y');
    const done = run(plan, [P]).state;
    expect(nextState(plan, done, PASS)).toEqual({ state: done, events: [] });
  });

  it('the stored state is not mutated', () => {
    const plan = chosen('nb:kj');
    const before = startState(plan);
    const copy = structuredClone(before);
    nextState(plan, before, miss());
    expect(before).toEqual(copy);
  });

  it('events of a full sound', () => {
    const plan = chosen('nb:tone');
    expect(run(plan, [P, P, P]).events.map((e) => e.kind)).toEqual([
      'element_passed',
      'side_passed',
      'element_passed',
      'sound_passed',
      'session_done',
    ]);
  });
});

describe('explained misses (§5.5a)', () => {
  it('each kind of miss once, in the order explained', () => {
    const plan = chosen('nb:kj');
    let state = startState(plan);
    state = nextState(plan, state, miss('KJ:major')).state;
    state = nextState(plan, state, miss('KJ:major', false)).state;
    expect(currentStep(plan, state)).toMatchObject({ explained: ['KJ:major'] });
    state = nextState(plan, state, miss('KJ:minor')).state;
    // The third miss closes the sound; the element keeps what was explained on it.
    expect(state.sounds[0]!.elements[0]!.explained).toEqual(['KJ:major', 'KJ:minor']);
  });

  it('a miss whose explanation did not come is not remembered — the next take asks again', () => {
    const plan = chosen('nb:kj');
    const state = nextState(plan, startState(plan), miss('KJ:major', false)).state;
    expect(currentStep(plan, state)).toMatchObject({ explained: [] });
  });

  it('a new element starts with none', () => {
    const plan = chosen('nb:kj');
    let state = startState(plan);
    state = nextState(plan, state, miss()).state;
    state = nextState(plan, state, PASS).state;
    expect(currentStep(plan, state)).toMatchObject({ elementIndex: 1, explained: [] });
  });
});

describe('the diagnostic (Q31, §5.5a)', () => {
  const plan = planSession({ material: material(), learner: noRecord, rand: keep }) as SessionPlan;
  const families = plan.diagnostic.length;

  it('one word per family, in order', () => {
    const state = startState(plan);
    expect(state.phase).toBe('diagnostic');
    expect(currentStep(plan, state)).toMatchObject({ phase: 'diagnostic', index: 0, total: families, word: { word: 'kjenne' } });
  });

  it('weak families become the drill; the diagnostic takes are not the drill takes', () => {
    // kj weak, sj strong, length unknown (never measured), tone weak, y strong.
    const { state, events } = run(plan, [M, P, ...Array<Take>(MAX_DIAGNOSTIC_TAKES).fill(U), M, P]);
    expect(diagnosticWeak(state)).toEqual(['nb:kj', 'nb:tone']);
    expect(state.diagnostic.map((d) => d.status)).toEqual(['weak', 'strong', 'unknown', 'weak', 'strong']);
    expect(events.find((e) => e.kind === 'diagnostic_done')).toEqual({
      kind: 'diagnostic_done',
      weak: ['nb:kj', 'nb:tone'],
    });
    expect(state).toMatchObject({ phase: 'drill', takes: 0 });
    expect(state.sounds.map((s) => [s.atomId, s.status])).toEqual([
      ['nb:kj', 'open'],
      ['nb:tone', 'pending'],
    ]);
    expect(currentStep(plan, state)).toMatchObject({ phase: 'drill', atomId: 'nb:kj', elementIndex: 0 });
  });

  it('nothing weak — the session is over', () => {
    const { state } = run(plan, Array<Take>(families).fill(P));
    expect(state).toMatchObject({ phase: 'done', doneReason: 'finished', sounds: [] });
  });

  it('a diagnostic word not measured is tried again before its family is left unknown', () => {
    const { state } = run(plan, [U]);
    expect(currentStep(plan, state)).toMatchObject({ phase: 'diagnostic', index: 0, takes: 1 });
  });

  it('diagnosed sounds are never rated by the diagnostic itself', () => {
    const { state } = run(plan, [M, P, P, P, P]);
    expect(soundOutcomes(state)).toEqual([
      { atomId: 'nb:kj', status: 'open', passes: 0, fails: 0, rating: null },
    ]);
  });
});

describe('stopSession', () => {
  it.each(['stopped', 'pool_empty'] as const)('%s: what was measured stands', (reason) => {
    const plan = chosen('nb:kj');
    const { state } = run(plan, [P]);
    const stopped = stopSession(state, reason);
    expect(stopped.state).toMatchObject({ phase: 'done', doneReason: reason });
    expect(stopped.events).toEqual([{ kind: 'session_done', reason }]);
    expect(soundOutcomes(stopped.state)[0]).toMatchObject({ passes: 1, rating: 'GOOD' });
  });

  it('a done session stays as it was', () => {
    const plan = chosen('nb:y');
    const done = run(plan, [P]).state;
    expect(stopSession(done, 'stopped')).toEqual({ state: done, events: [] });
  });
});

describe('skipStep — a word that cannot be checked (1.8-125)', () => {
  it('leaves the element at once, as no miss, and the ladder goes on', () => {
    const plan = chosen('nb:tone');
    const state = startState(plan);
    const { state: after, events } = skipStep(plan, state, 'no_reference');
    expect(events).toEqual([{ kind: 'element_skipped', atomId: 'nb:tone', reason: 'no_reference' }]);
    expect(after.sounds[0]!.elements[0]).toMatchObject({ status: 'skipped', takes: 1, fails: 0 });
    expect(after.sounds[0]!.fails).toBe(0);
    expect(currentStep(plan, after)).toMatchObject({ elementIndex: 1, takes: 0 });
  });

  it('moves the take index, so the same recording sent again is stale', () => {
    const plan = chosen('nb:tone');
    const state = startState(plan);
    expect(takeIndex(skipStep(plan, state, 'no_reference').state)).toBe(takeIndex(state) + 1);
  });

  it('a ladder left word by word with nothing passed is skipped, and the next sound opens', () => {
    const plan = record(['nb:tone', 'nb:kj']);
    let state = startState(plan);
    const rungs = plan.sounds[0]!.elements.length;
    for (let i = 0; i < rungs; i++) state = skipStep(plan, state, 'no_reference').state;
    expect(state.sounds.map((s) => s.status)).toEqual(['skipped', 'open']);
    expect(currentStep(plan, state)).toMatchObject({ atomId: 'nb:kj', elementIndex: 0 });
  });

  it('the last word of the last sound finishes the session', () => {
    const plan = chosen('nb:y');
    let state = startState(plan);
    let events: StepEvent[] = [];
    for (let i = 0; i < plan.sounds[0]!.elements.length; i++) ({ state, events } = skipStep(plan, state, 'no_reference'));
    expect(state).toMatchObject({ phase: 'done', doneReason: 'finished' });
    expect(events.map((e) => e.kind)).toEqual(['element_skipped', 'session_done']);
  });

  it('in the diagnostic the family is left unknown at once', () => {
    const plan = planSession({ material: material(), learner: noRecord, rand: keep }) as SessionPlan;
    const { state, events } = skipStep(plan, startState(plan), 'no_reference');
    expect(state.diagnostic[0]).toMatchObject({ status: 'unknown', takes: 1 });
    expect(events).toEqual([{ kind: 'element_skipped', atomId: state.diagnostic[0]!.atomId, reason: 'no_reference' }]);
    expect(currentStep(plan, state)).toMatchObject({ phase: 'diagnostic', index: 1 });
  });

  it('a done session does not move', () => {
    const plan = chosen('nb:y');
    const done = run(plan, [P]).state;
    expect(skipStep(plan, done, 'no_reference')).toEqual({ state: done, events: [] });
  });
});

describe('soundOutcomes — one rating per sound (Q28)', () => {
  it.each<[string, Take[], 'GOOD' | 'HARD' | 'AGAIN' | null]>([
    ['passed with no miss', [P, P, P], 'GOOD'],
    ['passed after a miss', [P, M, P, P], 'HARD'],
    ['passed after two misses on one element', [M, M, P, P, P], 'HARD'],
    ['closed as not passed', [P, M, M, M], 'AGAIN'],
    ['unmeasured takes say nothing', [U, U, P, P, P], 'GOOD'],
  ])('%s → %s', (_name, takes, rating) => {
    const { state } = run(chosen('nb:kj'), takes);
    expect(soundOutcomes(state)[0]!.rating).toBe(rating);
  });

  it.each<[string, Take[], 'GOOD' | 'HARD' | 'AGAIN' | null]>([
    ['unfinished, a pass and no miss', [P], 'GOOD'],
    ['unfinished, a pass and a miss', [P, M], 'HARD'],
    ['unfinished, two misses and no pass', [M, M], 'AGAIN'],
    ['unfinished, one miss only — one noisy take does not reset a card', [M], null],
    ['unfinished, nothing measured', [U, U], null],
  ])('%s → %s', (_name, takes, rating) => {
    const { state } = run(chosen('nb:kj'), takes);
    const stopped = stopSession(state, 'stopped').state;
    expect(soundOutcomes(stopped)[0]!.rating).toBe(rating);
  });

  it('a sound the session never reached rates nothing', () => {
    const plan = record(['nb:kj', 'nb:sj']);
    const { state } = run(plan, [P]);
    expect(soundOutcomes(stopSession(state, 'stopped').state).map((o) => [o.atomId, o.rating])).toEqual([
      ['nb:kj', 'GOOD'],
      ['nb:sj', null],
    ]);
  });
});

describe('soundGapResults — what a session tells the memory (step 13.5)', () => {
  it('a gap per rated sound, scored inside its rating band and addressed to the sound alone', () => {
    const plan = record(['nb:kj', 'nb:sj', 'nb:y']);
    // kj: passed with no miss; sj: closed as not passed; y: never reached.
    const takes: Take[] = [P, P, P, M, M, M];
    const { state } = run(plan, takes);
    const outcomes = soundOutcomes(stopSession(state, 'stopped').state);
    expect(outcomes.map((o) => [o.atomId, o.rating])).toEqual([
      ['nb:kj', 'GOOD'],
      ['nb:sj', 'AGAIN'],
      ['nb:y', null],
    ]);
    expect(soundGapResults(outcomes)).toEqual([
      { gapKey: 'nb:kj', correct: true, score: 90, targets: [{ atomType: 'sound', atomId: 'nb:kj', role: 'focus' }] },
      { gapKey: 'nb:sj', correct: false, score: 0, targets: [{ atomType: 'sound', atomId: 'nb:sj', role: 'focus' }] },
    ]);
  });

  it('HARD is a recall, not a lapse: correct, scored 70', () => {
    const { state } = run(chosen('nb:kj'), [P, M, P, P]);
    expect(soundGapResults(soundOutcomes(state))).toEqual([
      expect.objectContaining({ gapKey: 'nb:kj', correct: true, score: 70 }),
    ]);
  });

  it('one noisy miss and nothing else sends nothing', () => {
    const { state } = run(chosen('nb:kj'), [M]);
    expect(soundGapResults(soundOutcomes(stopSession(state, 'stopped').state))).toEqual([]);
  });
});

describe('sessionFlags — weak sounds the session did not rate (step 13.5b)', () => {
  const diag = planSession({ material: material(), learner: noRecord, rand: keep }) as SessionPlan;

  it('a weak family the drill never reached is flagged; one it rated is not', () => {
    // kj weak, sj strong, length unknown, tone weak, y strong; then kj passed in full, stopped.
    const { state } = run(diag, [M, P, ...Array<Take>(MAX_DIAGNOSTIC_TAKES).fill(U), M, P, P, P, P]);
    const stopped = stopSession(state, 'stopped').state;
    expect(soundOutcomes(stopped).map((o) => [o.atomId, o.rating])).toEqual([
      ['nb:kj', 'GOOD'],
      ['nb:tone', null],
    ]);
    expect(sessionFlags(stopped)).toEqual(['nb:tone']);
  });

  it('sounds heard on the way are kept across the diagnostic into the drill, without the target', () => {
    let state = startState(diag);
    state = noteIncidental(state, 'nb:kj', ['nb:kj', 'nb:r', 'nb:r']);
    state = nextState(diag, state, miss()).state; // kj weak
    for (const t of [P, U, U, P, P]) state = nextState(diag, state, verdictOf(t)).state;
    expect(state.phase).toBe('drill');
    state = noteIncidental(state, 'nb:kj', ['nb:y', 'nb:r']);
    expect(state.incidental).toEqual(['nb:r', 'nb:y']);
    expect(sessionFlags(stopSession(state, 'stopped').state)).toEqual(['nb:kj', 'nb:r', 'nb:y']);
  });

  it('a sound heard on the way and then rated in the same session is not flagged', () => {
    const plan = record(['nb:kj', 'nb:sj']);
    let state = noteIncidental(startState(plan), 'nb:kj', ['nb:sj']);
    for (const t of [P, P, P, M, M, M]) state = nextState(plan, state, verdictOf(t)).state;
    expect(soundOutcomes(state).map((o) => o.rating)).toEqual(['GOOD', 'AGAIN']);
    expect(sessionFlags(state)).toEqual([]);
  });

  it('a state stored before 13.5b has nothing heard on the way', () => {
    const { incidental: _gone, ...old } = startState(chosen('nb:kj'));
    expect(sessionFlags(old as SessionState)).toEqual([]);
    expect(noteIncidental(old as SessionState, 'nb:kj', ['nb:sj']).incidental).toEqual(['nb:sj']);
  });
});
