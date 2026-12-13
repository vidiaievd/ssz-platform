/**
 * Advisory review of self-study work (plan 91, 1.8-91, step 5).
 *
 * A Student+ learner hands in free-form work; a model reads it and suggests GOOD / HARD /
 * AGAIN; the learner's own rating is what reaches memory. Two things are measured here:
 *
 *   - **agreement** — of the ratings given beside a suggestion, how many took the suggested
 *     button (per template × model, with the full suggested × chosen table);
 *   - **unconfirmed** — work handed in for a review and never rated. Memory stays silent on it
 *     (decision 5): if the share is large, the decision is to be revisited.
 *
 * Both counters sit on the hand-in day, so a rating given days later still meets its request.
 * The newest days read as more unconfirmed than they will end up: learners have not rated yet.
 * Nothing here feeds the review gate (decision 3: a confirmation is biased by the preselection).
 */

export type AdvisoryRating = 'GOOD' | 'HARD' | 'AGAIN';

const RATINGS: readonly AdvisoryRating[] = ['GOOD', 'HARD', 'AGAIN'];

/** One increment of `ai_advisory_agreement_daily`. */
export interface AdvisoryFold {
  day: string;
  templateCode: string | null;
  modelId: string | null;
  promptVersion: string | null;
  suggestedRating: AdvisoryRating | null;
  chosenRating: AdvisoryRating | null;
  column: 'requested' | 'rated';
}

const REQUESTED = 'exercise.attempt.advisory_requested';
const COMPLETED = 'exercise.attempt.completed';

/**
 * What an event adds, or null when it adds nothing — every `attempt.completed` that is not a
 * learner's rating of work a review was asked for (the queue sees them all), or one this fold
 * cannot read.
 */
export function advisoryFoldOf(routingKey: string, payload: unknown): AdvisoryFold | null {
  if (!isRecord(payload)) return null;

  if (routingKey === REQUESTED) {
    const day = dayOf(payload['submittedAt']);
    if (day === null) return null;
    return {
      day,
      templateCode: stringOrNull(payload['templateCode']),
      modelId: null,
      promptVersion: null,
      suggestedRating: null,
      chosenRating: null,
      column: 'requested',
    };
  }

  if (routingKey === COMPLETED) {
    if (payload['selfRated'] !== true || payload['advisoryRequested'] !== true) return null;
    // The hand-in day: a self-rating's event is dated by the hand-in (`attemptedAt`).
    const day = dayOf(payload['attemptedAt']);
    const chosen = chosenRatingOf(payload['score']);
    if (day === null || chosen === null) return null;

    const suggestion = isRecord(payload['aiSuggestion']) ? payload['aiSuggestion'] : null;
    const suggested = suggestion && isRating(suggestion['rating']) ? suggestion['rating'] : null;
    return {
      day,
      templateCode: stringOrNull(payload['templateCode']),
      modelId: suggested ? stringOrNull(suggestion!['modelId']) : null,
      promptVersion: suggested ? stringOrNull(suggestion!['promptVersion']) : null,
      suggestedRating: suggested,
      chosenRating: chosen,
      column: 'rated',
    };
  }

  return null;
}

/**
 * The learner's button from the score the engine gives a self-rating (90 / 70 / 0), read with
 * learning's bands so a changed score does not drop ratings on the floor.
 */
export function chosenRatingOf(score: unknown): AdvisoryRating | null {
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) return null;
  if (score < 60) return 'AGAIN';
  if (score < 80) return 'HARD';
  return 'GOOD';
}

/** One stored row, as the readout takes it. */
export interface AdvisoryAgreementRow {
  templateCode: string | null;
  modelId: string | null;
  suggestedRating: string | null;
  chosenRating: string | null;
  requested: number;
  rated: number;
}

export interface AdvisoryCounts {
  /** Reviews asked for at hand-in. */
  requested: number;
  /** Of that work, rated by the learner — with a suggestion on screen or not. */
  rated: number;
  /** Rated before a review was ready, or with none coming (failed, refused, late). */
  ratedWithoutSuggestion: number;
  /** Rated beside a suggestion. */
  confirmed: number;
  /** Of `confirmed`, the learner took the suggested button. */
  agreed: number;
  /** requested − rated, never below zero. */
  unconfirmed: number;
  /** unconfirmed / requested, four places; null with nothing requested. */
  unconfirmedRate: number | null;
  /** agreed / confirmed, four places; null with nothing confirmed. */
  agreementRate: number | null;
}

export interface AdvisoryMatrixCell {
  suggested: AdvisoryRating;
  chosen: AdvisoryRating;
  count: number;
}

export interface AdvisoryModelGroup {
  modelId: string | null;
  confirmed: number;
  agreed: number;
  agreementRate: number | null;
  /** Every suggested × chosen pair seen, GOOD → AGAIN order on both axes. */
  matrix: AdvisoryMatrixCell[];
}

export interface AdvisoryTemplateGroup extends AdvisoryCounts {
  templateCode: string | null;
  models: AdvisoryModelGroup[];
}

export interface AdvisoryAgreement {
  totals: AdvisoryCounts;
  templates: AdvisoryTemplateGroup[];
}

export function aggregateAdvisoryAgreement(rows: AdvisoryAgreementRow[]): AdvisoryAgreement {
  const totals = emptyCounts();
  const templates = new Map<
    string,
    { templateCode: string | null; counts: AdvisoryCounts; models: Map<string, ModelAcc> }
  >();

  for (const row of rows) {
    const key = row.templateCode ?? '\u0000';
    let template = templates.get(key);
    if (!template) {
      template = { templateCode: row.templateCode, counts: emptyCounts(), models: new Map() };
      templates.set(key, template);
    }
    const suggested = isRating(row.suggestedRating) ? row.suggestedRating : null;
    const chosen = isRating(row.chosenRating) ? row.chosenRating : null;

    for (const counts of [totals, template.counts]) {
      counts.requested += row.requested;
      counts.rated += row.rated;
      if (suggested && chosen) {
        counts.confirmed += row.rated;
        if (suggested === chosen) counts.agreed += row.rated;
      } else {
        counts.ratedWithoutSuggestion += row.rated;
      }
    }

    if (suggested && chosen && row.rated > 0) {
      const modelKey = row.modelId ?? '\u0000';
      let model = template.models.get(modelKey);
      if (!model) {
        model = { modelId: row.modelId, cells: new Map() };
        template.models.set(modelKey, model);
      }
      const cell = `${suggested}|${chosen}`;
      model.cells.set(cell, (model.cells.get(cell) ?? 0) + row.rated);
    }
  }

  return {
    totals: finish(totals),
    templates: [...templates.values()]
      .map(({ templateCode, counts, models }) => ({
        templateCode,
        ...finish(counts),
        models: [...models.values()].map(finishModel).sort((a, b) => b.confirmed - a.confirmed),
      }))
      .sort((a, b) => b.requested - a.requested || (a.templateCode ?? '').localeCompare(b.templateCode ?? '')),
  };
}

interface ModelAcc {
  modelId: string | null;
  cells: Map<string, number>;
}

function finishModel(model: ModelAcc): AdvisoryModelGroup {
  const matrix: AdvisoryMatrixCell[] = [];
  let confirmed = 0;
  let agreed = 0;
  for (const suggested of RATINGS) {
    for (const chosen of RATINGS) {
      const count = model.cells.get(`${suggested}|${chosen}`) ?? 0;
      if (count === 0) continue;
      matrix.push({ suggested, chosen, count });
      confirmed += count;
      if (suggested === chosen) agreed += count;
    }
  }
  return { modelId: model.modelId, confirmed, agreed, agreementRate: rate(agreed, confirmed), matrix };
}

function emptyCounts(): AdvisoryCounts {
  return {
    requested: 0,
    rated: 0,
    ratedWithoutSuggestion: 0,
    confirmed: 0,
    agreed: 0,
    unconfirmed: 0,
    unconfirmedRate: null,
    agreementRate: null,
  };
}

function finish(c: AdvisoryCounts): AdvisoryCounts {
  const unconfirmed = Math.max(0, c.requested - c.rated);
  return {
    ...c,
    unconfirmed,
    unconfirmedRate: rate(unconfirmed, c.requested),
    agreementRate: rate(c.agreed, c.confirmed),
  };
}

function rate(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : null;
}

function isRating(value: unknown): value is AdvisoryRating {
  return RATINGS.includes(value as AdvisoryRating);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function dayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString().slice(0, 10);
}
