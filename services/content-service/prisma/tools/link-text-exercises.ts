/**
 * Links exercises made before plan 101 to the text they are about (step 36). The rule is in
 * `prisma/text-links.ts`: a module with one text and no rule.
 *
 *   npx tsx prisma/tools/link-text-exercises.ts            # report, nothing written
 *   npx tsx prisma/tools/link-text-exercises.ts --apply
 *
 * exercise-engine must already run a build that ignores texts among an exercise's atoms
 * (docs/infra/RELEASE.md). A second run writes nothing. Env: DATABASE_URL.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { planTextLinks, writeTextLinks } from '../text-links.js';

/** Nobody's account: the links were worked out, not made by an author. */
const SCRIPT_USER_ID = '00000000-0000-0000-0000-000000000000';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

async function main(): Promise<void> {
  const plan = await planTextLinks(prisma);
  console.log(`${plan.links.length} links in ${plan.modules} modules with one text and no rule`);

  const left = plan.undecided.reduce((sum, row) => sum + row.exerciseIds.length, 0);
  console.log(`\nTo decide by hand: ${left} exercises in ${plan.undecided.length} modules`);
  for (const row of plan.undecided) {
    console.log(`  ${row.title} (${row.containerId}): ${row.lessons} texts, ${row.rules} rules`);
    for (const id of row.exerciseIds) console.log(`    ${id}`);
  }

  if (!apply) {
    console.log('\nReport only. Run with --apply to write.');
    return;
  }
  console.log(`\nWritten: ${await writeTextLinks(prisma, plan.links, SCRIPT_USER_ID)}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
