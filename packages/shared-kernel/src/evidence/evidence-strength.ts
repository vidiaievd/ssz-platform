/**
 * Lives in the kernel rather than in learning-service because two services now need the
 * same judgement and neither may hold a second copy of it: learning-service clamps the
 * rating it sends to FSRS, and analytics weighs the same attempt into the mastery profile
 * (plan 55 §3.9 rule 2). A weight table invented next to the projection would drift from
 * the ceilings here within one plan.
 *
 * The two types below are mirrored rather than imported: the kernel deliberately depends
 * on nothing, so `@ssz/contracts` cannot be reached from here. They are structurally the
 * same shapes, and each service passes its own.
 */

/** The FSRS rating vocabulary — `ReviewRating` in learning-service. */
export type ReviewRatingValue = 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';

/** `AnswerForm` from `@ssz/contracts` — how the answer was produced. */
export interface AnswerForm {
  mode: 'bank' | 'free';
  bankSize: number | null;
  wordsConsumed: boolean;
}

/**
 * How much knowledge one successful answer actually proves (plan 36 §B.1).
 *
 * This is **not** a weight on the exercise and not a multiplier on points. FSRS
 * models memory of one item, and the rating is a signal for "how easily did it come
 * back". So the right lever is a *ceiling on the rating by the form of the answer*:
 * scoring 100 by picking a word out of five given ones is not the same evidence as
 * scoring 100 by typing it from memory, and today both land on EASY.
 *
 * The asymmetry is the part that is easy to forget: **on failure it runs the other
 * way.** Getting it wrong while choosing from five given words is a strong signal of
 * not knowing — the hint was as large as it gets. Getting it wrong while typing it
 * out can happen to someone who knows the word perfectly well: a typo, `kj` against
 * `skj`, a doubled consonant. Hence:
 *
 *   - weak form: success means little, failure means a lot;
 *   - strong form: success means a lot, failure means less than it looks.
 *
 * The ceilings below are a judgement, not a measurement. They are deliberately set
 * from the head and refined against the telemetry of §A.1 — a system with ceilings
 * guessed at is still closer to the truth than today's, which has none at all.
 */
export interface EvidenceStrength {
  /** The highest rating a success may be reported as. */
  successCap: ReviewRatingValue;
  /** The lowest rating a failure may be reported as. */
  failureFloor: ReviewRatingValue;
}

/** AGAIN < HARD < GOOD < EASY. Clamping needs an order; FSRS itself does not. */
const RATING_ORDER: readonly ReviewRatingValue[] = ['AGAIN', 'HARD', 'GOOD', 'EASY'];

export function ratingRank(rating: ReviewRatingValue): number {
  return RATING_ORDER.indexOf(rating);
}

/**
 * No clamping in either direction — the identity, used wherever the form is unknown.
 *
 * Every event published before §5.4 of plan 35, and every template that still cannot
 * describe its answer form, lands here and is rated exactly as it is today. That is
 * what keeps the scale additive rather than a migration.
 */
const UNCLAMPED: EvidenceStrength = { successCap: 'EASY', failureFloor: 'AGAIN' };

/**
 * Produced the answer from nothing: typed out, spoken, written. Nothing narrowed the
 * options and the word's form had to be recalled, not recognised — so success may
 * reach the top, and failure is held off the floor because it may only be a slip.
 */
const FREE_PRODUCTION: EvidenceStrength = { successCap: 'EASY', failureFloor: 'HARD' };

/**
 * Chose from a closed set of a handful. Some of the answer was given: the word's form
 * is on screen and there is nothing to spell. Success caps at GOOD; failure gets no
 * mercy, since the hint was already there.
 */
const CLOSED_SET: EvidenceStrength = { successCap: 'GOOD', failureFloor: 'AGAIN' };

/**
 * Chose from two or three, matched the last remaining pair, or reached the tail of a
 * bank that is spent as it goes. At this width the answer is as much arithmetic as
 * recall, and the last pair — like the last word of a spent bank — is correct by
 * construction. Success barely counts.
 *
 * `HARD` rather than nothing at all: the weakest success FSRS has a word for. Whether
 * evidence this thin should move a card *at all* is left open (plan 36, question 2);
 * this only stops it counting as recall.
 */
const NEAR_CERTAIN: EvidenceStrength = { successCap: 'HARD', failureFloor: 'AGAIN' };

/**
 * Above this many options, choosing stops being mostly elimination. Under it, a
 * correct answer says more about the size of the set than about the learner.
 */
const NEAR_CERTAIN_BANK_SIZE = 3;

/**
 * Typed from nothing, and a failure already stripped of its slips — plan 68.
 *
 * The same value as `UNCLAMPED`, and deliberately not the same constant: that one is "we
 * cannot tell", this one is a judgement. Success may reach the top for the reason it may
 * under FREE_PRODUCTION — nothing is offered, so nothing is reached by elimination. The
 * floor is where the two part. FREE_PRODUCTION holds a failure off AGAIN because it may
 * only be a slip; a type that names its errors by class has already taken the slips out
 * before the verdict is reached — a typo or a misplaced comma is counted the way the
 * author's marking rules say, and a focus word is never «almost right». What still fails
 * after that is the form not known, and gets no mercy.
 */
const NOTHING_OFFERED: EvidenceStrength = { successCap: 'EASY', failureFloor: 'AGAIN' };

/**
 * The scale by template, for the types that cannot describe their answer form.
 *
 * Covers all twelve types of the audit (plan 34) rather than gap-fill alone — that is
 * why this is its own plan. Settling the scale inside each per-type plan would mean
 * reopening the same question twelve times, and any type whose plan stayed silent
 * would quietly keep rating itself as strong evidence.
 *
 * Every future plan that touches an exercise type owes this table a row.
 */
const BY_TEMPLATE: Readonly<Record<string, EvidenceStrength>> = {
  // Still the strongest evidence after plan 51, and now for the reason the row always
  // gave: the answer is produced from nothing — one to three sentences in the learner's
  // own words, with nothing on screen to copy from. What changed is the checking. The
  // old form matched the line against a list of accepted strings; the new one asks
  // whether the things the answer had to say were said, an element at a time, by anchor
  // phrase now and by AI later, with a teacher last. So coverage is not the same fact as
  // a word recalled correctly: an element can go uncovered because the learner said it
  // in a phrasing the key does not list, which is a gap in the key rather than in the
  // memory. That is what the floor is for — a `partial` scores low enough for
  // `scoreToRating` to call AGAIN, and HARD is where it lands instead, so an incomplete
  // answer does not reset an interval it never disproved. The cap stays at the top.
  short_answer: FREE_PRODUCTION,
  // Still the strongest evidence after plan 50, and for a slightly different reason: the
  // answer is now a whole text a teacher reads and marks against a rubric, not a line
  // matched against a key. Nothing narrows it and nothing is machine-scored, so the cap
  // stays at the top; the floor stays off AGAIN because a rubric can fail a text on
  // structure or length while every word in it was recalled correctly. The checklist
  // ticks the runner sends alongside the text are self-report and rate nothing.
  writing_task: FREE_PRODUCTION,
  // Still typed from nothing after plan 42, only a set of sentences at a time rather than
  // one — the form of the answer did not change, so neither does the row. One soft edge:
  // an exercise with `dir: "both"` is stored under this code, so its target→explain
  // sentences are rated here rather than by the row below. Not worth a code of its own
  // until `both` is split out for analytics.
  translate_to_target: FREE_PRODUCTION,
  // Typed from memory. Superseded by word_bank_gap_fill, which reports its form
  // directly; kept for events still carrying the old code.
  fill_in_blank: FREE_PRODUCTION,
  // Finding the error is genuine recall, and the correction is written out. Failing
  // may still be a slip in the correction rather than blindness to the error.
  error_correction: FREE_PRODUCTION,

  // Into the learner's own language: comprehension rather than production. Real, but
  // it never shows they could produce the target form. Failure is held off the floor
  // because the answer is typed and typos are the learner's own language's problem.
  translate_from_target: { successCap: 'GOOD', failureFloor: 'HARD' },

  // Some of the answer is given. The words are on screen; the recall is which one.
  //
  // Plan 53 kept the rating and replaced the ground under `multiple_choice`. A question
  // is now one of a set played against the server, and the author may hand out a second
  // try and a 50/50 that removes wrong options: a success can therefore be arrived at by
  // elimination rather than recalled, and the event that reaches here reports only where
  // the learner ended up, not how many tries it took. That is a weaker argument than the
  // sentence above, not a stronger one — the same caveat plan 52 wrote onto
  // `sentence_schema` and plan 49 onto `match_pairs` — and it pushes down, while
  // CLOSED_SET is already the cautious end of recognition. So the row stands; it is here
  // by decision, not by oversight. The two codes below still hold the plain reading.
  multiple_choice: CLOSED_SET,
  multiple_choice_group: CLOSED_SET,
  word_bank_fill: CLOSED_SET,

  // Also closed, but not for the sentence above: the recall here is *where* a piece goes
  // and in what order, not which word it is. Plan 52 loosened the set in two ways without
  // changing the rating — the bank may carry distractors, so what is on screen is no
  // longer exactly the answer; and a sentence may be checked as often as the learner
  // likes, so a success can be converged on by trying, the same caveat that costs
  // `match_pairs` its old argument below. Both push down rather than up, and CLOSED_SET
  // is already the cautious end of recognition.
  sentence_schema: CLOSED_SET,

  // Elimination does most of the work: the last line is free.
  text_order: NEAR_CERTAIN,

  // Still NEAR_CERTAIN, but no longer for the old reason. Plan 49 gave the pool its own
  // distractors, so the last slot is not correct by construction any more. What replaced
  // that argument is weaker evidence, not stronger: a check is partial and unlimited, so
  // a learner can converge on the right grid by trying, and the event that reaches here
  // reports the state they converged to. Until an attempt says how many checks it took,
  // a success here is worth about what elimination used to be worth.
  match_pairs: NEAR_CERTAIN,

  // Plan 66. Every bucket is on screen with its label, and the learner chooses one: the
  // plain reading of CLOSED_SET — success caps at GOOD, and a wrong bucket is a direct
  // statement that the feature is missing, so failure gets no mercy. The handoff asks for
  // exactly this pair ("success ceiling medium, failure floor strong").
  //
  // Two caveats push it down, the same direction as the notes above, and they are
  // expressed per attempt rather than here: the «N igjen» counter turns the tail into
  // arithmetic, and a board with most items in one bucket is passed by dumping. The engine
  // reads both off the document and sends `lowered` (below) — the row stays the honest
  // reading of an ordinary board. Not NEAR_CERTAIN although two or three buckets is a small
  // set: unlike a spent bank, every item is decided on its own, and the set does not shrink
  // as the board fills.
  sort_into_buckets: CLOSED_SET,

  // Plan 67. The handoff asks for the same pair as sorting ("success ceiling medium, failure
  // floor strong"), and for the same reason: a missed form is direct evidence the learner
  // cannot see it in running text, which no gap-fill shows. Not NEAR_CERTAIN although the
  // answer is on screen: the candidate set is every word of the passage and it does not
  // shrink as marks are placed. The two deliveries that let the score be reached without
  // noticing — «Det er N å finne», and no cost for an extra mark — are read off the document
  // by the engine and sent as `lowered`; the row stays the reading of an ordinary exercise.
  highlight_in_text: CLOSED_SET,

  // Plan 68. The handoff asks for "success ceiling strong, failure floor strong": nothing is
  // offered, so neither outcome can be reached by elimination, and the classifier has
  // already told a slip from a miss — see NOTHING_OFFERED. The verdict this rates is the
  // first check of each sentence; later tries change the learner's screen, not the record.
  // Two deliveries hand part of it over — the word counter, which catches a dropped `og`
  // before the check, and a transcript that is not held back until after it — and the engine
  // reads both off the document (`ceilingCause`) and sends `lowered`: strong to medium.
  dictation: NOTHING_OFFERED,

  // Plan 69. The handoff asks for "typing: ceiling high, floor medium": the form is spelled into
  // an empty cell with nothing on offer, so a success may reach the top, and a failure is held
  // off AGAIN because a wrong ending can be a slip of the keyboard — near-misses are named, not
  // forgiven, so unlike `dictation` the slips are still inside the verdict. The verdict this rates
  // is the first check of each cell; later checks change the screen, not the record.
  // The bank half ("ceiling medium, floor low") is not a second row: the engine sends
  // `answerForm` for this type, and the form wins over the row — CLOSED_SET, or NEAR_CERTAIN for
  // a bank of three or fewer. The forms may be reused, so the bank does not shrink as it is spent.
  // The first-letter hint hands part of the answer over and is sent as `lowered` (decision Q3-A).
  inflection_table: FREE_PRODUCTION,

  // Plan 70. Speech, which nothing machine-grades: every verdict is a teacher's. The handoff asks
  // for two scales — a monologue or a dialogue "ceiling high, floor medium" (unscripted speech is
  // the strongest evidence the platform collects, and a weak recording can be nerves), a reading
  // aloud "ceiling medium, floor low" (a clean reading proves decoding, not production). The row
  // is the first; the engine sends `lowered` on a reading, which brings the ceiling to medium as
  // asked and leaves the floor at medium rather than low — the one place this falls short of the
  // handoff, since a row cannot depend on the document (decision Q6-A).
  // Read this row knowing how little it does here: learning-service does not clamp a person's
  // verdict at all (`reviewOutcome`, plan 63 §4 — a teacher has already removed the doubt the
  // ceilings exist for), so for this type it rates only atoms in the `context` role.
  read_aloud: FREE_PRODUCTION,

  // Plan 72. The handoff asks for "success ceiling low, failure floor high" (DECISIONS §7): picking
  // the word heard out of two or three proves the ear separates the sounds and nothing about
  // production or meaning — a coin flip gets half of them — while a miss is direct evidence the
  // distinction is not heard. That is NEAR_CERTAIN exactly. The engine sends no `answerForm` for
  // this type on purpose: a form would win over the row and, with «all words» as buttons, lift the
  // ceiling to CLOSED_SET — the handoff holds it low whatever the number of buttons.
  minimal_pairs: NEAR_CERTAIN,
  // Plan 73. The handoff asks for "success ceiling medium, failure floor low" (DECISIONS §6): a
  // filled form proves the learner can sift a notice of this genre for facts — enough to carry a
  // listening unit, not comprehension — so success caps at GOOD; and one missed cell can be one
  // digit heard wrong under time pressure, so a failure is held off AGAIN. «Low» on this scale would
  // be GOOD, a floor equal to the ceiling: every rated attempt GOOD, and since the verdicts arrive
  // per cell (`gapResults`), no cell would ever come back sooner for being wrong. HARD is the
  // nearest reading that still tells the two apart (decision Q1-A) — the pair `translate_from_target`
  // already holds. No `answerForm` and no `lowered`: nothing about the delivery hands an answer over.
  information_transfer: { successCap: 'GOOD', failureFloor: 'HARD' },

  // Plan 86, step 13.5. A pronunciation session — a probe the engine builds from the learner's
  // weak sounds — rates each sound itself, from takes measured by native thresholds, and sends
  // the rating as the sound's gap (Q28). Success stops at GOOD: the best a session says is
  // «passed on the first measured take», and a machine nobody checks does not get to call a
  // sound effortless. Failure may reach AGAIN, because the doubt the floor exists for — one
  // noisy take, a slip — is already taken out before the verdict: the session calls a sound
  // AGAIN only after two measured misses, and a take it could not measure is no miss at all.
  // See `ratesAtomsItself` — the modality does not lift this floor back to HARD.
  sound_session: { successCap: 'GOOD', failureFloor: 'AGAIN' },
};

/**
 * Templates whose per-atom verdicts already carry their own evidence rules (plan 86, step 13.5).
 *
 * For these the row above is the whole reading of an atom in `focus`: the modality's floor
 * («a wrong string may be a misspelling») restates a doubt the template settled before it
 * named the verdict, and applying it again would turn every lapse the template measured into a
 * HARD. A `context` atom is still flattened — the role is not the template's to overrule.
 */
const RATES_ATOMS_ITSELF: ReadonlySet<string> = new Set(['sound_session']);

export function ratesAtomsItself(templateCode: string | null | undefined): boolean {
  return typeof templateCode === 'string' && RATES_ATOMS_ITSELF.has(templateCode);
}

/**
 * A model read the answer and ruled on it, and no person did (plan 79 §2.1, decision Q1).
 *
 * A teacher's verdict is not clamped at all — learning-service lets it through, because the
 * doubt the ceilings exist for is exactly what a person removes. A model's verdict removes
 * some of that doubt and adds its own: it can be confidently wrong, and it can be wrong the
 * same way many times over. So it counts, and with both ends held toward the middle:
 *
 *   - a success stops at GOOD — recalled, not effortlessly so; the interval grows, but the
 *     learner does not leap ahead on a judgement nobody checked;
 *   - a failure stops at HARD — no lapse. Resetting a card is the most expensive thing a
 *     rating can do, and only a person or a closed machine check may do it.
 *
 * Applied on top of the form's or the template's reading (`weaker`), never instead of it.
 * The worst a mistaken model can do is move a card a little faster or slower than it
 * should — the cost decision Q2's gate (plan 79) was sized against.
 */
const AI_VERDICT: EvidenceStrength = { successCap: 'GOOD', failureFloor: 'HARD' };

/**
 * Where a model's reading is weaker than the default above, by template.
 *
 * An essay is the hardest thing on the platform for a model to judge — content, task and
 * structure are read, not matched — so a success on its word proves no more than that the
 * text was written: HARD. Every template not listed here takes `AI_VERDICT`.
 */
const AI_VERDICT_BY_TEMPLATE: Readonly<Record<string, EvidenceStrength>> = {
  writing_task: { successCap: 'HARD', failureFloor: 'HARD' },
};

/**
 * The learner confirmed a rating after a model suggested one (plan 91, 1.8-91, OQ-141 (в)).
 *
 * A self-study learner on a plan with advisory review reads the model's remarks and its
 * suggested GOOD / HARD / AGAIN beside the author's answer, then picks the rating
 * themselves. That pick is weaker than a plain self-rating in one way: it was made with
 * the model's choice already highlighted, so a success may be the model's word taken on
 * trust. Hence the weaker of the two claims (decision 2):
 *
 *   - a success stops at GOOD — the model's own ceiling (`AI_VERDICT`). The essay row of
 *     `AI_VERDICT_BY_TEMPLATE` is **not** applied (decision 6): it stands for a model's verdict
 *     with no person behind it, and here a person stands behind the rating;
 *   - a failure is not held off a lapse — AGAIN reaches FSRS only when the learner chose it
 *     (the model's AGAIN is never preselected), and then it is their own admission, read as a
 *     plain self-rating is.
 *
 * Today a self-rating takes no EASY and this ceiling is GOOD, so the clamp leaves every
 * confirmed rating as it is: the card moves exactly as under a plain self-rating. It is
 * applied anyway, so that an EASY button or a tighter row later cannot slip through unseen.
 *
 * Used directly with `clampByEvidence`, never through `evidenceStrength`: a learner's own
 * rating bypasses the form's scale (it is a person's word on the whole answer), so the form
 * and template rows do not apply here either.
 */
export const ADVISORY_CONFIRMED: Readonly<EvidenceStrength> = Object.freeze({
  successCap: AI_VERDICT.successCap,
  failureFloor: 'AGAIN',
});

/**
 * Whether the type has a row of its own, as opposed to falling through to `UNCLAMPED`.
 *
 * Asked by the test that holds every type of the skills table to a row here: a row whose
 * value happens to equal the fallback (`dictation`) would otherwise be deletable unseen.
 */
export function hasTemplateRow(templateCode: string): boolean {
  return Object.prototype.hasOwnProperty.call(BY_TEMPLATE, templateCode);
}

export interface EvidenceInput {
  /** How the answer was produced, when the template can say. Takes precedence. */
  answerForm?: AnswerForm | null;
  /** Falls back to the type of exercise when there is no form to read. */
  templateCode?: string | null;
  /** 1-based position of this gap in its block, where the attempt is graded per gap. */
  gapPosition?: number | null;
  /**
   * The exercise was delivered in a way that hands part of the answer over, so a success
   * proves one step less than its form says (plan 66, decision Q2-B).
   *
   * Set by the engine from the document, never from the client's word: by
   * `sort_into_buckets` when the «N igjen» counter was on or the board was skewed, and by
   * `highlight_in_text` when the expected count was shown or extra marks cost nothing, and by
   * `dictation` when the word counter was on or the transcript was not held back, and by
   * `inflection_table` when the key's first letter was shown in the empty cells. Lowers
   * the success ceiling only — a failure says what it said — and never below HARD, the
   * weakest success FSRS has a word for: a ceiling of AGAIN would turn a recalled item
   * into a lapse. Absent on every event before plan 66, which therefore rates unchanged.
   */
  lowered?: boolean | null;
  /**
   * Who ruled on a reviewed answer (plan 79 §2.1). Only `'ai'` changes anything here: it
   * narrows the result by `AI_VERDICT`. A teacher's verdict is let through unclamped by the
   * consumer before it ever reaches this table, and a machine-checked answer has no
   * reviewer. Absent on every event before plan 79, which therefore rates unchanged.
   */
  reviewedBy?: 'teacher' | 'ai' | null;
}

/**
 * How many words were still on offer by the time this gap came round (plan 36 §B.3).
 *
 * When each word may be used once, spending one narrows what is left: with five words
 * over five gaps, the fifth gap has exactly one word to put in it and is filled
 * correctly by anyone still awake. The evidence decays across the block, to nothing
 * at the end — so the bank the scale should read is the remaining one, not the
 * original.
 *
 * Position here is position in the document, because that is what the attempt reports;
 * a learner who answers the easy gaps first narrows the bank in their own order, not
 * this one. The approximation is deliberate: the direction is right for everyone, and
 * carrying an answering order through the event to sharpen it is not worth the field.
 */
function remainingBankSize(form: AnswerForm, gapPosition: number | null | undefined): number | null {
  if (form.bankSize === null) return null;
  if (!form.wordsConsumed || !gapPosition || gapPosition < 1) return form.bankSize;
  return Math.max(1, form.bankSize - (gapPosition - 1));
}

/**
 * The ceiling and floor for one attempt.
 *
 * The form wins over the template wherever both are present: after gap-fill was
 * merged into one template, `templateCode` no longer distinguishes choosing a word
 * from typing it, and the form is the only thing that does.
 */
export function evidenceStrength(input: EvidenceInput): EvidenceStrength {
  const fromForm = fromFormOrTemplate(input);
  const strength = input.lowered === true ? lowerCeiling(fromForm) : fromForm;
  if (input.reviewedBy !== 'ai') return strength;
  const byModel = (input.templateCode && AI_VERDICT_BY_TEMPLATE[input.templateCode]) || AI_VERDICT;
  return weaker(strength, byModel);
}

/**
 * The weaker of two claims, read separately in each direction.
 *
 * Nothing here may make evidence stronger than one of its sources says it is: a
 * success is capped by the lowest cap, and a failure lifted to the highest floor.
 * Where the axes agree this changes nothing; where they disagree — a modality of
 * `recall` on a template whose form says a bank was on screen, which is a document
 * describing itself two ways — it believes the cautious half of each.
 */
export function weaker(a: EvidenceStrength, b: EvidenceStrength): EvidenceStrength {
  return {
    successCap: ratingRank(b.successCap) < ratingRank(a.successCap) ? b.successCap : a.successCap,
    failureFloor: ratingRank(b.failureFloor) > ratingRank(a.failureFloor) ? b.failureFloor : a.failureFloor,
  };
}

/** One step down the success ceiling, stopping at HARD. The floor is untouched. */
function lowerCeiling(strength: EvidenceStrength): EvidenceStrength {
  const rank = Math.max(ratingRank('HARD'), ratingRank(strength.successCap) - 1);
  return { ...strength, successCap: RATING_ORDER[rank] ?? strength.successCap };
}

function fromFormOrTemplate(input: EvidenceInput): EvidenceStrength {
  const form = input.answerForm;

  if (form) {
    if (form.mode === 'free') return FREE_PRODUCTION;
    // A bank of two or three is a coin toss with extra steps, whatever the template —
    // and a spent bank shrinks to that on its own, part-way down a long block.
    const remaining = remainingBankSize(form, input.gapPosition);
    if (remaining !== null && remaining <= NEAR_CERTAIN_BANK_SIZE) return NEAR_CERTAIN;
    return CLOSED_SET;
  }

  if (input.templateCode) {
    return BY_TEMPLATE[input.templateCode] ?? UNCLAMPED;
  }

  return UNCLAMPED;
}

/**
 * The rating that should actually reach FSRS, given how the answer was produced.
 *
 * `AGAIN` is the split between success and failure, because that is what it means to
 * FSRS: `AGAIN` is a lapse, and `HARD`/`GOOD`/`EASY` all say the item was recalled,
 * only with differing effort. So a lapse gets lifted to the floor, and everything
 * else gets held down to the ceiling.
 *
 * The clamp only ever moves a rating *toward* the middle. It cannot invent an `EASY`
 * out of a `HARD`, and it cannot turn a recalled item into a lapse.
 */
export function clampByEvidence(
  rating: ReviewRatingValue,
  strength: EvidenceStrength,
): ReviewRatingValue {
  if (rating === 'AGAIN') {
    return ratingRank(strength.failureFloor) > ratingRank(rating) ? strength.failureFloor : rating;
  }
  return ratingRank(strength.successCap) < ratingRank(rating) ? strength.successCap : rating;
}
