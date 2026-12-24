# Data — «Norsk på jobb — IT»

Content files consumed by `prisma/seed-norsk-it.ts`.

## Layout
Same as `../norsk-b1/`: `lessons/<key>.md`, `grammar/<num>.md`, `vocab.json`
(per text sub-lesson), `exercises.json` (text keys `1A`… and grammar keys `1`…).

From leksjon 4 on the closing module holds up to three rules: `4` — the unit's own
topic, `4b` — the B1 atoms the course map gives the unit, `4c` — word formation and
particle verbs. `4r` in `exercises.json` has no rule: the mixed repetition and the
essay, last in the module and in no practice pool.

Listening tasks borrow the narration of their sub-lesson: `content.audio`
has `source: 'lesson'` and `lessonKey`, which the seed resolves to a
`lessonRef` and a transcript (`prisma/lesson-audio.ts`). They are seeded
before the lesson is narrated and play once it is (plan 74 batch
`POST internal/courses/:id/narration`). Re-seeding keeps the narration token
in the lesson body.

`spans.json` — the unit's expressions the reader highlights (kind `chunk`), each with
a note on when it is used; written from `spans()` of the unit's authoring file. The
seed looks for the phrase in the lesson body and stops if the text lost it.

Grammar atoms (plan 96, step 10): `grammar-atoms.json` cuts each grammar rule
(`1`…) into atoms `{ key, title, track, description }`; `key` is the address
review cards hang on — never rename it, change `title`. An exercise's
`targets` (`[{ atom: '<rule>:<key>', role: 'focus' | 'context', item? }]`)
name the atoms it trains: FOCUS on the whole exercise, or on a gap
(`item: 's1#2'`) of `word_bank_gap_fill` or a card (`item: 'i3'`) of
`sort_into_buckets`, which are scored item by item; CONTEXT
on free tasks of the text sub-lessons that ask for the rule. Both are written
by `norsk_it_units.py` (`GRAMMAR_ATOMS`, `FOCUS`, `ITEM_TARGETS`, `CONTEXT`).
Words of the review: an exercise is linked to a word of its sub-lesson (an expression
or a particle verb — of the whole leksjon) when the entry stands in its text; `…` in an
entry matches up to four words, a part in parentheses is optional
(`prisma/atom-links.ts`, `occursIn`). `wordTargets` (`[{ word: '4B:ifølge', role, item? }]`,
`WORD_TARGETS` in the unit's authoring file) names a word the text does not show in
full, or ties it to its own gap.
The seed soft-deletes a rule's atoms the file no longer lists and rebuilds
each seeded exercise's targets.

`exercises.pending.json` has the same format and is **not seeded**: dictations
(`content.audio.assetId` empty) wait for a clip with timecodes.

## Source of truth
- Texts, grammar: the Markdown course in `docs/courses/norsk_it/` (git-ignored);
  `prisma/tools/norsk_it_units.py` copies them here.
- Exercises and word forms: **this directory**, written by
  `prisma/tools/norsk_it_units.py` (helpers in `norsk_it_author.py`; from leksjon 4
  on each unit is a file of its own, `norsk_it_unit04.py`). The
  course's `leksjon_NN/04_oppgaver.md` is rendered from here by the skill
  script `seed_to_md.py` — do not edit it by hand.

```
python3 prisma/tools/norsk_it_units.py
python3 ../../.claude/skills/language-course-design/scripts/seed_to_md.py prisma/data/norsk-it ../../docs/courses/norsk_it
for t in short-answer multiple-choice multiple-choice-group match-pairs writing-task sentence-schema listening kernel-issues; do
  npx tsx prisma/tools/check-$t.ts --file norsk-it; done        # 0 blockers, 0 leaks
npx tsx prisma/seed-norsk-it.ts
```

## Status
Leksjon 1–4: 16 texts, 6 grammar lessons, 128 exercises seeded (one listening
task per text, plan 91 step 1a.6), 4 dictations waiting for a clip. Leksjoner 5–14 are added to `levels` in
the seed as they are converted.
