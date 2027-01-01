/**
 * Sheets for voicing «Norsk på jobb — IT» by hand in ElevenLabs: one Markdown file per leksjon in
 * docs/courses/norsk_it/elevenlabs, with the same text the platform synthesizer reads, plus the
 * dictation sentences. Overwrites the sheets; recordings in `lyd/` are left alone.
 * Run from anywhere:  node tools/course-audio/norsk-it-elevenlabs.mts
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// The content-service's own copy of the kernel: this folder installs nothing.
import { toNarrationScript } from '../../services/content-service/node_modules/@ssz/shared-kernel/dist/narration/index.js';

const ROOT = join(import.meta.dirname, '../..');
const DATA = join(ROOT, 'services/content-service/prisma/data/norsk-it');
const OUT = join(ROOT, 'docs/courses/norsk_it/elevenlabs');
const NARRATOR = 'Рассказчик';

interface Dictation {
  key: string;
  content: { segments: { id: string }[] };
  expectedAnswers: { segments: Record<string, { text: string }> };
}

const pending = JSON.parse(readFileSync(join(DATA, 'exercises.pending.json'), 'utf-8')) as Record<string, Dictation[]>;
const dictations = Object.values(pending).flat().filter((e) => e.key.endsWith('-dict'));

const cell = (s: string): string => s.replace(/\|/g, '\\|');
const lessons = readdirSync(join(DATA, 'lessons'))
  .map((file) => ({ file, match: /^(\d+)([A-Z])\.md$/.exec(file) }))
  .filter((l) => l.match)
  .map((l) => ({ file: l.file, unit: Number(l.match![1]), part: l.match![2]! }))
  .sort((a, b) => a.unit - b.unit || a.part.localeCompare(b.part));

mkdirSync(join(OUT, 'lyd'), { recursive: true });
let total = 0;

for (const unit of [...new Set(lessons.map((l) => l.unit))]) {
  const nn = String(unit).padStart(2, '0');
  const sheets = lessons
    .filter((l) => l.unit === unit)
    .map((l) => {
      const { segments } = toNarrationScript(readFileSync(join(DATA, 'lessons', l.file), 'utf-8'), 'nb');
      return {
        name: `it-${unit}${l.part.toLowerCase()}.mp3`,
        code: `${unit}${l.part}`,
        segments,
        chars: segments.reduce((n, s) => n + s.text.length, 0),
        voices: [...new Set(segments.map((s) => s.speaker ?? NARRATOR))],
      };
    });
  const dicts = dictations.filter((d) => new RegExp(`^it-${unit}[a-z]-dict$`).test(d.key));
  const chars = sheets.reduce((n, s) => n + s.chars, 0);
  total += chars;

  const md: string[] = [
    '<!-- Built by tools/course-audio/norsk-it-elevenlabs.mts: change the text in the course data, not here. -->',
    '',
    `# ElevenLabs · Norsk på jobb — IT · leksjon ${unit}`,
    '',
    '**Куда класть:** `docs/courses/norsk_it/elevenlabs/lyd/`, имя файла — точно как в таблице.',
    '',
    '| Имя файла | Что это | Голоса | Знаков |',
    '|---|---|---|--:|',
    ...sheets.map((s) => `| \`${s.name}\` | Текст ${s.code} | ${s.voices.join(', ')} | ${s.chars} |`),
    ...dicts.map((d) => `| \`${d.key}.mp3\` | Диктант | ${NARRATOR} | ${Object.values(d.expectedAnswers.segments).reduce((n, s) => n + s.text.length, 0)} |`),
    '',
    `Тексты: ${chars} знаков за одну попытку.`,
  ];
  for (const s of sheets) {
    md.push('', `## \`${s.name}\``, '', '**Отметка:** ☐ озвучено · ☐ принято на слух', '', '| № | Голос | Текст блока |', '|:-:|---|---|');
    s.segments.forEach((seg, i) => md.push(`| ${i + 1} | ${seg.speaker ?? NARRATOR} | ${cell(seg.text)} |`));
  }
  for (const d of dicts) {
    md.push(
      '', `## \`${d.key}.mp3\` — диктант`, '', '**Отметка:** ☐ озвучено · ☐ принято на слух', '',
      'Один файл, один голос, спокойный темп. Между предложениями — пауза около 2 секунд (по ней расставляются таймкоды).', '',
      '| № | Текст |', '|:-:|---|',
      ...d.content.segments.map((s, i) => `| ${i + 1} | ${cell(d.expectedAnswers.segments[s.id]!.text)} |`),
    );
  }
  writeFileSync(join(OUT, `leksjon_${nn}.md`), `${md.join('\n')}\n`);
}

writeFileSync(
  join(OUT, 'README.md'),
  `# Озвучка «Norsk på jobb — IT» в ElevenLabs

На каждый урок — свой файл \`leksjon_NN.md\`, записи — в \`lyd/\`. Всего в текстах ${total} знаков.

1. Text to Speech, модель Eleven v4, язык — Norwegian.
2. Одна строка таблицы — один блок со своим голосом («Add speaker»). Имя героя в текст не вставлять.
3. У героя один и тот же голос во всех уроках.
4. Скачать mp3, назвать как в файле урока, положить в \`lyd/\`, заменить «☐ озвучено» на «☑ озвучено».
5. Сказать Claude: он сверит записи с текстом и подключит их к урокам.

Бесплатный тариф ElevenLabs нельзя использовать в коммерции, в том числе после перехода на платный: чистовые записи делать уже на платном.
`,
);
console.log(`${lessons.length} texts, ${dictations.length} dictations, ${total} characters`);
