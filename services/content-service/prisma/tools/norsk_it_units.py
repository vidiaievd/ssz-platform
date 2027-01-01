#!/usr/bin/env python3
"""«Norsk på jobb — IT»: the exercises of leksjon 2 and 3, and the edits of leksjon 1.
From leksjon 4 on a unit has a file of its own (`norsk_it_unitNN.py`), merged in here; so has
what plan 102 added to leksjon 1–3 (`norsk_it_unit01.py` … `norsk_it_unit03.py`).

    python3 prisma/tools/norsk_it_units.py        # from services/content-service

Rewrites the keys of these leksjoner in prisma/data/norsk-it/{exercises,exercises.pending,vocab}.json,
writes the grammar atoms to grammar-atoms.json and the exercises' `targets` (plan 96, step 10), and copies their texts and grammar from docs/courses/norsk_it. Then render the Markdown:

    python3 .claude/skills/language-course-design/scripts/seed_to_md.py \
        services/content-service/prisma/data/norsk-it docs/courses/norsk_it

Quality rules for every closed item: .claude/skills/language-course-design/references/exercises.md §9.
"""
import json, re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from norsk_it_author import (CRIT, DATA, W_LEXIS, W_STRUCT, READ_ALOUD_REVIEW, WRITING_AI, adj, build, dictation,
                             errors, gap, listen, match, mc, noun, other, rg, sa, schema, speak,
                             flat, lesson_text, passage, quote, check_speech_coverage, speech_tasks, sync_lessons, verb, write)
import norsk_it_unit01
import norsk_it_unit02
import norsk_it_unit03
import norsk_it_unit04
import norsk_it_unit05
import norsk_it_unit06
import norsk_it_unit07
import norsk_it_unit08
import norsk_it_unit09
import norsk_it_unit10
import norsk_it_unit11
import norsk_it_unit12
import norsk_it_unit13
import norsk_it_unit14

RU_SA = 'Ответьте на вопросы по тексту {} своими словами.'
RU_MC = 'Выберите значение слова из текста {}.'
RU_GAP = 'Вставьте подходящее слово из банка.'
RU_RECALL = 'Впишите слово сами — банка слов нет. Подсказка — перевод под предложением.'
NB_MC = 'Velg riktig betydning.'
T = 'Tips: '

# ═════════════════════════════════════════════════════════════════════════════
# Leksjon 1 — edits of the seeded JSON
# ═════════════════════════════════════════════════════════════════════════════


def patch_unit1(ex, pend):
    def find(sub, key):
        return next(d for d in ex[sub] if d['key'] == key)

    def replace(sub, key, doc):
        i = next(i for i, d in enumerate(ex[sub]) if d['key'] == key)
        ex[sub][i] = doc

    def drop(sub, key):
        ex[sub] = [d for d in ex[sub] if d['key'] != key]

    def after(sub, key, doc):
        drop(sub, doc['key'])
        i = next(i for i, d in enumerate(ex[sub]) if d['key'] == key)
        ex[sub].insert(i + 1, doc)

    def rubric(doc, criterion, desc, levels):
        next(r for r in doc['content']['rubric'] if r['id'] == criterion)['desc'] = desc
        doc['expectedAnswers']['rubric'][criterion]['levels'] = levels

    # The author allows the AI stage on every free-form task (exercises.md §7)
    for docs in ex.values():
        for d in docs:
            if not d['key'].startswith('it-1') and not d['key'].startswith('it-g1'):
                continue
            if d['template'] == 'read_aloud':
                d['content']['review'] = dict(READ_ALOUD_REVIEW)
            if d['template'] == 'writing_task':
                d['content']['settings'].update(WRITING_AI)

    # 1A — no gap that is half of a fixed pair; `trives` gets an item
    replace('1A', 'it-1a-gap', gap('it-1a-gap', RU_GAP, [
        ('Taras leser en [stillingsannonse] på Finn.no.', 'Нужно слово со значением «объявление о вакансии».'),
        ('Teamet jobber [smidig] med Scrum.', 'Нужно слово со значением «гибко, agile».'),
        ('Firmaet tilbyr to dager [hjemmekontor] i uka.', 'Нужно слово со значением «работа из дома».'),
        ('Han har erfaring med SQL og [relasjonsdatabaser].', 'Нужно слово со значением «реляционные базы данных».'),
        ('Søkeren må kunne [grunnleggende] SQL.', 'Нужно слово со значением «базовый».'),
        ('Søkeren må forstå vanlig [arbeidsflyt] med Git.', 'Нужно слово со значением «рабочий процесс».'),
        ('Firmaet kjører i Azure, så det er fint med kjennskap til [skytjenester].',
         'Нужно слово со значением «облачные сервисы».'),
        ('Taras [trives] med å samarbeide med andre.', 'Нужен глагол «чувствовать себя хорошо, нравиться».'),
    ], distractors=['pensjon', 'kontor']))

    rows = find('1A', 'it-1a-rg')
    if not any(r['id'] == '8' for r in rows['content']['rows']):
        rows['content']['rows'].append({'id': '8', 'text': 'Søkeren bør kjenne arbeidsflyten med pull requests.'})
    rows['expectedAnswers']['rows']['8'] = {'answer': 'c-riktig', 'why': 'Det er et av kravene i annonsen.',
                                            'quote': 'har brukt Git og forstår vanlig arbeidsflyt med pull requests'}

    # 1A — the speaking task had no language criterion, so a review by the words alone could give no mark
    # but «Innhold» (plan 104, §6)
    speak_1a = find('1A', 'it-1a-speak')
    if not any(r['id'] == 'lang' for r in speak_1a['content']['rubric']):
        speak_1a['content']['rubric'].insert(1, {
            'id': 'lang', 'name': 'Språk', 'desc': 'Svarer i hele setninger med riktig ordstilling.', 'weight': 1,
            'studentVisible': True})
    levels = speak_1a['expectedAnswers']['rubric']
    levels['lang'] = {'levels': [
        'Feilene gjør svaret vanskelig å forstå.', 'Svarer med enkeltord eller stikkord, ikke i en setning.',
        'Hele setninger, med enkelte feil i ordstilling eller verbtid.',
        'Hele setninger med riktig ordstilling, også når svaret har to deler.']}
    speak_1a['expectedAnswers']['rubric'] = {r['id']: levels[r['id']] for r in speak_1a['content']['rubric']}
    speak_1a['content']['settings']['passScore'] = 11

    # 1B — the stress note: «erfaring» is stressed on the second syllable (NAOB and NB Uttale)
    focus = find('1B', 'it-1b-read')['expectedAnswers']['prompts']['p1']['focus']
    next(f for f in focus if f['word'] == 'erfaring')['note'] = 'Trykk på andre staving: er-FA-ring.'

    # 1B — «bilde» fitted «sender man ofte et ____» as well as the key did
    find('1B', 'it-1b-gap')['content']['distractors'] = ['utseende', 'vending']

    # 1B — a photo is optional in Norway, not unusual (the career centres of NTNU and UiA)
    next(q for q in find('1B', 'it-1b-sa')['content']['questions'] if q['id'] == 'sa2')['prompt'] = (
        'Hvorfor har mange ikke bilde på CV-en?')

    # Correct answers the keys refused (plan 102, П1): the words a learner takes from the text
    def accept(sub, key, qid, eid, *anchors):
        element = next(e for e in find(sub, key)['expectedAnswers']['questions'][qid]['elements'] if e['id'] == eid)
        element['anchors'] += [a for a in anchors if a not in element['anchors']]
    accept('1A', 'it-1a-sa', 'sa4', 'e1', 'pull requests', 'samarbeide', 'samarbeid')
    accept('1A', 'it-1a-sa', 'sa6', 'e1', 'klare seg')
    accept('1B', 'it-1b-sa', 'sa1', 'e1', '2 sider')
    accept('1B', 'it-1b-sa', 'sa4', 'e1', 'uten skryt', 'uten mye skryt', 'ikke skryt', 'ikke skryte', 'lite skryt')
    accept('1B', 'it-1b-sa', 'sa5', 'e1', 'leser gjennom', 'korte ned', 'korter ned')
    accept('1C', 'it-1c-sa', 'sa1', 'e1', 'smiler', 'håndhilser', 'hånda', 'hånden')
    accept('1C', 'it-1c-sa', 'sa2', 'e2', 'team')
    accept('1C', 'it-1c-sa', 'sa4', 'e1', 'positivt', 'positiv')
    accept('1C', 'it-1c-sa', 'sa6', 'e1', 'søkere')
    accept('1D', 'it-1d-sa', 'sa4', 'e1', 'lønnsvurdering', 'lønnsvurderingen')
    accept('1D', 'it-1d-sa', 'sa5', 'e1', 'ikke spør', 'sjelden', 'skummelt')

    # 1B — a sixth pair, so the pool is not guessable by elimination
    replace('1B', 'it-1b-match', match('it-1b-match', 'Соедините начало и конец предложения по тексту 1B.', [
        ('En norsk CV bør', 'være kort og konkret.', 'Erik: én side, maks to, og vær konkret.'),
        ('Mange har ikke bilde på CV-en', 'for å unngå ubevisst diskriminering.',
         'Bilde kan føre til at noen diskriminerer ubevisst.'),
        ('Erik anbefaler', 'en nøktern og direkte tone.', 'Nordmenn liker lite skryt.'),
        ('Taras bruker kulepunkter', 'i stedet for lange avsnitt.', 'Erik: «Bruk kulepunkter, ikke lange avsnitt.»'),
        ('Erik retter', 'noen få skrivefeil i søknaden.', 'Han leser gjennom og retter skrivefeil.'),
        ('Taras sender søknaden', 'samme kveld.', '«Send den i kveld, så venter du ikke unødvendig.»'),
    ]))

    # 1C — indirect speech is the topic of leksjon 6: replaced by the order of the interview
    drop('1C', 'it-1c-ind')
    # Word meanings and the order of events gave way to the B1 grammar and the expressions (plan 102:
    # at most 37 exercises in a leksjon). `it-1c-order`, once a text_order, was graded in the browser only.
    for sub, key in (('1B', 'it-1b-mc'), ('1C', 'it-1c-order'), ('1D', 'it-1d-mc')):
        drop(sub, key)
    replace('1C', 'it-1c-gap', gap('it-1c-gap', RU_GAP, [
        ('Silje tar imot Taras med et fast [håndtrykk].', 'Нужно слово со значением «рукопожатие».'),
        ('Taras setter pris på [tilbakemelding], selv når den er kritisk.', 'Нужно слово со значением «обратная связь».'),
        ('Han har optimalisert en treg [spørring] mot databasen.', 'Нужно слово со значением «запрос к базе данных».'),
        ('Teamet starter dagen med et kort [standup-møte].', 'Нужно слово со значением «стендап-встреча».'),
        ('Silje liker Taras\' [holdning] til tilbakemelding.', 'Нужно слово со значением «отношение, позиция».'),
        ('Teamet samarbeider tett med [produkteieren], som snakker med kundene.',
         'Нужно слово со значением «владелец продукта» (определённая форма).'),
    ], distractors=['resepsjon', 'kandidat']))
    interview = find('1C', 'it-1c-interview')
    interview['instruction'] = ('Собеседование: ответьте устно на вопросы Силье о себе (говорите о своём опыте). Используйте минимум две '
                                'фразы: «Jeg har erfaring med …», «Jeg er vant til å …», «Jeg er god til å …».')
    interview['content']['prompts'][2]['label'] = 'Sterke sider'
    interview['content']['prompts'][2]['turn']['partner'] = 'Hva er du god til, og hva kan du bidra med hos oss?'
    for pid, model, listen_for in (
        ('p1', 'Jeg har jobbet som backend-utvikler i fire år, mest med Python. Jeg har erfaring med både små og store systemer. '
               'Jeg søkte fordi annonsen passet godt med det jeg kan, og jeg liker at dere jobber smidig.',
         'har jobbet (perfektum) om erfaring, søkte (preteritum), «har erfaring med», «fordi» + leddsetning.'),
        ('p2', 'Jeg har litt kjennskap til skytjenester fra hobbyprosjekter, men det er noe jeg gjerne vil lære mer om. '
               'Jeg ser det som en mulighet.',
         'ærlig om svakhet + positiv vending; i leddsetningen står «gjerne» foran verbet («noe jeg gjerne vil lære»).'),
        ('p3', 'Jeg er god til å finne feil i gammel kode, og jeg er vant til å jobbe i team. Jeg setter pris på tilbakemelding, '
               'så jeg kan bidra med både utvikling og code review.',
         '«god til å», «vant til å» + infinitiv, «bidra med».'),
    ):
        interview['expectedAnswers']['prompts'][pid].update(note=f'Modell: «{model}» Lytt etter: {listen_for}', model=model)
    # Each answer is marked by itself, so every level must be reachable in one answer (finding 1.8-206).
    rubric(interview, 'content',
           'Svarer på spørsmålet med noe konkret fra egen erfaring. På det siste spørsmålet: spør Silje om noe konkret.',
           ['Svarer ikke på det Silje spør om.', 'Svarer, men bare med ord som kunne passet for alle.',
            'Sier noe konkret, men svarer bare på en del av spørsmålet.',
            'Svarer på hele spørsmålet og sier noe konkret, eller spør om noe konkret når det er det situasjonen ber om.'])
    rubric(interview, 'lang',
           'Riktig verbtid (har jobbet / jobbet) og ordstilling, og uttrykk som passer i et intervju '
           '(for eksempel «har erfaring med», «er vant til å», «er god til å»).',
           ['Feilene gjør svaret vanskelig å forstå.', 'Gjennomgående feil i verbtid eller ordstilling.',
            'Lett å forstå, men uten et uttrykk som passer i et intervju, eller med enkelte feil i verbtid eller ordstilling.',
            'Minst ett uttrykk som passer i et intervju, med riktig verbtid og ordstilling; få andre feil. Andre uttrykk enn eksemplene teller også.'])

    # 1D — the dates follow the story (deadline 20 August, so the start is in the autumn)
    call = find('1D', 'it-1d-call')
    call['content']['prompts'][2]['turn'] = {
        'situation': 'Du har oppsigelsestid i den nåværende jobben og kan først begynne 1. oktober.',
        'partner': 'Kunne du tenke deg å begynne allerede 1. september?'}
    call['expectedAnswers']['prompts']['p3']['note'] = (
        'Modell: «Det er dessverre litt vanskelig, fordi jeg har oppsigelsestid. Ville det være mulig å begynne '
        '1. oktober?» Lytt etter: myk avvisning («dessverre litt vanskelig») + høflig motforslag med «ville/kunne».')
    rubric(call, 'polite',
           'Høflige former som passer i situasjonen, for eksempel «kunne» og «ville», «jeg lurte på om» eller «jeg håpet på» når man ber om noe, og takk når man får noe.',
           ['Direkte krav eller avvisning («Jeg vil ha …», «Nei.»).', 'Vennlig, men uten en høflig form der situasjonen krever det.',
            'En høflig form, men med feil, eller den passer ikke helt i situasjonen.',
            'Minst én høflig form som passer i situasjonen, også en annen enn eksemplene, brukt riktig.'])
    find('1D', 'it-1d-write')['expectedAnswers']['points']['p2']['keywords'] = [
        'takker ja', 'takker gjerne ja', 'ja til stillingen', 'aksepterer', 'tar imot tilbudet']
    # 1D — the comma stands before the name, not after it: «Hei, Silje!» (Språkrådet)
    letter = find('1D', 'it-1d-write')
    letter['content']['phrases'] = [p.replace('Hei Silje,', 'Hei, Silje!') for p in letter['content']['phrases']]
    letter['expectedAnswers']['model'] = letter['expectedAnswers']['model'].replace('Hei Silje,', 'Hei, Silje!')
    # 1D — the questions no longer give an anchor of another question away
    prompts = {'sa1': 'Hvilket beløp foreslår Silje først?', 'sa3': 'Hva blir de enige om til slutt?', 'sa4': 'Hva annet endres i det nye tilbudet?',
               'sa5': 'Hva sier Erik om å forhandle i Norge?'}
    for q in find('1D', 'it-1d-sa')['content']['questions']:
        q['prompt'] = prompts.get(q['id'], q['prompt'])
    after('1D', 'it-1d-gap', gap('it-1d-recall', RU_RECALL, [
        ('Jeg har [kjennskap] til skytjenester, men ikke lang erfaring.', 'Слово из 1A: «знакомство, общее представление».',
         '', [], 'знакомство, общее представление'),
        ('API-et [håndterer] 10 000 forespørsler i timen.', 'Глагол из 1B: «обрабатывает».', '', ['behandler'], 'обрабатывает'),
        ('Han har utviklet og [vedlikeholdt] flere API-er.', 'Глагол из 1B в форме причастия: «поддерживал».',
         'å vedlikeholde — vedlikeholdt (perfektum partisipp).', [], 'поддерживал (в рабочем состоянии)'),
        ('Hun har [optimalisert] en treg spørring.', 'Глагол из 1C в форме причастия.', '', ['optimert'], 'оптимизировала'),
        ('Jeg er [vant] til å jobbe i team.', 'Из 1C: «я привык(ла)».', 'å være vant til å + infinitiv.', [], 'привык(ла)'),
        ('Jeg er [interessert] i å lære mer om sky.', 'Из 1B: «мне интересно».', 'å være interessert i å + infinitiv.', [],
         'мне интересно, я хотел(а) бы'),
        ('[Ta] gjerne kontakt med meg hvis du har spørsmål.', 'Глагол из объявления в 1A: «свяжитесь».', 'å ta kontakt med noen.', [],
         'свяжитесь (глагол из å … kontakt)'),
        ('Vi gir deg [beskjed] i løpet av uka.', 'Слово из 1C: «сообщим, дадим знать».', 'å gi beskjed — å gi noen beskjed.', ['svar'],
         'дадим знать, сообщим'),
    ], free=True, title='Ord og uttrykk fra leksjon 1 — skriv selv'))
    after('1D', 'it-1d-gap', norsk_it_unit01.expressions())

    # Grammar module: one right answer per item, no form marked wrong here and accepted elsewhere,
    # the three stages (choose → build → correct), no sentence in more than two tasks.
    # The essay moved to `1r`, which has no rule of its own (norsk_it_unit01.py).
    choose = mc('it-g1-mc', 'Velg riktig form', 'Выберите единственно верную форму. Остальные варианты — ошибки.',
                'Velg formen som er riktig i setningen.', [
        ('Forsiktig spørsmål om lønn', 'Jeg lurte på ___ det var mulig å se på lønnen igjen.', ['om', 'at', 'hvis'], 0,
         '«Jeg lurte på om …» — et ja/nei-spørsmål i leddsetning innledes med «om».',
         {1: '«At» innleder en påstand, ikke et spørsmål.', 2: '«Hvis» er en betingelse («если»), ikke «ли».'}),
        ('Ordstilling etter «om»', 'Jeg lurte på om han ___ fått beskjeden.', ['ikke hadde', 'hadde ikke', 'ikke har hatt'], 0,
         'I leddsetning står «ikke» foran verbet: om han ikke hadde fått.',
         {1: 'Dette er ordstillingen i en hovedsetning.'}),
        ('Høflig ønske', 'Jeg vil gjerne ___ mer om teamet.', ['vite', 'å vite', 'vet'], 0,
         'Etter modalverb (vil) kommer infinitiv uten «å».', {1: 'Ikke «å» etter modalverb.'}),
        ('Høflig forespørsel', 'Ville det ___ mulig å jobbe hjemmefra to dager i uka?', ['være', 'er', 'å være'], 0,
         '«Ville det være mulig …» — modalverb + infinitiv uten «å».'),
        ('Å myke opp et krav', 'Jeg håpet ___ noe nærmere 660 000.', ['på', 'for', 'til'], 0,
         'Det heter «å håpe på noe».', {1: '«Håpe for» er påvirket av engelsk «hope for».'}),
        ('Indirekte spørsmål', 'Jeg lurte på hvordan ___ hjemmekontor.', ['dere praktiserer', 'praktiserer dere', 'dere praktisere'], 0,
         'I et indirekte spørsmål er det ingen inversjon: spørreord + subjekt + verb.',
         {1: 'Inversjon hører til det direkte spørsmålet: «Hvordan praktiserer dere …?»'}),
    ], kind='grammar')
    build_ = schema(
        'it-g1-ss', 'Jeg lurte på … — bygg leddsetningen',
        'Сделайте из прямого вопроса вежливый косвенный: продолжите «Jeg lurte på …» и разложите слова по полям.',
        'Gjør spørsmålet om til en leddsetning etter «Jeg lurte på …» og legg ordene i skjemaet.',
        'В придаточном нет инверсии, а ikke стоит перед глаголом: om/spørreord — subjekt — (ikke) — verb.', [
            ('«Har han ikke fått beskjeden?»',
             [('om', 'subjunksjon'), ('han', 'subjekt'), ('ikke', 'adverbial'), ('hadde', 'verbal'), ('fått', 'verbal'),
              ('beskjeden', 'sluttfelt')], ['hadde ikke', 'at'],
             'Вопрос «да/нет» вводится om; ikke встаёт перед глаголом: om han ikke hadde fått beskjeden.',
             {2: 'В придаточном ikke стоит ПЕРЕД глаголом.'}),
            ('«Hvor mye ferie gir stillingen?»',
             [('hvor mye ferie', 'subjunksjon'), ('stillingen', 'subjekt'), ('gir', 'verbal')], ['om', 'gir stillingen'],
             'Вопросительное слово само вводит придаточное, без om и без инверсии: hvor mye ferie stillingen gir.',
             {1: 'Подлежащее идёт перед глаголом — инверсии нет.'}),
            ('«Er det mulig å se på lønnen en gang til?»',
             [('om', 'subjunksjon'), ('det', 'subjekt'), ('var', 'verbal'), ('mulig', 'sluttfelt'),
              ('å se på lønnen', 'sluttfelt'), ('en gang til', 'sluttfelt')], ['er det', 'at'],
             'После «Jeg lurte på» вежливее сдвинуть время: er → var. Порядок: om + det + var.',
             {0: 'Вопрос «да/нет» вводится om, а не at.'}),
            ('«Når kan jeg begynne?»',
             [('når', 'subjunksjon'), ('jeg', 'subjekt'), ('kunne', 'verbal'), ('begynne', 'verbal')], ['kunne jeg', 'om'],
             'når + подлежащее + глагол: når jeg kunne begynne. kan → kunne делает вопрос мягче.',
             {1: 'Подлежащее идёт перед глаголом — инверсии нет.'}),
        ])
    correct = errors(
        'it-g1-err', 'В каждой фразе одна ошибка в вежливой конструкции. Найдите и исправьте её.',
        'Проверьте: порядок слов после «om», инфинитив без «å» после модального глагола, предлог после «håpe».',
        'Høflige konstruksjoner — finn feilen.', [
            ('Jeg lurte på om kunne du sende meg kontrakten.', 'Jeg lurte på om du kunne sende meg kontrakten.',
             'Ingen inversjon i leddsetning: «om du kunne», ikke «om kunne du».'),
            ('Jeg vil gjerne å høre mer om arbeidsrutinene.', 'Jeg vil gjerne høre mer om arbeidsrutinene.',
             'Etter modalverb står infinitiv uten «å».'),
            ('Vi håpet for et svar i løpet av uka.', 'Vi håpet på et svar i løpet av uka.',
             'Det heter «å håpe på noe».'),
            ('Ville det er mulig å begynne i oktober?', 'Ville det være mulig å begynne i oktober?',
             'Etter «ville» kommer infinitiv: «ville det være».', ['Ville det vært mulig å begynne i oktober?']),
            ('Jeg lurte på om han hadde ikke fått e-posten.', 'Jeg lurte på om han ikke hadde fått e-posten.',
             'I leddsetning står «ikke» foran verbet.'),
        ])
    pairs = match('it-g1-match', 'Соедините прямую фразу с её вежливым вариантом.', [
        ('Kan du sende CV-en?', 'Kunne du sende CV-en?', 'Kan → kunne.'),
        ('Jeg vil ha mer lønn.', 'Jeg håpet på noe høyere lønn.', 'Krav → «jeg håpet på».'),
        ('Er det mulig med hjemmekontor?', 'Ville det være mulig med hjemmekontor?', 'Er det → ville det være.'),
        ('Nei, det går ikke.', 'Det er dessverre litt vanskelig, men …', 'Myk avvisning.'),
        ('Det er for lite ferie.', 'Jeg håpet på litt mer ferie.', 'Klage → «jeg håpet på».'),
        ('Hva er lønnen?', 'Kan du si litt om lønnen?', 'Indirekte spørsmål.'),
    ], variant='pairs')
    ex['1'] = [choose, pairs, build_, correct]

    # Length tells: a right option much longer than the others is picked without reading
    def option(sub, key, qid, oid, text):
        q = next(q for q in find(sub, key)['content']['questions'] if q['id'] == qid)
        next(o for o in q['options'] if o['id'] == oid)['text'] = text
    option('1A', 'it-1a-mc', 'q2', 'b', 'å slutte i jobben')
    option('1A', 'it-1a-mc', 'q3', 'b', 'et kontorbygg med bare én etasje')

    # A quote that only repeats the statement shows nothing: quote the sentence it comes from
    def row(sub, key, rid, **kw):
        find(sub, key)['expectedAnswers']['rows'][rid].update(kw)
    row('1A', 'it-1a-rg', '3', quote='fordelt på tre team, og jobber smidig')
    row('1A', 'it-1a-rg', '5', quote='fleksibel arbeidstid og mulighet for hjemmekontor to dager i uka')
    row('1A', 'it-1a-rg', '2', quote='Vi er femten utviklere, fordelt på tre team')
    row('1C', 'it-1c-rg', '3', why='Han designet databasestrukturen der han jobber nå.')
    row('1C', 'it-1c-rg', '2', why='Han er der før tiden, ikke etter.')
    row('1C', 'it-1c-rg', '5', quote='arbeidsrutinene, standup-møtene')
    row('1D', 'it-1d-rg', '1', quote='Så ringer han Silje.')
    row('1D', 'it-1d-rg', '2', quote='I tillegg får du fem uker ferie')
    row('1D', 'it-1d-rg', '3', quote='innskuddspensjon og mulighet for hjemmekontor')

    # The reading tasks carry pieces of the text: take them from the text as it is now. A paragraph is
    # known by its first words, so an edit further on in it does not lose it.
    for sub in ('1A', '1B', '1C', '1D'):
        for d in ex[sub]:
            if d['template'] == 'multiple_choice_group':
                d['content']['source']['text'] = lesson_text(sub)
                for answer in d['expectedAnswers']['rows'].values():
                    answer['quote'] = re.sub(r'\s+', ' ', quote(sub, answer['quote']))
            if d['template'] == 'short_answer':
                for q in d['content']['questions']:
                    q['passage'] = q['passage'].replace('Hei Taras,', 'Hei, Taras!').replace('Hei Silje, tusen', 'Hei, Silje! Tusen')
                    q['passage'] = passage(sub, flat(q['passage'])[:30])

    pend['1A'] = [listen('it-1a-listen', '1A', 'Lytt — Stillingsannonsen', [
        ('', 'Hvor fant Taras stillingsannonsen?', ['På Finn.no', 'På LinkedIn', 'Hos en venn'], 0,
         'Han scroller gjennom stillingsannonser på Finn.no.'),
        ('', 'Hva lover firmaet om skytjenester?', ['At de lærer deg opp underveis', 'At du må kunne Azure fra før', 'At de ikke bruker sky'], 0,
         '«… men vi lærer deg gjerne opp underveis.»'),
        ('', 'Hva tilbyr Erik å gjøre?', ['Å lese gjennom søknaden', 'Å skrive søknaden for Taras', 'Å ringe Silje Berg'], 0,
         '«Jeg kan lese gjennom den for deg etterpå.»'),
    ])]
    pend['1B'] = [listen('it-1b-listen', '1B', 'Lytt — CV og søknad', [
        ('', 'Hvor lang er en CV ofte i hjemlandet til Taras?', ['To-tre sider', 'Én side', 'Fem sider'], 0,
         'I hjemlandet er CV-en gjerne to-tre sider lang.'),
        ('', 'Hvilket eksempel på en konkret formulering gir Erik?', ['Et API som håndterer 10 000 forespørsler i timen', 'Fem års erfaring med C# og .NET i et stort firma', 'Gode samarbeidsevner og evne til å jobbe selvstendig'], 0,
         '«utviklet et API som håndterer 10 000 forespørsler i timen»'),
        ('', 'Når sender Taras søknaden?', ['Med en gang, samme kveld', 'Neste morgen, før han går på jobb', 'Etter helgen, når han har lest den igjen'], 0,
         'Taras sender søknaden med en gang.'),
    ])]
    pend['1C'] = [listen('it-1c-listen', '1C', 'Lytt — Jobbintervjuet', [
        ('', 'Hvor foregår intervjuet?', ['På kontoret til Nordly Tech', 'Digitalt, i et møte på Teams', 'På telefon, mens han er hjemme'], 0,
         'Taras velger å møte opp personlig.'),
        ('', 'Hva har Taras gjort med trege spørringer?', ['Optimalisert dem', 'Slettet dem', 'Sendt dem til en kollega'], 0,
         '«… jeg har optimalisert flere spørringer som var trege.»'),
        ('', 'Hvor mange kandidater til skal Silje snakke med?', ['To', 'Tre', 'Ingen'], 0,
         'De skal snakke med to kandidater til.'),
    ])]
    pend['1D'] = [
        listen('it-1d-listen', '1D', 'Lytt — Tilbudet', [
            ('', 'Hvor mange uker ferie får Taras?', ['Fem', 'Fire', 'Seks'], 0, 'I tillegg får du fem uker ferie.'),
            ('', 'Hvilken lønn håpet Taras på?', ['Rundt 660 000', 'Rundt 620 000', 'Rundt 700 000'], 0,
             '«… håpet jeg på noe nærmere 660 000.»'),
            ('', 'Når sender Silje kontrakten?', ['Samme dag', 'Neste uke', 'Etter fire måneder'], 0,
             '«Da sender jeg kontrakten i dag.»'),
        ]),
        dictation('it-1d-dict', 'Diktat — leksjon 1', 'Диктант по словам урока 1: слушайте и записывайте по одному предложению.', [
            ('Vi jobber smidig med Scrum.', 'smidig — med én d og -ig.', ['smidig']),
            ('Jeg har kjennskap til skytjenester.', 'kjennskap — kj-lyd og dobbel n; skytjenester i ett ord.',
             ['kjennskap', 'skytjenester']),
            ('Han har optimalisert en treg spørring.', 'spørring — dobbel r.', ['optimalisert', 'spørring']),
            ('Jeg lurte på om det ville være mulig.', 'Leddsetning etter «om»: det ville være.', ['lurte']),
            ('Firmaet tilbyr hjemmekontor to dager i uka.', 'hjemmekontor — stum h, dobbel m, i ett ord.',
             ['hjemmekontor']),
        ]),
    ]


# ═════════════════════════════════════════════════════════════════════════════
# Leksjon 2 — Første uker på jobb (G2: perfektum og preteritum)
# ═════════════════════════════════════════════════════════════════════════════
def unit2():
    vocab = {
        '2A': ('2A — Onboarding-programmet', [
            noun('onboarding', 'm', 'процесс адаптации новичка', 'onboardingen'),
            noun('nyansatt', 'm', 'новый сотрудник', 'den nyansatte', 'nyansatte', 'de nyansatte'),
            noun('bærbar PC', 'm', 'ноутбук', 'den bærbare PC-en', 'bærbare PC-er', 'de bærbare PC-ene'),
            noun('tilgang', 'm', 'доступ', 'tilgangen', 'tilganger', 'tilgangene'),
            noun('kodebase', 'm', 'кодовая база', 'kodebasen', 'kodebaser', 'kodebasene'),
            noun('buddy', 'm', '«бадди», сопровождающий коллега для новичка', 'buddyen', 'buddyer', 'buddyene'),
            noun('utviklingsmiljø', 'n', 'среда разработки', 'utviklingsmiljøet', 'utviklingsmiljøer', 'utviklingsmiljøene'),
            verb('klone (et prosjekt)', 'клонировать (проект)', 'kloner', 'klonet', 'klonet'),
            other('gradvis', 'постепенно', 'ADVERB'),
        ]),
        '2B': ('2B — Å bli kjent med teamet', [
            noun('strømmetjeneste', 'm', 'стриминговый сервис', 'strømmetjenesten', 'strømmetjenester', 'strømmetjenestene'),
            other('uskreven regel', 'неписаное правило'),
        ]),
        '2C': ('2C — Kontorkultur og forventninger', [
            noun('klesstil', 'm', 'стиль одежды', 'klesstilen', 'klesstiler', 'klesstilene'),
            adj('avslappet', 'расслабленный', 'avslappet', 'avslappede'),
            noun('hierarki', 'n', 'иерархия', 'hierarkiet', 'hierarkier', 'hierarkiene'),
            noun('begrunnelse', 'm', 'обоснование', 'begrunnelsen', 'begrunnelser', 'begrunnelsene'),
            noun('tillit', 'm', 'доверие', 'tilliten'),
            verb('stå fast', 'застрять (на задаче)', 'står fast', 'sto fast', 'stått fast'),
            other('til gjengjeld', 'взамен, в свою очередь'),
        ]),
        '2D': ('2D — Prøvetiden og den første tilbakemeldingen', [
            noun('prøvetid', 'm', 'испытательный срок', 'prøvetiden', 'prøvetider', 'prøvetidene'),
            noun('oppfølgingsmøte', 'n', 'контрольная встреча', 'oppfølgingsmøtet', 'oppfølgingsmøter', 'oppfølgingsmøtene'),
            noun('evaluering', 'm', 'оценка', 'evalueringen', 'evalueringer', 'evalueringene'),
            verb('levere (det man har lovet)', 'выполнить (обещанное)', 'leverer', 'leverte', 'levert'),
            noun('observasjon', 'm', 'наблюдение', 'observasjonen', 'observasjoner', 'observasjonene'),
            noun('dokumentasjon', 'm', 'документация', 'dokumentasjonen'),
        ]),
    }

    a = [
        sa('it-2a-sa', '2A', 'Husker du teksten? — 2A', RU_SA.format('2A'), [
            ('Hva får Taras den første dagen?', [['tilgang', 'slack', 'github'], ['liste', 'systemene', 'systemer', 'pc', 'pc-en', 'datamaskin']],
             'Tilgang til Slack og GitHub, og en liste over systemene teamet bruker.',
             'Det står i e-posten fra Silje, under «Mandag».', 'Du får tilgang til Slack'),
            ('Hva er en «buddy» hos Nordly Tech?', [['kollega', 'kollegaen', 'person'], ['spørsmål', 'hjelper', 'hjelpe']],
             'En kollega som skal svare på spørsmål de første ukene.', '«… en kollega som skal svare på spørsmål de første ukene.»',
             'en kollega som skal svare'),
            ('Hva gjør Taras og Ingrid resten av formiddagen?', [['installere', 'installerer', 'programvare', 'kloner', 'klone', 'utviklingsmiljøet']],
             'De installerer programvare og kloner prosjektene.', 'De bruker formiddagen på å installere programvare og klone prosjektene.',
             'De bruker resten av formiddagen'),
            ('Hva forventer Silje av Taras de første tre månedene?', [['kodebasen', 'kodebase'], ['standup-møtene', 'standup', 'oppgaver']],
             'At han blir kjent med kodebasen, deltar i standup-møtene og gradvis tar på seg egne oppgaver.',
             'Silje går gjennom forventningene etter lunsj.', 'forventningene til de første tre månedene'),
            ('Hva får Taras en egen gjennomgang av neste uke?', [['azure', 'sky', 'skytjenester']],
             'Av Azure-oppsettet, fordi han bare har litt kjennskap til skytjenester.',
             '«… får du en egen gjennomgang av Azure-oppsettet vårt neste uke.»', 'Azure-oppsettet'),
        ]),
        rg('it-2a-rg', '2A', 'Onboarding-programmet', [
            ('Taras er ikke nervøs i det hele tatt den første dagen.', False, 'Han gleder seg, men er også litt nervøs.', 'er også litt nervøs'),
            ('Ingrid er buddyen til Taras de første tre ukene.', True, 'Ingrid sier det selv.', 'Jeg er buddyen din de neste tre ukene'),
            ('Silje viser Taras rundt på kontoret.', True, 'Hun viser ham kjøkkenet, møterommene og plassen hans.', 'Hun viser ham rundt på kontoret'),
            ('Møtet om forventninger er før lunsj.', False, 'Møtet er etter lunsj.', 'Etter lunsj har Taras et møte med Silje'),
            ('Taras må lære alt den første uka.', False, 'Silje skriver det motsatte.', 'Ingen lærer alt på én uke'),
            ('Taras får den første oppgaven sin på mandag.', False, 'Han begynner på den på torsdag.',
             'Du kommer i gang med den første oppgaven din'),
            ('Taras synes kollegaene har vært hyggelige.', True, 'Det tenker han om ettermiddagen.', 'alle har vært hyggelige og hjelpsomme'),
        ]),
        mc('it-2a-mc', 'Hva betyr ordet? — 2A', RU_MC.format('2A'), NB_MC, [
            ('Jeg er buddyen din de neste tre ukene.', 'en buddy', ['en sjef for hele avdelingen', 'en kollega som hjelper en nyansatt', 'en kunde'], 1,
             'En buddy følger opp den nye kollegaen de første ukene.'),
            ('… gradvis ta på seg egne oppgaver.', 'gradvis', ['plutselig', 'litt etter litt', 'aldri'], 1,
             'Gradvis = steg for steg, litt etter litt.'),
            ('Først setter vi opp utviklingsmiljøet ditt.', 'et utviklingsmiljø', ['et kontor der utviklerne sitter', 'verktøyene og oppsettet man koder i', 'et møterom'], 1,
             'Utviklingsmiljø: editor, verktøy og oppsett på maskinen.'),
            ('Alle nyansatte får en «buddy».', 'en nyansatt', ['en som nettopp har begynt i jobben', 'en som nylig har sluttet i jobben', 'en leder'], 0,
             'Nyansatt = ny + ansatt.'),
            ('tilgang til Slack og GitHub', 'en tilgang', ['en regning for noe', 'en rett til å bruke noe', 'en oppgave'], 1,
             'Har du tilgang, kan du logge inn og bruke systemet.'),
            ('Du kommer i gang med den første oppgaven din.', 'å komme i gang', ['å begynne ordentlig', 'å bli helt ferdig', 'å ta en pause'], 0,
             'Å komme i gang = å begynne, slik at arbeidet går framover.'),
        ]),
        gap('it-2a-gap', RU_GAP, [
            ('Nordly Tech har et fast program for [nyansatte].', 'Нужно слово «новые сотрудники» (мн. число).'),
            ('Taras får [tilgang] til Slack og GitHub.', 'Нужно слово со значением «доступ».'),
            ('På onsdag får Taras en gjennomgang av [kodebasen].', 'Нужно слово «кодовая база» в определённой форме.'),
            ('Først setter de opp [utviklingsmiljøet] hans.', 'Нужно слово «среда разработки» в определённой форме.'),
            ('Han skal [gradvis] ta på seg egne oppgaver.', 'Нужно наречие «постепенно».'),
            ('Første dag får han en [bærbar] PC.', 'Нужно прилагательное «переносной»: ноутбук.'),
        ], distractors=['kantina', 'fristen']),
    ]
    b = [
        sa('it-2b-sa', '2B', 'Husker du teksten? — 2B', RU_SA.format('2B'), [
            ('Hvor spiser teamet lunsj?', [['kantina', 'kantinen', 'kantine']], 'I kantina, der alle sitter rundt samme bord.',
             '«I kantina sitter alle rundt samme bord.»', 'I kantina sitter alle'),
            ('Hvor kommer Mohammed fra, og når flyttet han til Norge?', [['egypt'], ['fem år', '5 år']],
             'Han kommer fra Egypt og flyttet til Norge for fem år siden.', '«Jeg flyttet hit fra Egypt for fem år siden.»',
             'Jeg flyttet hit fra Egypt'),
            ('Hva snakker teamet om i lunsjen?', [['helgen', 'helga', 'hytta', 'hytten', 'serier', 'strømmetjenester', 'vanlige ting']],
             'Om vanlige ting som helgen, hytta og serier — ikke om jobb.', 'Ingen snakker om jobb under lunsjen.',
             'Samtalen fortsetter'),
            ('Hvordan er teamet organisert?', [['tre utviklere', 'utviklere'], ['qa-ingeniør', 'qa', 'produkteier']],
             'Tre utviklere, én QA-ingeniør og en produkteier.', 'Ingrid forklarer det etter lunsj.', 'hvordan teamet er organisert'),
            ('Hva kan man gjøre hvis man lurer på noe og vil snakke med Silje?', [['banke', 'banker']],
             'Man kan bare banke på hos henne, uten et stort møte.', '«Du kan bare banke på hos Silje hvis du lurer på noe.»',
             'banke på hos Silje'),
        ]),
        match('it-2b-match', 'Соедините начало и конец предложения по тексту 2B.', [
            ('Taras er opprinnelig', 'fra Ukraina.', '«Jeg er opprinnelig fra Ukraina.»'),
            ('Mohammed flyttet til Norge', 'for fem år siden.', '«… fra Egypt for fem år siden.»'),
            ('Under lunsjen snakker ingen', 'om jobb.', 'Lunsjen er en pause fra arbeidsoppgavene.'),
            ('Teamet har standup', 'hver morgen klokka ni.', 'Det forklarer Ingrid etter lunsj.'),
            ('Et lengre planleggingsmøte holdes', 'hver mandag.', '«… et lengre planleggingsmøte hver mandag.»'),
            ('Lunsjen på mandager', 'prøver alle å være med på.', 'Det sier Silje.'),
        ]),
        gap('it-2b-gap', RU_GAP, [
            ('Teamet spiser lunsj i [kantina].', 'Нужно слово «столовая» в определённой форме.'),
            ('Taras er [opprinnelig] fra Ukraina.', 'Нужно наречие «родом, изначально».'),
            ('Det er en [uskreven] regel at man ikke snakker jobb i lunsjen.', 'Нужно прилагательное «неписаный».'),
            ('En [produkteier] jobber tett med kundene.', 'Нужно слово «владелец продукта».'),
            ('Mange jobber på [hjemmekontor] én eller to dager i uka.', 'Слово из урока 1: «работа из дома».'),
            ('Silje vil at folk skal [trives] på jobben.', 'Глагол из урока 1: «чувствовать себя хорошо».'),
        ], distractors=['stemningen', 'fristen']),
        speak('it-2b-speak', 'dialogue', 'Lunsjprat med teamet',
              'Обед с командой: ответьте коллегам устно, о себе, и поддержите разговор. Следите за временем глагола: что было однажды — preteritum, опыт «до сих пор» — perfektum.',
              'Du spiser lunsj med teamet. Svar muntlig på spørsmålene om deg selv, og hold praten i gang.', [
                  {'label': 'Hvor er du fra?', 'situation': 'Lunsj i kantina, første uke i ny jobb.',
                   'partner': 'Så, hvor er du fra opprinnelig?', 'seconds': (5, 30, 10),
                   'note': 'Modell: «Jeg er opprinnelig fra …, men jeg har bodd i Norge i … år.» Lytt etter: «har bodd … i» (perfektum om noe som varer fram til nå).',
                   'model': 'Jeg er opprinnelig fra …, men jeg har bodd i Norge i … år.'},
                  {'label': 'Å bo i Norge', 'situation': 'Lunsj i kantina, første uke i ny jobb.',
                   'partner': 'Hvordan synes du det er å bo her sammenlignet med hjemme?', 'seconds': (10, 45, 15),
                   'note': 'Modell: «Det er ganske annerledes. Her er det …, mens hjemme …» Lytt etter: én konkret forskjell og et bindeord (mens, men, spesielt).',
                   'model': 'Det er ganske annerledes. Her er det …, mens hjemme …'},
                  {'label': 'Helgen', 'situation': 'Mandag i kantina.', 'partner': 'Hva gjorde du i helgen?',
                   'seconds': (8, 40, 10),
                   'note': 'Modell: «På lørdag gikk jeg en tur, og på søndag så jeg en serie.» Lytt etter: preteritum (gikk, så, var) — helgen er avsluttet.',
                   'model': 'På lørdag gikk jeg en tur, og på søndag så jeg en serie.'},
                  {'label': 'Erfaring', 'situation': 'Mandag i kantina.', 'partner': 'Har du vært på hytte i Norge noen gang?',
                   'seconds': (5, 30, 10),
                   'note': 'Modell: «Ja, jeg har vært på hytte én gang, i fjor vinter.» / «Nei, det har jeg ikke, men jeg har lyst.» Lytt etter: perfektum i svaret (har vært), preteritum hvis tidspunktet nevnes.',
                   'model': 'Ja, jeg har vært på hytte én gang, i fjor vinter. / Nei, det har jeg ikke, men jeg har lyst.'},
              ], [('content_self', 2),
                  (('lang', 'Språk og verbtid', 'Perfektum om erfaring fram til nå, preteritum om avsluttet tid.',
                    ['Verbtiden gjør svaret vanskelig å forstå.', 'Blander perfektum og preteritum gjennomgående.',
                     'Riktig verbtid i de fleste setningene; noen feil i form.',
                     'Riktig verbtid for det svaret handler om, og riktig form.']), 1),
                  ('pron', 2), ('flow', 1)], 11),
    ]
    c = [
        sa('it-2c-sa', '2C', 'Husker du teksten? — 2C', RU_SA.format('2C'), [
            ('Hvordan kler folk seg hos Nordly Tech?', [['uformell', 'uformelt', 'genser', 'ingen dress', 'ikke dress']],
             'Klesstilen er uformell: genser og bukser, ingen dress.', '«Klesstilen er uformell …»', 'Klesstilen er uformell'),
            ('Hva gjør man hvis man blir forsinket til et møte?', [['sier ifra', 'si ifra', 'sier man ifra', 'sier fra', 'si fra', 'sier man fra', 'gir beskjed', 'gi beskjed', 'på forhånd']],
             'Man sier ifra på forhånd.', '«Hvis man blir forsinket, sier man ifra på forhånd.»', 'sier man ifra på forhånd'),
            ('Hvordan svarer Silje på spørsmålet om budsjettet?', [['åpent', 'åpen', 'begrunnelsen', 'forklarte', 'forklarer']],
             'Hun svarer åpent og forklarer begrunnelsen.', '«… svarte hun åpent og forklarte begrunnelsen.»',
             'forklarte begrunnelsen'),
            ('Hva bør man gjøre hvis man står fast med en oppgave?', [['tidlig', 'med en gang', 'straks', 'si ifra', 'sier ifra', 'sier man ifra', 'si fra', 'sier fra', 'sier man fra', 'gi beskjed',
                                                                'be om hjelp', 'ber om hjelp', 'spørre', 'spør om hjelp', 'spør noen']],
             'Man bør si ifra tidlig, i stedet for å vente til fristen nærmer seg.', 'Det er bedre å oppklare en misforståelse tidlig.',
             'Man forventes å si ifra tidlig'),
            ('Hva handler kontorkulturen mye om?', [['tillit', 'stoler']],
             'Om tillit mellom sjefen og de ansatte.', '«… kontorkulturen handler mye om tillit.»', 'handler mye om tillit'),
            ('Hvorfor gikk Taras bort til Ingrid på fredag?', [['stått fast', 'sto fast', 'stod fast', 'test', 'testen', 'testene', 'hjelp', 'feil', 'feilen', 'ikke kommet videre', 'fikk det ikke til']],
             'Han hadde stått fast i nesten en hel dag med en test som feilet.', '«Han hadde stått fast i nesten en hel dag …»',
             'På fredag lærte Taras'),
        ]),
        rg('it-2c-rg', '2C', 'Kontorkultur og forventninger', [
            ('De fleste hos Nordly Tech går i dress.', False, 'De fleste går i genser og bukser.', 'ingen bruker dress'),
            ('Møtene starter presis.', True, 'Selv om stemningen ellers er avslappet.', 'Møtene starter presis på minuttet'),
            ('Silje ville ikke snakke om budsjettet.', False, 'Hun svarte åpent og forklarte hvorfor.', 'svarte hun åpent'),
            ('Det er lite hierarki i praksis.', True, 'Det merker Taras.', 'hvor lite hierarki det er i praksis'),
            ('Uenighet tar man helst opp i gangen etter møtet.', False, 'Uenighet håndteres direkte og saklig.', 'ikke i gangen etterpå'),
            ('Sjefen kontrollerer de ansatte hele tiden.', False, 'Sjefen stoler på de ansatte.', 'uten mye kontroll'),
            ('På fredag ba Taras om hjelp med en gang.', False, 'Han hadde stått fast i nesten en hel dag.', 'uten å be om hjelp'),
        ]),
        gap('it-2c-gap', RU_GAP, [
            ('Klesstilen på kontoret er [uformell].', 'Нужно прилагательное «неформальный».'),
            ('Møtene starter [presis] på minuttet.', 'Нужно слово «точно, вовремя».'),
            ('Det er lite [hierarki] i praksis hos Nordly Tech.', 'Нужно слово «иерархия».'),
            ('Silje forklarte [begrunnelsen] for budsjettet.', 'Нужно слово «обоснование» в определённой форме.'),
            ('Kulturen handler mye om [tillit].', 'Нужно слово «доверие».'),
            ('Man bør si ifra før en [frist] nærmer seg.', 'Нужно слово «срок, дедлайн».'),
            ('Taras [står] fast og trenger hjelp.', 'Нужен глагол «… fast» — застрять, не продвигаться.'),
        ], distractors=['dress', 'genser']),
        speak('it-2c-read', 'read', 'Les høyt — kontorkultur',
              'Прочитайте вслух два отрывка из текста 2C. Можно записать до трёх дублей.',
              'Les teksten høyt og tydelig. Du kan ta opp inntil tre ganger.', [
                  {'label': 'Uskrevne forventninger', 'seconds': (12, 50, 20),
                   'text': 'Samtidig er det noen uskrevne forventninger. Man forventes å si ifra tidlig hvis man står fast med en oppgave, i stedet for å vente til fristen nærmer seg — det er bedre å oppklare en misforståelse tidlig enn å bygge feil ting.',
                   'focus': [('forventninger', 'Trykk på andre staving: for-VENT-ninger.'),
                             ('misforståelse', 'Trykk på første staving: MIS-forståelse.'),
                             ('oppgave', 'Trykk på første staving: OPP-gave.')],
                   'note': 'Teksten er modellsvaret. Lytt etter pause ved kommaene og at «si ifra» leses sammen.'},
                  {'label': 'Silje om åpenhet', 'seconds': (8, 40, 20),
                   'text': 'Ja, vi prøver å være åpne om det meste. Vi tror folk jobber bedre når de forstår hvorfor vi gjør ting, ikke bare hva de skal gjøre.',
                   'focus': [('hvorfor', 'Stum h: «vorfor».'), ('gjør', 'gj uttales som j: «jør».'),
                             ('hva', 'Stum h: «va».')],
                   'note': 'Teksten er modellsvaret. Lytt etter trykk på «hvorfor» og «hva» — det er kontrasten i setningen.'},
              ], [('pron', 2), ('flow', 1), ('acc', 1)], 7),
        norsk_it_unit02.advice(),
    ]
    d = [
        sa('it-2d-sa', '2D', 'Husker du teksten? — 2D', RU_SA.format('2D'), [
            ('Hvor lang prøvetid er vanlig i Norge?', [['seks måneder', 'seks måneders', '6 måneder']],
             'Seks måneder.', '«… vanlig med seks måneders prøvetid.»', 'seks måneders prøvetid'),
            ('Hva har Taras gjort de første ukene?', [['oppgaver', 'spørring', 'lært']],
             'Han har lært mye og jobbet med to mindre oppgaver, blant annet optimaliserte han en treg spørring.',
             'Det forteller han selv til Silje.', 'Jeg har lært mye'),
            ('Hva synes Taras er vanskelig?', [['gamle systemet', 'dokumentasjonen', 'dokumentasjon']],
             'Det gamle systemet, fordi dokumentasjonen ikke alltid er oppdatert.',
             '«Problemet er at dokumentasjonen ikke alltid er oppdatert.»', 'dokumentasjonen ikke alltid er oppdatert'),
            ('Hva anbefaler Silje?', [['notere', 'noterer', 'notater', 'notatene', 'skrive ned', 'skriver ned']],
             'At Taras skal notere det han finner ut, så de forbedrer dokumentasjonen underveis.',
             '«Jeg anbefaler deg å notere det du finner ut …»', 'anbefaler deg å notere'),
            ('Når er det neste møtet?', [['seks uker', '6 uker']], 'Om seks uker.', '«… neste gang om seks uker.»',
             'neste gang om seks uker'),
        ]),
        rg('it-2d-rg', '2D', 'Prøvetiden og den første tilbakemeldingen', [
            ('Prøvetiden i Norge er vanligvis tre måneder.', False, 'Det er vanlig med seks måneder.', 'seks måneders prøvetid'),
            ('Taras har optimalisert en treg spørring.', True, 'Det nevner han som eksempel.', 'optimaliserte jeg en treg spørring'),
            ('Silje er misfornøyd med de tekniske ferdighetene hans.', False, 'Hun sier at de er gode.', 'de tekniske ferdighetene dine er gode'),
            ('Dokumentasjonen er alltid oppdatert.', False, 'Det er nettopp det som er problemet.', 'dokumentasjonen ikke alltid er oppdatert'),
            ('Taras har allerede begynt å skrive notater.', True, 'Han skriver notater til seg selv.', 'Jeg har allerede begynt å skrive noen notater'),
            ('Tilbakemeldingen kommer bare én gang, til slutt.', False, 'De har korte møter underveis.', 'ikke bare én stor evaluering til slutt'),
        ]),
        gap('it-2d-gap', RU_GAP, [
            ('I Norge er det vanlig med seks måneders [prøvetid].', 'Нужно слово «испытательный срок».'),
            ('Taras har [levert] det han har lovet.', 'Нужен глагол «выполнить, сдать» в форме причастия.'),
            ('Problemet er at [dokumentasjonen] ikke alltid er oppdatert.', 'Нужно слово «документация» в определённой форме.'),
            ('Silje gir konkret og ærlig [tilbakemelding].', 'Слово из урока 1: «обратная связь».'),
            ('Han vil [strukturere] notatene sine.', 'Глагол из урока 1: «структурировать».'),
            ('Etter tre uker har de et [oppfølgingsmøte].', 'Нужно слово «контрольная встреча».'),
        ], distractors=['lunsjen', 'hierarkiet']),
        norsk_it_unit02.expressions(),
        gap('it-2d-recall', RU_RECALL, [
            ('Han skal [gradvis] ta på seg egne oppgaver.', 'Наречие из 2A.', '', ['stegvis', 'trinnvis', 'skrittvis'], 'постепенно, шаг за шагом'),
            ('Silje forklarer [begrunnelsen] for beslutningen.', 'Слово из 2C в определённой форме.', '', ['begrunnelse'], 'обоснование'),
            ('[Prøvetiden] varer i seks måneder.', 'Слово из 2D в определённой форме.', '', ['prøvetida', 'prøvetid'], 'испытательный срок'),
            ('Du har [levert] det du har lovet.', 'Глагол из 2D в форме причастия.', 'å levere — leverte — har levert.', ['gjort', 'holdt'], 'выполнил, сдал'),
            ('Jeg får det ikke [til]. Kan du hjelpe meg?', 'Из 2C: «у меня не получается».', 'å få til noe = å klare det.', [], 'у меня не получается (последнее слово)'),
            ('Har du [prøvd] å starte maskinen på nytt?', 'Глагол из 2C в форме причастия: «пробовал(а)».', 'å prøve — prøvde — har prøvd.', ['forsøkt'], 'пробовал(а)'),
            ('Du bør [be] om hjelp hvis du står fast.', 'Из 2C: «попросить о помощи». Нужен глагол.', 'å be om hjelp (også: å spørre om hjelp).', ['spørre'], 'просить (… om hjelp)'),
            ('Jeg [anbefaler] deg å skrive notater fra første dag.', 'Из 2D: «советую тебе …».', 'å anbefale noen å gjøre noe.', [], 'советую'),
            ('Etter [hvert] forsto jeg mer og mer i møtene.', 'Из 2B: «со временем».', 'etter hvert = litt etter litt, over tid.', [], 'со временем (второе слово)'),
            ('Taras kom raskt i [gang] med den første oppgaven.', 'Из 2A: «начать, войти в работу».', 'å komme i gang med noe.', [], 'взяться за дело (å komme i …)'),
        ], free=True, title='Ord og uttrykk fra leksjon 2 — skriv selv'),
        match('it-2d-rep', 'Повторение слов урока 1: соедините слово с его объяснением.', [
            ('smidig', 'fleksibel, i korte runder', 'Smidig utvikling = agile.'),
            ('en forespørsel', 'det man ber et system eller en person om', 'Et API håndterer forespørsler.'),
            ('å vedlikeholde', 'å holde noe i orden over tid', 'Man vedlikeholder kode og systemer.'),
            ('en ferdighet', 'noe man kan gjøre godt', 'Ferdigheter står nederst i CV-en.'),
            ('kjennskap til noe', 'å vite litt om noe', 'Kjennskap er mindre enn erfaring.'),
            ('en spørring', 'et spørsmål til en database', 'En treg spørring kan optimaliseres.'),
            ('å håndtere', 'å ta seg av, behandle', 'Systemet håndterer 10 000 forespørsler.'),
        ], variant='pairs'),
        speak('it-2d-talk', 'monologue', 'Oppfølgingsmøtet — fortell om de første ukene',
              'Встреча с руководителем: расскажите о своих первых неделях на новой работе или курсе (60–90 секунд). Итог «на сегодня» — perfektum, конкретный случай — preteritum.',
              'Du har oppfølgingsmøte med lederen din. Fortell om de første ukene dine i en ny jobb eller på et nytt kurs.', [
                  {'label': 'Hvordan har de første ukene vært?', 'seconds': (40, 90, 45),
                   'plan': [('Hva du har lært så langt', True), ('Hva du har jobbet med eller levert', True),
                            ('Én konkret episode: hva skjedde, og når', True), ('Hva som har vært vanskelig', True),
                            ('Hva du vil gjøre videre', False)],
                   'note': 'Modell: «Jeg har lært mye om kodebasen, og jeg har fått god hjelp av kollegaene. Jeg har jobbet med to mindre oppgaver. På mandag optimaliserte jeg en treg spørring, og den ble ferdig i går. Det har vært litt vanskelig å forstå det gamle systemet, fordi dokumentasjonen ikke er oppdatert. Jeg vil gjerne fortsette å skrive notater.» Lytt etter: perfektum i oppsummeringen (har lært, har jobbet), bytte til preteritum i episoden (på mandag …, i går …).',
                   'model': 'Jeg har lært mye om kodebasen, og jeg har fått god hjelp av kollegaene. Jeg har jobbet med to mindre oppgaver. På mandag optimaliserte jeg en treg spørring, og den ble ferdig i går. Det har vært litt vanskelig å forstå det gamle systemet, fordi dokumentasjonen ikke er oppdatert. Jeg vil gjerne fortsette å skrive notater.'},
              ], [('content_plan', 2),
                  (('lang', 'Språk og verbtid', 'Perfektum i oppsummeringen, preteritum i den konkrete episoden.',
                    ['Verbtiden gjør fortellingen vanskelig å følge.', 'Bare én verbtid, eller gjennomgående feil i partisipp.',
                     'Begge verbtidene er med, med enkelte feil.',
                     'Trygt bytte mellom perfektum og preteritum, riktige former.']), 2),
                  ('pron', 1), ('flow', 1)], 11),
        write('it-2d-write', 'letter', 'Напишите руководителю короткий e-mail перед встречей: итог первых недель, одна проблема и просьба о совете (60–90 слов).',
              'Skriv en kort e-post (60–90 ord).',
              'Du har jobbet tre uker i en ny jobb. I morgen har du oppfølgingsmøte med lederen din, Silje. Skriv en kort e-post før møtet: Oppsummer hva du har lært, og hva du har levert. Beskriv ett problem, og be om råd. Bruk perfektum når du oppsummerer.',
              [('Hva du har lært', ['har lært', 'kodebasen', 'systemet']),
               ('Hva du har levert eller jobbet med', ['har levert', 'har jobbet', 'oppgaver']),
               ('Ett problem: hva er vanskelig, eller hva får du ikke til?', ['problemet er at', 'får det ikke til', 'får ikke til', 'vanskelig', 'står fast']),
               ('Be om råd', ['noen tips', 'råd', 'anbefale', 'anbefaler', 'ta en prat', 'hjelpe meg'])],
              ['Hei, Silje!', 'De første ukene har …', 'Så langt har jeg …', 'Problemet er at …', 'Har du noen tips til …?', 'Kan vi ta en prat om …?', 'Hilsen'],
              [('Oppgaveløsning', 'Lært, levert, ett problem og et spørsmål om råd.', 2, 'points',
                ['Ikke en oppsummering.', 'Ett–to punkter.', 'Tre punkter.', 'Alle fire punktene, konkret.']),
               ('Struktur og sammenheng', 'Hilsen, kort hoveddel, avslutning.', 1, 'paragraphs', W_STRUCT),
               ('Språklig korrekthet', 'Perfektum i oppsummeringen; riktig partisipp og ordstilling.', 1, 'language',
                ['Ingen perfektum; mange feil.', 'Perfektum med gjennomgående feil i partisipp.',
                 'Perfektum stort sett riktig; enkelte feil.', 'Perfektum riktig brukt i hele oppsummeringen.']),
               ('Ordforråd og rettskriving', 'Ord og uttrykk fra leksjonen (tilgang, kodebase, levere, komme i gang, problemet er at, har du noen tips), riktig stavet.', 1, 'lexis', W_LEXIS)],
              (60, 90), 9,
              'Hei, Silje!\n\nDe første ukene har vært gode. Så langt har jeg lært mye om kodebasen, og jeg har levert to mindre oppgaver. Jeg er kommet godt i gang, og jeg har fått god hjelp av teamet.\n\nÉn ting er vanskelig. Problemet er at dokumentasjonen for det gamle systemet ikke er oppdatert, og noen ganger står jeg fast i flere timer. Har du noen tips? Kan vi ta en prat om dette i morgen?\n\nHilsen\nTaras',
              recipient='Silje Berg, teamleder'),
    ]
    g = [
        mc('it-g2-mc', 'Perfektum eller preteritum?', 'Выберите единственно верную форму. Смотрите на маркер времени.',
           'Velg formen som er riktig i setningen.', [
               ('«Så langt» — resultat fram til nå', 'Jeg ___ med to oppgaver så langt.', ['har jobbet', 'jobbet', 'har jobbe'], 0,
                '«Så langt» peker på tiden fram til nå → perfektum.', {1: 'Preteritum trenger et avsluttet tidspunkt (i går, på mandag).'}),
               ('«I går» — bestemt tidspunkt', 'Han ___ å skrive notater i går.', ['begynte', 'har begynt', 'har begynte'], 0,
                '«I går» er et avsluttet tidspunkt → preteritum.', {1: 'Perfektum kan ikke stå sammen med «i går».'}),
               ('«Til nå»', 'Vi ___ god fremgang hos deg til nå.', ['har sett', 'så', 'har så'], 0,
                '«Til nå» → perfektum: har + partisipp (sett).', {2: 'Etter «har» kommer partisipp (sett), ikke preteritum (så).'}),
               ('«Klokka tre» — bestemt tidspunkt', 'Hun ___ rapporten klokka tre.', ['leverte', 'har levert', 'har leverte'], 0,
                'Et klokkeslett er et bestemt tidspunkt → preteritum.'),
               ('Plassering av «allerede»', 'Jeg ___ mye om kodebasen.', ['har allerede lært', 'har lært allerede', 'allerede har lært'], 0,
                'I hovedsetning står adverbet etter det finitte verbet: har allerede lært.'),
               ('Spørsmål om erfaring', '___ du jobbet med Git fra før?', ['Har', 'Er', 'Gjorde'], 0,
                'Spørsmål om erfaring uten tidspunkt: «Har du jobbet …?»'),
               ('«I 2019» — bestemt tidspunkt', 'Jeg ___ Git på studiet i 2019.', ['lærte', 'har lært', 'har lærte'], 0,
                'Et årstall er et bestemt tidspunkt → preteritum.', {1: 'Perfektum kan ikke stå sammen med «i 2019».'}),
           ], kind='grammar'),
        gap('it-g2-form', 'Впишите глагол в нужной форме: perfektum или preteritum. Инфинитив дан в подсказке. В двух последних предложениях добавьте и наречие — важно, куда оно встанет.', [
            ('Jeg har [lært] mye om systemet så langt.', '«Så langt» → perfektum: нужна форма причастия.', 'å lære — har lært.', [], 'å lære'),
            ('På mandag [satte] vi opp utviklingsmiljøet.', '«På mandag» — определённое время → preteritum.', 'å sette — satte — har satt.', [], 'å sette'),
            ('Du har [stilt] gode spørsmål i standup-møtene til nå.', '«Til nå» → perfektum: нужна форма причастия.', 'å stille — stilte — har stilt.', [], 'å stille'),
            ('I går [optimaliserte] jeg en treg spørring.', '«I går» → preteritum.', 'å optimalisere — optimaliserte.', [], 'å optimalisere'),
            ('Vi har [sett] god fremgang hos deg så langt.', '«Så langt» → perfektum: нужна форма причастия.', 'å se — så — har sett.', [], 'å se'),
            ('Jeg [begynte] hos Nordly Tech for tre uker siden.', '«For tre uker siden» → preteritum.', 'å begynne — begynte — har begynt.', [], 'å begynne'),
            ('Jeg har [allerede] [lært] mange nye navn.', 'Наречие стоит сразу после har, потом причастие.', 'har + adverb + partisipp.', [], 'уже + å lære — два слова'),
            ('Vi har [ikke] [møtt] den nye sjefen ennå.', 'Наречие стоит сразу после har, потом причастие.', 'har + adverb + partisipp.', [], 'не + å møte — два слова'),
        ], free=True, title='Sett verbet i riktig form',
            hint='«Så langt», «til nå», «allerede» → perfektum. «I går», «på mandag», «for … siden» → preteritum.'),
        errors('it-g2-err', 'В каждом предложении одна ошибка во времени глагола. Найдите и исправьте её.',
               'Определённое время в прошлом (i går, på mandag, for … siden) — preteritum; «до сих пор» — perfektum.',
               'Perfektum og preteritum — finn feilen.', [
                   ('Jeg har begynt i jobben for tre uker siden.', 'Jeg begynte i jobben for tre uker siden.',
                    '«For tre uker siden» er et bestemt tidspunkt → preteritum.'),
                   ('Vi har satt opp utviklingsmiljøet på mandag.', 'Vi satte opp utviklingsmiljøet på mandag.',
                    '«På mandag» er et bestemt tidspunkt → preteritum.'),
                   ('Jeg lærte mye om kodebasen så langt.', 'Jeg har lært mye om kodebasen så langt.',
                    '«Så langt» → perfektum.'),
                   ('Hun har levert rapporten klokka tre i går.', 'Hun leverte rapporten klokka tre i går.',
                    'Et klokkeslett i går er et bestemt tidspunkt → preteritum.'),
                   ('Har du jobbe med Git fra før?', 'Har du jobbet med Git fra før?',
                    'Etter «har» kommer partisipp: jobbet.'),
               ]),
    ]
    pending = {
        '2A': [listen('it-2a-listen', '2A', 'Lytt — første dag', [
            ('', 'Når møter Silje Taras i resepsjonen?', ['Klokka ni', 'Klokka åtte', 'Klokka ti'], 0, 'Silje møter ham klokka ni.'),
            ('', 'Hva setter Ingrid og Taras opp først?', ['Utviklingsmiljøet', 'Et møte med kunden', 'Azure-oppsettet'], 0,
             '«Først setter vi opp utviklingsmiljøet ditt.»'),
            ('', 'Hvor lenge er Ingrid buddyen hans?', ['Tre uker', 'Tre måneder', 'Én uke'], 0, '«… de neste tre ukene.»'),
        ])],
        '2B': [listen('it-2b-listen', '2B', 'Lytt — lunsj med teamet', [
            ('', 'Hvor lenge har Taras bodd i Norge?', ['Snart to år', 'Fem år', 'Tre uker'], 0, '«… har bodd i Norge i snart to år nå.»'),
            ('', 'Hva legger Taras merke til ved Norge?', ['At det er stille, og at folk er mye ute', 'At maten er dyr, og at butikkene stenger tidlig', 'At alle jobber sent, også i helgene'], 0,
             '«… hvor stille det er, og hvor mye folk er ute i naturen.»'),
            ('', 'Hvilken dag prøver alle å spise lunsj sammen?', ['Mandag', 'Fredag', 'Onsdag'], 0, '«… lunsjen på mandager prøver alle å være med på.»'),
        ])],
        '2C': [listen('it-2c-listen', '2C', 'Lytt — kontorkultur', [
            ('', 'Når kommer folk på jobb?', ['Mellom åtte og ti', 'Presis klokka åtte', 'Etter ti'], 0, 'Folk kommer mellom åtte og ti.'),
            ('', 'Hva spurte Taras Silje om?', ['Budsjettet for et prosjekt', 'Mer ferie i det første året', 'En ny PC og en ekstra skjerm'], 0, 'Han sendte en forespørsel om budsjettet.'),
            ('', 'Hvordan håndterer man uenighet?', ['Direkte og saklig', 'I gangen etter møtet', 'Skriftlig til sjefen'], 0,
             '«… uenighet håndterer man helst direkte og saklig.»'),
        ])],
        '2D': [
            listen('it-2d-listen', '2D', 'Lytt — oppfølgingsmøtet', [
                ('', 'Hvor lenge har Taras jobbet når han har møtet?', ['Tre uker', 'Seks uker', 'Seks måneder'], 0, 'Etter tre uker har han et oppfølgingsmøte.'),
                ('', 'Hvem har hjulpet Taras?', ['Ingrid og Mohammed', 'Erik', 'Kristian'], 0, '«… god hjelp fra Ingrid og Mohammed.»'),
                ('', 'Hvordan føler Taras seg etter møtet?', ['Lettet', 'Skuffet', 'Nervøs'], 0, 'Taras går ut av møtet lettet.'),
            ]),
            dictation('it-2d-dict', 'Diktat — leksjon 2', 'Диктант по словам урока 2: слушайте и записывайте по одному предложению.', [
                ('Taras har fått tilgang til kodebasen.', 'tilgang — med én l; kodebasen i ett ord.', ['tilgang', 'kodebasen']),
                ('Han tar gradvis på seg egne oppgaver.', 'gradvis — med d.', ['gradvis']),
                ('Prøvetiden varer i seks måneder.', 'prøvetiden — ø, i ett ord.', ['Prøvetiden']),
                ('Dokumentasjonen er ikke alltid oppdatert.', 'oppdatert — dobbel p.', ['Dokumentasjonen', 'oppdatert']),
                ('Jeg har levert det jeg har lovet.', 'Perfektum: har levert, har lovet.', ['levert', 'lovet']),
            ]),
        ],
    }
    return {'vocab': vocab, 'exercises': {'2A': a, '2B': b, '2C': c, '2D': d, '2': g}, 'pending': pending}


# ═════════════════════════════════════════════════════════════════════════════
# Leksjon 3 — Prosjektledelse og metodikk (G3: passiv)
# ═════════════════════════════════════════════════════════════════════════════
def unit3():
    vocab = {
        '3A': ('3A — Smidig eller foss?', [
            noun('fossefallsmetode', 'm', 'waterfall-метод', 'fossefallsmetoden', 'fossefallsmetoder', 'fossefallsmetodene'),
            noun('tilnærming', 'm', 'подход', 'tilnærmingen', 'tilnærminger', 'tilnærmingene'),
            noun('kravspesifikasjon', 'm', 'спецификация требований', 'kravspesifikasjonen', 'kravspesifikasjoner', 'kravspesifikasjonene'),
            noun('sprint', 'm', 'спринт', 'sprinten', 'sprinter', 'sprintene'),
            adj('overordnet', 'общий, вышестоящий', 'overordnet', 'overordnede'),
            other('justere kursen', 'скорректировать курс'),
            adj('uforutsigbar', 'непредсказуемый', 'uforutsigbart', 'uforutsigbare'),
            noun('tavle', 'f', 'доска (напр. Kanban)', 'tavla', 'tavler', 'tavlene'),
            noun('kolonne', 'm', 'колонка, столбец', 'kolonnen', 'kolonner', 'kolonnene'),
        ]),
        '3B': ('3B — Roller i prosjektet', [
            noun('Scrum Master', 'm', 'скрам-мастер', 'Scrum Masteren'),
            verb('forstyrre', 'мешать, отвлекать', 'forstyrrer', 'forstyrret', 'forstyrret'),
            noun('backlog', 'm', 'бэклог, список задач', 'backloggen', 'backlogger', 'backloggene'),
            noun('utviklingsteam', 'n', 'команда разработки', 'utviklingsteamet', 'utviklingsteam', 'utviklingsteamene'),
            verb('estimere', 'оценивать (по времени/сложности)', 'estimerer', 'estimerte', 'estimert'),
            noun('funksjonalitet', 'm', 'функциональность', 'funksjonaliteten'),
            adj('uklar', 'неясный', 'uklart', 'uklare'),
            noun('forkortelse', 'm', 'сокращение, аббревиатура', 'forkortelsen', 'forkortelser', 'forkortelsene'),
        ]),
        '3C': ('3C — Den daglige standupen', [
            other('oppreist', 'стоя', 'ADVERB'),
            verb('ferdigstille', 'завершать, доводить до готовности', 'ferdigstiller', 'ferdigstilte', 'ferdigstilt'),
            noun('blokkering', 'm', 'блокирующая проблема', 'blokkeringen', 'blokkeringer', 'blokkeringene'),
            noun('betalingsmodul', 'm', 'платёжный модуль', 'betalingsmodulen', 'betalingsmoduler', 'betalingsmodulene'),
            verb('logge (en feil)', 'зафиксировать (баг)', 'logger', 'logget', 'logget'),
            noun('autentisering', 'm', 'аутентификация', 'autentiseringen'),
            verb('sette av tid', 'выделить время', 'setter av tid', 'satte av tid', 'satt av tid'),
            noun('status', 'm', 'статус', 'statusen', 'statuser', 'statusene'),
            verb('kjøre på', 'приступать, «поехали»', 'kjører på', 'kjørte på', 'kjørt på'),
        ]),
        '3D': ('3D — Sprint-planlegging og retrospektiv', [
            noun('sprint-planlegging', 'm', 'планирование спринта', 'sprint-planleggingen'),
            noun('retrospektiv', 'n', 'ретроспектива', 'retrospektivet', 'retrospektiver', 'retrospektivene'),
            other('story points', 'стори-поинты'),
            verb('dukke opp', 'возникать, всплывать', 'dukker opp', 'dukket opp', 'dukket opp'),
            verb('se tilbake (på)', 'оглядываться (на)', 'ser tilbake', 'så tilbake', 'sett tilbake'),
            noun('poeng', 'n', 'замечание, довод', 'poenget', 'poeng', 'poengene'),
            verb('nikke', 'кивать', 'nikker', 'nikket', 'nikket'),
            verb('følge opp', 'отслеживать, доводить до конца', 'følger opp', 'fulgte opp', 'fulgt opp'),
        ]),
    }
    a = [
        sa('it-3a-sa', '3A', 'Husker du teksten? — 3A', RU_SA.format('3A'), [
            ('Hvilken metodikk bruker Nordly Tech?', [['scrum', 'smidig']], 'De jobber smidig og bruker Scrum.',
             '«Vi jobber smidig, altså agile — mer presist bruker vi Scrum.»', 'mer presist bruker vi Scrum'),
            ('Hva kjennetegner fossefallsmetoden?', [['planlagt', 'planlegges', 'planlegger', 'plan'], ['starten', 'steg', 'detalj']],
             'Alt blir planlagt i detalj fra starten, og man følger planen steg for steg.',
             'Taras forteller om sitt forrige firma.', 'alt planlagt i detalj helt fra starten'),
            ('Hvor lang er en sprint hos Nordly Tech?', [['to uker', '2 uker']], 'To uker.', '«… hos oss er en sprint to uker.»',
             'en sprint to uker'),
            ('Hva skjer etter hver sprint?', [['kunden', 'kunde'], ['vist', 'vises', 'viser', 'ser', 'justerer', 'tilbakemeldingene', 'tilbakemelding']],
             'Resultatet blir vist til kunden, og teamet justerer kursen etter tilbakemeldingene.',
             '«Etter hver sprint blir resultatet vist til kunden …»', 'blir resultatet vist til kunden'),
            ('Hvorfor bruker support-teamet Kanban?', [['uforutsigbart', 'uforutsigbar', 'kan ikke planlegges', 'ikke kan planlegges', 'hele tiden']],
             'Fordi forespørslene fra brukerne kommer inn uforutsigbart og ikke kan planlegges i faste sprinter.',
             '«… forespørslene fra brukerne kommer inn uforutsigbart.»', 'kommer inn uforutsigbart'),
        ]),
        rg('it-3a-rg', '3A', 'Smidig eller foss?', [
            ('Med fossefallsmetoden planlegges alt i detalj fra starten.', True, 'Slik jobbet Taras i sitt forrige firma.', 'alt planlagt i detalj helt fra starten'),
            ('Hos Nordly Tech er en sprint fire uker.', False, 'En sprint er to uker.', 'en sprint to uker'),
            ('Support-teamet bruker Scrum.', False, 'De bruker Kanban.', 'support-teamet bruker Kanban i stedet for Scrum'),
            ('Det er billig å gjøre store endringer sent i et fossefallsprosjekt.', False, 'Det blir dyrt.', 'blir det dyrt å gjøre store endringer sent i prosessen'),
            ('Silje mener at det finnes én riktig metode for alt arbeid.', False, 'Hun sier det motsatte.', 'Det finnes ikke én riktig metode for alt'),
            ('Med Scrum oppdages feil tidligere.', True, 'Fordi kunden ser resultatet etter hver sprint.', 'Dermed oppdages feil og misforståelser'),
        ]),
        mc('it-3a-mc', 'Hva betyr ordet? — 3A', RU_MC.format('3A'), NB_MC, [
            ('korte perioder, kalt sprinter', 'en sprint', ['et helt prosjekt fra start til slutt', 'en kort, avgrenset arbeidsperiode', 'et møte'], 1,
             'En sprint er en fast, kort periode — hos Nordly Tech to uker.'),
            ('forespørslene kommer inn uforutsigbart', 'uforutsigbar', ['lett å planlegge', 'umulig å vite på forhånd', 'rask'], 1,
             'Uforutsigbar = man kan ikke forutsi det.'),
            ('vi justerer kursen basert på tilbakemeldingene', 'å justere kursen', ['å slutte helt', 'å endre retningen litt', 'å starte på nytt'], 1,
             'Å justere = å gjøre små endringer.'),
            ('en helt annen tilnærming', 'en tilnærming', ['en måte å gripe noe an på', 'en avstand mellom to ting', 'en forsinkelse'], 0,
             'Tilnærming = måten man går fram på.'),
            ('først kravspesifikasjon, så design', 'en kravspesifikasjon', ['en regning som sendes til kunden etterpå', 'en beskrivelse av hva systemet skal kunne', 'en testrapport'], 1,
             'Krav + spesifikasjon: hva som skal lages.'),
        ]),
        gap('it-3a-gap', RU_GAP, [
            ('I sitt forrige firma brukte Taras [fossefallsmetoden].', 'Нужно слово «waterfall-метод» в определённой форме.'),
            ('Hos Nordly Tech er en [sprint] to uker.', 'Нужно слово «спринт».'),
            ('Kanban bruker en [tavle] med kolonner.', 'Нужно слово «доска».'),
            ('Scrum er en helt annen [tilnærming] enn fossefallsmetoden.', 'Нужно слово «подход».'),
            ('Først skrev de en detaljert [kravspesifikasjon].', 'Нужно слово «спецификация требований».'),
            ('Forespørslene fra brukerne kommer inn [uforutsigbart].', 'Нужно наречие «непредсказуемо».'),
            ('Feilen ble oppdaget sent, og [dermed] ble lanseringen forsinket.', 'Нужна связка «тем самым, в результате».'),
        ], distractors=['kolonne', 'møte']),
    ]
    b = [
        sa('it-3b-sa', '3B', 'Husker du teksten? — 3B', RU_SA.format('3B'), [
            ('Hvilke to roller har Silje?', [['teamleder'], ['scrum master']], 'Hun er både teamleder og Scrum Master.',
             '«Silje er både teamleder og Scrum Master hos oss.»', 'både teamleder og Scrum Master'),
            ('Hva er Scrum Masterens ansvar?', [['prosessen', 'scrum-prosessen', 'møtene', 'møter', 'forstyrret', 'forstyrres', 'forstyrrer']],
             'At Scrum-prosessen følges, at møtene holdes effektive, og at teamet ikke blir forstyrret unødvendig.',
             'Ingrid forklarer rollen.', 'Som Scrum'),
            ('Hva gjør produkteieren?', [['kundene', 'kunder', 'kunden'], ['prioriterer', 'backlog-en', 'backloggen', 'backlog']],
             'Kristian snakker med kundene, prioriterer hva som skal bygges, og eier backloggen.',
             '«Han snakker med kundene … og eier product backlog-en.»', 'Det er Kristian'),
            ('Hva bestemmer teamet selv?', [['hvordan']], 'Teamet bestemmer hvordan det skal lages.',
             '«… mens teamet bestemmer hvordan det skal lages.»', 'mens teamet'),
            ('Hva skal Taras gjøre hvis noe i kravene er uklart?', [['si ifra', 'sier ifra', 'si fra', 'sier fra', 'gi beskjed', 'gir beskjed', 'spørre', 'spør']],
             'Han skal si ifra og spørre.', '«Bare si ifra hvis noe … er uklart.»', 'Bare si ifra'),
        ]),
        match('it-3b-match', 'Соедините начало и конец предложения по тексту 3B.', [
            ('Silje er teamleder og', 'Scrum Master.', 'Hun har to roller.'),
            ('Kristian eier', 'listen over alt som skal gjøres.', 'Det er backloggen.'),
            ('Produkteieren bestemmer hva som skal lages,', 'og teamet bestemmer hvordan.', 'Hva og rekkefølge: Kristian. Hvordan: teamet.'),
            ('Mohammed er', 'QA-ingeniør.', 'Han tester.'),
            ('Teamet estimerer', 'hvor lang tid oppgavene tar.', '«… estimerer hvor lang tid de tar.»'),
            ('Ved slutten av sprinten leverer teamet', 'ferdig, testet funksjonalitet.', 'Det er målet med hver sprint.'),
        ]),
        mc('it-3b-mc', 'Hva betyr ordet? — 3B', RU_MC.format('3B'), NB_MC, [
            ('tar vi oppgavene fra backloggen inn i sprinten', 'en backlog', ['en rapport om arbeid som er ferdig', 'en liste over arbeid som skal gjøres', 'et møterom'], 1,
             'Backlog = alt som venter på å bli gjort.'),
            ('estimerer hvor lang tid de tar', 'å estimere', ['å gjøre helt ferdig', 'å anslå på forhånd', 'å avlyse'], 1,
             'Å estimere = å anslå tid eller kompleksitet.'),
            ('at teamet ikke blir forstyrret unødvendig', 'å forstyrre', ['å hjelpe noen i gang', 'å avbryte noen i arbeidet', 'å planlegge'], 1,
             'Å forstyrre = å ta noen ut av konsentrasjonen.'),
            ('hvis noe … er uklart', 'uklar', ['vanskelig å forstå', 'veldig viktig', 'ferdig'], 0,
             'Uklar = ikke tydelig.'),
            ('ferdig, testet funksjonalitet', 'funksjonalitet', ['det systemet kan gjøre', 'en feil i systemet', 'et team'], 0,
             'Funksjonalitet = funksjonene brukeren får.'),
        ]),
        gap('it-3b-gap', RU_GAP, [
            ('Kristian er [produkteier] og snakker med kundene.', 'Слово из урока 1: «владелец продукта».'),
            ('Han eier [backloggen] — listen over alt som skal gjøres.', 'Нужно слово «бэклог» в определённой форме.'),
            ('Teamet [estimerer] hvor lang tid oppgavene tar.', 'Нужен глагол «оценивать (время)».'),
            ('Ved slutten av sprinten leverer teamet ferdig, testet [funksjonalitet].', 'Нужно слово «функциональность».'),
            ('Si ifra hvis noe i kravene er [uklart].', 'Нужно прилагательное «неясный» в среднем роде.'),
            ('Kristian skriver krav med en kort [begrunnelse].', 'Слово из урока 2: «обоснование».'),
        ], distractors=['forkortelser', 'tavle']),
        speak('it-3b-read', 'read', 'Les høyt — roller i teamet',
              'Прочитайте вслух два отрывка из текста 3B. Можно записать до трёх дублей.',
              'Les teksten høyt og tydelig. Du kan ta opp inntil tre ganger.', [
                  {'label': 'Ingrid om produkteieren', 'seconds': (12, 50, 20),
                   'text': 'Det er Kristian. Han snakker med kundene, håndterer forespørslene deres, prioriterer hva som skal bygges, og eier listen over alt som skal gjøres. Han bestemmer hva som skal lages og i hvilken rekkefølge, mens teamet bestemmer hvordan det skal lages.',
                   'focus': [('prioriterer', 'Trykk på nest siste staving: priori-TE-rer.'),
                             ('forespørslene', 'rs uttales som én lyd [ʂ] på østnorsk.'),
                             ('rekkefølge', 'Trykk på første staving; rund ø.')],
                   'note': 'Teksten er modellsvaret. Lytt etter kontrasten «hva» — «hvordan» og pause ved kommaene i oppramsingen.'},
                  {'label': 'Kristian om backloggen', 'seconds': (8, 40, 20),
                   'text': 'Bare si ifra hvis noe av det jeg skriver i backloggen er uklart — jeg prøver å skrive tydelige krav med en kort begrunnelse, men det hender jeg glemmer detaljer.',
                   'focus': [('begrunnelse', 'Trykk på andre staving: be-GRUNN-else.'),
                             ('tydelige', 'Stum g: «tydelie».'),
                             ('detaljer', 'Trykk på andre staving: de-TAL-jer.')],
                   'note': 'Teksten er modellsvaret. Lytt etter pause ved tankestreken og at «si ifra» leses sammen.'},
              ], [('pron', 2), ('flow', 1), ('acc', 1)], 7),
    ]
    c = [
        sa('it-3c-sa', '3C', 'Husker du teksten? — 3C', RU_SA.format('3C'), [
            ('Når er standupen, og hvor lenge varer den?', [['klokka ni', 'klokken ni', 'kl. ni', 'kl. 9', 'klokka 9', 'klokken 9'], ['femten minutter', '15 minutter', 'femten']],
             'Den er klokka ni hver morgen og varer maks femten minutter.', 'Det står i første avsnitt.', 'Klokka ni hver morgen'),
            ('Hva jobber Ingrid med?', [['innloggingssiden', 'innlogging']],
             'Hun ferdigstiller innloggingssiden og fortsetter med testing av den.', '«I går jobbet jeg med å ferdigstille innloggingssiden.»',
             'ferdigstille innloggingssiden'),
            ('Hva fant Mohammed?', [['to feil', '2 feil', 'feil i betalingsmodulen']], 'Han fant to feil i betalingsmodulen og har logget dem.',
             '«… fant to feil, som jeg har logget.»', 'fant to feil'),
            ('Hva er Taras usikker på?', [['autentisering', 'autentiseringen']],
             'Han er usikker på hvordan autentisering fungerer, og vil gjerne ha hjelp.',
             '«Jeg er litt usikker på hvordan autentisering fungerer her.»', 'hvordan autentisering fungerer'),
            ('Hva brukes standupen til?', [['status'], ['hjelp', 'trenger']],
             'Til å dele status og oppdage hvem som trenger hjelp — ikke til å løse problemer i detalj.',
             'Detaljene tas etterpå, i mindre grupper.', 'bare til å dele status'),
        ]),
        rg('it-3c-rg', '3C', 'Den daglige standupen', [
            ('Standupen varer maks femten minutter.', True, 'Det står i første avsnitt.', 'Møtet varer maks femten minutter'),
            ('Mohammed fant ingen feil i betalingsmodulen.', False, 'Han fant to feil.', 'fant to feil'),
            ('Utviklingsmiljøet til Taras er endelig ferdig satt opp.', True, 'Det sier han selv.', 'utviklingsmiljøet mitt er endelig ferdig satt opp'),
            ('Problemer løses i detalj i standupen.', False, 'Standupen er bare for status.', 'løse problemer i detalj'),
            ('Silje ber Ingrid sette av tid til Taras.', True, 'Og sjekke tilgangen til testdatabasen.', 'kan du sette av tid til Taras etter standupen'),
            ('Denne standupen varer tjue minutter.', False, 'Den er ferdig på tolv minutter.', 'ferdig på tolv minutter'),
        ]),
        gap('it-3c-gap', RU_GAP, [
            ('Teamet samles til [standup] klokka ni.', 'Нужно слово «стендап».'),
            ('Mohammed har [logget] to feil.', 'Нужен глагол «зафиксировать» в форме причастия.'),
            ('Ingrid skal [ferdigstille] innloggingssiden.', 'Нужен глагол «завершить».'),
            ('Ingen i teamet har store [blokkeringer] i dag.', 'Нужно слово «блокирующие проблемы» (мн. число).'),
            ('Standupen brukes til å dele [status].', 'Нужно слово «статус».'),
            ('Taras har endelig fått [tilgang] til testdatabasen.', 'Слово из урока 2: «доступ».'),
            ('Etter standupen har alle god [oversikt] over arbeidet.', 'Нужно слово «общая картина» (å ha … over).'),
        ], distractors=['frist', 'tavle']),
        speak('it-3c-standup', 'monologue', 'Standup — din status',
              'Стендап: расскажите свой статус (30–60 секунд на каждый). Вчера — preteritum, сегодня — presens; о своих задачах говорите в активе, не в пассиве.',
              'Det er standup. Fortell teamet om statusen din.', [
                  {'label': 'Vanlig status', 'seconds': (20, 60, 30),
                   'plan': [('Hva du gjorde i går', True), ('Hva du gjør i dag', True), ('Om du har blokkeringer', True)],
                   'note': 'Modell: «I går jobbet jeg med å ferdigstille innloggingssiden. I dag fortsetter jeg med testing av den. Jeg har ingen blokkeringer.» Lytt etter: preteritum om i går, presens om i dag, aktiv form («jeg tester», ikke «testes av meg»), ordet blokkering.',
                   'model': 'I går jobbet jeg med å ferdigstille innloggingssiden. I dag fortsetter jeg med testing av den. Jeg har ingen blokkeringer.'},
                  {'label': 'Status med en blokkering', 'seconds': (25, 60, 30),
                   'plan': [('Hva du gjorde i går', True), ('Hva som blokkerer deg i dag', True),
                            ('Hvem du trenger hjelp fra — spør høflig', True)],
                   'note': 'Modell: «I går satte jeg meg inn i databasestrukturen. I dag begynner jeg på oppgaven min, men jeg er usikker på hvordan autentisering fungerer. Ingrid, kunne du sette av litt tid til meg etter standupen?» Lytt etter: blokkeringen sagt kort (ingen lang forklaring), høflig forespørsel med «kunne du» / «jeg lurte på om».',
                   'model': 'I går satte jeg meg inn i databasestrukturen. I dag begynner jeg på oppgaven min, men jeg er usikker på hvordan autentisering fungerer. Ingrid, kunne du sette av litt tid til meg etter standupen?'},
              ], [('content_plan', 2),
                  (('lang', 'Språk', 'Preteritum om i går, presens om i dag, aktiv form om egne oppgaver.',
                    ['Verbtiden gjør statusen vanskelig å forstå.', 'Blander tidene, eller bruker tung passiv om egne oppgaver.',
                     'Riktig tid i de fleste setningene; noen feil i form.', 'Riktige tider, aktiv form, ord fra leksjonen.']), 1),
                  ('pron', 2), ('flow', 1)], 11),
    ]
    d = [
        sa('it-3d-sa', '3D', 'Husker du teksten? — 3D', RU_SA.format('3D'), [
            ('Hvor ofte har teamet sprint-planlegging?', [['annenhver', 'annen hver', 'annen mandag', 'andre mandag', 'annen uke', 'andre uke', 'to uker', '14. dag', 'fjortende dag']],
             'Annenhver mandag.', '«Annenhver mandag har teamet et lengre møte.»', 'Annenhver mandag'),
            ('Hva viser «story points»?', [['komplisert', 'kompleks', 'kompleksitet', 'kompleksiteten', 'vanskelig']],
             'Hvor komplisert oppgaven er, ikke hvor lang tid den tar.', '«… et tall som viser hvor komplisert oppgaven er.»',
             'story points'),
            ('Hva er et retrospektiv?', [['tilbake', 'tilbakeblikk', 'evaluerer', 'oppsummerer', 'gikk bra']],
             'Et møte der teamet ser tilbake på hvordan sprinten gikk.', '«… der de ser tilbake på hvordan sprinten gikk.»',
             'retrospektiv-møte'),
            ('Hva kunne vært gjort bedre, ifølge Mohammed?', [['testing', 'testingen', 'feilene'], ['tidligere', 'sent']],
             'Feilene ble oppdaget litt sent, så testing bør startes tidligere.', '«Kanskje testing bør startes tidligere i sprinten neste gang?»',
             'oppdaget feilene'),
            ('Når kan Mohammeds anslag på tre dager bli for lite?', [['uventet', 'dukker opp', 'dukke opp']],
             'Hvis det dukker opp noe uventet.', '«Sannsynligvis tre dager, hvis det ikke dukker opp noe uventet.»',
             'Sannsynligvis tre dager'),
            ('Hvor mange endringer blir teamet enige om?', [['én', 'en endring', 'bare en', '1 endring', 'bare 1']],
             'Bare én konkret endring, for å klare å følge den opp.', '«Vi valgte å endre én ting fordi den skal følges opp.»', 'én ting fordi'),
        ]),
        rg('it-3d-rg', '3D', 'Sprint-planlegging og retrospektiv', [
            ('Det går to uker mellom hver sprint-planlegging.', True, 'Annenhver mandag betyr hver fjortende dag.', 'Annenhver mandag har teamet et lengre møte'),
            ('Taras synes at alle kravene er tydelige.', False, 'Han ber om å gå gjennom dem før teamet estimerer.', 'Kravene til API-et er litt uklare for meg'),
            ('Story points viser hvor mange timer en oppgave tar.', False, 'De viser hvor komplisert oppgaven er.', 'ikke nødvendigvis hvor lang tid den tar i timer'),
            ('Betalingsmodulen prioriteres først fordi kunden har en frist.', True, 'Fristen er i slutten av måneden.', 'er at kunden har en frist'),
            ('Når Silje skriver notatet, gjenstår det fortsatt feil i betalingsmodulen.', False, 'Begge feilene er rettet, og modulen er klar.', 'Begge feilene er rettet'),
            ('I neste sprint skal testingen starte tidligere enn før.', True, 'Den starter med en gang en funksjon er klar, ikke til slutt.', 'Testingen starter så snart en funksjon er klar'),
        ]),
        gap('it-3d-gap', RU_GAP, [
            ('«Godt [poeng],» sier Silje etter forslaget fra Mohammed.', 'Нужно слово «замечание, довод».'),
            ('Kravene til API-et er litt [uklare] for Taras.', 'Нужно прилагательное «неясный» во мн. числе.'),
            ('Kunden har en [frist] i slutten av måneden.', 'Нужно слово «срок, дедлайн».'),
            ('Hver oppgave [estimeres] i story points.', 'Нужен глагол «оценивать» в s-пассиве.'),
            ('Betalingsmodulen [prioriteres] først.', 'Нужен глагол «приоритизировать» в s-пассиве.'),
            ('I slutten av sprinten holder teamet et [retrospektiv].', 'Нужно слово «ретроспектива».'),
        ], distractors=['blokkering', 'tavle']),
        norsk_it_unit03.expressions(),
        gap('it-3d-recall', RU_RECALL, [
            ('Scrum er en annen [tilnærming] enn fossefallsmetoden.', 'Слово из 3A: «подход».', '', [], 'подход'),
            ('Kristian eier [backloggen].', 'Слово из 3B в определённой форме.', '', ['backlogen', 'backlog'], 'бэклог'),
            ('Teamet [estimerer] oppgavene i story points.', 'Глагол из 3B.', '', [], 'оценивает'),
            ('Ingrid skal [ferdigstille] innloggingssiden i dag.', 'Глагол из 3C: «довести до готовности».', '', ['fullføre'], 'завершить'),
            ('Mohammed har [logget] to feil.', 'Глагол из 3C в форме причастия.', 'å logge — logget — har logget.', ['logga', 'registrert', 'notert'], 'зафиксировал'),
            ('I går [dukket] det opp en uventet feil.', 'Глагол из 3D: «… opp» — возникнуть.', 'å dukke opp — dukket opp.', ['dukka'], 'возникла (… opp)'),
            ('[Grunnen] til at vi er forsinket, er at vi fant en feil.', 'Из 3A: «причина того, что …».', 'Grunnen til at …, er at …', ['årsaken'], 'причина'),
            ('Det [kommer] an på hvor komplisert oppgaven er.', 'Из 3A: «зависит от …». Нужен глагол.', 'Det kommer an på …', [], 'зависит (… an på)'),
            ('Møtet er snart slutt, så nå må vi [ta] en beslutning.', 'Из 3B: «принять решение». Нужен глагол.', 'å ta en beslutning (også: å fatte en beslutning).', ['fatte', 'treffe'], 'принять (… решение)'),
            ('Vi ble [enige] om å starte testingen tidligere.', 'Из 3D: «договорились». Нас несколько → мн. число.', 'å bli enige om noe.', [], 'договорились (å bli … om)'),
        ], free=True, title='Ord og uttrykk fra leksjon 3 — skriv selv'),
        gap('it-3d-rep', 'Повторение слов уроков 1–2: вставьте слово из банка.', [
            ('Kristian legger inn en [begrunnelse] i backloggen.', 'Слово из урока 2: «обоснование».'),
            ('Taras har [gradvis] tatt på seg egne oppgaver.', 'Слово из урока 2: «постепенно».'),
            ('I forrige sprint [optimaliserte] han en treg spørring.', 'Глагол из урока 1: «оптимизировал».'),
            ('Support-teamet [håndterer] mange forespørsler hver dag.', 'Глагол из урока 1: «обрабатывает».'),
            ('Før lansering må [dokumentasjonen] oppdateres.', 'Слово из урока 2: «документация».'),
            ('Taras er fortsatt i [prøvetiden].', 'Слово из урока 2: «испытательный срок».'),
        ], distractors=['kjennskap', 'ferdigheter'], title='Repetisjon — ord fra leksjon 1 og 2'),
        norsk_it_unit03.reasons(),
        norsk_it_unit03.note(),
    ]
    g = [
        norsk_it_unit03.choice(),
        mc('it-g3-mc', 'Velg riktig passivform', 'Выберите единственно верную форму пассива. Остальные варианты — ошибки.',
           'Velg formen som er riktig i setningen.', [
               ('Fast rutine', 'Oppgavene ___ i story points hver sprint.', ['estimeres', 'estimere', 'ble estimeres'], 0,
                'Fast rutine → s-passiv: verb + -s.', {2: '«Ble» står med partisipp (estimert), ikke med s-form.'}),
               ('Konkret hendelse', 'Sprinten ___ på mandag denne uka.', ['ble planlagt', 'ble planlegge', 'planlagt'], 0,
                'Konkret, avsluttet hendelse → bli-passiv: ble + partisipp.', {2: 'Partisipp alene er ikke en setning — hjelpeverbet «ble» mangler.'}),
               ('Instruks med modalverb', 'Feilen må ___ før lansering.', ['rettes', 'ble rettet', 'rettet'], 0,
                'Modalverb + s-passiv: må rettes.'),
               ('Konkret hendelse med agent', 'Feilene ___ av Mohammed i går.', ['ble logget', 'logges', 'logget'], 0,
                '«I går» → bli-passiv i preteritum: ble logget.', {1: 'S-passiv i presens passer ikke med «i går».'}),
               ('Hvem gjør det?', 'Backloggen eies ___ produkteieren.', ['av', 'fra', 'med'], 0,
                'Agenten i passiv innledes med «av».'),
               ('Regel med «skal»', 'Kode skal ___ gjennom av minst én kollega.', ['leses', 'lest', 'blir lest'], 0,
                'Etter modalverb: s-passiv i infinitiv (skal leses).', {2: 'Etter «skal» kan det ikke stå et finitt verb («blir»).'}),
               ('Resultatet nå', 'Vi trenger ikke teste innloggingen, for den ___ allerede testet.', ['er', 'har', 'bli'], 0,
                'Testingen er ferdig: er + partisipp.', {1: '«Den har testet» betyr at innloggingen selv tester noe.', 2: '«Bli» er infinitiv; setningen trenger presens.'}),
               ('Det skjer senere', 'Resultatet ___ vist til kunden på møtet i morgen.', ['blir', 'er', 'ble'], 0,
                'Handlingen kommer i morgen: blir + partisipp.', {1: '«Er vist» betyr at det allerede er gjort.', 2: '«Ble» er fortid.'}),
           ], kind='grammar'),
        gap('it-g3-form', 'Впишите одно слово, чтобы получился пассив: s-форма для правила или рутины, причастие после «ble» для события, å være или å bli в двух последних.', [
            ('Oppgavene [estimeres] i story points hver sprint.', 'Рутина («hver sprint») → s-пассив.', 'å estimere → estimeres.', ['blir estimert'], 'å estimere'),
            ('Feil bør [logges] med en gang de oppdages.', 'После модального глагола — s-пассив.', 'bør + logges.', [], 'å logge'),
            ('Betalingsmodulen må [testes] før lansering.', 'После модального глагола — s-пассив.', 'må + testes.', [], 'å teste'),
            ('Resultatet [vises] til kunden etter hver sprint.', 'Рутина («etter hver sprint») → s-пассив.', 'å vise → vises (også: blir vist).', ['blir vist'], 'å vise'),
            ('Feilen ble [rettet] i går ettermiddag.', 'Конкретное событие: ble + причастие.', 'å rette — rettet — har rettet.', ['retta'], 'å rette'),
            ('Sprinten ble [planlagt] på mandag denne uka.', 'Конкретное событие: ble + причастие.', 'å planlegge — planla — har planlagt.', [], 'å planlegge'),
            ('Nå [er] alle feilene ferdig rettet, og vi kan lansere.', 'Исправление позади, важен результат сейчас: være или bli?', 'Resultatet nå: er + partisipp.', [], 'результат уже есть: å være или å bli?'),
            ('Innloggingen [blir] testet akkurat nå, så du må vente litt.', 'Действие идёт прямо сейчас: være или bli?', 'Handlingen pågår: blir + partisipp.', [], 'действие ещё идёт: å være или å bli?'),
        ], free=True, title='Sett verbet i passiv',
            hint='Rutine/regel → s-passiv (skrives, må skrives). Konkret hendelse → ble + partisipp (ble skrevet). Ferdig resultat → er + partisipp.'),
        errors('it-g3-err', 'В каждом предложении одна ошибка в пассиве. Найдите и исправьте её.',
               'После «ble» и «er» — причастие; после модального глагола — форма на -s; деятель вводится предлогом «av».',
               'Passiv — finn feilen.', [
                   ('Sprinten ble planlegge på mandag.', 'Sprinten ble planlagt på mandag.', 'Bli-passiv: ble + partisipp (planlagt).', ['Sprinten planlegges på mandag.', 'Sprinten blir planlagt på mandag.']),
                   ('Feilen må rettet før lansering.', 'Feilen må rettes før lansering.', 'Etter modalverb står s-passiv: må rettes.',
                    ['Feilen må bli rettet før lansering.', 'Feilen må være rettet før lansering.']),
                   ('Backloggen eies fra produkteieren.', 'Backloggen eies av produkteieren.', 'Agenten innledes med «av».'),
                   ('To feil ble logges av Mohammed i går.', 'To feil ble logget av Mohammed i går.', '«Ble» + partisipp, ikke s-form.'),
                   ('Resultatet vise til kunden etter hver sprint.', 'Resultatet vises til kunden etter hver sprint.', 'S-passiv: verb + -s.',
                    ['Resultatet blir vist til kunden etter hver sprint.', 'Resultatet ble vist til kunden etter hver sprint.']),
                   ('Vi kan begynne nå, for sprinten har ferdig planlagt.', 'Vi kan begynne nå, for sprinten er ferdig planlagt.',
                    'Sprinten gjør ikke noe selv. Resultatet nå: er + partisipp.',
                    ['Vi kan begynne nå, for sprinten har blitt ferdig planlagt.', 'Vi kan begynne nå, for sprinten er blitt ferdig planlagt.',
                     'Vi kan begynne nå, for sprinten ble ferdig planlagt.']),
                   ('Siden er testes akkurat nå, så du må vente litt.', 'Siden blir testet akkurat nå, så du må vente litt.',
                    'Handlingen pågår: blir testet eller testes — ikke «er» + s-form.', ['Siden testes akkurat nå, så du må vente litt.']),
               ]),
    ]
    pending = {
        '3A': [listen('it-3a-listen', '3A', 'Lytt — smidig eller foss?', [
            ('', 'Hvor har Taras jobbet med fossefallsmetoden?', ['I sitt forrige firma', 'På studiet', 'Hos Nordly Tech'], 0, '«… i mitt forrige firma.»'),
            ('', 'Hvilke kolonner har Kanban-tavla?', ['Ikke startet, Pågår og Ferdig', 'Mandag, onsdag og fredag', 'Krav, design og test'], 0,
             '«Ikke startet», «Pågår» og «Ferdig».'),
            ('', 'Hvorfor passer Scrum for Nordly Tech?', ['De trenger regelmessig tilbakemelding fra kunden', 'Det er den billigste metoden for firmaet', 'Kunden krever at de bruker akkurat Scrum'], 0,
             '«… fordi vi trenger regelmessig tilbakemelding fra kunden.»'),
        ])],
        '3B': [listen('it-3b-listen', '3B', 'Lytt — roller i prosjektet', [
            ('', 'Hvem tar Taras med på en gjennomgang av rollene?', ['Ingrid', 'Silje', 'Mohammed'], 0, 'Ingrid tar Taras med.'),
            ('', 'Hva heter produkteieren?', ['Kristian', 'Erik', 'Mohammed'], 0, '«Det er Kristian.»'),
            ('', 'Hva handler Scrum om, forstår Taras?', ['Klare roller og samarbeid', 'Mange møter', 'Tavler og kolonner'], 0,
             '… om klare roller og et samarbeid der alle vet hva som forventes.'),
        ])],
        '3C': [listen('it-3c-listen', '3C', 'Lytt — standupen', [
            ('', 'Hvem starter standupen?', ['Ingrid', 'Taras', 'Mohammed'], 0, '«Ingrid, vil du starte?»'),
            ('', 'Hva skal Taras begynne på i dag?', ['Et nytt felt i API-et', 'Testing av betalingsmodulen', 'Innloggingssiden'], 0,
             '«… å legge til et nytt felt i API-et.»'),
            ('', 'Hvor lenge varer standupen denne dagen?', ['Tolv minutter', 'Femten minutter', 'Ni minutter'], 0, 'Standupen er ferdig på tolv minutter.'),
        ])],
        '3D': [
            listen('it-3d-listen', '3D', 'Lytt — planlegging og retrospektiv', [
                ('', 'Hvor lang tid tar testingen, tror Mohammed?', ['Tre dager', 'To uker', 'Én dag'], 0, '«Sannsynligvis tre dager.»'),
                ('', 'Hva prioriteres først i sprinten?', ['Betalingsmodulen', 'Innloggingssiden', 'Dokumentasjonen'], 0,
                 'Kunden har en frist, så betalingsmodulen prioriteres først.'),
                ('', 'Hva blir teamet enige om i retrospektivet?', ['Å starte testing tidligere', 'Å ha lengre sprinter', 'Å droppe standupen'], 0,
                 'Testing starter så snart en funksjon er klar.'),
            ]),
            dictation('it-3d-dict', 'Diktat — leksjon 3', 'Диктант по словам урока 3: слушайте и записывайте по одному предложению.', [
                ('Oppgavene estimeres i story points.', 's-passiv: estimeres.', ['estimeres']),
                ('Jeg har ingen blokkeringer i dag.', 'blokkeringer — dobbel k.', ['blokkeringer']),
                ('Sprinten ble planlagt på mandag.', 'bli-passiv: ble planlagt.', ['planlagt']),
                ('Ingrid skal ferdigstille innloggingssiden.', 'ferdigstille — i ett ord, dobbel l.', ['ferdigstille', 'innloggingssiden']),
                ('Kravene til funksjonaliteten er uklare.', 'funksjonaliteten — sj-lyden skrives sj: funk-sjon, som i «versjon».', ['funksjonaliteten', 'uklare']),
            ]),
        ],
    }
    return {'vocab': vocab, 'exercises': {'3A': a, '3B': b, '3C': c, '3D': d, '3': g}, 'pending': pending}


# Author-facing notes that have no field in the templates: which A-words and which spine topic a
# free-form task expects, and which tasks recycle earlier leksjoner. The seed ignores `authoring`;
# seed_to_md.py prints it and task_audit.py reads it.
AUTHORING = {
    'it-1b-write': {'words': ['ferdighet', 'vedlikeholde', 'håndtere', 'strukturere', 'smidig', 'arbeidsflyt']},
    'it-1d-write': {'words': ['tilbud', 'takke ja', 'kontrakt', 'glede seg til'], 'grammar': 'G1 — kunne/ville, gjerne'},
    'it-1d-call': {'grammar': 'G1 — «jeg lurte på om», «ville det være mulig», «jeg håpet på»'},
    'it-2b-speak': {'grammar': 'G2 — perfektum об опыте, preteritum о завершённом времени'},
    'it-2d-talk': {'grammar': 'G2 — perfektum в итоге, preteritum в эпизоде'},
    'it-2d-write': {'words': ['kodebase', 'levere', 'dokumentasjon', 'komme i gang', 'problemet er at …', 'har du noen tips?'],
                    'grammar': 'G2 — perfektum в подведении итога'},
    'it-2d-rep': {'repeat': 'лексика leksjon 1'},
    'it-3c-standup': {'grammar': 'G3 (контраст) — о своих задачах в активе; G1 — вежливая просьба о помощи'},
    'it-3d-rep': {'repeat': 'лексика leksjon 1–2'},
}


def patch_authoring(ex, pend):
    seen = set()
    for docs in list(ex.values()) + list(pend.values()):
        for d in docs:
            if d['key'] in AUTHORING:
                d['authoring'] = AUTHORING[d['key']]
                seen.add(d['key'])
    missing = set(AUTHORING) - seen
    if missing:
        raise SystemExit(f'authoring notes for unknown exercises: {sorted(missing)}')


# ═════════════════════════════════════════════════════════════════════════════
# Grammar atoms and exercise targets (plan 96, step 10; list approved by the owner 02.12.2026)
# ═════════════════════════════════════════════════════════════════════════════
# The pieces of each grammar rule that can be known or not known on their own (plan 63 §2 B).
# Keyed by the grammar lesson's number; `key` is the stable address of the atom — review cards
# and exercise targets hang on it, so it is never renamed (change `title` instead). The seed
# writes them to grammar_rule_atoms and soft-deletes whatever atom of the rule is not listed.
GRAMMAR_ATOMS = {
    '1': [
        ('polite-modal', 'Høflige modalverb: kunne / ville / vil gjerne', 'GRAMMAR',
         'Kunne/ville i stedet for kan/vil gjør en forespørsel høflig (Kunne du sende …? Ville det være '
         'mulig …? Jeg vil gjerne vite …).'),
        ('modal-infinitive', 'Modalverb + infinitiv uten «å»', 'GRAMMAR',
         'Etter et modalverb står infinitiv uten «å»: Kan du vise …? — ikke «kan du å vise» eller '
         '«kan du viser».'),
        ('lurte-pa-om', '«Jeg lurte på om / hv- …»', 'GRAMMAR',
         'Forsiktig spørsmål: «Jeg lurte på om …» (ja/nei) eller «Jeg lurte på hva/hvordan …» — med om, '
         'ikke at/hvis.'),
        ('indirect-question-order', 'Ordstilling i indirekte spørsmål', 'GRAMMAR',
         'I et indirekte spørsmål står subjektet før verbet (… hvordan dere praktiserer …, ikke «hvordan '
         'praktiserer dere»).'),
        ('subordinate-adverb', '«ikke» foran verbet i leddsetning', 'GRAMMAR',
         'I leddsetning står «ikke» og andre setningsadverb før det finitte verbet (… om han ikke hadde '
         'fått …).'),
        ('softening-phrases', 'Å myke opp et krav eller en uenighet', 'LEXIS',
         'Myke innledninger: «Jeg håpet på …», «Det er dessverre litt vanskelig, men …», '
         '«Jeg ser det litt annerledes», «Kan du si litt om …?»'),
    ],
    '2': [
        ('perfect-vs-preterite', 'Perfektum eller preteritum: tidsmarkører', 'GRAMMAR',
         'Perfektum for erfaring og resultat så langt (så langt, til nå, allerede, fra før); preteritum '
         'for et bestemt tidspunkt (i går, på mandag, klokka tre, for … siden).'),
        ('perfect-form', 'Perfektum: har + partisipp', 'GRAMMAR',
         'har + partisipp: har jobbet, har begynt, har sett, har stilt — ikke «har jobbe» / «har begynte»; '
         'hjelpeverbet er har (er bare ved bevegelse og endring: er kommet).'),
        ('perfect-word-order', 'Plass for adverbet: har allerede lært', 'GRAMMAR',
         'Adverbet står mellom har og partisippet: har allerede lært, har ikke sett.'),
        ('inversion', 'Inversjon etter «Så langt»', 'GRAMMAR',
         'Står «Så langt» eller et annet ledd først, kommer verbet før subjektet: Så langt har vi …'),
    ],
    '3': [
        ('s-passive', 's-passiv om rutiner og regler', 'GRAMMAR',
         'Verb + -s om rutiner, regler og prosesser: Oppgavene estimeres i story points.'),
        ('bli-passive', 'bli-passiv om en konkret hendelse', 'GRAMMAR',
         'ble + partisipp om en konkret, avsluttet hendelse: Sprinten ble planlagt på mandag.'),
        ('modal-s-passive', 'Modalverb + s-passiv', 'GRAMMAR',
         'Modalverb + infinitiv med -s i regler og instrukser: Feilen må rettes. Kode skal leses gjennom.'),
        ('passive-agent-av', 'Agent med «av»', 'GRAMMAR',
         'Den som utfører handlingen, innføres med «av», ikke «fra» eller «med»: Backloggen eies av '
         'produkteieren.'),
        ('s-or-bli', 's-passiv eller bli-passiv', 'GRAMMAR',
         'Rutine eller regel → s-passiv (estimeres); én konkret hendelse, særlig i fortid → bli-passiv (ble '
         'planlagt). I presens er ofte begge riktige.'),
        ('state-vaere', 'er planlagt eller blir planlagt', 'GRAMMAR',
         'Være + partisipp er resultatet: Modulen er testet, vi kan lansere. Bli + partisipp er handlingen: '
         'Modulen blir testet nå.'),
    ],
}

# The atom of the platform's grammar catalogue each atom counts for (plan 101, step 19). The same
# table as prisma/data/grammar-atoms/nb-course-links.ts, which a test holds them to. A `LEXIS`
# atom stays in the course.
CATALOG = {
    '1:polite-modal': 'nb:modal.polite',
    '1:modal-infinitive': 'nb:modal.bare-infinitive',
    '1:lurte-pa-om': 'nb:reported.at-om-hv',
    '1:indirect-question-order': 'nb:word-order.indirect-question',
    '1:subordinate-adverb': 'nb:word-order.subordinate-adverb',
    '2:perfect-vs-preterite': 'nb:tense.perfect-or-preterite',
    '2:perfect-form': 'nb:tense.perfect-form',
    '2:perfect-word-order': 'nb:word-order.main-adverb',
    '2:inversion': 'nb:word-order.inversion',
    '3:s-passive': 'nb:passive.s-form',
    '3:bli-passive': 'nb:passive.bli-form',
    '3:modal-s-passive': 'nb:passive.modal-s-form',
    '3:passive-agent-av': 'nb:passive.agent-av',
    '3:s-or-bli': 'nb:passive.s-or-bli',
    '3:state-vaere': 'nb:passive.state-vaere',
}

# Which atoms an exercise trains, written to exercise_item_targets by the seed. An atom is
# `<rule>:<key>`. Most templates are scored as a whole, so their atoms are targets of the whole
# exercise (FOCUS) and share its score. Templates scored item by item need their atoms on the
# items (`ITEM_TARGETS`): `word_bank_gap_fill` gap by gap (by sentence id), `sort_into_buckets`
# card by card (by item id). Free tasks of the text sub-lessons that ask for the rule in their
# instruction name it as CONTEXT: free speech or writing is too noisy to be the main evidence
# for an atom.
FOCUS = {
    'it-g1-mc': ['1:modal-infinitive', '1:lurte-pa-om', '1:indirect-question-order',
                 '1:subordinate-adverb', '1:softening-phrases'],
    'it-g1-match': ['1:polite-modal', '1:softening-phrases'],
    'it-g1-ss': ['1:lurte-pa-om', '1:indirect-question-order', '1:subordinate-adverb'],
    'it-g1-err': ['1:indirect-question-order', '1:subordinate-adverb', '1:modal-infinitive',
                  '1:softening-phrases'],
    'it-g2-mc': ['2:perfect-vs-preterite', '2:perfect-form', '2:perfect-word-order'],
    'it-g2-err': ['2:perfect-vs-preterite', '2:perfect-form'],
    'it-g3-mc': ['3:s-passive', '3:bli-passive', '3:modal-s-passive', '3:passive-agent-av', '3:state-vaere'],
    'it-g3-err': ['3:bli-passive', '3:modal-s-passive', '3:passive-agent-av', '3:s-passive', '3:state-vaere'],
}
ITEM_TARGETS = {
    'it-g2-form': {
        's1': ['2:perfect-vs-preterite', '2:perfect-form'],
        's2': ['2:perfect-vs-preterite'],
        's3': ['2:perfect-vs-preterite', '2:perfect-form'],
        's4': ['2:perfect-vs-preterite'],
        's5': ['2:perfect-vs-preterite', '2:perfect-form'],
        's6': ['2:perfect-vs-preterite'],
        's7': ['2:perfect-word-order', '2:perfect-form'],
        's8': ['2:perfect-word-order', '2:perfect-form'],
    },
    'it-g3-form': {
        's1': ['3:s-passive', '3:s-or-bli'],
        's2': ['3:modal-s-passive'],
        's3': ['3:modal-s-passive'],
        's4': ['3:s-passive', '3:s-or-bli'],
        's5': ['3:bli-passive'],
        's6': ['3:bli-passive'],
        's7': ['3:state-vaere'],
        's8': ['3:state-vaere'],
    },
}
CONTEXT = {
    'it-1d-call': ['1:lurte-pa-om', '1:polite-modal', '1:softening-phrases'],
    'it-1d-write': ['1:polite-modal'],
    'it-2b-speak': ['2:perfect-vs-preterite'],
    'it-2d-talk': ['2:perfect-vs-preterite'],
    'it-2d-write': ['2:perfect-vs-preterite'],
    # Preteritum/presens and the active voice here, not perfektum; the rule it asks for is the
    # polite request for help with a blocker (see AUTHORING).
    'it-3c-standup': ['1:polite-modal'],
    'it-3d-write': ['3:s-passive', '3:bli-passive'],
}

# Entries of the word lists whose gap is rated on its own (exercise → sentence id → entry), so that
# the review card of an expression gets the verdict of its gap and not of the whole attempt. It also
# links the two where the exercise spells the entry another way («være på plass»). The seed finds
# the other links by itself.
WORD_TARGETS = {}

# What the learner does with the language in a free task — a function of the level guide
# (references/speech_map.md of the course skill): exercise → [(function, prompt id or None for a written
# task, what "done" looks like, what "half done" looks like)]. The seed writes them as the exercise's
# `speechTasks`; the AI marks a function by the two descriptions and by nothing else (plan 104, Р13).
SPEECH_TASKS = {}

# Free tasks, or single prompts of them (`<exercise> <prompt>`), that show no function of their own, with
# the reason. The build stops on a free task that is in neither table, so none is left unmarked by accident.
NO_SPEECH_TASK = {}


# Units with a file of their own bring their part of the tables above.
UNIT_FILES = {1: norsk_it_unit01, 2: norsk_it_unit02, 3: norsk_it_unit03, 4: norsk_it_unit04,
              5: norsk_it_unit05, 6: norsk_it_unit06, 7: norsk_it_unit07, 8: norsk_it_unit08,
              9: norsk_it_unit09, 10: norsk_it_unit10, 11: norsk_it_unit11,
              12: norsk_it_unit12, 13: norsk_it_unit13, 14: norsk_it_unit14}
for _unit in UNIT_FILES.values():
    for _table in ('AUTHORING', 'GRAMMAR_ATOMS', 'CATALOG', 'FOCUS', 'ITEM_TARGETS', 'CONTEXT', 'WORD_TARGETS',
                   'SPEECH_TASKS', 'NO_SPEECH_TASK'):
        _own = getattr(_unit, _table)
        _twice = set(_own) & set(globals()[_table])
        if _twice:
            raise SystemExit(f'{_unit.__name__}: {_table} already has {sorted(_twice)}')
        globals()[_table].update(_own)


def grammar_atoms():
    """The atoms as the seed reads them: {rule: [{key, title, track, description}]}."""
    out = {}
    for rule, atoms in GRAMMAR_ATOMS.items():
        keys = [a[0] for a in atoms]
        if len(set(keys)) != len(keys):
            raise SystemExit(f'grammar rule {rule}: duplicate atom keys')
        for key in keys:
            if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', key) or len(key) > 60:
                raise SystemExit(f'grammar rule {rule}: atom key «{key}» is not lowercase kebab ≤ 60')
        out[rule] = []
        for key, title, track, description in atoms:
            atom = {'key': key, 'title': title, 'track': track, 'description': description}
            catalog = CATALOG.get(f'{rule}:{key}')
            if (catalog is None) != (track == 'LEXIS'):
                raise SystemExit(f'grammar rule {rule}: «{key}» — every GRAMMAR atom and no other is in CATALOG')
            if catalog is not None:
                atom['catalog'] = catalog
            out[rule].append(atom)
    return out


def patch_targets(ex, pend):
    known = {f'{rule}:{a[0]}' for rule, atoms in GRAMMAR_ATOMS.items() for a in atoms}
    docs = {d['key']: d for v in list(ex.values()) + list(pend.values()) for d in v}

    def check(where, atoms):
        unknown = [a for a in atoms if a not in known]
        if unknown:
            raise SystemExit(f'{where}: unknown grammar atoms {unknown}')
        if len(set(atoms)) != len(atoms):
            raise SystemExit(f'{where}: an atom is named twice')

    for key in set(FOCUS) | set(ITEM_TARGETS) | set(CONTEXT):
        if key not in docs:
            raise SystemExit(f'targets for unknown exercise {key}')
    both = (set(FOCUS) | set(ITEM_TARGETS)) & set(CONTEXT)
    if both:
        raise SystemExit(f'an exercise is both practice and context: {sorted(both)}')

    for d in docs.values():
        d.pop('targets', None)
    for key, atoms in FOCUS.items():
        check(key, atoms)
        docs[key]['targets'] = [{'atom': a, 'role': 'focus'} for a in atoms]
    for key, atoms in CONTEXT.items():
        check(key, atoms)
        docs[key]['targets'] = [{'atom': a, 'role': 'context'} for a in atoms]
    for key, by_sentence in ITEM_TARGETS.items():
        doc = docs[key]
        if doc['template'] == 'sort_into_buckets':
            if set(by_sentence) != {i['id'] for i in doc['content']['items']}:
                raise SystemExit(f'{key}: item targets must name every item')
            for iid, atoms in by_sentence.items():
                check(f'{key} {iid}', atoms)
            doc['targets'] = [{'atom': a, 'role': 'focus', 'item': iid}
                              for iid, atoms in by_sentence.items() for a in atoms]
            continue
        if doc['template'] != 'word_bank_gap_fill':
            raise SystemExit(f'{key}: item targets need word_bank_gap_fill or sort_into_buckets, '
                             f'not {doc["template"]}')
        sentences = {s['id']: s for s in doc['content']['sentences']}
        if set(by_sentence) != set(sentences):
            raise SystemExit(f'{key}: gap targets must name every sentence {sorted(sentences)}')
        targets = []
        for sid, atoms in by_sentence.items():
            check(f'{key} {sid}', atoms)
            # The item key is the gap as the kernel spells it: `<sentence id>#<token index>`.
            for gap_index in sentences[sid]['gaps']:
                targets += [{'atom': a, 'role': 'focus', 'item': f'{sid}#{gap_index}'} for a in atoms]
        doc['targets'] = targets


def patch_word_targets(ex, pend):
    docs = {d['key']: d for v in list(ex.values()) + list(pend.values()) for d in v}
    for d in docs.values():
        d.pop('wordTargets', None)
    for key, by_sentence in WORD_TARGETS.items():
        if key not in docs or docs[key]['template'] != 'word_bank_gap_fill':
            raise SystemExit(f'word targets need a word_bank_gap_fill exercise, not {key}')
        sentences = {s['id']: s for s in docs[key]['content']['sentences']}
        docs[key]['wordTargets'] = [{'word': word, 'role': 'focus', 'item': f'{sid}#{gap_index}'}
                                    for sid, word in by_sentence.items() for gap_index in sentences[sid]['gaps']]


def patch_speech_tasks(ex, pend):
    docs = {d['key']: d for v in list(ex.values()) + list(pend.values()) for d in v}
    for d in docs.values():
        d.pop('speechTasks', None)
    for key, rows in SPEECH_TASKS.items():
        if key not in docs:
            raise SystemExit(f'speech tasks for unknown exercise {key}')
        docs[key]['speechTasks'] = speech_tasks(docs[key], rows)
    check_speech_coverage(docs.values(), NO_SPEECH_TASK)


def merged(n, base, own):
    """Leksjon 2 and 3 are written here and in their own files: the two halves name different keys."""
    out = {part: dict(rows) for part, rows in base.items()}
    for part, rows in own.items():
        twice = set(out.get(part, {})) & set(rows)
        if twice:
            raise SystemExit(f'leksjon {n}: {part} {sorted(twice)} is written twice')
        out.setdefault(part, {}).update(rows)
    return out


if __name__ == '__main__':
    for n in sorted({2, 3, *UNIT_FILES}):
        sync_lessons(n)
    units = {2: unit2(), 3: unit3()}
    for n, m in UNIT_FILES.items():
        units[n] = merged(n, units.get(n, {}), m.unit())
    build(units,
          patches=[patch_unit1, patch_authoring, patch_targets, patch_word_targets, patch_speech_tasks])
    (DATA / 'grammar-atoms.json').write_text(json.dumps(grammar_atoms(), ensure_ascii=False, indent=2) + '\n')
