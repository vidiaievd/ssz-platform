/**
 * Checks every listening task that borrows a lesson's narration (`audio.source: 'lesson'`) in a
 * course's seed data, resolved exactly as the seed resolves it (`prisma/lesson-audio.ts`, plan 91
 * step 1a.6), and the narration-keeping rule the seed applies to lesson bodies.
 *
 * Per task:
 * 1. **The key names a lesson file** — a typo would otherwise fail the seed half-way.
 * 2. **The kernel finds a clip and no audio issue** — `hasClip` on the resolved block and an
 *    empty `audioIssues` (no `AUD_NO_CLIP`, no `AUD_NO_TRANSCRIPT`, no `AUD_NO_TITLE`).
 * 3. **The transcript reaches the learner only on reveal** — the projection blanks it, and
 *    `transcriptOnReveal` hands it over after the verdict.
 *
 * Whether the lesson is narrated is not visible from the data: that is the batch
 * `POST internal/courses/:id/narration` on a live stand.
 *
 *   npx tsx prisma/tools/check-listening.ts --file norsk-it
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { audioIssues, audioOf, hasClip, redactTranscript, transcriptOnReveal } from '@ssz/shared-kernel/audio';
import { keepNarration, resolveLessonAudio } from '../lesson-audio.js';

interface Exercise {
  key: string;
  template: string;
  content: unknown;
}

const DATA_DIR = join(process.cwd(), 'prisma', 'data');
const COURSES: Record<string, string> = { 'norsk-it': 'nb', 'norsk-b1': 'nb', 'ny-i-norge-a2': 'nb' };

function checkKeepNarration(): number {
  const cases: [string, string, string | null, string][] = [
    ['no stored body', 'Tekst.\n', null, 'Tekst.\n'],
    ['stored token carried over', 'Tekst.\n', 'Gammel.\n\n[audio:abc-1]\n', 'Tekst.\n\n[audio:abc-1]\n'],
    ['labelled token carried over', 'Tekst.', 'X [audio:abc "Les"]', 'Tekst.\n\n[audio:abc "Les"]\n'],
    ['file token wins', 'Tekst.\n[audio:new]\n', 'X\n[audio:old]\n', 'Tekst.\n[audio:new]\n'],
    ['nothing stored', 'Tekst.\n', 'Gammel.\n', 'Tekst.\n'],
  ];
  let failed = 0;
  for (const [name, file, stored, want] of cases) {
    const got = keepNarration(file, stored);
    if (got !== want) {
      failed++;
      console.log(`✗ keepNarration — ${name}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
    }
  }
  if (failed === 0) console.log(`✓ keepNarration — ${cases.length} cases`);
  return failed;
}

function main(): void {
  const only = process.argv.includes('--file')
    ? [process.argv[process.argv.indexOf('--file') + 1]!]
    : Object.keys(COURSES);

  let failures = checkKeepNarration();
  let seen = 0;

  for (const course of only) {
    const lang = COURSES[course] ?? 'nb';
    const dir = join(DATA_DIR, course);
    const data = JSON.parse(readFileSync(join(dir, 'exercises.json'), 'utf-8')) as Record<string, Exercise[]>;
    const lessonOf = (key: string) => {
      const path = join(dir, 'lessons', `${key}.md`);
      return existsSync(path)
        ? { lessonId: `lesson:${key}`, variantId: `variant:${key}`, body: readFileSync(path, 'utf-8') }
        : undefined;
    };

    for (const [sub, list] of Object.entries(data)) {
      for (const ex of list) {
        const raw = (ex.content as { audio?: { source?: string } }).audio;
        if (raw?.source !== 'lesson') continue;
        seen++;
        const problems: string[] = [];
        let content: unknown;
        try {
          content = resolveLessonAudio(ex.content, lang, lessonOf);
        } catch (err) {
          console.log(`✗ ${course}/${sub} ${ex.key} — ${(err as Error).message}`);
          failures++;
          continue;
        }
        const audio = audioOf(content);
        if (!hasClip(audio)) problems.push('no clip');
        for (const issue of audioIssues(content)) problems.push(`${issue.level} ${issue.code}`);
        if (redactTranscript(audio).transcript !== '') problems.push('transcript in the projection');
        if (transcriptOnReveal(content) === null) problems.push('no transcript on reveal');
        if (problems.length > 0) {
          failures++;
          console.log(`✗ ${course}/${sub} ${ex.key} — ${problems.join(', ')}`);
        } else {
          const lines = audio.transcript.split('\n').length;
          console.log(`✓ ${course}/${sub} ${ex.key} — ${audio.lessonRef?.lessonId}, transcript ${lines} lines`);
        }
      }
    }
  }

  console.log(`\n${seen} listening task(s) on a lesson narration checked, ${failures} failure(s).`);
  if (failures > 0) process.exit(1);
}

main();
