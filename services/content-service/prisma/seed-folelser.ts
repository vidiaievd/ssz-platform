/**
 * Seed — «Følelser» (plan 903), the B1 mini-course about feelings. Lesson 1 so far.
 *
 *   COURSE (public, free, no school) → MODULE per lesson → sections «Dag 1 · …» / «Dag 2 · …» → steps
 *
 * Data: prisma/data/folelser, written by prisma/tools/folelser_leksjon01.py from the written lesson. Lesson pages,
 * words, the rule and instructions are in Russian and Ukrainian; the exercises themselves are Norwegian only.
 * Clips are uploaded by tools/course-audio/upload-folelser-lyd.py; `clip:<name>` in the data becomes the asset id here.
 * The page's clip is written to `lesson_variant_media_refs` too: the phone plays a page's recording from those rows,
 * not from the `[audio:…]` token in the body.
 *
 * Idempotent: ids are uuid v5, writes upsert, sections and items of a version are rebuilt on every run.
 *
 *   npx tsx prisma/seed-folelser.ts        # from services/content-service
 *
 * Requires prisma/seed.ts, seed-grammar-catalog.ts and seed-speech-tasks.ts.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient, Prisma } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { v5 as uuidv5 } from 'uuid';
import { planSpeechTargets, type SpeechTaskDef } from './speech-task-targets.js';
import { MarkdownMediaParserService } from '../src/modules/lesson/domain/services/markdown-media-parser.service.js';
import { MarkdownParagraphSplitterService } from '../src/modules/lesson/domain/services/markdown-paragraph-splitter.service.js';
import { writeCatalogLink } from '../src/modules/grammar-rule/infrastructure/persistence/catalog-link.writer.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }) });

const NAMESPACE = 'b1c6f0de-52a7-4c39-8f1d-7e90a3d4c826';
const id = (kind: string, key: string): string => uuidv5(`${kind}:${key}`, NAMESPACE);
const SLUG = 'folelser';
const TEACHER_ID = '0b2f2404-854a-4ea5-9d33-816db353983f'; // the demo teacher of the other course seeds
const OWNER = { ownerUserId: TEACHER_ID, ownerSchoolId: null, visibility: 'PUBLIC' as const };
const LEVEL = 'B1' as const;
const MATERIAL = { targetLanguage: 'nb', difficultyLevel: LEVEL };
const LOCALES = ['ru', 'uk'] as const;
type Localized = Record<(typeof LOCALES)[number], string>;

type Ref = ['lesson' | 'vocab' | 'rule' | 'exercise', string];
interface ModuleDef { key: string; title: string; description: string; sections: { title: string; items: Ref[] }[] }
interface Course { title: string; description: string; modules: ModuleDef[] }
/** `paragraph`, `start` and `end` as in lesson_text_spans; `text` is what stands there. */
interface WordPlace { paragraph: number; start: number; end: number; text: string; word: string }
/** `recording` and `times` (milliseconds per paragraph) belong to a dialogue, `words` to a dialogue and a text. */
interface Page { body: string; translations: Record<string, string>; recording?: string; times?: Record<string, [number, number]>; words?: WordPlace[] }
interface Lesson { kind: 'GUIDE' | 'DIALOGUE' | 'TEXT'; minutes?: number; title: string; displayTitle: Localized; pages: Record<(typeof LOCALES)[number], Page> }
interface Word {
  word: string; partOfSpeech: string; audio: string; example: string; usageNotes: Record<(typeof LOCALES)[number], string | null>;
  translations: Localized; exampleTranslations: Localized; grammaticalProperties?: Record<string, string>;
}
interface Rule {
  title: string; topic: string; subtopic: string; displayTitle: Localized; summary: Localized; body: Localized;
  atom: { key: string; title: string; description: string; catalog: string };
}
interface Exercise {
  key: string; template: string; title?: string; instruction: Localized; hint?: Localized;
  content: Prisma.InputJsonValue; expectedAnswers: Prisma.InputJsonValue;
  targets?: { atom: string; role: 'focus' | 'context'; item?: string }[];
  wordTargets?: { word: string; role: 'focus' | 'context'; item?: string }[];
  speechTasks?: SpeechTaskDef[];
}

const DIR = join(process.cwd(), 'prisma', 'data', SLUG);
const assets = JSON.parse(readFileSync(join(process.cwd(), 'prisma', 'local', SLUG, 'audio-assets.local.json'), 'utf-8')) as Record<string, { assetId: string }>;
function read<T>(file: string): T {
  const text = readFileSync(join(DIR, file), 'utf-8').replace(/clip:([a-z0-9-]+)/g, (_, name: string) => {
    if (!assets[name]) throw new Error(`clip ${name} is not uploaded`);
    return assets[name].assetId;
  });
  return JSON.parse(text) as T;
}
const course = read<Course>('course.json');
const lessons = read<Record<string, Lesson>>('lessons.json');
const vocab = read<Record<string, { title: string; words: Word[] }>>('vocab.json');
const rules = read<Record<string, Rule>>('rules.json');
const exercises = Object.values(read<Record<string, Exercise[]>>('exercises.json')).flat();

async function seedContainer(key: string, type: 'COURSE' | 'MODULE', title: string, description: string, slug: string | null): Promise<string[]> {
  const containerId = id('container', key);
  const data = { ...OWNER, ...MATERIAL, accessTier: 'PUBLIC_FREE' as const, baseLanguage: 'ru', title, description, slug };
  await prisma.container.upsert({
    where: { id: containerId },
    update: data,
    create: { id: containerId, containerType: type, ...(type === 'COURSE' ? { levelSystem: 'CEFR' as const } : {}), ...data },
  });
  const versions = [
    { id: id('version', key), versionNumber: 1, status: 'PUBLISHED' as const },
    { id: id('version-draft', key), versionNumber: 2, status: 'DRAFT' as const },
  ];
  for (const v of versions) {
    const published = v.status === 'PUBLISHED' ? { publishedAt: new Date(), publishedByUserId: TEACHER_ID } : {};
    await prisma.containerVersion.upsert({
      where: { id: v.id },
      update: { status: v.status, ...published },
      create: { ...v, containerId, createdByUserId: TEACHER_ID, ...published },
    });
  }
  await prisma.container.update({ where: { id: containerId }, data: { currentPublishedVersionId: versions[0].id } });
  return versions.map((v) => v.id);
}

async function fill(versionId: string, sections: { title: string | null; items: [string, string][] }[]): Promise<void> {
  await prisma.containerItem.deleteMany({ where: { containerVersionId: versionId } });
  await prisma.containerSection.deleteMany({ where: { containerVersionId: versionId } });
  let position = 0;
  for (const [i, s] of sections.entries()) {
    const sectionId = s.title === null ? null : id('section', `${versionId}:${i}`);
    if (sectionId && s.title !== null) {
      await prisma.containerSection.create({ data: { id: sectionId, containerVersionId: versionId, title: s.title, position: i } });
    }
    for (const [itemType, itemId] of s.items) {
      await prisma.containerItem.create({
        data: { id: id('item', `${versionId}:${itemId}`), containerVersionId: versionId, position: position++, itemType: itemType as never, itemId, sectionId },
      });
    }
  }
}

async function seedVocab(key: string): Promise<void> {
  const listId = id('vocab', key);
  const data = { ...OWNER, title: vocab[key].title, autoAddToSrs: false };
  await prisma.vocabularyList.upsert({
    where: { id: listId },
    update: data,
    create: { id: listId, slug: `${SLUG}-${key}-ord`, ...MATERIAL, ...data },
  });
  for (const [i, w] of vocab[key].words.entries()) {
    const itemId = id('word', `${key}-${i}`);
    const word = {
      word: w.word, position: i, partOfSpeech: w.partOfSpeech as never, pronunciationAudioMediaId: w.audio,
      grammaticalProperties: w.grammaticalProperties ?? Prisma.JsonNull,
    };
    await prisma.vocabularyItem.upsert({ where: { id: itemId }, update: word, create: { id: itemId, vocabularyListId: listId, ...word } });
    const exampleId = id('example', `${key}-${i}`);
    await prisma.vocabularyUsageExample.upsert({
      where: { id: exampleId },
      update: { exampleText: w.example },
      create: { id: exampleId, vocabularyItemId: itemId, exampleText: w.example, position: 0 },
    });
    for (const lang of LOCALES) {
      const trId = id(`word-${lang}`, `${key}-${i}`);
      const tr = { primaryTranslation: w.translations[lang], usageNotes: w.usageNotes[lang], lastEditedByUserId: TEACHER_ID };
      await prisma.vocabularyItemTranslation.upsert({
        where: { id: trId },
        update: tr,
        create: { id: trId, vocabularyItemId: itemId, translationLanguage: lang, createdByUserId: TEACHER_ID, ...tr },
      });
      const exTrId = id(`example-${lang}`, `${key}-${i}`);
      await prisma.vocabularyExampleTranslation.upsert({
        where: { id: exTrId },
        update: { translatedText: w.exampleTranslations[lang] },
        create: { id: exTrId, vocabularyUsageExampleId: exampleId, translationLanguage: lang, translatedText: w.exampleTranslations[lang] },
      });
    }
  }
}

const wordIds = new Map(Object.entries(vocab).flatMap(([key, l]) => l.words.map((w, i) => [w.word, id('word', `${key}-${i}`)] as const)));

/** Words of an explanation page the reader underlines: it finds a word by its stored form, so only those standing in the text as they are. */
function wordsIn(body: string): { itemId: string; count: number }[] {
  const text = body.replace(/\*/g, '');
  return Object.entries(vocab).flatMap(([key, list]) =>
    list.words.flatMap((w, i) => {
      const form = w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const count = [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${form}(?![\\p{L}\\p{N}])`, 'giu'))].length;
      return count > 0 ? [{ itemId: id('word', `${key}-${i}`), count }] : [];
    }),
  );
}

async function seedLesson(key: string): Promise<void> {
  const lesson = lessons[key];
  const lessonId = id('lesson', key);
  const data = { ...OWNER, title: lesson.title, description: lesson.title, kind: lesson.kind };
  await prisma.lesson.upsert({
    where: { id: lessonId },
    update: data,
    create: { id: lessonId, slug: `${SLUG}-${key}`, ...MATERIAL, ...data },
  });
  for (const lang of LOCALES) {
    const variantId = id('variant', `${key}.${lang}`);
    const { body, translations, recording, times = {}, words = [] } = lesson.pages[lang];
    const variant = { estimatedReadingMinutes: lesson.minutes ?? 4, displayTitle: lesson.displayTitle[lang], displayDescription: lesson.title, bodyMarkdown: body, status: 'PUBLISHED' as const };
    await prisma.lessonContentVariant.upsert({
      where: { id: variantId },
      update: variant,
      create: {
        id: variantId, lessonId, explanationLanguage: lang, minLevel: LEVEL, maxLevel: LEVEL,
        createdByUserId: TEACHER_ID, lastEditedByUserId: TEACHER_ID, publishedAt: new Date(), ...variant,
      },
    });
    const owned = { lessonContentVariantId: variantId };
    await prisma.lessonVariantMediaRef.deleteMany({ where: owned });
    await prisma.lessonVariantMediaRef.createMany({
      data: MarkdownMediaParserService.parse(body).map((ref) => ({ ...owned, ...ref, mediaType: ref.mediaType.toUpperCase() as never, extractedAt: new Date() })),
    });
    await prisma.lessonParagraphTranslation.deleteMany({ where: owned });
    await prisma.lessonParagraphTranslation.createMany({
      data: Object.entries(translations).map(([index, translation]) => ({ ...owned, paragraphIndex: Number(index), translation })),
    });
    await prisma.lessonParagraphTiming.deleteMany({ where: owned });
    await prisma.lessonParagraphTiming.createMany({
      data: Object.entries(times).map(([index, [startMs, endMs]]) => ({ ...owned, paragraphIndex: Number(index), startMs, endMs, mediaId: recording as string })),
    });
    const paragraphs = MarkdownParagraphSplitterService.split(body);
    await prisma.lessonTextSpan.deleteMany({ where: { ...owned, kind: 'VOCAB' } });
    await prisma.lessonTextSpan.createMany({
      data: words.map(({ paragraph, start, end, text, word }) => {
        const refId = wordIds.get(word);
        if (!refId || paragraphs[paragraph]?.slice(start, end) !== text) throw new Error(`${key}.${lang}: «${text}» (${word}) is not where the data says`);
        return { ...owned, paragraphIndex: paragraph, charStart: start, charEnd: end, kind: 'VOCAB' as const, refId, textSnapshot: text, createdByUserId: TEACHER_ID };
      }),
    });
    // A dialogue and a text name the places of their words themselves (above), so they need no marks.
    await prisma.lessonVariantGlossaryMark.deleteMany({ where: owned });
    await prisma.lessonVariantGlossaryMark.createMany({
      data: (lesson.kind === 'GUIDE' ? wordsIn(body) : []).map(({ itemId, count }) => ({ ...owned, vocabularyItemId: itemId, occurrenceCount: count })),
    });
  }
}

async function seedRule(key: string): Promise<string> {
  const rule = rules[key];
  const ruleId = id('rule', key);
  const data = { ...OWNER, title: rule.title, topic: rule.topic as never, subtopic: rule.subtopic };
  await prisma.grammarRule.upsert({
    where: { id: ruleId },
    update: data,
    create: { id: ruleId, slug: `${SLUG}-${key}`, ...MATERIAL, ...data },
  });
  for (const lang of LOCALES) {
    const explanationId = id('explanation', `${key}.${lang}`);
    const text = { displayTitle: rule.displayTitle[lang], displaySummary: rule.summary[lang], bodyMarkdown: rule.body[lang], status: 'PUBLISHED' as const };
    await prisma.grammarRuleExplanation.upsert({
      where: { id: explanationId },
      update: text,
      create: {
        id: explanationId, grammarRuleId: ruleId, explanationLanguage: lang, minLevel: LEVEL, maxLevel: LEVEL, estimatedReadingMinutes: 2,
        createdByUserId: TEACHER_ID, lastEditedByUserId: TEACHER_ID, publishedAt: new Date(), ...text,
      },
    });
  }
  const atomId = id('atom', `${key}:${rule.atom.key}`);
  const atom = { title: rule.atom.title, description: rule.atom.description, track: 'GRAMMAR' as const, position: 0 };
  await prisma.grammarRuleAtom.upsert({
    where: { id: atomId },
    update: { ...atom, deletedAt: null },
    create: { id: atomId, grammarRuleId: ruleId, key: rule.atom.key, createdByUserId: TEACHER_ID, ...atom },
  });
  await prisma.$transaction(async (tx) => {
    const linked = await writeCatalogLink(tx, { courseAtomId: atomId, catalogAtomId: rule.atom.catalog });
    if (linked.isFail) throw new Error(`${rule.atom.catalog}: ${linked.error}. Is the catalogue seeded?`);
  });
  return atomId;
}

async function seedExercise(ex: Exercise, templateId: string, atoms: Map<string, string>, speechKeys: ReadonlySet<string>): Promise<void> {
  const exerciseId = id('exercise', ex.key);
  const data = {
    ...OWNER, title: ex.title ?? null, exerciseTemplateId: templateId, content: ex.content, expectedAnswers: ex.expectedAnswers,
    sourceLanguage: 'nb', estimatedDurationSeconds: 120,
  };
  await prisma.exercise.upsert({ where: { id: exerciseId }, update: data, create: { id: exerciseId, ...MATERIAL, ...data } });
  for (const lang of LOCALES) {
    const instructionId = id('instruction', `${ex.key}.${lang}`);
    const text = { instructionText: ex.instruction[lang], hintText: ex.hint?.[lang] ?? null };
    await prisma.exerciseInstruction.upsert({
      where: { id: instructionId },
      update: text,
      create: { id: instructionId, exerciseId, instructionLanguage: lang, ...text },
    });
  }

  const found = (name: string, among: Map<string, string>): string => {
    const atomId = among.get(name);
    if (!atomId) throw new Error(`${ex.key}: target «${name}» is not in the course`);
    return atomId;
  };
  const roleOf = (role: 'focus' | 'context') => (role === 'focus' ? ('FOCUS' as const) : ('CONTEXT' as const));
  const targets = [
    ...(ex.targets ?? []).map((t) => ({ itemKey: t.item ?? null, atomType: 'GRAMMAR_RULE_ATOM' as const, atomId: found(t.atom, atoms), role: roleOf(t.role) })),
    ...(ex.wordTargets ?? []).map((t) => ({ itemKey: t.item ?? null, atomType: 'VOCABULARY_ITEM' as const, atomId: found(t.word, wordIds), role: roleOf(t.role) })),
    ...planSpeechTargets(ex, speechKeys).map((t) => ({
      itemKey: t.item ?? null, atomType: 'SPEECH_TASK' as const, atomId: t.task, role: 'FOCUS' as const,
      ...(t.criteria ? { criteria: { ...t.criteria } } : {}),
    })),
  ];
  await prisma.exerciseItemTarget.deleteMany({ where: { exerciseId } });
  for (const t of targets) {
    await prisma.exerciseItemTarget.create({
      data: { id: id('target', `${ex.key}:${t.itemKey ?? ''}:${t.atomId}`), exerciseId, createdByUserId: TEACHER_ID, ...t },
    });
  }
}

const ITEM_TYPE = { lesson: 'LESSON', vocab: 'VOCABULARY_LIST', rule: 'GRAMMAR_RULE', exercise: 'EXERCISE' } as const;

/** The rule's practice set («Go to practice»): the exercises that follow it in its section. */
async function seedPool(m: ModuleDef): Promise<void> {
  for (const s of m.sections) {
    const at = s.items.findIndex(([kind]) => kind === 'rule');
    if (at < 0) continue;
    const rule = s.items[at];
    const grammarRuleId = id('rule', rule[1]);
    await prisma.grammarRuleExercisePool.deleteMany({ where: { grammarRuleId } });
    await prisma.grammarRuleExercisePool.createMany({
      data: s.items.slice(at).filter(([kind]) => kind === 'exercise').map(([, key], position) => ({
        id: id('pool', key), grammarRuleId, exerciseId: id('exercise', key), position, addedByUserId: TEACHER_ID,
      })),
    });
  }
}

async function main(): Promise<void> {
  const templates = new Map((await prisma.exerciseTemplate.findMany()).map((t) => [t.code, t.id]));
  const speechKeys = new Set(
    (await prisma.canDoDescriptor.findMany({ where: { ownerSchoolId: null, key: { not: null }, deletedAt: null }, select: { key: true } })).map((r) => r.key as string),
  );
  for (const key of Object.keys(vocab)) await seedVocab(key);
  for (const key of Object.keys(lessons)) await seedLesson(key);
  const atoms = new Map<string, string>();
  for (const key of Object.keys(rules)) atoms.set(rules[key].atom.key, await seedRule(key));
  for (const ex of exercises) {
    const templateId = templates.get(ex.template);
    if (!templateId) throw new Error(`template ${ex.template} is missing: run prisma/seed.ts first`);
    await seedExercise(ex, templateId, atoms, speechKeys);
  }

  const known = new Set(exercises.map((e) => e.key));
  for (const m of course.modules) {
    for (const [kind, key] of m.sections.flatMap((s) => s.items)) {
      const there = { lesson: key in lessons, vocab: key in vocab, rule: key in rules, exercise: known.has(key) }[kind];
      if (!there) throw new Error(`${m.key}: ${kind} ${key} is not in the data`);
    }
    const sections = m.sections.map((s) => ({ title: s.title, items: s.items.map(([kind, key]): [string, string] => [ITEM_TYPE[kind], id(kind, key)]) }));
    for (const v of await seedContainer(m.key, 'MODULE', m.title, m.description, null)) await fill(v, sections);
    await seedPool(m);
    console.log(`  ✓ ${m.title}: ${sections.reduce((n, s) => n + s.items.length, 0)} items, version ${id('version', m.key)}`);
  }
  for (const v of await seedContainer(SLUG, 'COURSE', course.title, course.description, SLUG)) {
    await fill(v, [{ title: null, items: course.modules.map((m): [string, string] => ['CONTAINER', id('container', m.key)]) }]);
  }
  console.log(`Course ${id('container', SLUG)}, version ${id('version', SLUG)}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
