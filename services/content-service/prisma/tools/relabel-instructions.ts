/**
 * Repairs the language labels plan 100 found wrong in the data (session A3, steps 7–8).
 *
 *   npx tsx prisma/tools/relabel-instructions.ts            # dry run: the report, nothing written
 *   npx tsx prisma/tools/relabel-instructions.ts --apply    # writes, in one transaction
 *
 * Env: DATABASE_URL. Safe to repeat — a second run reports nothing to do.
 *
 * 1. Instructions labelled `en` whose text is not English (the web marked every instruction `en`,
 *    1.8-172; `fill-base-language.ts` already ran this pass once, this one catches rows old clients
 *    wrote since). The label follows the text (`guessTextLanguage`): і / ї / є / ґ → `uk`; ы / э / ъ / ё
 *    → `ru`; other Cyrillic → the exercise's own `source_language` when that is `uk` or `ru`, else
 *    `ru` and a line «unsure» (`--set <exerciseId>=<lang>` settles one by hand); Latin with Norwegian words or æ / ø / å → `nb`. The row's draft fields
 *    move with it. The label is a column of the row, so nothing else is rewritten.
 * 2. A clash — a row in that language already exists on the exercise. The `en` row is the same text
 *    (an echo of the author's edit, 1.8-172: the editor showed `ru` and saved to `en`) → deleted. It
 *    differs and is the newer one → its text, hint and overrides replace the existing row's, then it
 *    is deleted. It differs and is older → left, reported.
 * 3. `source_language` of every exercise whose instructions changed is read again: kept while it is
 *    still one of its instruction languages, else the only / earliest instruction's.
 * 4. Step 8: `vocabulary_item_translations.translation_language = 'ua'` → `uk` (a word that has `uk`
 *    already keeps it, the `ua` row is reported).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import {
  guessTextLanguage,
  normalizeLanguageCode,
} from '../../src/shared/language/explanation-language-rules.js';

const apply = process.argv.includes('--apply');
// `--set <exerciseId>=<lang>`: the owner's call on a text with no mark of its own.
const manual = new Map<string, string>(
  process.argv
    .flatMap((arg, i, all) => (all[i - 1] === '--set' ? [arg] : []))
    .map((pair) => pair.split('=') as [string, string]),
);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

interface InstructionRow {
  id: string;
  exercise_id: string;
  instruction_language: string;
  instruction_text: string;
  hint_text: string | null;
  text_overrides: unknown;
  created_at: Date;
  updated_at: Date;
  source_language: string | null;
}

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const short = (text: string): string => text.replace(/\s+/g, ' ').slice(0, 70);

async function main(): Promise<void> {
  const rows = await prisma.$queryRawUnsafe<InstructionRow[]>(
    `SELECT i.id, i.exercise_id, i.instruction_language, i.instruction_text, i.hint_text,
            i.text_overrides, i.created_at, i.updated_at, e.source_language
       FROM exercise_instructions i JOIN exercises e ON e.id = i.exercise_id`,
  );
  const byExercise = new Map<string, InstructionRow[]>();
  for (const row of rows) {
    const list = byExercise.get(row.exercise_id) ?? [];
    list.push(row);
    byExercise.set(row.exercise_id, list);
  }

  const relabels: Array<{ id: string; exerciseId: string; to: string; text: string; unsure: boolean }> = [];
  const merges: Array<{ enId: string; targetId: string; exerciseId: string; to: string; text: string }> = [];
  const drops: Array<{ id: string; exerciseId: string; to: string; text: string }> = [];
  const kept: Array<{ exerciseId: string; to: string; text: string }> = [];
  const touched = new Set<string>();

  for (const row of rows) {
    if (row.instruction_language !== 'en') continue;
    const guess = guessTextLanguage(row.instruction_text);
    if (guess.language === 'en') continue;

    // «Виконайте вправу» has no mark of its own: the exercise's language settles Cyrillic.
    let language: string = manual.get(row.exercise_id) ?? guess.language;
    let unsure = !guess.sure && !manual.has(row.exercise_id);
    if (unsure && /[\u0400-\u04FF]/.test(row.instruction_text) && (row.source_language === 'uk' || row.source_language === 'ru')) {
      language = row.source_language;
      unsure = false;
    }

    const sibling = (byExercise.get(row.exercise_id) ?? []).find(
      (other) => other.id !== row.id && other.instruction_language === language,
    );
    if (!sibling) {
      relabels.push({ id: row.id, exerciseId: row.exercise_id, to: language, text: short(row.instruction_text), unsure });
      touched.add(row.exercise_id);
      continue;
    }
    const identical =
      sibling.instruction_text === row.instruction_text &&
      (sibling.hint_text ?? null) === (row.hint_text ?? null) &&
      sameJson(sibling.text_overrides, row.text_overrides);
    if (identical) {
      drops.push({ id: row.id, exerciseId: row.exercise_id, to: language, text: short(row.instruction_text) });
      touched.add(row.exercise_id);
    } else if (row.updated_at > sibling.updated_at) {
      merges.push({ enId: row.id, targetId: sibling.id, exerciseId: row.exercise_id, to: language, text: short(row.instruction_text) });
      touched.add(row.exercise_id);
    } else {
      kept.push({ exerciseId: row.exercise_id, to: language, text: short(row.instruction_text) });
    }
  }

  // source_language: read again after the labels settle.
  const sourceFixes: Array<{ exerciseId: string; from: string | null; to: string }> = [];
  const gone = new Set([...drops.map((d) => d.id), ...merges.map((m) => m.enId)]);
  for (const exerciseId of touched) {
    const list = byExercise.get(exerciseId)!;
    const after = list
      .filter((row) => !gone.has(row.id))
      .map((row) => ({
        language: normalizeLanguageCode(relabels.find((r) => r.id === row.id)?.to ?? row.instruction_language),
        createdAt: row.created_at,
      }));
    const current = list[0].source_language;
    if (after.length === 0 || after.some((row) => row.language === current)) continue;
    const to = [...after].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0].language;
    sourceFixes.push({ exerciseId, from: current, to });
  }

  // Step 8: the wrong Ukrainian code.
  const ua = await prisma.$queryRawUnsafe<Array<{ id: string; vocabulary_item_id: string; has_uk: boolean }>>(
    `SELECT t.id, t.vocabulary_item_id,
            EXISTS (SELECT 1 FROM vocabulary_item_translations o
                     WHERE o.vocabulary_item_id = t.vocabulary_item_id AND o.translation_language = 'uk') AS has_uk
       FROM vocabulary_item_translations t WHERE t.translation_language = 'ua'`,
  );

  console.log(`\n# Plan 100 — relabel instructions (${apply ? 'APPLY' : 'dry run'})\n`);
  console.log(`## Relabelled: ${relabels.length}`);
  for (const r of relabels) console.log(`  en → ${r.to}${r.unsure ? '  (unsure)' : ''}  ${r.exerciseId}  «${r.text}»`);
  console.log(`## Duplicates of an existing row, deleted: ${drops.length}`);
  for (const r of drops) console.log(`  en = ${r.to}  ${r.exerciseId}  «${r.text}»`);
  console.log(`## Newer than the existing row, text moved then deleted: ${merges.length}`);
  for (const r of merges) console.log(`  en → ${r.to}  ${r.exerciseId}  «${r.text}»`);
  console.log(`## Clashes left as they are (en older and different): ${kept.length}`);
  for (const r of kept) console.log(`  ${r.exerciseId}  ${r.to}  «${r.text}»`);
  console.log(`## source_language read again: ${sourceFixes.length}`);
  for (const r of sourceFixes) console.log(`  ${r.exerciseId}  ${r.from} → ${r.to}`);
  console.log(`## Translations 'ua' → 'uk': ${ua.length} (${ua.filter((u) => u.has_uk).length} with a 'uk' already: dropped)`);

  if (!apply) {
    console.log('\nDry run — nothing written. Run with --apply to write.');
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const r of relabels) {
        await tx.$executeRawUnsafe(
          `UPDATE exercise_instructions SET instruction_language = $1 WHERE id = $2::uuid AND instruction_language = 'en'`,
          r.to,
          r.id,
        );
      }
      for (const m of merges) {
        await tx.$executeRawUnsafe(
          `UPDATE exercise_instructions t
              SET instruction_text = s.instruction_text, hint_text = s.hint_text, text_overrides = s.text_overrides,
                  draft_instruction_text = s.draft_instruction_text, draft_hint_text = s.draft_hint_text,
                  draft_text_overrides = s.draft_text_overrides, draft_updated_at = s.draft_updated_at,
                  updated_at = now()
             FROM exercise_instructions s
            WHERE t.id = $1::uuid AND s.id = $2::uuid`,
          m.targetId,
          m.enId,
        );
      }
      for (const id of [...drops.map((d) => d.id), ...merges.map((m) => m.enId)]) {
        await tx.$executeRawUnsafe(`DELETE FROM exercise_instructions WHERE id = $1::uuid AND instruction_language = 'en'`, id);
      }
      for (const s of sourceFixes) {
        await tx.$executeRawUnsafe(`UPDATE exercises SET source_language = $1 WHERE id = $2::uuid`, s.to, s.exerciseId);
      }
      for (const u of ua) {
        if (u.has_uk) await tx.$executeRawUnsafe(`DELETE FROM vocabulary_item_translations WHERE id = $1::uuid`, u.id);
        else
          await tx.$executeRawUnsafe(
            `UPDATE vocabulary_item_translations SET translation_language = 'uk' WHERE id = $1::uuid`,
            u.id,
          );
      }
    },
    { timeout: 60_000 },
  );
  console.log('\nWritten.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
