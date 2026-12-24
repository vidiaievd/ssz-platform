"""Leksjon 3 of «Norsk på jobb — IT» — Prosjektledelse og metodikk: what plan 102 added to it.

The word lists and the exercises of the text sub-lessons are in `unit3()` of norsk_it_units.py, as
is the unit's own topic (the passive), which is grammar of B1 already: this leksjon has no `3b`, its
two missing atoms (s-or-bli, state-vaere) joined the rule `3`. This file holds the rest:

    vocab_tail()   the unit's expressions and one particle verb, appended to the word lists (an
                   item's id is its place in the list, so nothing is ever put in front)
    reasons()      `it-3d-hvorfor`, the unit's speech function: explain and justify what you do
    choice()       `it-g3-sort`, planlegges / ble planlagt / er planlagt by the situation
    3c             Ord og verb — nouns in -ing and the particle verbs of the unit's texts
    3r             the repetition of leksjon 1 and 2 and the essay, which belong to no single rule
"""
from norsk_it_author import W_LEXIS, W_STRUCT, gap, match, mc, other, sort, speak, verb, write


def vocab_tail():
    return {
        '3A': [
            other('grunnen til at …, er at …', 'причина того, что …, в том, что …'),
            other('det kommer an på …', 'это зависит от …'),
            other('dermed', 'тем самым, таким образом', 'ADVERB'),
        ],
        '3B': [
            other('det er derfor …', 'именно поэтому …'),
            other('ta en beslutning', 'принять решение'),
        ],
        '3C': [
            verb('sette seg inn i', 'разобраться, вникнуть (в тему)', 'setter seg inn i', 'satte seg inn i', 'satt seg inn i'),
            other('poenget er at …', 'суть в том, что …'),
            other('ha oversikt over', 'иметь полную картину, быть в курсе'),
        ],
        '3D': [
            other('vi valgte å … fordi …', 'мы решили …, потому что …'),
            other('bli enige om', 'договориться о'),
            other('så snart', 'как только'),
        ],
    }


def spans():
    """Expressions highlighted in the reader: sub-lesson → [(phrase as the text has it, when it is used)]."""
    return {
        '3A': [
            ('Grunnen til at', 'Назвать причину: Grunnen til at + что происходит, + er at + почему. Перед er — запятая.'),
            ('det kommer an på', 'Ответить «зависит от …»: после på — существительное или вопрос: «… på hva kunden vil».'),
            ('Dermed', 'Показать следствие. В начале предложения глагол стоит сразу после: «Dermed oppdages feil …».'),
        ],
        '3B': [
            ('Det er derfor', 'Связать причину с решением: «именно поэтому». Дальше обычный порядок слов: «… derfor vi har …».'),
            ('tar beslutningene', 'Å ta en beslutning — принять решение. Глагол ta, не gjøre.'),
        ],
        '3C': [
            ('Poenget er at', 'Объяснить, зачем это нужно, — самое главное. После at — целое предложение.'),
            ('ha oversikt over', 'Видеть картину целиком: å ha (god) oversikt over + что.'),
            ('Det er derfor', 'Тот же оборот: сначала смысл (poenget), потом что из него следует.'),
        ],
        '3D': [
            ('blir enige om', 'Договориться: å bli enige om + что именно. О двух и более людях, поэтому enige.'),
            ('Grunnen til at', 'Та же схема в рассказе о плане: Grunnen til at …, er at …'),
            ('så snart', '«Как только»: så snart + предложение. О будущем — в настоящем времени.'),
            ('Vi valgte å', 'Объяснить уже принятое решение: Vi valgte å + инфинитив + fordi + причина.'),
        ],
    }


def expressions():
    """`it-3d-uttrykk`: the unit's expressions as answers. Placed in 3D by unit3()."""
    return match('it-3d-uttrykk', 'Что вы скажете? Соедините вопрос или ситуацию с подходящей фразой.', [
        ('Kunden spør: «Hvorfor er dere forsinket?»', 'Grunnen til at vi er forsinket, er at vi fant en alvorlig feil.',
         '«Grunnen til at …, er at …» — årsaken.'),
        ('Kunden spør: «Hvor lang tid tar det å lage en ny side?»', 'Det kommer an på hvor komplisert siden skal være.',
         '«Det kommer an på …» — svaret er ikke likt hver gang.'),
        ('En nyansatt spør: «Hvorfor er standupen så kort?»', 'Poenget er at alle skal ha oversikt, ikke at vi skal løse alt.',
         '«Poenget er at …» — det viktigste med noe.'),
        ('En kollega spør: «Hvorfor bruker ikke support-teamet Scrum?»', 'De valgte å bruke Kanban fordi forespørslene er uforutsigbare.',
         '«Valgte å … fordi …» — en beslutning og grunnen til den.'),
        ('En kollega sier: «Kravene endrer seg jo hele tiden!»', 'Ja, og det er derfor vi har korte sprinter.',
         '«Det er derfor …» — det som ble sagt, er grunnen.'),
        ('Teamet har diskutert to løsninger lenge, og møtet er snart slutt.', 'Nå må vi ta en beslutning: den første eller den andre?',
         '«Å ta en beslutning» = å bestemme seg.'),
        ('Kunden spør: «Når får vi den nye versjonen?»', 'Dere får den så snart testene er ferdige.',
         '«Så snart» = med en gang noe har skjedd.'),
    ], variant='pairs')


def reasons():
    """`it-3d-hvorfor`: explain how the team works and why. Placed in 3D by unit3()."""
    return speak(
        'it-3d-hvorfor', 'dialogue', 'Forklar hvorfor dere jobber slik',
        'Вы — Taras, а новая сотрудница Amina спрашивает, почему команда работает именно так. Объясните причины. Используйте минимум три фразы: '
        '«Grunnen til at …, er at …», «Vi valgte å … fordi …», «Det er derfor …», «Poenget er at …», «Det kommer an på …».',
        'Du er Taras. Amina er ny i teamet og lurer på hvorfor dere jobber som dere gjør. Svar henne og begrunn.', [
            {'label': 'Hvorfor sprinter?', 'situation': 'Amina kommer fra et firma som brukte fossefallsmetoden.',
             'partner': 'Hvorfor jobber dere i sprinter og ikke etter én lang plan?', 'seconds': (8, 40, 15),
             'note': 'Modell: «Grunnen til at vi jobber i sprinter, er at kundens behov ofte endrer seg. Kunden ser resultatet etter hver sprint, og dermed oppdager vi feil tidlig.» '
                     'Lytt etter: en tydelig grunn (grunnen til at … er at, fordi, det er derfor); riktig ordstilling etter «dermed» og «derfor».',
             'model': 'Grunnen til at vi jobber i sprinter, er at kundens behov ofte endrer seg. Kunden ser resultatet etter hver sprint, og dermed oppdager vi feil tidlig.'},
            {'label': 'Hva med support?', 'situation': 'Amina har sett tavla til support-teamet.',
             'partner': 'Men support-teamet har ingen sprinter. Hvorfor ikke?', 'seconds': (6, 40, 15),
             'note': 'Modell: «De valgte å bruke Kanban fordi forespørslene kommer inn hele tiden. Arbeidet kan ikke planlegges to uker fram i tid.» '
                     'Lytt etter: «valgte å» + infinitiv, «fordi» + grunn; gjerne passiv om rutinen (kan ikke planlegges).',
             'model': 'De valgte å bruke Kanban fordi forespørslene kommer inn hele tiden. Arbeidet kan ikke planlegges to uker fram i tid.'},
            {'label': 'Hvorfor standup?', 'situation': 'Amina er ikke vant til møter hver dag.',
             'partner': 'Tar det ikke mye tid å ha et møte hver eneste dag?', 'seconds': (8, 40, 15),
             'note': 'Modell: «Nei, det tar bare et kvarter. Poenget er at alle skal ha oversikt over hva de andre gjør. Det er derfor vi tar detaljene etterpå.» '
                     'Lytt etter: «poenget er at» + hel setning; «det er derfor vi tar», ikke «det er derfor tar vi».',
             'model': 'Nei, det tar bare et kvarter. Poenget er at alle skal ha oversikt over hva de andre gjør. Det er derfor vi tar detaljene etterpå.'},
            {'label': 'Og du selv?', 'situation': 'Svar for deg selv, ut fra jobben eller studiene dine.',
             'partner': 'Hva med deg? Planlegger du alt på forhånd når du skal gjøre noe stort?', 'seconds': (8, 40, 15),
             'note': 'Modell: «Det kommer an på oppgaven. Hvis den er stor, deler jeg den opp i små steg. Grunnen er at jeg lett mister oversikten.» '
                     'Lytt etter: et eget svar med en grunn; gjerne «det kommer an på» + substantiv eller hv-setning.',
             'model': 'Det kommer an på oppgaven. Hvis den er stor, deler jeg den opp i små steg. Grunnen er at jeg lett mister oversikten.'},
        ], [(('content', 'Innhold', 'Forklarer hvordan det gjøres, og begrunner det i hvert svar.',
              ['Svarer ikke på spørsmålene.', 'Sier hva teamet gjør, men gir ingen grunn.',
               'Gir en grunn i to–tre av svarene.', 'Gir en tydelig grunn i alle svarene, også i svaret om seg selv.']), 2),
            (('lang', 'Språk', 'Faste uttrykk for å begrunne; ordstilling etter «derfor» og «at».',
              ['Feilene gjør svarene vanskelige å forstå.', 'Bare «fordi»; gjennomgående feil i ordstilling.',
               'Ett–to faste uttrykk brukt riktig; enkelte feil i ordstilling.',
               'Tre eller flere faste uttrykk med riktig ordstilling; få andre feil.']), 2),
            ('pron', 1), ('flow', 1)], 11)


def note():
    """`it-3d-write`: the genre the learner has just read (Silje's note), about the next sprint."""
    return write(
        'it-3d-write', 'free', 'Напишите заметку с ретроспективы следующего спринта (60–90 слов): как у Silje в тексте 3D, но о новых событиях. Минимум две пассивные конструкции и одна причина.',
        'Skriv et kort retrospektiv-notat (60–90 ord).',
        'Sprint 15 er over, og denne gangen er det du som skriver notatet i teamets wiki. Finn på innholdet selv, men følg oppsettet i notatet til Silje: hva som gikk bra, hva som kunne vært gjort bedre, og hvilken ene endring dere ble enige om. Forklar hvorfor dere valgte den. Bruk minst to passivformer (for eksempel «ble levert», «er rettet», «bør testes»).',
        [('Hva som gikk bra', ['gikk bra', 'fungerte', 'samarbeidet']),
         ('Hva som kunne vært gjort bedre', ['kunne vært', 'for sent', 'bedre', 'uklare']),
         ('Én konkret endring til neste sprint', ['endring', 'neste sprint', 'enige om', 'så snart']),
         ('Hvorfor dere valgte den', ['fordi', 'grunnen', 'derfor', 'poenget'])],
        ['Dette gikk bra: …', 'Dette kunne vært gjort bedre: …', '… ble oppdaget …', 'Til neste sprint: …', 'Vi valgte å … fordi …', 'Grunnen er at …'],
        [('Oppgaveløsning', 'Bra, bedre, én endring og grunnen til den.', 2, 'points',
          ['Ikke et retrospektiv-notat.', 'Ett–to punkter er med.', 'Tre punkter er med, eller grunnen mangler.', 'Alle fire punktene, konkret og kort.']),
         ('Struktur og sammenheng', 'Tydelige deler, i fast rekkefølge.', 1, 'paragraphs', W_STRUCT),
         ('Språklig korrekthet', 'Minst to passivformer: ble + partisipp, er + partisipp eller s-passiv, riktig dannet.', 1, 'language',
          ['Ingen passiv; mange feil.', 'Én passivform, eller passiv med feil form.', 'To passivformer, enkelte feil.',
           'To eller flere passivformer, riktig dannet og riktig valgt.']),
         ('Ordforråd og rettskriving', 'Ord og uttrykk fra leksjonen (sprint, estimere, ferdigstille, følge opp, blokkering, bli enige om), riktig stavet.', 1, 'lexis', W_LEXIS)],
        (60, 90), 9,
        'Retrospektiv — sprint 15\n\nDette gikk bra: Testingen startet tidlig, og bare én feil ble oppdaget sent. Den er rettet. Alle oppgavene ble ferdigstilt før fristen.\n\nDette kunne vært gjort bedre: To av kravene var uklare, og derfor ble oppgavene estimert feil.\n\nTil neste sprint: Uklare krav skal diskuteres med Kristian før vi estimerer. Vi valgte å begynne med dette fordi det tar lite tid og hjelper hele teamet.')


def choice():
    """`it-g3-sort`: the meaning first — routine, event or result. Placed first in `3` by unit3()."""
    return sort(
        'it-g3-sort', 'planlegges, ble planlagt eller er planlagt?',
        'Команда говорит о спринте. Какая форма подходит к каждой карточке: рутина, событие или готовый результат?',
        'Teamet snakker om sprinten. Hvilken form passer til kortet?', [
            ('rutine', 'Sprinten planlegges …', 'Slik gjøres det vanligvis: s-passiv.'),
            ('hendelse', 'Sprinten ble planlagt …', 'Det skjedde på et bestemt tidspunkt: ble + partisipp.'),
            ('resultat', 'Sprinten er planlagt.', 'Det er ferdig nå: er + partisipp.'),
        ], [
            ('på møtet i går', 'hendelse', 'En hendelse i fortida: ble planlagt på møtet i går.'),
            ('annenhver mandag, som vanlig', 'rutine', 'Fast rutine: planlegges annenhver mandag.'),
            ('Kan vi begynne nå? — Ja!', 'resultat', 'Planen er klar: er planlagt.'),
            ('alltid av hele teamet sammen', 'rutine', '«Alltid» → rutine: planlegges av hele teamet.'),
            ('Mangler det noe? — Nei.', 'resultat', 'Handlingen er ferdig: er planlagt.'),
            ('forrige uke, da Silje var syk', 'hendelse', 'Bestemt tidspunkt i fortida: ble planlagt.'),
            ('vanligvis på to timer', 'rutine', '«Vanligvis» → rutine: planlegges.'),
            ('Når skjedde det? — På fredag.', 'hendelse', 'Noe som skjedde på fredag: ble planlagt.'),
            ('Nå er det bare å starte.', 'resultat', 'Resultatet nå: er planlagt.'),
        ])


def grammar():
    words = [
        gap('it-g3c-ing', 'Образуйте от глагола в подсказке существительное на -ing и поставьте его в нужную форму.', [
            ('[Planleggingen] av neste sprint starter på mandag.', 'Определённая форма: начало предложения, речь о конкретном планировании.',
             'å planlegge → planlegging → planleggingen.', ['planlegging'], 'å planlegge'),
            ('Dagens største [blokkering] er at testserveren er nede.', 'Ед. число; после «dagens» — неопределённая форма.',
             'å blokkere → en blokkering. Etter genitiv (dagens) står ubestemt form.', [], 'å blokkere'),
            ('Kunden vil ha tre små [endringer] i designet.', 'Мн. число: tre …', 'en endring — endringer.', [], 'å endre'),
            ('[Testingen] av betalingsmodulen tok tre dager.', 'Определённая форма: тестирование этого модуля.', 'å teste → testing → testingen.',
             ['testing'], 'å teste'),
            ('Den nye [innloggingen] er mye enklere enn den gamle.', 'Den nye … → определённая форма. Частица inn — впереди.',
             'å logge inn → en innlogging → den nye innloggingen.', [], 'å logge inn'),
            ('Butikken fikk førti [bestillinger] i går.', 'Мн. число: førti …', 'en bestilling — bestillinger.', [], 'å bestille'),
            ('Ingrid ga meg en god [forklaring] på feilen.', 'Ед. число: en god …', 'å forklare → en forklaring.', [], 'å forklare'),
            ('Scrum og Kanban er to ulike [tilnærminger].', 'Мн. число: to ulike …', 'en tilnærming — tilnærminger.', [], 'en tilnærming'),
        ], free=True, title='Substantiv på -ing', hint='en endring — endringen — endringer — endringene'),
        match('it-g3c-verbs', 'Соедините глагол с его значением.', [
            ('å sette av tid', 'å reservere tid til noe', 'Ingrid setter av tid til Taras.'),
            ('å sette seg inn i noe', 'å lære seg noe grundig', 'Taras setter seg inn i databasestrukturen.'),
            ('å dukke opp', 'å komme uventet', 'Nye feil kan dukke opp når som helst.'),
            ('å følge opp', 'å passe på at noe blir gjort', 'Silje følger opp endringen.'),
            ('å se tilbake på', 'å tenke på det som har vært', 'I retrospektivet ser teamet tilbake på sprinten.'),
            ('å kjøre på', 'å sette i gang', '«Skal vi kjøre på?» — muntlig.'),
        ], variant='pairs'),
        gap('it-g3c-verbgap', 'Вставьте глагол из банка. Маленькое слово после него уже стоит в предложении.', [
            ('Silje [setter] av en time til hver nyansatt.', 'Нужен глагол «… av» — выделить время.'),
            ('Taras må [sette] seg inn i et nytt system.', 'Нужен глагол «… seg inn i» — вникнуть.'),
            ('Det [dukker] stadig opp nye spørsmål fra kunden.', 'Нужен глагол «… opp» — возникать.'),
            ('Hvem [følger] opp saken med kunden?', 'Нужен глагол «… opp» — довести до конца.'),
            ('I dag [ser] teamet tilbake på de siste to ukene.', 'Нужен глагол «… tilbake på» — оглянуться.'),
            ('Er alle klare? Da kan vi [kjøre] på!', 'Нужен глагол «… på» — приступать.'),
            ('Når noen [står] fast, hjelper vi hverandre.', 'Глагол из урока 2: «… fast» — застрять.'),
        ], distractors=['koster', 'love'], title='Verb med av, opp, inn, tilbake og på'),
    ]
    closing = [
        mc('it-g3-rep', 'Repetisjon — leksjon 1 og 2', 'Повторение: грамматика уроков 1–2 и формы, которые легко забыть. Выберите единственно верную форму.',
           'Velg formen som er riktig i setningen.', [
               ('«I 2022» — bestemt tidspunkt', 'Jeg ___ med fossefallsmetoden i mitt forrige firma i 2022.', ['jobbet', 'har jobbet', 'har jobbe'], 0,
                'Et årstall er et bestemt tidspunkt → preteritum.', {1: 'Perfektum kan ikke stå sammen med «i 2022».'}),
               ('«Så langt» først i setningen', 'Så langt ___ to sprinter.', ['har vi fullført', 'vi har fullført', 'fullførte vi har'], 0,
                '«Så langt» → perfektum, og verbet står på plass nummer to: Så langt har vi …'),
               ('Forsiktig forespørsel', 'Jeg lurte på ___ vi kunne gå gjennom kravene.', ['om', 'at', 'hvis'], 0,
                '«Jeg lurte på om …» — ja/nei-spørsmål i leddsetning.'),
               ('Høflig forespørsel', 'Kunne du ___ av tid til meg etter standupen?', ['sette', 'å sette', 'setter'], 0,
                'Etter modalverb kommer infinitiv uten «å».'),
               ('Først det ene, så det andre', 'Feilen ble oppdaget etter at vi ___ levert modulen.', ['hadde', 'har', 'var'], 0,
                'Vi leverte først; så ble feilen oppdaget: hadde levert.',
                {1: 'Historien er i fortida (ble oppdaget): hadde, ikke har.', 2: '«Å levere» er ikke bevegelse eller endring: hadde levert.'}),
               ('Etter en preposisjon', 'Vi kan ikke starte sprinten uten ___ med Kristian.', ['å snakke', 'snakke', 'at snakke'], 0,
                'uten + å + infinitiv.'),
               ('Bestemt form med adjektiv', 'I dag tester Mohammed ___.', ['den nye versjonen', 'den ny versjonen', 'en nye versjonen'], 0,
                'Bestemt form to ganger: den + nye + versjonen.', {1: 'Adjektivet får -e i bestemt form: nye.', 2: '«En» er ubestemt: en ny versjon.'}),
               ('Endring, ikke tilstand', 'Taras begynner å ___ kjent med Scrum.', ['bli', 'være', 'blir'], 0,
                'Noe endrer seg: å bli kjent med.', {1: '«Å være» er en tilstand, men her begynner noe nytt.', 2: 'Etter «å» står infinitiv: å bli.'}),
           ], kind='grammar'),
        write('it-g3-essay', 'essay', 'Эссе по теме урока (120–180 слов): как организована работа в вашей команде, почему именно так и что вы изменили бы.',
              'Skriv en kort tekst (120–180 ord) i tre avsnitt.',
              'Hvordan organiseres arbeidet der du jobber, har jobbet eller studerer, og hvorfor gjøres det slik? Beskriv prosessen, sammenlign den med Scrum hos Nordly Tech, og skriv hva som fungerer bra og hva som kunne vært gjort bedre. Begrunn forslaget ditt. Bruk minst seks ord eller uttrykk fra leksjonen (for eksempel sprint, backlog, estimere, tilnærming, blokkering, status, følge opp, ta en beslutning, ha oversikt over) og minst tre passivformer. Bind teksten sammen med minst to bindeord, for eksempel dermed, derfor, så snart eller i tillegg.',
              [('Hvordan arbeidet organiseres hos deg', ['planlegges', 'fordeles', 'organiseres', 'hos oss']),
               ('Sammenligning med Scrum hos Nordly Tech', ['Scrum', 'sprint', 'sammenlignet', 'mens']),
               ('Hva som fungerer bra', ['fungerer', 'fungerte', 'bra', 'godt']),
               ('Et forslag til noe som kunne vært gjort bedre, med en grunn', ['kunne vært', 'bør', 'forslag', 'grunnen', 'fordi', 'derfor'])],
              ['Hos oss planlegges arbeidet …', 'Grunnen til at …, er at …', 'Sammenlignet med Scrum …', 'Det som fungerer bra, er …', '… kunne vært gjort bedre.', 'Mitt forslag er at … bør …', 'Poenget er at …'],
              [('Oppgaveløsning', 'Alle fire punktene, med sammenligning og ett begrunnet forslag.', 2, 'points',
                ['Svarer ikke på oppgaven.', 'Ett–to punkter.', 'Tre punkter, eller fire uten sammenligning eller begrunnelse.',
                 'Alle fire punktene, konkret, med sammenligning og begrunnelse.']),
               ('Struktur og sammenheng', 'Tre avsnitt (prosess, sammenligning, vurdering) og minst to bindeord som dermed, derfor, så snart, i tillegg.', 1, 'paragraphs',
                ['Ingen avsnitt; setningene henger ikke sammen.', 'Ett–to avsnitt; bare «og», «men», «så» mellom setningene.',
                 'Tre avsnitt og ett slikt bindeord, riktig brukt.', 'Tre tydelige avsnitt og minst to slike bindeord, med riktig ordstilling etter dem.']),
               ('Språklig korrekthet', 'Passiv i prosessbeskrivelsen: s-passiv om rutiner, bli-passiv om hendelser, er + partisipp om resultatet.', 1, 'language',
                ['Ingen passiv; mange feil.', 'Én passivform, eller passiv med gjennomgående feil.',
                 'To passivformer riktig dannet; enkelte andre feil.',
                 'Tre eller flere passivformer, riktig dannet og riktig valgt; få andre feil.']),
               ('Ordforråd og rettskriving', 'Minst seks ord eller uttrykk fra leksjonen brukt riktig.', 1, 'lexis',
                ['Under tre ord fra leksjonen; mange skrivefeil.', 'Tre–fire ord fra leksjonen; flere skrivefeil.',
                 'Fem–seks ord fra leksjonen; enkelte skrivefeil.',
                 'Seks eller flere ord fra leksjonen, presist brukt; nesten ingen skrivefeil.'])],
              (120, 180), 10,
              'I mitt forrige firma ble alt planlagt i begynnelsen av prosjektet. Først ble det skrevet en lang kravspesifikasjon, og så ble oppgavene fordelt av sjefen. Grunnen til at vi jobbet slik, var at kunden ville ha en fast pris.\n\nSammenlignet med Scrum hos Nordly Tech er det en helt annen tilnærming. Der planlegges arbeidet sprint for sprint, og oppgavene estimeres av teamet selv. Blokkeringer tas opp hver morgen i standupen, mens hos oss ble problemer ofte oppdaget sent.\n\nDet som fungerte bra, var at kravene sjelden var uklare. Men vi viste ikke resultatet til kunden før alt var ferdig, og dermed ble endringer dyre. Mitt forslag er at arbeidet bør deles opp i korte perioder. Poenget er at kunden skal se resultatet tidlig. I tillegg bør hver endring følges opp i et kort møte, for da har alle oversikt over hva som er gjort.'),
    ]
    return {'3c': words, '3r': closing}


def unit():
    return {'vocab_tail': vocab_tail(), 'exercises': grammar(), 'spans': spans()}


# ─── What only the author and the reviewer read ──────────────────────────────
AUTHORING = {
    'it-3d-hvorfor': {'words': ['grunnen til at …, er at …', 'vi valgte å … fordi …', 'det er derfor …', 'poenget er at …', 'det kommer an på …',
                                'dermed', 'ha oversikt over'],
                      'grammar': 'порядок слов: «det er derfor vi …», но «derfor / dermed … vi»; G3 — пассив о рутине'},
    'it-3d-write': {'words': ['sprint', 'estimere', 'ferdigstille', 'følge opp', 'blokkering', 'uklar', 'bli enige om', 'vi valgte å … fordi …'],
                    'grammar': 'G3 — минимум две пассивные формы (ble levert, er rettet, bør testes)'},
    'it-g3-rep': {'repeat': 'грамматика leksjon 1–2 (G1 — вежливые конструкции, G2 — perfektum/preteritum, G16 — uten å, G17 — hadde + причастие) и A2: den nye versjonen, bli'},
    'it-g3-essay': {'words': ['≥ 6 из: sprint', 'backlog', 'estimere', 'tilnærming', 'ferdigstille', 'blokkering',
                              'status', 'følge opp', 'funksjonalitet', 'uklar', 'ta en beslutning', 'ha oversikt over'],
                    'grammar': 'G3 — минимум три пассивные формы (s-пассив о рутине, bli-пассив о событии, er + причастие о результате); минимум две связки (dermed, derfor, så snart …)'},
}

# ─── Speech tasks (see SPEECH_TASKS in norsk_it_units.py) ────────────────────
SPEECH_TASKS = {
    'it-3c-standup': [
        ('fortelle.hendelse', 'p1',
         'Forteller hva som ble gjort i går, så konkret at teamet vet hvilken oppgave det gjelder, og hva som skal gjøres i dag.',
         'Forteller bare om én av dagene, eller sier at arbeidet går bra, uten å si hva det gjelder.'),
        ('be.raad', 'p2',
         'Sier hva som blokkerer arbeidet, og ber en bestemt person eller teamet om hjelp.',
         'Sier hva som blokkerer, men ber ikke om hjelp, eller ber om hjelp uten å si hva problemet er.'),
    ],
    'it-3d-hvorfor': [
        ('begrunne.handling', 'p1',
         'Gir minst én forståelig grunn til at teamet jobber i sprinter.',
         'Forteller hvordan teamet jobber, men ikke hvorfor.'),
        ('begrunne.handling', 'p2',
         'Gir en forståelig grunn til at support ikke har sprinter, for eksempel at arbeidet ikke kan planlegges på forhånd.',
         'Sier bare at support jobber på en annen måte, uten å forklare hvorfor.'),
        ('begrunne.handling', 'p3',
         'Sier hva teamet får igjen for å møtes hver dag, slik at Amina forstår hvorfor møtet er verdt tiden.',
         'Sier bare at møtet er kort eller viktig, uten å forklare hva det er godt for.'),
        ('begrunne.handling', 'p4',
         'Sier hvordan egne store oppgaver planlegges, eller at de ikke planlegges, og begrunner det.',
         'Sier bare ja, nei eller at det varierer, eller forteller hva som gjøres, uten å begrunne det.'),
    ],
    'it-3d-write': [
        ('fortelle.hendelse', None,
         'Leseren får vite hva som skjedde i sprinten: minst én konkret ting som gikk bra, og én som kunne vært bedre.',
         'Bare den ene siden er med, eller hendelsene er så generelle at de kunne gjelde hvilken som helst sprint.'),
        ('begrunne.handling', None,
         'Sier hvilken endring teamet valgte, og hvorfor det ble nettopp den.',
         'Endringen er med, men uten grunn, eller grunnen passer ikke til endringen.'),
    ],
    'it-g3-essay': [
        ('begrunne.handling', None,
         'Forklarer hvorfor arbeidet er organisert slik, eller hvorfor forslaget bør gjennomføres, med minst én grunn som henger '
         'sammen med det som er beskrevet.',
         'Beskriver arbeidet eller forslaget, men grunnen mangler eller henger ikke sammen med resten.'),
    ],
}
NO_SPEECH_TASK = {}

# ─── Atoms (see GRAMMAR_ATOMS, CATALOG, FOCUS, … in norsk_it_units.py) ───────
GRAMMAR_ATOMS = {
    '3c': [
        ('nouns-ing', 'Verb + -ing = et substantiv: en endring', 'LEXIS',
         'å endre → en endring, endringen, endringer, endringene. Aldri verbform: «Jeg er testing» finnes ikke.'),
        ('particle-verbs-av-opp-inn', 'Verb med av, opp, inn, tilbake og på', 'LEXIS',
         'sette av, sette seg inn i, dukke opp, følge opp, se tilbake på, kjøre på: det lille ordet er en del av verbet.'),
    ],
}
CATALOG = {}
FOCUS = {
    'it-g3c-verbs': ['3c:particle-verbs-av-opp-inn'],
    'it-g3-rep': ['2:perfect-vs-preterite', '2:inversion', '1:lurte-pa-om', '1:modal-infinitive',
                  '2b:pluperfect', '1b:preposition-infinitive'],
    'it-g3-essay': ['3:s-passive', '3:bli-passive'],
}
ITEM_TARGETS = {
    'it-g3-sort': {f'i{n}': [atom, '3:s-or-bli'] if atom != '3:state-vaere' else [atom] for n, atom in enumerate([
        '3:bli-passive', '3:s-passive', '3:state-vaere', '3:s-passive', '3:state-vaere',
        '3:bli-passive', '3:s-passive', '3:bli-passive', '3:state-vaere'], 1)},
    'it-g3c-ing': {f's{n}': ['3c:nouns-ing'] for n in range(1, 9)},
    'it-g3c-verbgap': {**{f's{n}': ['3c:particle-verbs-av-opp-inn'] for n in range(1, 7)}, 's7': ['2c:particle-verbs-opp-ut-av']},
}
CONTEXT = {}
WORD_TARGETS = {
    'it-3d-recall': {
        's7': '3A:grunnen til at …, er at …',
        's8': '3A:det kommer an på …',
        's9': '3B:ta en beslutning',
        's10': '3D:bli enige om',
    },
}
