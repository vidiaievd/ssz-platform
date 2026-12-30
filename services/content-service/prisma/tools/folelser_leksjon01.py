#!/usr/bin/env python3
"""Seed data of «Følelser», lesson 1 (plan 903): one module, its two days as sections.

    python3 prisma/tools/folelser_leksjon01.py     # from services/content-service

The lesson is written in docs/courses/folelser/leksjon_01/kilde.md (`ru| ` / `uk| ` lines); this script takes
the texts, words and translations from it and refuses to run when a phrase of an exercise is not there.
Timecodes come from lyd/timings.json (docs/courses/folelser/tools/voice_lesson.py). `clip:<name>` becomes an
asset id in seed-folelser.ts.
"""
import json, pathlib, re

from norsk_it_author import dictation, errors, gap, match, mc, speak, speech_tasks

SERVICE = pathlib.Path(__file__).resolve().parents[2]
SRC = SERVICE.parents[1] / 'docs' / 'courses' / 'folelser' / 'leksjon_01'
OUT = SERVICE / 'prisma' / 'data' / 'folelser'
LANGS = ('ru', 'uk')

kilde = (SRC / 'kilde.md').read_text()
sound = json.loads((SRC / 'lyd' / 'timings.json').read_text())
text = {lang: '\n'.join(l[4:] if l.startswith(lang + '| ') else l for l in kilde.split('\n')
                        if l[:4] not in ('ru| ', 'uk| ') or l.startswith(lang + '| ')) for lang in LANGS}
BLANK = r'\n\s*\n'
flat = lambda s: re.sub(r'\s+', ' ', s.replace('*', '').replace('\\', ''))
KILDE = flat(kilde)


def said(*phrases):
    """Every phrase of an exercise stands in the lesson the owner has read."""
    for p in phrases:
        if flat(p) not in KILDE:
            raise SystemExit(f'not in kilde.md: «{p}»')


def section(lang, start, end):
    """The body between two `## ` / `# ` headings, given by their order in the source (both languages alike)."""
    parts = re.split(r'^#{1,2} .*$', text[lang], flags=re.M)
    return '\n'.join(parts[start:end]).strip()


heads = re.findall(r'^ru\| #{1,2} (.*)$', kilde, re.M)
at = {h: i + 2 for i, h in enumerate(heads)}  # part 0 is before the title, part 1 after it


def part(lang, ru_heading):
    return section(lang, at[ru_heading], at[ru_heading] + 1)


def plain_nesting(s):
    """`*lei **seg***` → `*lei seg*`: the phone reader does not know bold inside italics."""
    s = re.sub(r'\*([^*\n]+)\*\*([^*\n]+)\*\*\*', r'*\1\2*', s)
    return re.sub(r'(?<!\*)\*([^*\n]+)\*\*([^*\n]+)\*\*([^*\n]+)\*(?!\*)', r'*\1\2\3*', s)


def cells(row):
    return [c.strip() for c in row.strip().strip('|').split('|')]


# ─── Words ───────────────────────────────────────────────────────────────────
FORMS = {
    'utslitt': ('ADJECTIVE', {'plural_form': 'utslitte'}),
    'stresset': ('ADJECTIVE', {'plural_form': 'stressede'}),
    'en følelse': ('NOUN', {'gender': 'masculine', 'definite_singular': 'følelsen', 'plural_form': 'følelser',
                            'definite_plural': 'følelsene'}),
    'å ta seg sammen': ('VERB', {'present_tense': 'tar seg sammen', 'past_tense': 'tok seg sammen',
                                 'perfect_tense': 'har tatt seg sammen'}),
    'å føle seg': ('VERB', {'present_tense': 'føler seg', 'past_tense': 'følte seg', 'perfect_tense': 'har følt seg'}),
    'å ha det travelt': ('VERB', {'present_tense': 'har det travelt', 'past_tense': 'hadde det travelt',
                                  'perfect_tense': 'har hatt det travelt'}),
    'å se … ut': ('VERB', {'present_tense': 'ser … ut', 'past_tense': 'så … ut', 'perfect_tense': 'har sett … ut'}),
    'å late som': ('VERB', {'present_tense': 'later som', 'past_tense': 'lot som', 'perfect_tense': 'har latt som'}),
}


def stored(head):
    """The word as the platform's lists keep it: no «å», no article. The lesson page shows them."""
    return re.sub(r'^(å|en|ei|et) ', '', head)


# The remarks under the word tables go to their words' notes, opened by a tap in the list.
REMARK_OF = ('lei seg', 'utslitt', 'ikke så verst')
remarks = {lang: dict(zip(REMARK_OF, (plain_nesting(l[2:]).replace('*', '') for l in part(lang, 'Слова').split('\n') if l.startswith('- ')),
                          strict=True)) for lang in LANGS}

words, word_rows = [], {}
for lang in LANGS:
    word_rows[lang] = [cells(l) for l in part(lang, 'Слова').split('\n')
                       if l.startswith('| **')]
    for i, (word, translation, example) in enumerate(word_rows[lang]):
        head, note = re.match(r'\*\*(.+?)\*\*(?: \((.+)\))?$', word).groups()
        ex, ex_tr = re.match(r'\*(.+?)\* — (.+)$', example).groups()
        if lang == 'ru':
            pos, forms = FORMS.get(head, ('PHRASE', None))
            words.append({'word': stored(head), 'partOfSpeech': pos, 'audio': f'clip:ord-{i + 1:02d}', 'example': ex,
                          'translations': {}, 'exampleTranslations': {}, 'usageNotes': {},
                          **({'grammaticalProperties': forms} if forms else {})})
        assert words[i]['word'] == stored(head)
        words[i]['translations'][lang] = translation
        words[i]['exampleTranslations'][lang] = ex_tr
        words[i]['usageNotes'][lang] = remarks[lang].get(head, note)
assert len(words) == 13


# ─── Lesson pages ────────────────────────────────────────────────────────────
def guides():
    """The explanation pages (`guide` lessons) of veiledning.md: how the course works, what each day is for."""
    source = re.sub(r'<!--.*?-->', '', (SRC / 'veiledning.md').read_text(), flags=re.S)
    out = {}
    for block in re.split(r'^## ', source, flags=re.M)[1:]:
        head, body = block.split('\n', 1)
        key, title, *display = [c.strip() for c in head.split('|')]
        tagged = {lang: [l[4:] for l in body.split('\n') if l.startswith(lang + '| ')] for lang in LANGS}
        assert len(tagged['ru']) == len(tagged['uk']), key
        first = {lang: [part(lang, 'Ситуация')] if '@situasjon' in body else [] for lang in LANGS}
        out[key] = {'kind': 'GUIDE', 'title': title, 'displayTitle': dict(zip(LANGS, display)), 'minutes': 2,
                    'pages': {lang: {'body': '\n\n'.join(first[lang] + tagged[lang]) + '\n', 'translations': {}} for lang in LANGS}}
    return out


# The words of the list as the dialogues and the texts say them. In kilde.md they are bold; the platform gets their places and
# underlines them. The pieces of a split phrase («ser … ut») name the same word and open one card.
IN_DIALOGUE = {
    'har det så travelt': 'ha det travelt', 'har det travelt': 'ha det travelt', 'ser': 'se … ut', 'ut': 'se … ut',
    'ta meg sammen': 'ta seg sammen', 'ta deg sammen': 'ta seg sammen', 'later': 'late som', 'som': 'late som',
    'later som': 'late som', 'føler meg': 'føle seg', 'lei meg': 'lei seg', 'i': 'i godt humør', 'godt humør': 'i godt humør',
    'følelsen': 'følelse', 'følelser': 'følelse', 'du trenger en pause': 'Jeg trenger en pause.', 'trengte': 'Jeg trenger en pause.',
    'en pause': 'Jeg trenger en pause.', 'hadde': 'ha det travelt', 'det travelt': 'ha det travelt', 'det så travelt': 'ha det travelt',
    'følte seg': 'føle seg', 'lot som': 'late som', 'så': 'se … ut',
}
LISTED = {w['word'].rstrip('.').lower(): w['word'] for w in words}


def marked_words(paragraph, index):
    """The line without the bold of its words, and where those words stand in it (offsets into the paragraph)."""
    label, line = re.match(r'(\*\*[^*]+:\*\* )?(.+)$', paragraph).groups('')
    out, found = label, []
    for i, piece in enumerate(line.split('**')):
        if i % 2:
            shown = next((p for p in (piece.rstrip('.'), piece.rstrip('.!?')) if p.lower() in LISTED or p.lower() in IN_DIALOGUE), '')
            word = LISTED.get(shown.lower()) or IN_DIALOGUE.get(shown.lower())
            if not word:
                raise SystemExit(f'not a word of the lesson: «{piece}» in «{paragraph}»')
            found.append({'paragraph': index, 'start': len(out), 'end': len(out) + len(shown), 'text': shown, 'word': word})
        out += piece
    assert max(map(ord, out)) < 0x10000, out  # offsets are UTF-16 on the platform
    return out, found


def dialogue_page(lang, name, table_heading, clip, title, intro):
    """The dialogue line by line: the translation, the time in the recording, the places of the lesson's words.

    Paragraphs are numbered over the whole body: the task line, the recording and the remarks count too."""
    raw = re.search(f'<!-- {name} -->\n(.*?)<!-- /{name} -->', text[lang], re.S).group(1).strip()
    raw = re.sub(r'^\*\*(\w+)\*\* \*\((\w+)\):\*', r'**\1 (\2):**', raw, flags=re.M)
    lines = [cells(l)[1] for l in part(lang, table_heading).split('\n') if l.startswith('| ')][1:]
    paragraphs = [intro, f'[audio:clip:{clip} "{title}"]', *re.split(r'\n\s*\n', raw)]
    turns = [i for i, p in enumerate(paragraphs) if p.startswith('**')]
    marks, spoken = sound['clips'][clip]['marks'], sound['lines'][name]
    if not len(turns) == len(lines) == len(marks) == len(spoken):
        raise SystemExit(f'{name}.{lang}: {len(turns)} lines, {len(lines)} translations, {len(marks)} times, {len(spoken)} voiced')
    placed = []
    for i, (who, said_there) in zip(turns, spoken):
        paragraphs[i], found = marked_words(paragraphs[i], i)
        placed += found
        speaker, line = re.match(r'\*\*(\w+)[^*]*:\*\* (.+)$', paragraphs[i]).groups()
        if (speaker, line) != (who, said_there):
            raise SystemExit(f'{name}: the recording says «{who}: {said_there}», the text «{speaker}: {line}»')
    if missing := {w['word'] for w in words} - {f['word'] for f in placed}:
        raise SystemExit(f'{name}: not marked in the dialogue: {missing}')
    return {'body': '\n\n'.join(paragraphs) + '\n', 'translations': dict(zip(turns, lines)), 'recording': f'clip:{clip}',
            'times': {i: [round(m['start'] * 1000), round(m['end'] * 1000)] for i, m in zip(turns, marks)}, 'words': placed}


def reading_page(lang, name, table_heading):
    """A text to read: its paragraphs with their translations (a `###` heading has none) and the lesson's words."""
    raw = re.search(f'<!-- {name} -->\n(.*?)<!-- /{name} -->', text[lang], re.S).group(1).strip()
    paragraphs = re.split(BLANK, raw)[1:]  # the first is the title
    prose = [i for i, p in enumerate(paragraphs) if not p.startswith('### ')]
    rows = [plain_nesting(cells(l)[1]) for l in part(lang, table_heading).split('\n') if re.match(r'\| \d+ \|', l)]
    if len(prose) != len(rows):
        raise SystemExit(f'{name}.{lang}: {len(prose)} paragraphs, {len(rows)} translations')
    placed = []
    for i in prose:
        paragraphs[i], found = marked_words(paragraphs[i], i)
        placed += found
    # The phone shows a translation as plain text.
    return {'body': '\n\n'.join(paragraphs) + '\n', 'translations': {i: r.replace('*', '') for i, r in zip(prose, rows)}, 'words': placed}


def after(lang, name):
    """The task line under a text: the paragraph below it."""
    return re.split(BLANK, text[lang].split(f'<!-- /{name} -->')[1].strip())[0]


def before(lang, name):
    """The task line of a dialogue: the paragraph above it."""
    return re.split(r'\n\s*\n', text[lang].split(f'<!-- {name} -->')[0].strip())[-1]


lessons = {
    **guides(),
    'dialog-1': {'kind': 'DIALOGUE', 'title': 'Fredag kveld — les og lytt', 'displayTitle': {'ru': 'Диалог с текстом', 'uk': 'Діалог із текстом'},
                 'pages': {lang: dialogue_page(lang, 'd1', 'Перевод диалога 1', 'd1', 'Fredag kveld', before(lang, 'd1')) for lang in LANGS}},
    'dialog-2': {'kind': 'DIALOGUE', 'title': 'På kafeen — les', 'displayTitle': {'ru': 'Новый диалог: текст', 'uk': 'Новий діалог: текст'},
                 'pages': {lang: dialogue_page(lang, 'd2', 'Перевод диалога 2', 'd2', 'På kafeen', before(lang, 'd2')) for lang in LANGS}},
    'tekst-1': {'kind': 'TEXT', 'title': 'Ingrids fredag', 'displayTitle': {'ru': 'Рассказ: пятница Ингрид', 'uk': 'Розповідь: п\'ятниця Інґрід'},
                'pages': {lang: reading_page(lang, 't1', 'Перевод рассказа') for lang in LANGS}},
    'notatbok-1': {'kind': 'TEXT', 'title': 'Nadias notatbok: Ord for hvordan jeg har det', 'displayTitle': {'ru': 'Записи Нади: слова о том, как я', 'uk': 'Нотатки Наді: слова про те, як я'},
                   'pages': {lang: reading_page(lang, 't2', 'Перевод записей Нади') for lang in LANGS}},
}
if missing := {w['word'] for w in words} - {f['word'] for k in ('tekst-1', 'notatbok-1') for f in lessons[k]['pages']['ru']['words']}:
    raise SystemExit(f'not in the texts to read: {missing}')


# ─── Rule ────────────────────────────────────────────────────────────────────
def rule_body(lang):
    out, examples = [], []
    for l in part(lang, 'Правило: когда *at* можно опустить').split('**А.')[0].strip().split('\n'):
        if l.startswith('| Jeg') or l.startswith('| Sjefen'):
            a, b, tr = cells(l)
            examples.append(f'- {a} = {b}\n  *{tr}*')
        elif l.startswith('- '):
            out.append(l)
    return '\n'.join(examples) + '\n\n' + '\n'.join(out) + '\n'


rule = {
    'title': 'Når «at» kan være borte', 'topic': 'CONJUNCTIONS', 'subtopic': 'at',
    'displayTitle': {'ru': 'Когда at можно опустить', 'uk': 'Коли at можна пропустити'},
    'summary': {'ru': 'Jeg tror (at) du er sliten: «что» в разговоре часто пропускают.',
                'uk': 'Jeg tror (at) du er sliten: «що» в розмові часто пропускають.'},
    'body': {lang: rule_body(lang) for lang in LANGS},
    'atom': {'key': 'at-omission', 'title': 'Når «at» kan være borte', 'catalog': 'nb:reported.at-omission',
             'description': 'Jeg tror (at) du er sliten. Ordstillingen er den samme. Etter en preposisjon må «at» stå: glad for at.'},
}


# ─── Exercises ───────────────────────────────────────────────────────────────
def audio(clip, title, transcript='', when='never', **settings):
    return {'enabled': True, 'source': 'asset', 'assetId': f'clip:{clip}', 'title': title,
            'duration': sound['clips'][clip]['duration'], 'transcript': transcript, 'useSegments': False,
            'settings': {'layout': 'top', 'plays': 0, 'seek': True, 'speed': True, 'gate': 'none',
                         'transcriptWhen': when, **settings}}


def timecodes(items, clip):
    """Each item gets its slice of the clip, a little silence kept on both sides."""
    marks = {m['id']: m for m in sound['clips'][clip]['marks']}
    for it in items:
        m = marks[it['id']]
        it['audio'] = {'start': round(max(0, m['start'] - .15), 1), 'end': round(m['end'] + .4, 1)}


def both(doc, ru, uk, hint=None):
    doc['instruction'] = {'ru': ru, 'uk': uk}
    doc.pop('hint', None)
    if hint:
        doc['hint'] = hint
    return doc


def told(heading, block=0):
    """The task line of a step, as the owner read it, in both languages."""
    return [plain_nesting(re.split(r'\n\s*\n', part(lang, heading))[block]).replace('*', '') for lang in LANGS]


ONCE = {'layout': 'gate', 'plays': 2, 'seek': False, 'gate': 'first'}

HEARD = ['Jeg er helt utslitt.', 'Vi har det så travelt!', 'Det går ikke så verst.', 'Han later som han ikke hører.',
         'Hun er lei seg.']
said(*HEARD)
lytt = mc('fo-1-lytt', 'Hva betyr det du hører?', '', 'Hør på én setning om gangen, og velg hva den betyr.', [
    ('', 'Setning 1', ['Jeg har ingen energi igjen.', 'Jeg har mye energi i dag.', 'Jeg har ikke noe å gjøre.'], 0,
     '«Utslitt» er sterkere enn «sliten»: det er ingen krefter igjen.'),
    ('', 'Setning 2', ['Vi har det veldig gøy.', 'Vi har mye å gjøre.', 'Vi har god tid.'], 1,
     '«Å ha det travelt» betyr å ha mye å gjøre og lite tid.'),
    ('', 'Setning 3', ['Det går veldig dårlig.', 'Det går ikke lenger.', 'Det går ganske bra.'], 2,
     '«Ikke så verst» betyr «ganske bra».', {0: 'Her er «ikke» og «verst» sammen noe positivt.'}),
    ('', 'Setning 4', ['Han hører godt.', 'Han hører dårlig.', 'Han hører på musikk.'], 0,
     '«Han later som han ikke hører»: det ser slik ut, men det er ikke sant. Han hører.'),
    ('', 'Setning 5', ['Hun er syk.', 'Hun er trist.', 'Hun er sint.'], 1, '«Lei seg» betyr «trist».',
     {2: '«Sint» er noe annet: da er man sur på noen.'}),
], kind='listening', audio=audio('lytt-ord', 'Fem setninger', '\n'.join(f'{i}. {s}' for i, s in enumerate(HEARD, 1)), 'after'))
lytt['content']['audio']['useSegments'] = True
timecodes(lytt['content']['questions'], 'lytt-ord')
both(lytt, *told('Слова на слух'))

d1_uten = both(mc('fo-1-d1-uten', 'Fredag kveld — lytt først', '', 'Lytt til dialogen uten tekst, og svar.', [
    ('', 'Hvorfor er Ingrid lei seg?', ['Hun har mistet nøklene sine.', 'Sara vil ikke snakke med henne.',
                                       'Sjefen sier at de jobber for sakte.'], 2, 'Ingrid sier: «Sjefen sier at vi jobber for sakte.»',
     {0: 'Hun har ikke mistet dem. Hun la dem i kjøleskapet.'}),
    ('', 'Hva skjer til slutt?', ['Ingrid sovner før Sara får fortelle noe.', 'Sara blir sint og går på rommet sitt.',
                                 'Ingrid går ut igjen for å jobbe mer.'], 0,
     'Sara spør: «Skal jeg fortelle?», men Ingrid svarer ikke. Hun sover.'),
], kind='listening', audio=audio('d1', 'Fredag kveld', **ONCE)), *told('Диалог без текста'))

d1_med = both(mc('fo-1-d1-med', 'Fredag kveld — hvorfor?', '', 'Svar ut fra teksten.', [
    ('', 'Hvorfor snakker Sara om nøklene i kjøleskapet?', ['Hun finner ikke nøklene sine.',
     'Hun vil vise at mamma er veldig sliten.', 'Hun vil at mamma skal lage mat.'], 1,
     'Rett etterpå sier hun: «Jeg tror du er helt utslitt.»'),
    ('', 'Hvorfor later Ingrid som alt er bra?', ['Hun vil ikke at Sara skal tenke på jobben hennes.',
     'Hun vil ikke at sjefen skal høre det.', 'Hun er sint på Sara og vil ikke snakke.'], 0,
     'Hun sier det selv: «Jeg vil ikke at du skal tenke på jobben min.»'),
], kind='vocab'), 'Вспомните диалог и ответьте.', 'Згадайте діалог і дайте відповіді.')

QUICK = [('Hvordan har du det egentlig?', '«har du det» sies fort, nesten som ett ord. T-en i «det» høres ikke.', 'egentlig',
          'G-en til slutt høres ikke, men den skrives.'),
         ('Vi har det så travelt på jobben nå.', '«har det» glir sammen, og t-en i «det» høres ikke.', 'travelt',
          '«Å ha det travelt» = å ha mye å gjøre.'),
         ('Jeg må bare ta meg sammen.', '«ta meg» sies fort: «meg» lyder «mæi».', 'meg', 'Skrives «meg», men lyder «mæi».'),
         ('Jeg tror du trenger en pause.', '«tror du» glir sammen. «At» er borte: Jeg tror (at) du …', 'trenger',
          'Du trenger = du må ha.')]
said(*(q[0] for q in QUICK))
diktat = dictation('fo-1-diktat', 'Raske setninger', '', [(t, why, [w]) for t, why, w, _ in QUICK])
for (_, _, _, reason), seg in zip(QUICK, diktat['expectedAnswers']['segments'].values()):
    seg['focus'][0]['why'] = reason
diktat['content']['audio'] = {**audio('diktat', 'Fire raske setninger', when='after'), 'useSegments': True}
timecodes(diktat['content']['segments'], 'diktat')
both(diktat, *told('Быстрые фразы'), hint={
    'ru': 'Что мешает услышать: det — «де», t молчит; egentlig — «эгентли», g на конце молчит; meg — «мæй».',
    'uk': 'Що заважає почути: det — «де», t не звучить; egentlig — «еґентлі», g наприкінці не звучить; meg — «мæй».'})

# (sentence, first letters, word of the list, why[, other accepted words of the last gap])
RECALL = [
    ('– Hvordan går det? – Bra, takk. – Bra? Nei, hvordan har du [det] [egentlig?]', 'd… e…', 'Hvordan har du det egentlig?', 'Slik spør du om det ærlige svaret.'),
    ('– Skal vi gå ut i kveld? – Nei, jeg har jobbet i tolv timer. Jeg er helt [utslitt.]', 'u…', 'utslitt', 'Helt uten krefter.', ['utmattet', 'utkjørt']),
    ('– Hvorfor synger du? – Fordi jeg er i så [godt] [humør] i dag!', 'g… h…', 'i godt humør', 'I godt humør = glad.'),
    ('– Vi har lest i tre timer! – Ja, nå [trenger] jeg en [pause.]', 'tr… p…', 'Jeg trenger en pause.', 'Verbet står før «jeg», fordi setningen begynner med «nå».'),
    ('– Er kaffen god? – Ja, den er ikke så [verst.]', 'v…', 'ikke så verst', 'Ikke så verst = ganske bra.'),
    ('– Hvorfor er Emma så stille? – Hun er [lei] [seg.] Hun fikk ikke jobben.', 'l… s…', 'lei seg', 'Hun er lei seg, men: jeg er lei meg.'),
    ('– Jeg vil ikke lese mer. – Men eksamen er i morgen! Du må [ta] deg [sammen!]', 't… s…', 'å ta seg sammen', 'Etter «må» kommer infinitiv: ta.'),
    ('– Telefonen ringer hele tiden, og sjefen venter. Jeg blir så [stresset!]', 'st…', 'stresset', 'Stresset = urolig fordi det er for mye på en gang.', ['stressa']),
]
husk = gap('fo-1-husk', '', [(s, why, why, alt[0] if alt else [], hint) for s, hint, _, why, *alt in RECALL], free=True,
           title='Husker du?')
husk['wordTargets'] = [{'word': stored(w), 'role': 'focus', 'item': f"s{i}#{husk['content']['sentences'][i - 1]['gaps'][-1]}"}
                       for i, (_, _, w, *_) in enumerate(RECALL, 1)]
day, recall = told('Встреча 2 · Сказать'), told('Вспомнить')
both(husk, *(f'{d} {r}' for d, r in zip(day, recall)))

FOCUS = {'atom': 'at-omission', 'role': 'focus'}
regel_a = both(mc('fo-1-regel-a', 'Med eller uten «at»?', '', 'Velg det som er riktig.', [
    ('', 'Jeg håper … du føler deg bedre i dag.', ['å', 'at', 'om'], 1, 'Etter «håpe» kommer «at» + en hel setning: du føler deg.',
     {0: '«Å» står foran et verb: Jeg håper å komme.', 2: '«Om» passer etter «spørre» og «lure på».'}),
    ('', '«Jeg tror at du er sliten» = …', ['Jeg tror du er sliten.', 'Jeg tror er du sliten.', 'Du tror jeg er sliten.'], 0,
     'Uten «at» er ordstillingen den samme: først «du», så «er».'),
    ('', 'Hvor må «at» være med?', ['Jeg vet at du er stresset.', 'Sara sier at hun lager te.', 'Takk for at du spør.'], 2,
     'Etter en preposisjon må «at» stå: for at.', {0: 'Etter «vite» kan «at» være borte.', 1: 'Etter «si» kan «at» være borte.'}),
], kind='grammar'), 'Выберите.', 'Виберіть.')
regel_a['targets'] = [FOCUS]

regel_b = both(gap('fo-1-regel-b', '', [
    ('Du trenger en pause. → Jeg tror [du] [trenger] en pause.', 'Først hvem, så verbet.', 'Jeg tror (at) du trenger …'),
    ('Det er ikke sant. → Jeg vet at det [ikke] [er] sant.', '«Ikke» står foran verbet etter «at».', '… at det ikke er sant.'),
    ('I dag er mamma sliten. → Sara sier at mamma [er] [sliten] i dag.', 'Først «mamma», så verbet.', '… at mamma er sliten.'),
], free=True, title='Bygg setningen'), 'Впишите недостающие слова.', 'Впишіть слова, яких бракує.')
regel_b['expectedAnswers']['alternatives'] = {f"s1#{regel_b['content']['sentences'][0]['gaps'][0]}": ['at du']}
regel_b['targets'] = [{**FOCUS, 'item': f"{s['id']}#{s['gaps'][0]}"} for s in regel_b['content']['sentences']]

regel_c = both(errors('fo-1-regel-c', '', '', 'Finn feilen.', [
    ('Jeg tror at er du utslitt.', 'Jeg tror at du er utslitt.', 'Etter «at» kommer først hvem, så verbet: du er.',
     ['Jeg tror du er utslitt.']),
    ('Sara er lei av mamma jobber så mye.', 'Sara er lei av at mamma jobber så mye.', 'Etter preposisjonen «av» må «at» stå.'),
]), 'Исправьте ошибку.', 'Виправте помилку.')
regel_c['targets'] = [FOCUS]
regel_c['title'] = 'Finn feilen'  # this template has no title of its own in the document
# A look one tap away, before the answers (the owner's remark, plan 903).
for row, hint in zip(regel_c['content']['items'], ['Se på ordene etter «at»: hvem kommer først?', 'Et lite ord mangler etter «av».']):
    row['hint'] = hint

D2 = '\n'.join(f'{who}: {line}' for who, line in sound['lines']['d2'])
d2 = both(mc('fo-1-d2', 'På kafeen — lytt først', '', 'Lytt to ganger, og svar.', [
    ('', 'Hvordan har Ingrid det egentlig?', ['Hun er syk og må gå til legen.', 'Hun er sint på Sara og vil ikke hjem.',
                                             'Hun er sliten og stresset, også hjemme.'], 2,
     'Hun sier: «Egentlig er jeg utslitt», og hun er stresset når hun kommer hjem også.'),
    ('', 'Hvorfor vet ikke Ingrid hva Sara ville fortelle?', ['Hun sovnet på sofaen.', 'Hun snakket i telefonen.',
                                                             'Hun kom hjem for sent.'], 0, '«Jeg sovnet på sofaen!»'),
    ('', 'Hva er vanskelig for Nadia nå?', ['Hun har for mye å gjøre på jobben.', 'Hun leser hver kveld, men husker ingenting.',
                                           'Hun har ingen å snakke norsk med.'], 1,
     'Hun har eksamen om to uker: «Og så husker jeg ingenting.»'),
], kind='listening', audio=audio('d2', 'På kafeen', D2, 'after', **ONCE)), *told('Новый диалог'))

fortelling = both(mc('fo-1-tekst', 'Ingrids fredag — hva skjedde?', '', 'Svar ut fra teksten.', [
    ('', 'Hvorfor hadde alle det travelt på jobben?', ['To kolleger var syke.', 'Sjefen var på ferie.', 'Datamaskinene virket ikke.'], 0,
     '«To kolleger var syke, og telefonen ringte hele tiden.»'),
    ('', 'Hva gjorde Ingrid da sjefen sa at de jobbet for sakte?', ['Hun sa at de mangler to personer.',
     'Hun sa ingenting og skrev i notatboka.', 'Hun gikk ut av rommet.'], 1,
     'Hun hadde lyst til å si noe, men hun lot som hun ikke var lei seg.'),
    ('', '«Munnen smilte, men resten av ansiktet gjorde det ikke.» Hva betyr det?', ['Ingrid smilte, men hun var ikke glad.',
     'Ingrid var sint på kollegaen.', 'Ingrid hadde vondt i tennene.'], 0, 'Hun later som alt er bra. Øynene viser noe annet.'),
], kind='vocab'), *(after(lang, 't1') for lang in LANGS))
fortelling['content']['settings']['showWhyWrong'] = False

FEELS = [('Jeg har sovet lite i en uke, og nå har jeg ingen krefter igjen.', 'utslitt', 'Ingen krefter igjen: det er mer enn «sliten».'),
         ('Toget går om fem minutter, og jeg finner ikke billetten!', 'stresset', 'For lite tid, og noe går galt.'),
         ('Bestevennen min glemte bursdagen min.', 'lei meg', 'Noe gjør litt vondt inni deg.'),
         ('Sola skinner, og jeg synger på vei til jobben.', 'i godt humør', 'Du er glad, og ofte vet du ikke hvorfor.'),
         ('Maten var bedre enn jeg trodde.', 'ikke så verst', '«Ikke så verst» betyr «ganske bra».')]
said(*(t for t, _, _ in FEELS))
folelse = both(match('fo-1-notatbok', '', FEELS, variant='pairs'), *(after(lang, 't2') for lang in LANGS))
folelse['title'] = 'Hvilket ord passer?'

ROLE = [('Hvordan har du det egentlig?', 'Ikke så verst. Jeg er bare litt sliten.', 'Later fortsatt som alt er bra: lett tone.', [('verst', '«rs» lyder som «sj».')]),
        ('Jeg tror du er helt utslitt.', 'Nei da. Jeg må bare ta meg sammen.', 'Bestemt, men trøtt.', [('sammen', 'Trykket er på «-men».')]),
        ('Hvorfor later du som alt er bra?', 'Jeg vil ikke at du skal tenke på jobben min.', 'Roligere. Trykk på «ikke».', []),
        ('Men jeg ser det jo!', 'Du har rett. Jeg føler meg stresset hele tiden. Og i dag ble jeg lei meg også.', 'Nå er det sant: langsomt, lavere.', [('meg', 'Lyder «mæi».')]),
        ('Jeg tror du trenger en pause.', 'Ja … Jeg trenger en pause.', 'En liten pause etter «ja».', [])]
said(*(r[0] for r in ROLE), *(r[1] for r in ROLE))
rolle = both(speak('fo-1-rolle', 'read', 'Du er Ingrid', '', 'Sara snakker, og du svarer som Ingrid. Hør eksempelet først.', [
    {'label': f'Sara: «{sara}»', 'text': ingrid, 'note': note, 'focus': focus, 'seconds': (1, 20, 0)}
    for sara, ingrid, note, focus in ROLE], [('acc', 1), ('pron', 1), ('flow', 1)], 6), *(
    f'{t} {more}' for t, more in zip(told('Роль: вы — Ингрид'), ('Сначала послушайте образец.', 'Спершу послухайте зразок.'))))
rolle['content']['audio'] = audio('rolle', 'Eksempel: Sara og Ingrid')

model = re.search(r'^> (.+)$', kilde, re.M).group(1)
om_deg = both(speak('fo-1-om-deg', 'monologue', 'Fortell om deg selv', '',
                    'Nadia spør deg: Hvordan har du det egentlig? Snakk i 30–45 sekunder.', [{
    'label': 'Hvordan har du det egentlig?', 'note': 'Lytt etter: hvordan det går, hvorfor, hva som kan hjelpe, og minst to uttrykk for følelser.',
    'model': model, 'seconds': (20, 60, 30), 'plan': [
        ('Hvordan har du det denne uka? Ikke så verst, men … / Jeg føler meg …', True),
        ('Hvorfor? Jeg har det travelt fordi … / Jeg ble lei meg da …', True),
        ('Hva kan hjelpe? Jeg tror jeg trenger … / Da blir jeg i godt humør igjen.', True)]}], [
    (('innhold', 'Innhold', 'Sier hvordan det går, hvorfor, og hva som kan hjelpe.',
      ['Svarer ikke på spørsmålet.', 'Sier bare «bra» eller «dårlig».', 'Sier hvordan det går, og hvorfor.',
       'Sier hvordan det går, hvorfor, og hva som kan hjelpe.']), 2),
    (('sprak', 'Språk', 'Setninger som henger sammen, og uttrykk for følelser som passer.',
      ['Bare enkeltord.', 'Korte setninger uten sammenheng.', 'Setningene henger sammen, ett uttrykk for følelser som passer.',
       'Setningene henger godt sammen, minst to uttrykk for følelser som passer.']), 1)], 5), *(
    f"{task} {re.split(BLANK, part(lang, 'О своём').split('---')[0].strip())[-1]}"
    for task, lang in zip(told('О своём'), LANGS)))
om_deg['speechTasks'] = speech_tasks(om_deg, [('fortelle.erfaringer', 'p1',
    'Forteller hvordan han eller hun har det, hvorfor, og hva som kan hjelpe.',
    'Forteller hvordan han eller hun har det, men ikke hvorfor.')])

for ex in (d1_med, d2):  # no wrong option needs a word of its own there
    ex['content']['settings']['showWhyWrong'] = False

exercises = [lytt, d1_uten, d1_med, diktat, fortelling, husk, regel_a, regel_b, regel_c, d2, folelse, rolle, om_deg]
for ex in exercises:
    if ex['template'] == 'multiple_choice':
        for q in ex['content']['questions']:
            said(*([] if q['stem'].startswith('Setning ') else [q['stem']]), *(o['text'] for o in q['options']))

course = {
    'title': 'Følelser',
    'description': 'Мини-курс B1: говорить о своих чувствах по-норвежски и понимать других. '
                   'Міні-курс B1: говорити про свої почуття норвезькою й розуміти інших.',
    # One unit per lesson, named as the lesson; the two meetings are its sections, because the phone shows one level only.
    'modules': [
        {'key': 'leksjon-1', 'title': 'Hvordan har du det egentlig?',
         'description': 'Ingrid sier at alt er bra. Men er det sant?', 'sections': [
            {'title': 'Dag 1 · Ord', 'items': [['lesson', 'kurset'], ['lesson', 'dag-1'], ['vocab', '1'], ['exercise', 'fo-1-lytt']]},
            {'title': 'Dag 1 · Dialog og tekst', 'items': [['exercise', 'fo-1-d1-uten'], ['lesson', 'dialog-1'], ['exercise', 'fo-1-d1-med'], ['exercise', 'fo-1-diktat'],
                                                           ['lesson', 'tekst-1'], ['exercise', 'fo-1-tekst']]},
            {'title': 'Dag 2 · Husk og regel', 'items': [['lesson', 'dag-2'], ['exercise', 'fo-1-husk'], ['rule', 'at-omission'], ['exercise', 'fo-1-regel-a'],
                                                         ['exercise', 'fo-1-regel-b'], ['exercise', 'fo-1-regel-c']]},
            {'title': 'Dag 2 · Les, lytt og snakk', 'items': [['exercise', 'fo-1-d2'], ['lesson', 'dialog-2'], ['lesson', 'notatbok-1'], ['exercise', 'fo-1-notatbok'],
                                                              ['exercise', 'fo-1-rolle'], ['exercise', 'fo-1-om-deg']]}]}],
}
OUT.mkdir(parents=True, exist_ok=True)
dump = lambda name, data: (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
dump('course.json', course)
dump('vocab.json', {'1': {'title': 'Ordliste', 'words': words}})
dump('lessons.json', lessons)
dump('rules.json', {'at-omission': rule})
dump('exercises.json', {'leksjon-1': exercises})
print(f'{len(words)} words, {len(lessons)} pages, {len(exercises)} exercises')
