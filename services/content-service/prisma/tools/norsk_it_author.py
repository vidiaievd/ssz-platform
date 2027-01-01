#!/usr/bin/env python3
"""Authoring helpers for «Norsk på jobb — IT» seed data.

The seed data (`prisma/data/norsk-it/`) is the source of truth for the
exercises of every converted leksjon; the course Markdown
(`docs/courses/norsk_it/leksjon_NN/04_oppgaver.md`) is rendered from it by
the skill script `seed_to_md.py`.

This module holds the helpers that build exercise documents in the shape the
templates expect (`mc`, `rg`, `sa`, `gap`, `match`, `order`, `errors`,
`schema`, `sort`, `speak`, `write`, `dictation`). The units themselves live in
`norsk_it_units.py` (leksjon 1–3) and `norsk_it_unitNN.py` (from leksjon 4 on, one
file each); the former calls `build()`.

    python3 prisma/tools/norsk_it_units.py        # from services/content-service

Listening on the lesson narration goes to `exercises.json`, first in its
sub-lesson: the seed turns its `lessonKey` into a `lessonRef` and the clip is
found at read time, so it plays as soon as the lesson is narrated (plan 91,
step 1a.6). Dictations wait for a clip with timecodes and are written to
`exercises.pending.json` — same format, not read by the seed.
"""
import json, pathlib, re, sys

SERVICE = pathlib.Path(__file__).resolve().parents[2]
DATA = SERVICE / 'prisma' / 'data' / 'norsk-it'
COURSE = SERVICE.parents[1] / 'docs' / 'courses' / 'norsk_it'
SKILL = SERVICE.parents[1] / '.claude' / 'skills' / 'language-course-design' / 'scripts'


# ─── Lesson texts ────────────────────────────────────────────────────────────
def unit_dir(n):
    return COURSE / f'leksjon_{n:02d}'


# The grammar pages of a leksjon: its own topic, and from leksjon 4 on the B1 atoms the map of the
# course gives it and the page on word formation and particle verbs (grammatikk_atomer.md §2).
GRAMMAR_FILES = {'': '03_grammatikk.md', 'b': '03b_grammatikk_b1.md', 'c': '03c_ord_og_verb.md'}


def sync_lessons(n):
    """Copy the unit's texts and grammar from the course Markdown into the seed data."""
    text = (unit_dir(n) / '01_tekster.md').read_text()
    for m in re.finditer(r'^## (\d+[A-D]) — [^\n]*\n(.*?)(?=^---\s*$|^## \d+[A-D] — |\Z)', text, re.S | re.M):
        (DATA / 'lessons' / f'{m.group(1)}.md').write_text(m.group(2).strip() + '\n')
    for suffix, name in GRAMMAR_FILES.items():
        source = unit_dir(n) / name
        if source.exists():
            (DATA / 'grammar' / f'{n}{suffix}.md').write_text(source.read_text())


def lesson_text(sub):
    return (DATA / 'lessons' / f'{sub}.md').read_text()


def flat(s):
    return re.sub(r'\s+', ' ', re.sub(r'[*>]', '', s)).strip()


def passage(sub, snippet):
    """The paragraph of the sub-lesson text that holds `snippet` (found whitespace-insensitive),
    as written: its quotes, lists and bold stay Markdown, which the runners draw (plan 91, 1.8-64 —
    a flattened passage ran a job ad's lists into one line)."""
    want = flat(snippet)
    found = [para.strip() for para in re.split(r'\n\s*\n', lesson_text(sub)) if want in flat(para)]
    if not found:
        raise SystemExit(f'{sub}: passage not found for «{snippet}»')
    # A short snippet that stands in two paragraphs silently showed the learner the wrong one.
    if len(found) > 1:
        raise SystemExit(f'{sub}: «{snippet}» stands in {len(found)} paragraphs; quote more of the one meant')
    return found[0]


def quote(sub, snippet):
    """Assert that a quote is in the text as written (line wraps allowed) and return it."""
    if flat(snippet) not in flat(lesson_text(sub)):
        raise SystemExit(f'{sub}: quote not in text «{snippet}»')
    return snippet


# ─── Closed templates ────────────────────────────────────────────────────────
SA_SETTINGS = {'passRule': 'all', 'passN': 2, 'typos': True, 'caseless': True, 'minWords': 2,
               'showBreakdown': True, 'showModel': 'onClose', 'aiStage': False, 'aiGrammar': True,
               'teacherReview': 'flagged', 'progress': True}


def sa(key, sub, title, instr_ru, qs, instr_nb='Svar med egne ord, i hele setninger.'):
    """short_answer. qs: (prompt, [[anchors of element 1], …], model, why, snippet)."""
    questions, answers = [], {}
    for i, (prompt, elements, model, why, snip) in enumerate(qs, 1):
        qid = f'sa{i}'
        questions.append({'id': qid, 'kind': 'reading', 'prompt': prompt, 'passage': passage(sub, snip)})
        for anchors in elements:
            if not any(re.search(rf'(?<!\w){re.escape(a)}(?!\w)', model, re.I) for a in anchors):
                raise SystemExit(f'{key} {qid}: model does not hold any of {anchors}')
        answers[qid] = {
            'elements': [{'id': f'e{j}', 'label': a[0][:1].upper() + a[0][1:], 'anchors': a, 'required': True}
                         for j, a in enumerate(elements, 1)],
            'model': model, 'why': why}
    return {'key': key, 'template': 'short_answer', 'instruction': instr_ru,
            'content': {'title': title, 'instruction': instr_nb, 'questions': questions,
                        'settings': dict(SA_SETTINGS)},
            'expectedAnswers': {'questions': answers}}


RG_SETTINGS = {'numbering': True, 'shuffleRows': False, 'layout': 'auto', 'showText': True, 'retry': 'one',
               'lockCorrect': True, 'showWhy': 'wrong', 'revealKey': True, 'passThreshold': 70, 'progress': True}


def rg(key, sub, label, rows):
    """multiple_choice_group «Riktig eller galt». rows: (statement, True/False, why, quote from the text)."""
    return {'key': key, 'template': 'multiple_choice_group',
            'instruction': f'Верно или неверно? Отвечайте по тексту {sub}.',
            'content': {'title': f'Riktig eller galt — tekst {sub}',
                        'instruction': 'Er påstandene riktige eller gale? Svar ut fra teksten.',
                        'source': {'mode': 'inline', 'label': f'Tekst {sub} — {label}', 'text': lesson_text(sub)},
                        'columns': [{'id': 'c-riktig', 'label': 'Riktig', 'short': 'R'},
                                    {'id': 'c-galt', 'label': 'Galt', 'short': 'G'}],
                        'rows': [{'id': str(i), 'text': r[0]} for i, r in enumerate(rows, 1)],
                        'settings': dict(RG_SETTINGS)},
            'expectedAnswers': {'rows': {str(i): {'answer': 'c-riktig' if r[1] else 'c-galt', 'why': r[2],
                                                  'quote': quote(sub, r[3])}
                                         for i, r in enumerate(rows, 1)}}}


MC_SETTINGS = {'letters': True, 'layout': 'list', 'shuffle': True, 'shuffleQuestions': False, 'instant': False,
               'retry': 'one', 'eliminate': False, 'showWhyWrong': True, 'explainOnCorrect': True,
               'progress': True}


def mc(key, title, instr_ru, instr_nb, qs, kind='vocab', audio=None):
    """multiple_choice. qs: (context, stem, [options], index of the right one, why[, {index: rebuttal}])."""
    questions, answers = [], {}
    for i, q in enumerate(qs, 1):
        context, stem, opts, right, why = q[:5]
        rebut = q[5] if len(q) > 5 else {}
        ids = 'abcd'
        questions.append({'id': f'q{i}', 'kind': kind, 'context': context, 'stem': stem,
                          'options': [{'id': ids[j], 'text': o, 'fixed': False} for j, o in enumerate(opts)]})
        answers[f'q{i}'] = {'correctOptionId': ids[right], 'why': why,
                            'options': {ids[j]: t for j, t in rebut.items()}}
    content = {'title': title, 'instruction': instr_nb, 'questions': questions, 'settings': dict(MC_SETTINGS)}
    if audio:
        content['audio'] = audio
    return {'key': key, 'template': 'multiple_choice', 'instruction': instr_ru, 'content': content,
            'expectedAnswers': {'questions': answers}}


def gap(key, instr_ru, sentences, distractors=(), free=False, title=None, hint=None):
    """word_bank_gap_fill. sentences: ('Text with one [gap].', fallback[, why[, [alternatives][, hint]]]).

    `free=True` — no bank, the learner types the word (recall); `alternatives` and the
    per-sentence `hint` are honoured there.
    """
    sents, feedback, alts = [], {}, {}
    for i, s in enumerate(sentences, 1):
        text, fallback = s[0], s[1]
        why = s[2] if len(s) > 2 else ''
        tokens = text.split()
        gaps = [j for j, t in enumerate(tokens) if '[' in t]
        if not gaps:
            raise SystemExit(f'{key} s{i}: no gap in «{text}»')
        row = {'id': f's{i}', 'text': text.replace('[', '').replace(']', ''), 'gaps': gaps}
        if len(s) > 4 and s[4]:
            row['hint'] = s[4]
        sents.append(row)
        for j in gaps:
            feedback[f's{i}#{j}'] = {'fallback': fallback, 'why': why, 'pairs': {}}
            if len(s) > 3 and s[3]:
                alts[f's{i}#{j}'] = list(s[3])
    content = {'sentences': sents, 'distractors': list(distractors),
               'settings': {'shuffle': True, 'allowReuse': False, 'showBankCount': False,
                            'caseSensitive': False, 'input': 'free' if free else 'bank'}}
    if title:
        content['title'] = title
    doc = {'key': key, 'template': 'word_bank_gap_fill', 'instruction': instr_ru, 'content': content,
           'expectedAnswers': {'feedback': feedback}}
    if alts:
        doc['expectedAnswers']['alternatives'] = alts
    if hint:
        doc['hint'] = hint
    return doc


def match(key, instr_ru, pairs, variant='halves', distractors=()):
    """match_pairs. pairs: (left, right, default feedback)."""
    return {'key': key, 'template': 'match_pairs', 'instruction': instr_ru,
            'content': {'pairs': [{'id': f'p{i}', 'left': p[0], 'right': p[1], 'rightId': f'r{i}'}
                                  for i, p in enumerate(pairs, 1)],
                        'variant': variant,
                        'distractors': [{'id': f'x{i}', 'text': t} for i, t in enumerate(distractors, 1)],
                        'settings': {'distractors': bool(distractors), 'shuffle': True, 'showRemaining': True}},
            'expectedAnswers': {'feedback': {f'p{i}': {'def': p[2]} for i, p in enumerate(pairs, 1)}}}


def order(key, instr_ru, context, items, explanation):
    """text_order. items in the right order."""
    ids = 'abcdefghij'
    return {'key': key, 'template': 'text_order', 'instruction': instr_ru,
            'content': {'kind': 'sentences', 'context': context,
                        'items': [{'id': ids[i], 'text': t} for i, t in enumerate(items)]},
            'expectedAnswers': {'order': list(ids[:len(items)]), 'explanation': explanation}}


def sort(key, title, instr_ru, instr_nb, buckets, items):
    """sort_into_buckets. buckets: (id, label, rule — its first clause is the learner's hint);
    items: (text, bucket id, why)."""
    ids = [b[0] for b in buckets]
    for text, bucket, _ in items:
        if bucket not in ids:
            raise SystemExit(f'{key}: «{text}» is put in an unknown bucket «{bucket}»')
    return {'key': key, 'template': 'sort_into_buckets', 'instruction': instr_ru,
            'content': {'title': title, 'instruction': instr_nb,
                        'buckets': [{'id': b[0], 'label': b[1], 'rule': b[2]} for b in buckets],
                        'useNone': False, 'noneLabel': '',
                        'items': [{'id': f'i{i}', 'text': it[0]} for i, it in enumerate(items, 1)],
                        'settings': {'shuffle': True, 'showRemaining': False, 'hints': True, 'revealKey': True,
                                     'attempts': 0, 'threshold': 70}},
            'expectedAnswers': {'items': {f'i{i}': {'bucketId': it[1], 'also': [], 'why': it[2],
                                                    'fb': {'def': it[2], 'ov': {}}}
                                          for i, it in enumerate(items, 1)}}}


# An answer passes when it is one of the listed sentences, wherever the learner made the change. The
# kernel's default also wants the change in the place the key expects, and so passes almost none of the
# other answers (1.8-208). `typo`: otherwise a one-letter mistake counts as corrected when the word is only
# marked (1.8-210). `ignorePunct`: a word put in after the last one lands behind the full stop.
# `caseInsensitive`: a new or moved first word is typed small («den som kommer …», «å Skrive …»); an item about
# capital letters needs a `check` of its own.
ANY_LISTED_ANSWER = {'requireAllSpans': False, 'strayEdits': 'ignore', 'typo': False, 'ignorePunct': True,
                     'caseInsensitive': True}


def errors(key, instr_ru, hint, note, items, check=ANY_LISTED_ANSWER):
    """error_correction. items: (wrong sentence, right sentence, note[, [other accepted sentences]]).
    One contiguous error each. Another accepted sentence may be a pattern: «(Hvis|Dersom) …, (|så )må du …».
    `check` — the kernel's check settings that differ from its defaults."""
    content, answers = [], {}
    for i, (wrong, ref, why, *more) in enumerate(items):
        w, r = wrong.split(), ref.split()
        a = 0
        while a < min(len(w), len(r)) and w[a] == r[a]:
            a += 1
        b = 0
        while b < min(len(w), len(r)) - a and w[-1 - b] == r[-1 - b]:
            b += 1
        # The key is the kernel's span key, punctuation included; a stripped one loses the note.
        fix = ' '.join(r[a:len(r) - b])
        if wrong == ref:
            raise SystemExit(f'{key} s-{i}: wrong and right sentences are the same')
        content.append({'id': f's-{i}', 'wrong': wrong})
        answers[f's-{i}'] = {'ref': ref, 'meta': {f'{a}:{len(w) - b}:{fix}': {'note': why}}}
        if more:
            answers[f's-{i}']['alts'] = list(more[0])
    return {'key': key, 'template': 'error_correction', 'instruction': instr_ru, 'hint': hint,
            'content': {'mode': 'sentences', 'note': note, 'items': content, **({'check': dict(check)} if check else {})},
            'expectedAnswers': {'items': answers}}


SUB_SCHEMA = [
    {'id': 'subjunksjon', 'short': 'sub', 'label': 'Subjunksjon', 'hint': 'om eller spørreordet', 'optional': False},
    {'id': 'subjekt', 'short': 'n', 'label': 'Subjekt', 'hint': '', 'optional': False},
    {'id': 'adverbial', 'short': 'a', 'label': 'Adverbial', 'hint': 'ikke, alltid, ofte — foran verbet', 'optional': True},
    {'id': 'verbal', 'short': 'v', 'label': 'Verbal', 'hint': 'Finitt verb først, så infinitiv eller partisipp', 'optional': False},
    {'id': 'sluttfelt', 'short': 'N', 'label': 'Sluttfelt', 'hint': 'Objekt og andre utfyllinger', 'optional': True},
]


# Weak pronouns stand with the subject, before «ikke»: Jeg kjenner dem ikke. Dessverre rekker jeg det ikke.
MAIN_SCHEMA = [
    {'id': 'forfelt', 'short': 'F', 'label': 'Forfelt', 'hint': 'Bare ett ledd', 'optional': False},
    {'id': 'verbal', 'short': 'v', 'label': 'Verbal', 'hint': 'Verbet med tid', 'optional': False},
    {'id': 'subjekt', 'short': 'n', 'label': 'Subjekt og små pronomen', 'hint': 'jeg, vi … og det, den, dem', 'optional': True},
    {'id': 'adverbial', 'short': 'a', 'label': 'Adverbial', 'hint': 'ikke, aldri', 'optional': True},
    {'id': 'sluttfelt', 'short': 'N', 'label': 'Sluttfelt', 'hint': 'Det andre verbet og resten', 'optional': True},
]


def schema(key, title, instr_ru, instr_nb, hint, rows, sub_hint=None, clause='sub'):
    """sentence_schema, one kind of clause: `sub` or `main`. rows: (source, [(chunk, field)], [extras], why, {chunk index: feedback});
    the index counts from 0.
    `sub_hint` — the hint of the first field when the clause is not an indirect question."""
    fields = [{**f, 'hint': sub_hint} if sub_hint and f['id'] == 'subjunksjon' else f for f in (SUB_SCHEMA if clause == 'sub' else MAIN_SCHEMA)]
    crows, answers = [], {}
    for i, (source, chunks, extras, why, fb) in enumerate(rows, 1):
        rid = f'r{i}'
        if not set(fb) <= set(range(len(chunks))):
            raise SystemExit(f'{key} {rid}: feedback for a chunk that is not there {sorted(fb)}')
        crows.append({'id': rid, 'clause': clause, 'source': source,
                      'chunks': [{'id': f'{rid}c{j}', 'text': c[0]} for j, c in enumerate(chunks, 1)],
                      'extras': [{'id': f'{rid}x{j}', 'text': e} for j, e in enumerate(extras, 1)]})
        answers[rid] = {'text': ' '.join(c[0] for c in chunks), 'why': why,
                        'fields': {f'{rid}c{j}': c[1] for j, c in enumerate(chunks, 1)},
                        'alt': {}, 'fb': {f'{rid}c{j + 1}': t for j, t in fb.items()}}
    return {'key': key, 'template': 'sentence_schema', 'instruction': instr_ru, 'hint': hint,
            'content': {'title': title, 'instruction': instr_nb, 'presetId': 'blank', 'clauses': [clause],
                        'schema': {clause: fields}, 'rows': crows,
                        'settings': {'labels': True, 'hints': True, 'counts': False, 'prefill': 'none',
                                     'markEmpty': False, 'perField': True, 'hintAfterMistake': True,
                                     'shuffle': True, 'extras': True, 'order': 'strict'}},
            'expectedAnswers': {'rows': answers}}


# ─── Free-form templates ─────────────────────────────────────────────────────
# Rubric criteria shared by the speaking tasks: id → (name, description, levels 0–3)
CRIT = {
    'content_text': ('Innhold', 'Svarer riktig på spørsmålet, ut fra teksten.',
                     ['Svarer ikke, eller svaret stemmer ikke med teksten.',
                      'Svaret er delvis riktig; viktig informasjon mangler.',
                      'Riktig svar, men uklart eller med en liten feil i fakta.',
                      'Riktig og fullstendig svar i en hel setning.']),
    'content_self': ('Innhold', 'Svarer på spørsmålet og forteller noe om seg selv.',
                     ['Svarer ikke på spørsmålet.', 'Svarer bare med ett ord eller en halv setning.',
                      'Svarer på spørsmålet, men forteller ikke noe mer.',
                      'Svarer på spørsmålet og forteller noe konkret i tillegg.']),
    'content_plan': ('Innhold', 'Dekker punktene i planen, i en rekkefølge som er lett å følge.',
                     ['Dekker ingen av punktene.', 'Dekker ett punkt, eller bare stikkord.',
                      'Dekker de obligatoriske punktene, men kort eller ujevnt.',
                      'Dekker alle punktene, konkret og i en tydelig rekkefølge.']),
    'pron': ('Uttale', 'Lyder, trykk og tonefall. Blir ordene forstått?',
             ['Vanskelig å forstå.', 'Forstås med anstrengelse; gjennomgående feil i kjente lyder.',
              'Forstås lett; enkelte lyder eller trykk sitter ikke.',
              'Tydelig og trygg uttale; trykk og tonefall stemmer.']),
    'flow': ('Flyt', 'Tempo, pauser, nøling og selvretting.',
             ['Stopper opp så ofte at innholdet forsvinner.', 'Mange pauser midt i setninger.',
              'Jevnt tempo med noen nølinger.', 'Naturlig tempo og pauser på riktig sted.']),
    'acc': ('Nøyaktighet', 'Leser det som står: ingen ord hoppet over, lagt til eller byttet.',
            ['Mange ord mangler eller er byttet ut.', 'Flere feil som endrer meningen.',
             'Én-to små feil som ikke endrer meningen.', 'Leser teksten nøyaktig som den står.']),
}

# Rubric levels of a dialogue. Each answer is marked by itself, so a level must be reachable in one
# answer: "in all four answers" or "three set phrases" never is (finding 1.8-206).
ANSWER_DOES_ITS_JOB = [
    'Svarer ikke på det den andre sier.',
    'Svarer, men gjør ikke det situasjonen ber om.',
    'Gjør noe av det situasjonen ber om, eller alt, men uklart.',
    'Gjør det situasjonen ber om, konkret og lett å forstå.',
]
ANSWER_IS_WELL_SAID = [
    'Feilene gjør svaret vanskelig å forstå.',
    'Bare enkeltord, eller gjennomgående feil i ordstilling.',
    'Lett å forstå, men uten et uttrykk som passer i situasjonen, eller med feil i ordstilling etter uttrykket.',
    'Minst ett uttrykk som passer i situasjonen, med riktig ordstilling; få andre feil. Andre uttrykk enn eksemplene teller også.',
]


def speak(key, mode, title, instr_ru, instr_nb, prompts, rubric, pass_score):
    """read_aloud.

    prompts — dicts: label, note (to the teacher), model (the learner's example, monologue / dialogue —
    shown after the verdict or for self-rating, plan 91 step 1a.3b), and by mode: `text` + `focus` [(word, note)] (read),
    `plan` [(text, required)] (monologue), `situation` + `partner` (dialogue); seconds (min, max, prep).
    rubric — [(criterion id from CRIT or a (id, name, desc, levels) tuple, weight)].
    """
    cps, notes = [], {}
    for i, p in enumerate(prompts, 1):
        pid = f'p{i}'
        mn, mx, prep = p['seconds']
        cps.append({'id': pid, 'label': p['label'], 'text': p.get('text', ''),
                    'image': {'assetId': '', 'caption': '', 'alt': ''},
                    'plan': [{'id': f'{pid}-pl{j}', 'text': t, 'required': req}
                             for j, (t, req) in enumerate(p.get('plan', []), 1)],
                    'turn': {'situation': p.get('situation', ''), 'partner': p.get('partner', '')},
                    'minSeconds': mn, 'maxSeconds': mx, 'prepSeconds': prep})
        notes[pid] = {'note': p['note'],
                      **({'model': p['model']} if p.get('model') else {}),
                      'focus': [{'id': f'{pid}-f{j}', 'word': w, 'note': n}
                                for j, (w, n) in enumerate(p.get('focus', []), 1)]}
    crub, krub = [], {}
    for c, weight in rubric:
        cid, name, desc, levels = (c, *CRIT[c]) if isinstance(c, str) else c
        cid = cid.split('_')[0]
        crub.append({'id': cid, 'name': name, 'desc': desc, 'weight': weight, 'studentVisible': True})
        krub[cid] = {'levels': levels}
    return {'key': key, 'template': 'read_aloud', 'instruction': instr_ru,
            'content': {'title': title, 'instruction': instr_nb, 'language': 'nb', 'mode': mode, 'prompts': cps,
                        'rubric': crub,
                        'recording': {'takes': 3, 'chooseBest': True, 'listenBack': True, 'countdown': True,
                                      'micCheck': True, 'keepAllTakes': False},
                        'settings': {'passScore': pass_score, 'showRubric': 'afterGraded',
                                     'showModel': 'afterGraded', 'revision': 'return'},
                        'review': dict(READ_ALOUD_REVIEW)},
            'expectedAnswers': {'prompts': notes, 'rubric': krub}}


# The author allows the AI stage; ai-service decides what a given payer gets (exercises.md §7).
READ_ALOUD_REVIEW = {'aiStage': True, 'ai': {'transcript': True, 'pronunciation': True, 'fluency': False,
                                             'draft': True}, 'aiVisibility': 'teacher'}
WRITING_AI = {'aiStage': True, 'ai': {'grammar': True, 'task': True, 'structure': True, 'lexis': True,
                                      'draft': True}, 'aiVisibility': 'teacher', 'aiSelfLimit': 0}

W_STRUCT = ['Ingen struktur.', 'Løse setninger uten sammenheng.', 'Forståelig rekkefølge, få bindeord.',
            'Tydelig struktur og gode bindeord.']
W_LEXIS = ['Svært begrenset ordforråd, mange skrivefeil.', 'Enkelt ordforråd, flere skrivefeil.',
           'Passende ordforråd, enkelte skrivefeil.', 'Presist ordforråd fra leksjonen, nesten ingen skrivefeil.']


def write(key, mode, instr_ru, instr_nb, prompt, points, phrases, rubric, words, pass_score, model,
          recipient='', register='formal', source=''):
    """writing_task. `source` — the text to retell (mode `retell`). points: (text, [keywords]); rubric: (name, desc, weight, metric, levels 0–3) × 4."""
    lo, hi = words
    return {'key': key, 'template': 'writing_task', 'instruction': instr_ru,
            'content': {'mode': mode, 'instruction': instr_nb, 'prompt': prompt, 'source': source,
                        'image': {'caption': '', 'alt': ''},
                        'letter': {'register': register, 'recipient': recipient},
                        'points': [{'id': f'p{i}', 'text': p[0], 'required': True} for i, p in enumerate(points, 1)],
                        'phrases': list(phrases),
                        'rubric': [{'id': f'c{i}', 'name': r[0], 'desc': r[1], 'weight': r[2], 'metric': r[3]}
                                   for i, r in enumerate(rubric, 1)],
                        'settings': {'minWords': lo, 'maxWords': hi, 'timer': 0, 'blockPaste': True,
                                     'autosave': True, 'showWordCount': True, 'showPlan': True,
                                     'showPhrases': True, 'showRubric': 'afterGraded',
                                     'showModel': 'afterGraded', 'passScore': pass_score,
                                     **json.loads(json.dumps(WRITING_AI)), 'revision': 'return'}},
            'expectedAnswers': {'points': {f'p{i}': {'keywords': p[1]} for i, p in enumerate(points, 1)},
                                'rubric': {f'c{i}': {'levels': r[4]} for i, r in enumerate(rubric, 1)},
                                'model': model}}


# ─── Listening tasks ─────────────────────────────────────────────────────────
def lesson_audio(sub, title):
    """Listening layer that borrows the lesson narration. The seed resolves `lessonKey` to a
    `lessonRef` and writes the transcript from the narration script of the lesson body."""
    return {'enabled': True, 'source': 'lesson', 'lessonKey': sub, 'title': title,
            'settings': {'layout': 'gate', 'plays': 2, 'seek': False, 'speed': True, 'gate': 'first',
                         'transcriptWhen': 'after'}}


def listen(key, sub, title, qs):
    """Listening comprehension on the narration of the sub-lesson text: the text is hidden, the clip plays twice."""
    return mc(key, title, f'Послушайте текст {sub} (без опоры на текст) и ответьте на вопросы.',
              'Lytt til teksten uten å lese, og svar på spørsmålene.', qs, kind='listening',
              audio=lesson_audio(sub, title))


def dictation(key, title, instr_ru, sentences):
    """dictation. sentences: (text, why, [focus words])."""
    segs, key_segs = [], {}
    for i, (text, why, focus) in enumerate(sentences, 1):
        sid = f'd{i}'
        segs.append({'id': sid})
        tokens = [t.strip('.,;:!?«»') for t in text.split()]
        key_segs[sid] = {'text': text, 'why': why,
                         'focus': [{'id': f'{sid}-f{j}', 'wordIndex': tokens.index(w), 'why': ''}
                                   for j, w in enumerate(focus, 1)]}
    return {'key': key, 'template': 'dictation', 'instruction': instr_ru,
            'content': {'audio': {'enabled': True, 'source': 'asset', 'assetId': '', 'title': title},
                        'title': title, 'instruction': 'Lytt og skriv det du hører, setning for setning.',
                        'mode': 'segments', 'language': 'nb', 'segments': segs,
                        'marking': {'caseSensitive': False, 'punctuation': False, 'near': 'flag', 'extraCost': 1},
                        'settings': {'attempts': 3, 'threshold': 80, 'showWordCount': False, 'revealKey': True,
                                     'hints': True}},
            'expectedAnswers': {'segments': key_segs, 'orphans': []}}


# ─── Vocabulary ──────────────────────────────────────────────────────────────
def noun(word, gender, tr, definite, plural=None, def_plural=None):
    g = {'m': 'masculine', 'f': 'feminine', 'n': 'neuter'}[gender]
    props = {'gender': g, 'definite_singular': definite}
    if plural:
        props.update(plural_form=plural, definite_plural=def_plural)
    return {'word': word, 'partOfSpeech': 'NOUN', 'translation': tr, 'grammaticalProperties': props}


def verb(word, tr, present, past, perfect):
    return {'word': word, 'partOfSpeech': 'VERB', 'translation': tr,
            'grammaticalProperties': {'present_tense': present, 'past_tense': past, 'perfect_tense': perfect}}


def adj(word, tr, neuter=None, plural=None):
    w = {'word': word, 'partOfSpeech': 'ADJECTIVE', 'translation': tr}
    if neuter:
        w['grammaticalProperties'] = {'neuter_form': neuter, 'plural_form': plural}
    return w


def other(word, tr, pos='PHRASE'):
    return {'word': word, 'partOfSpeech': pos, 'translation': tr}


def chunk(sub, phrase, note):
    """An expression the reader highlights. The seed looks for the phrase in the lesson body and stops if it is gone."""
    if flat(phrase) not in flat(lesson_text(sub)):
        raise SystemExit(f'{sub}: the text has no «{phrase}» to highlight')
    return {'kind': 'chunk', 'phrase': phrase, 'note': note}


# ─── Speech tasks ────────────────────────────────────────────────────────────
def speech_task_keys():
    """The speech functions of the level guide (references/speech_map.md of the course skill)."""
    sys.path.insert(0, str(SKILL))
    from speech_map_data import TASKS
    return {t[0] for t in TASKS}


SPEECH_TASKS_PER_ITEM = 2
SPEECH_CRITERIA_MAX = 500  # SpeechCriteriaDto of content-service


def is_free(doc):
    """The learner says or writes something of their own: the only place a speech task can show."""
    return doc['template'] == 'writing_task' or (
        doc['template'] == 'read_aloud' and doc['content']['mode'] in ('monologue', 'dialogue'))


def speech_tasks(doc, rows):
    """The `speechTasks` of an exercise (plan 103 §4a, plan 104 §6): what the learner does with the language in it.
    rows: (function, prompt id or None for a written task, yes, partly). `yes` / `partly` say what the answer does
    when the function is done and half done — by the learner's action, never by a phrase to be heard. One or two
    functions each — the one the task is about, not all it touches."""
    key, known = doc['key'], speech_task_keys()
    if not is_free(doc):
        raise SystemExit(f'{key}: speech tasks belong to free speech and writing, not to {doc["template"]}')
    items = {p['id'] for p in doc['content'].get('prompts', [])}
    places = [(task, item) for task, item, *_ in rows]
    if len(set(places)) != len(places):
        raise SystemExit(f'{key}: a speech task is named twice')
    out = []
    for task, item, *criteria in rows:
        where = f'{key} {item or ""}'.strip()
        if task not in known and not re.fullmatch(r'egen\.[a-z0-9-]+', task):
            raise SystemExit(f'{key}: no speech task «{task}» in speech_map.md; the author\'s own one is `egen.<slug>`')
        # Every prompt is recorded and marked by itself, so its function and criteria are its own.
        if items and item is None:
            raise SystemExit(f'{key}: name the prompt of the speech task {task} ({", ".join(sorted(items))})')
        if item is not None and item not in items:
            raise SystemExit(f'{key}: no prompt «{item}» for the speech task {task}')
        if sum(i == item for _, i in places) > SPEECH_TASKS_PER_ITEM:
            raise SystemExit(f'{where}: more than {SPEECH_TASKS_PER_ITEM} speech tasks')
        if len(criteria) != 2 or not all(isinstance(c, str) and c.strip() for c in criteria):
            raise SystemExit(f'{where}: the speech task {task} does not say what «done» and «half done» look like')
        yes, partly = (c.strip() for c in criteria)
        if yes == partly or max(len(yes), len(partly)) > SPEECH_CRITERIA_MAX:
            raise SystemExit(f'{where}: «done» and «half done» of {task} are the same or over {SPEECH_CRITERIA_MAX} characters')
        out.append({'task': task, **({'item': item} if item else {}), 'yes': yes, 'partly': partly})
    return out


def check_speech_coverage(docs, without):
    """Every free task, prompt by prompt, has a speech task or a reason in `without` why it has none."""
    left = dict(without)
    for doc in filter(is_free, docs):
        key = doc['key']
        marked = {t.get('item') for t in doc.get('speechTasks', [])}
        items = [p['id'] for p in doc['content'].get('prompts', [])]
        whole = left.pop(key, None)
        if whole and marked:
            raise SystemExit(f'{key}: has a speech task and a reason to have none')
        for item in items or [None]:
            where = f'{key} {item}' if item else key
            reason = left.pop(where, None) if item else None
            if item in marked and reason:
                raise SystemExit(f'{where}: has a speech task and a reason to have none')
            if item not in marked and not (reason or whole):
                raise SystemExit(f'{where}: no speech task; add one to SPEECH_TASKS or a reason to NO_SPEECH_TASK')
    if left:
        raise SystemExit(f'NO_SPEECH_TASK names no free task: {sorted(left)}')


# ─── Writing the data files ──────────────────────────────────────────────────
def _load(name):
    p = DATA / name
    return json.loads(p.read_text()) if p.exists() else {}


def _dump(name, data):
    (DATA / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def _on_lesson_narration(doc):
    audio = doc['content'].get('audio') or {}
    return audio.get('source') == 'lesson'


def _move_ready(ex, pend):
    """Listening on the lesson narration needs no clip of its own, so it is seeded: moved from
    the pending list to the head of its sub-lesson's exercises. Whatever still waits stays."""
    for k in list(pend):
        ready = [d for d in pend[k] if _on_lesson_narration(d)]
        if not ready:
            continue
        moved = {d['key'] for d in ready}
        ex[k] = ready + [d for d in ex.get(k, []) if d['key'] not in moved]
        rest = [d for d in pend[k] if d['key'] not in moved]
        if rest:
            pend[k] = rest
        else:
            del pend[k]


def build(units, patches=()):
    """units: {n: {'vocab': {sub: (title, [words])}, 'exercises': {key: [docs]}, 'pending': {key: [docs]},
    'spans': {sub: [(phrase, note)]}, 'vocab_tail': {sub: [words]}}}.

    `vocab_tail` adds words after those a section already has: an item's id is its place in the list,
    so the lists of the first leksjoner only ever grow at the end.

    Replaces the unit's keys in exercises.json / exercises.pending.json / vocab.json / spans.json.
    `patches` are functions (exercises, pending) → None for units whose JSON is edited in place.
    """
    ex, pend, vocab = _load('exercises.json'), _load('exercises.pending.json'), _load('vocab.json')
    spans = _load('spans.json')
    for n, unit in units.items():
        for sub, (title, words) in unit.get('vocab', {}).items():
            vocab[sub] = {'title': title, 'words': words}
        for sub, words in unit.get('vocab_tail', {}).items():
            tail = {w['word'] for w in words}
            vocab[sub]['words'] = [w for w in vocab[sub]['words'] if w['word'] not in tail] + words
        for sub, rows in unit.get('spans', {}).items():
            spans[sub] = [chunk(sub, phrase, note) for phrase, note in rows]
        for k, docs in unit['exercises'].items():
            ex[k] = docs
        for k, docs in unit.get('pending', {}).items():
            pend[k] = docs
    for patch in patches:
        patch(ex, pend)
    _move_ready(ex, pend)
    keys = [d['key'] for docs in list(ex.values()) + list(pend.values()) for d in docs]
    dup = {k for k in keys if keys.count(k) > 1}
    if dup:
        raise SystemExit(f'duplicate exercise keys: {sorted(dup)}')

    def by_unit(k):
        m = re.match(r'(\d+)([A-D]?)', k)
        return (int(m.group(1)), m.group(2) or 'Z')
    _dump('exercises.json', {k: ex[k] for k in sorted(ex, key=by_unit)})
    _dump('exercises.pending.json', {k: pend[k] for k in sorted(pend, key=by_unit)})
    _dump('vocab.json', {k: vocab[k] for k in sorted(vocab, key=by_unit)})
    _dump('spans.json', {k: spans[k] for k in sorted(spans, key=by_unit)})
    print(f'exercises: {sum(len(v) for v in ex.values())} seeded, '
          f'{sum(len(v) for v in pend.values())} waiting for a clip; vocab sections: {len(vocab)}')
