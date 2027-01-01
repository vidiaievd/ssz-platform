/**
 * Narrate «Norsk på jobb — IT» with the voices of services/content-service/prisma/data/norsk-it/voices.json, both editions.
 * A DRY RUN unless `--apply`. Re-speaks every synthesized narration (`force`), recordings are left alone.
 * Run from anywhere:
 *   INTERNAL_SERVICE_TOKEN=… node tools/course-audio/narrate-norsk-it.mts [--apply]
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
// The packages are the content-service's own: this folder installs nothing.
const require = createRequire(join(ROOT, 'services/content-service/package.json'));
const { v5: uuidv5 } = require('uuid') as { v5(name: string, namespace: string): string };

// Namespaces of the two editions, as in prisma/seed-norsk-it.ts.
const EDITIONS = ['5b8d3e61-7a2c-4f19-b6e4-0c9a1f3d7e28', 'c4e7a912-3b5d-4f86-9e21-7d0b6a8f5c34'];
const BASE = process.env.CONTENT_URL ?? 'http://localhost:3003';
const apply = process.argv.includes('--apply');
const token = process.env.INTERNAL_SERVICE_TOKEN;
if (!token) throw new Error('INTERNAL_SERVICE_TOKEN is not set');

const voices = JSON.parse(readFileSync(join(ROOT, 'services/content-service/prisma/data/norsk-it/voices.json'), 'utf-8')) as {
  default: Record<string, string>;
  lessons: Record<string, Record<string, string>>;
};

async function narrate(courseId: string, body: object): Promise<void> {
  const res = await fetch(`${BASE}/api/v1/internal/courses/${courseId}/narration?force=true&dryRun=${!apply}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-internal-token': token! },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${courseId}: HTTP ${res.status} ${await res.text()}`);
  const report = (await res.json()) as { counts: Record<string, number>; items: { title: string; error?: string }[] };
  console.log(courseId, JSON.stringify(report.counts));
  for (const item of report.items) if (item.error) console.log(`  ${item.title}: ${item.error}`);
}

for (const namespace of EDITIONS) {
  const courseId = uuidv5('container:norsk-it', namespace);
  await narrate(courseId, { speakerVoices: voices.default });
  for (const [key, override] of Object.entries(voices.lessons)) {
    await narrate(courseId, {
      speakerVoices: { ...voices.default, ...override },
      lessonIds: [uuidv5(`lesson:${key}`, namespace)],
    });
  }
}
