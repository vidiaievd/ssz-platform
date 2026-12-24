# Norms: recycling, level, course type

These are **starting values**, not laws. They come from SLA research (below)
and from the norsk_it pilot (2026-10). Calibrate per course: if a norm can
only be met by stuffing texts, change the norm in `course.json`
(`near`/`far`) and write down why — don't damage the text.

## Contents
1. Why recycling (research basis)
2. Vocabulary schedule → texts.md §6
3. Grammar: coverage and rhythm
4. Level parameters (A1–C1) → texts.md §3
5. Course type adjustments → texts.md §4
6. Pilot calibration (norsk_it, B1→B1+, professional)
7. Level reference sources by language

---

## 1. Why recycling

- **Encounters.** Around 8–12 meetings for reliable recognition
  (Nation; Webb 2007); no magic number — the repetition effect is robust
  but depends on *how* the word is met (Uchihara et al. 2019 meta-analysis).
  Productive use needs more than recognition.
- **Varied encounters beat identical ones.** Different form, collocation,
  text type, skill (involvement load — Laufer & Hulstijn; desirable
  difficulties — Bjork). A return in another inflection or another
  situation counts for more than the same sentence again.
- **Expanding intervals.** Same sub-lesson → next ones → a few later →
  periodically to the end. The course gives the baseline rhythm; the
  platform's SRS personalises on top of it.
- **Coverage.** Comfortable reading needs about 95–98 % known running words
  (Hu & Nation 2000; their 98 % is inferred, and a 2023 replication confirmed it only
  in part), so a text can carry only ~2–5 % new words — and old words *must* fill the rest.
- **Grammar is not scheduled like words.** Declarative → proceduralised →
  automatic (DeKeyser); learners produce a structure only when ready for it
  (Pienemann, processability). Plan grammar by *sequence* (what it builds
  on) and by *input flood* after the explanation (Schmidt, noticing), and
  contrast it with the nearest older structure on return.
- **Four strands** (Nation): meaning-focused input, meaning-focused output,
  language-focused learning, fluency — fluency material (100 % known) is the
  most forgotten one and the cheapest recycling channel.

## 2. Vocabulary schedule

Moved to [texts.md](texts.md) §6 (A / R / G, windows, number of meetings). Two things the
audit needs besides:

- **known A** (`kjente_ord.md`): as A minus the own-exercise rule — they are targets for
  recycling, not for teaching;
- encounters are counted in three channels: texts, exercises, SRS/training.

Expressions follow the A-row and are practised within the unit, not only in their own
sub-lesson (texts.md §7).

## 3. Grammar: coverage and rhythm

**Coverage** (owner's decisions OQ-191 and OQ-192, 2026-12-23; pilot — norsk_it
unit 4). A course that names a level explains the grammar of that level:

- **Every atom of the course's level** in the platform catalogue is explained in
  exactly one unit. Norwegian B1 has 70 atoms: 3–6 new ones per unit of a
  14-unit course, all of one theme.
- **Part of the previous level comes back** in exercises, 1–3 atoms per unit,
  without a new explanation. Pick what the learners' first language makes
  hard. If a new rule does not hold together without an old one, explain the
  old one there (unit 4: *for å* beside *for at*).
- A level is advice to the author, not a property of the atom (plan 101, Р13): an
  atom of the next level is allowed when the unit's topic needs it.

**Three strands in every unit**, each with its own short page:

| Strand | File | Content | Page |
|---|---|---|---|
| Unit topic | `03_grammatikk.md` | the unit's own topic (grammar or register) | ≤ 400 words |
| Grammar of the level | `03b_grammatikk_<level>.md` | 3–6 atoms of one theme; each: the rule in one line, two examples from the unit's texts, one typical error | ≤ 400 words |
| Words and verbs | `03c_ord_og_verb.md` | one word-formation family + 3–6 particle verbs, all from the unit's texts | ≤ 400 words |

If the unit topic already is grammar of the level, extend it instead of adding a
second page (norsk_it unit 3). Particle verbs are learnt one by one: they are
A-words of the word list; only the rule about the object's place is an atom.

**Rhythm**

| Phase | Requirement |
|---|---|
| Introduction (own unit) | in ≥ 3 of 4 texts, ≥ 6 uses in total |
| Consolidation (next 2 units) | ≥ 2 uses in each |
| Maintenance (to the end) | ≥ 1 use in every later unit |
| Contrast | on return, place it next to the nearest older structure (preteritum vs perfektum, der vs hvor) |

The rhythm is counted per theme (spine topic), not per atom. A single atom of a
`03b` page needs ≥ 1 use in the unit's own texts.

Use before the introduction unit is not an error in courses above A2 —
most topics are familiar and deepened; for A1–A2 it is an error unless glossed.

## 4. Level parameters

Moved to [texts.md](texts.md) §3: text length, sentence length, new and active words,
expressions, genres A1–C1, with the source of each number in its §14.

Level is a property of the texts, not of the vocabulary list: if the measured sentence
length, subordination and abstraction do not grow across the course, the course does not
progress a level, whatever its plan says (the pilot planned B1→B2 and measured flat B1+,
see §6).

## 5. Course type adjustments

Moved to [texts.md](texts.md) §4.

## 6. Pilot calibration — norsk_it (B1→B1+, professional, 14 units × 4 texts)

| Metric | Before | After the full procedure |
|---|---|---|
| New words in lists | 637 | 443 (+137 moved to known words, 57 duplicates removed) |
| A-words back in a text within 4 | 22 % | 52 % |
| A-words twice within 8 | 11 % | 34 % |
| A-words in every later third | 20 % | 37 % |
| A-words never seen again | 30 % | 0 % |
| Grammar topics with a weak introduction | 10 of 13 | 0 |

Text growth: +3–28 % per text (about 180 vocabulary + 75 grammar edits).
Lessons: "twice within 8" is hard to reach without stuffing in a
professional B1+ course — use `far: 12` for such courses. The heuristic
matcher misses compounds (`supporthenvendelser`) and irregular forms, so
real recycling is a little higher than reported.

**Unit volume with the three grammar strands** (unit 4 against unit 3, the volume
approved by the owner on 2026-12-23):

| Metric | Unit 3 | Unit 4 |
|---|---|---|
| Exercises, dictation included | 30 | 37 |
| Items (questions and gaps), dictation excluded | 134 | 180 |
| Grammar pages / words on them | 1 / 374 | 3 / ≈ 1 100 |
| Exercises / items in the grammar module | 5 / 22 | 12 / 66 |

Treat unit 4 as the ceiling: something new in a unit replaces something else.
Text growth for the grammar inserts was ≤ 8 % per text.

## 7. Level reference sources

- **English:** English Vocabulary Profile and English Grammar Profile
  (Cambridge) — words and structures tagged by CEFR level; use them to
  decide "known at this level" and the grammar inventory of A1–C1 courses.
- **Norwegian:** no open word list tagged by level, like EVP, was found. Use:
  - *grammar* — the platform catalogue
    (`services/content-service/prisma/data/grammar-atoms/nb.ts`);
  - *words* — the platform's own lower-level courses as the objective base
    (seed `services/content-service/prisma/data/<course>/vocab.json` and MD
    courses in `docs/courses/`) and frequency lists; mark everything else as
    "оценка" for the author to confirm;
  - *functions and genres* — `speech_map.md`, built from
    [Læreplan i norsk for voksne innvandrere](https://cdn.sanity.io/files/dc7vqrwe/production/cd00af972130453b1cb9ee655e64ac4a16923d49.pdf)
    (2021, A1–B2), the
    [Core Inventory for General English](https://www.eaquals.org/wp-content/uploads/EAQUALS_British_Council_Core_Curriculum_April2011.pdf)
    (functions and connectors A1–C1, English phrases), for A1–A2 also the chapter
    list of [NTNU LearnNoW](https://www.ntnu.edu/learnnow/info/toc/what-to-learn);
  - *phrases* — `scripts/phrase_freq.py` and *faste uttrykk* in Bokmålsordboka;
  - *exist, not read by us*: *Norsk profil* (ed. C. Carlsen, Novus 2012, CEFR for
    Norwegian) and *Et terskelnivå for norsk* (Council of Europe, 1988). Worth
    getting if functions or phrases are disputed.
- Other languages: look for a CEFR-tagged profile first (Profile Deutsch,
  Referentiel FLE…); otherwise follow the Norwegian approach.
