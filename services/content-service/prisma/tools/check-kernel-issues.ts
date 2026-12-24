import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  fromPersisted as errorCorrection,
  issues as errorCorrectionIssues,
  spans,
} from '@ssz/shared-kernel/error-correction';

import { gapFillViolations } from '../../src/modules/internal/application/queries/get-preflight/gap-fill-preflight.js';
import { readAloudViolations } from '../../src/modules/internal/application/queries/get-preflight/read-aloud-preflight.js';
import { sortIntoBucketsViolations } from '../../src/modules/internal/application/queries/get-preflight/sort-into-buckets-preflight.js';

/**
 * The publish preflight over seed data, for the templates that have no check script of
 * their own: gap fill, sort into buckets, error correction, read aloud.
 *
 *   npx tsx prisma/tools/check-kernel-issues.ts --file norsk-it
 *
 * Exit code 1 on a blocker.
 */
interface Exercise {
  key: string;
  template: string;
  instruction: string;
  content: unknown;
  expectedAnswers: unknown;
}

const fileFlag = process.argv.indexOf('--file');
const course = fileFlag === -1 ? 'norsk-it' : process.argv[fileFlag + 1];
const data = JSON.parse(
  readFileSync(join(process.cwd(), 'prisma', 'data', course, 'exercises.json'), 'utf-8'),
) as Record<string, Exercise[]>;

const count = (codes: string[]): string[] =>
  [...new Set(codes)].map((c) => `${c} × ${codes.filter((x) => x === c).length}`);

const CHECKS: Record<string, (ex: Exercise) => { blockers: string[]; warnings: string[] }> = {
  word_bank_gap_fill: (ex) => split(gapFillViolations({ id: ex.key, ...ex })),
  sort_into_buckets: (ex) => split(sortIntoBucketsViolations({ id: ex.key, ...ex })),
  read_aloud: (ex) => split(readAloudViolations({ id: ex.key, ...ex })),
  error_correction: (ex) => {
    const envelope = {
      id: ex.key,
      moduleId: '',
      title: ex.key,
      instructions: ex.instruction,
      updatedAt: '',
    };
    const document = errorCorrection(envelope, ex.content, ex.expectedAnswers);
    const found = errorCorrectionIssues(document);
    // A note hangs on the kernel's own span key; one written under another key is silently lost.
    const mute = document.items.flatMap((item) =>
      spans(item, document.check)
        .filter((span) => !span.note)
        .map((span) => `SPAN_NO_NOTE ${item.id} «${span.fix}»`),
    );
    return {
      blockers: count(found.filter((i) => i.level === 'blocker').map((i) => i.code)),
      warnings: [...count(found.filter((i) => i.level === 'warning').map((i) => i.code)), ...mute],
    };
  },
};

function split(found: { ruleCode: string; severity: string; detail?: string }[]) {
  const line = (v: { ruleCode: string; detail?: string }) => `${v.ruleCode} — ${v.detail ?? ''}`;
  return {
    blockers: found.filter((v) => v.severity === 'blocker').map(line),
    warnings: found.filter((v) => v.severity === 'warning').map(line),
  };
}

let checked = 0;
let blockerCount = 0;
for (const [section, exercises] of Object.entries(data)) {
  for (const ex of exercises) {
    const check = CHECKS[ex.template];
    if (check === undefined) continue;
    checked++;
    const { blockers, warnings } = check(ex);
    blockerCount += blockers.length;
    console.log(
      `${blockers.length > 0 ? '✗' : '✓'} ${course}/${section} ${ex.key} — ${ex.template}`,
    );
    for (const b of blockers) console.log(`    BLOCKER ${b}`);
    for (const w of warnings) console.log(`    warning ${w}`);
  }
}
console.log(`\n${checked} exercise(s) checked. ${blockerCount} blocker(s).`);
if (blockerCount > 0) process.exit(1);
