/**
 * Idempotent seed of the speech task map (plan 103, step 3).
 * Run: npx tsx prisma/seed-speech-tasks.ts
 *
 * The source is the course skill's speech_map_data.py; `speech_map.py export` writes
 * prisma/data/speech-tasks.json from it. This seed owns the platform's keyed rows of
 * can_do_descriptors, their titles and phrases: a rerun overwrites them. It never deletes a task —
 * a key that left the data fails the run before the first write.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { planSpeechTasks, type SpeechTaskSeed } from './speech-task-plan.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

const SYSTEM_USER = '00000000-0000-0000-0000-000000000001';
const DATA = join(dirname(fileURLToPath(import.meta.url)), 'data/speech-tasks.json');

async function main() {
  const { tasks } = JSON.parse(readFileSync(DATA, 'utf-8')) as { tasks: SpeechTaskSeed[] };
  const stored = await prisma.canDoDescriptor.findMany({
    where: { ownerSchoolId: null, key: { not: null } },
    select: { id: true, key: true },
  });
  const ids = new Map(stored.map((row) => [row.key as string, row.id]));
  const plan = planSpeechTasks(tasks, [...ids.keys()]);

  await prisma.$transaction(
    async (tx) => {
      for (const task of plan) {
        const row = {
          cefrLevel: task.level as 'A1' | 'A2' | 'B1' | 'B2' | 'C1',
          line: task.line,
          position: task.position,
          spokenOnly: task.spokenOnly,
          source: task.source,
          deletedAt: null,
        };
        const id = ids.get(task.key);
        const { id: descriptorId } = id
          ? await tx.canDoDescriptor.update({ where: { id }, data: row, select: { id: true } })
          : await tx.canDoDescriptor.create({
              data: {
                ...row,
                key: task.key,
                // The column is required; which channel a mark counts for comes from the work.
                skill: 'SPOKEN',
                scope: 'GLOBAL',
                createdByUserId: SYSTEM_USER,
              },
              select: { id: true },
            });

        for (const [language, text] of Object.entries(task.titles)) {
          await tx.canDoDescriptorLocalization.upsert({
            where: { descriptorId_language: { descriptorId, language } },
            create: { descriptorId, language, text },
            update: { text },
          });
        }
        await tx.speechTaskPhrase.deleteMany({ where: { descriptorId } });
        await tx.speechTaskPhrase.createMany({
          data: Object.entries(task.phrases).flatMap(([language, list]) =>
            list.map((phrase, index) => ({ descriptorId, language, position: index + 1, phrase })),
          ),
        });
      }
    },
    { timeout: 120_000 },
  );

  console.log(`Speech tasks: ${plan.length} upserted.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
