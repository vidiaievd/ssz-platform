"""Leksjon 2 of «Norsk på jobb — IT» — Første uker på jobb: what plan 102 added to it.

The word lists and the exercises of the text sub-lessons are in `unit2()` of norsk_it_units.py, as
is the unit's own topic (perfektum and preteritum). This file holds the rest:

    vocab_tail()   the unit's expressions and two particle verbs, appended to the word lists (an
                   item's id is its place in the list, so nothing is ever put in front)
    advice()       `it-2c-raad`, the unit's speech function: describe a problem, ask for advice
    2b             Grammatikk B1 — time: hadde gjort, er kommet, Dette var bra!, på to dager
    2c             Ord og verb — u- and the particle verbs of the unit's texts
    2r             the repetition of leksjon 1 and the essay, which belong to no single rule
"""
from norsk_it_author import errors, gap, match, mc, other, speak, verb, write


def vocab_tail():
    return {
        '2A': [
            verb('sette opp', 'настроить, подготовить к работе', 'setter opp', 'satte opp', 'satt opp'),
            other('bli kjent med', 'познакомиться с, освоиться в'),
            other('komme i gang', 'начать, войти в работу'),
            other('ta en prat', 'поговорить, обсудить'),
        ],
        '2B': [
            other('har du noen tips?', 'что посоветуешь?'),
            other('etter hvert', 'со временем'),
        ],
        '2C': [
            verb('si ifra', 'сказать вовремя, предупредить', 'sier ifra', 'sa ifra', 'sagt ifra'),
            other('be om hjelp', 'попросить о помощи'),
            other('jeg får det ikke til', 'у меня не получается'),
            other('problemet er at …', 'проблема в том, что …'),
            other('har du prøvd å …?', 'ты пробовал(а) …?'),
        ],
        '2D': [
            other('jeg anbefaler deg å …', 'советую тебе …'),
        ],
    }


def spans():
    """Expressions highlighted in the reader: sub-lesson → [(phrase as the text has it, when it is used)]."""
    return {
        '2A': [
            ('en prat', 'Å ta en prat — поговорить о деле коротко и без формальностей: «Kan vi ta en prat?».'),
            ('kommer i gang med', 'Начать и втянуться в работу: å komme i gang med + дело.'),
            ('bli kjent med', 'О людях и о вещах: познакомиться с командой, освоиться в коде. Предлог всегда med.'),
        ],
        '2B': [
            ('Har dere noen tips', 'Попросить совета легко, без формальностей. Уточнить: «… noen tips til + что».'),
            ('etter hvert', 'Со временем, не сразу. В начале предложения глагол стоит сразу после: «Etter hvert lærte jeg …».'),
        ],
        '2C': [
            ('be om hjelp', 'Попросить о помощи: å be om + то, что нужно. Не «å be hjelp».'),
            ('Jeg får det ikke til', 'Сказать, что не получается, хотя вы пробовали. Прошедшее: «Jeg fikk det ikke til».'),
            ('Problemet er at', 'Назвать, в чём именно трудность. После at — целое предложение.'),
            ('Har du prøvd å', 'Предложить решение вопросом, не приказывая. После å — инфинитив.'),
        ],
        '2D': [
            ('Problemet er at', 'Тот же оборот в разговоре с руководителем: сначала трудность, потом просьба о совете.'),
            ('Jeg anbefaler deg å', 'Дать совет: anbefale + кому + å + инфинитив.'),
        ],
    }


def expressions():
    """`it-2d-uttrykk`: the unit's expressions as answers. Placed in 2D by unit2()."""
    return match('it-2d-uttrykk', 'Что вы скажете? Соедините вопрос или ситуацию с подходящей фразой.', [
        ('Du klarer ikke oppgaven alene og trenger en kollega.', 'Jeg får det ikke til. Kan du hjelpe meg?', '«Å få til noe» = å klare det.'),
        ('Kollegaen spør: «Hvorfor får du ikke hentet dataene?»', 'Problemet er at jeg ikke har tilgang til databasen.', '«Problemet er at» + en hel setning.'),
        ('En kollega står fast. Du vil foreslå en løsning.', 'Har du prøvd å starte programmet på nytt?', '«Har du prøvd å …?» — et forslag i form av et spørsmål.'),
        ('Du skal på din første fjelltur og vil ha råd.', 'Har du noen tips til hva jeg bør ta med?', '«Noen tips til …» — et uformelt spørsmål om råd.'),
        ('En nyansatt spør: «Hva bør jeg gjøre først?»', 'Jeg anbefaler deg å bli kjent med teamet.', '«Anbefale noen å gjøre noe» — et råd.'),
        ('Kollegaen spør: «Er møtene fortsatt vanskelige å følge?»', 'Nei, etter hvert har det blitt mye lettere.', '«Etter hvert» = litt etter litt, over tid.'),
        ('Du vil snakke litt med lederen, uten et formelt møte.', 'Kan vi ta en prat etter lunsj?', '«Å ta en prat» — kort og uformelt.'),
    ], variant='pairs')


def advice():
    """`it-2c-raad`: be stuck, say what is wrong, ask for advice — and give it. Placed in 2C by unit2()."""
    return speak(
        'it-2c-raad', 'dialogue', 'Jeg står fast — be om råd',
        'Вы застряли с задачей: объясните коллеге, в чём проблема, и попросите совета. Используйте минимум две фразы: «Jeg får det ikke til», '
        '«Problemet er at …», «Har du noen tips?». В последней реплике совет даёте вы.',
        'Du står fast med en oppgave. Forklar problemet for Ingrid og be om råd. Til slutt er det du som gir råd.', [
            {'label': 'Problemet', 'situation': 'Du har jobbet i to timer med en test som feiler. Du går bort til Ingrid.',
             'partner': 'Hei! Går det bra med testen?', 'seconds': (6, 40, 15),
             'note': 'Modell: «Nei, jeg får det ikke til. Problemet er at testen feiler hver gang, og jeg har ikke kommet videre på to timer.» '
                     'Lytt etter: «jeg får det ikke til» eller «problemet er at» + hel setning; «på to timer» sammen med «ikke».',
             'model': 'Nei, jeg får det ikke til. Problemet er at testen feiler hver gang, og jeg har ikke kommet videre på to timer.'},
            {'label': 'Hva du har prøvd', 'situation': 'Ingrid vil vite hva du har gjort.',
             'partner': 'Hva har du prøvd så langt?', 'seconds': (8, 40, 15),
             'note': 'Modell: «Jeg har startet maskinen på nytt, og jeg har lest dokumentasjonen. I går satte jeg også opp databasen på nytt, men det hjalp ikke.» '
                     'Lytt etter: perfektum om det som er gjort så langt; preteritum hvis tidspunktet nevnes (i går).',
             'model': 'Jeg har startet maskinen på nytt, og jeg har lest dokumentasjonen. I går satte jeg også opp databasen på nytt, men det hjalp ikke.'},
            {'label': 'Be om råd', 'situation': 'Ingrid har dårlig tid. Be om et råd, eller avtal å snakke sammen senere.',
             'partner': 'Oi, jeg har et møte om fem minutter. Hva trenger du?', 'seconds': (5, 30, 10),
             'note': 'Modell: «Har du noen tips til hva jeg kan prøve nå? Eller kan vi ta en prat etter møtet?» '
                     'Lytt etter: et tydelig spørsmål om råd («har du noen tips», «kan vi ta en prat», «kunne du …»).',
             'model': 'Har du noen tips til hva jeg kan prøve nå? Eller kan vi ta en prat etter møtet?'},
            {'label': 'Gi råd', 'situation': 'Neste uke står en nyansatt fast og spør deg.',
             'partner': 'Jeg kommer ikke inn på GitHub. Hva skal jeg gjøre?', 'seconds': (6, 40, 15),
             'note': 'Modell: «Har du prøvd å logge ut og inn igjen? Hvis det ikke hjelper, anbefaler jeg deg å ta kontakt med Silje.» '
                     'Lytt etter: «har du prøvd å» eller «jeg anbefaler deg å» + infinitiv.',
             'model': 'Har du prøvd å logge ut og inn igjen? Hvis det ikke hjelper, anbefaler jeg deg å ta kontakt med Silje.'},
        ], [(('content', 'Innhold', 'Forklarer problemet, sier hva som er prøvd, ber om råd og gir et råd.',
              ['Svarer ikke på replikkene.', 'Sier at noe er galt, men ikke hva; ber ikke om råd.',
               'Forklarer problemet og ber om råd, men ett av svarene mangler innhold.',
               'Konkret problem, hva som er prøvd, et tydelig spørsmål om råd og et nyttig råd til den nye.']), 2),
            (('lang', 'Språk', 'Faste uttrykk for å be om og gi råd; perfektum om det som er prøvd.',
              ['Feilene gjør svarene vanskelige å forstå.', 'Ingen av de faste uttrykkene; gjennomgående feil i verbtid.',
               'Ett fast uttrykk brukt riktig; enkelte feil i verbtid eller ordstilling.',
               'To eller flere faste uttrykk og riktig perfektum; få andre feil.']), 2),
            ('pron', 1), ('flow', 1)], 11)


def grammar():
    time = [
        mc('it-g2b-mc', 'Hva skjedde først, og hvor lenge?', 'Выберите единственно верный вариант: что случилось раньше, как долго, как быстро.',
           'Velg det som er riktig i setningen.', [
               ('Noe skjedde før noe annet', 'Da Taras kom til kantina, ___ de andre allerede spist.', ['hadde', 'har', 'var'], 0,
                'De spiste før Taras kom, og alt er i fortida: hadde + partisipp.',
                {1: '«Da Taras kom» er fortid. Det som skjedde enda tidligere, får «hadde».', 2: '«Å spise» er ikke bevegelse eller endring, så «var» går ikke.'}),
               ('Leddsetning først', '___ de hadde spist, gikk de en tur.', ['Etter at', 'Før at', 'Etter å'], 0,
                'Turen kom etterpå: etter at + setning.', {1: 'Etter «før» kommer aldri «at».', 2: '«Etter å» har ikke subjekt: etter å ha spist.'}),
               ('Bevegelse', 'Den nye skjermen din ___.', ['er kommet', 'er kom', 'er kommer'], 0,
                '«Å komme» er bevegelse: er kommet eller har kommet.', {1: 'Etter «er» står partisippet: kommet.'}),
               ('Ikke bevegelse', 'Taras ___ med to oppgaver så langt.', ['har jobbet', 'er jobbet', 'har jobbe'], 0,
                '«Å jobbe» er ikke bevegelse eller endring: bare «har».'),
               ('Taras smaker på suppen', '«Mm, dette ___ godt!»', ['smakte', 'har smakt', 'smake'], 0,
                'En reaksjon akkurat nå står ofte i preteritum: Dette smakte godt!'),
               ('Med «ikke»', 'Jeg har ikke snakket med Erik ___ to uker.', ['på', 'i', 'for'], 0,
                'Så lenge har det ikke skjedd: på to uker.', {1: '«I to uker» svarer på hvor lenge noe varte. Med «ikke» heter det «på».', 2: '«For» trenger «siden»: for to uker siden.'}),
               ('Hvor fort?', 'Ingrid fant feilen ___ fem minutter.', ['på', 'i', 'for'], 0,
                'Så fort ble det ferdig: på fem minutter.', {1: '«I fem minutter» er hvor lenge noe varer.', 2: '«For» trenger «siden»: for fem minutter siden.'}),
               ('Hvor lenge?', 'I går satt Taras i møter ___ fire timer.', ['i', 'på', 'om'], 0,
                'Så lenge varte det: i fire timer.', {1: '«På» brukes med «ikke» eller når noe blir ferdig.', 2: '«Om fire timer» er i framtida.'}),
           ], kind='grammar'),
        gap('it-g2b-gap', 'Впишите одно слово. Банка слов нет, подсказка — под предложением.', [
            ('Taras var sliten på mandag. Han [hadde] jobbet hele helgen.', 'Он работал ещё до понедельника → hadde + причастие.',
             'Først jobbet han, så var han sliten: hadde jobbet.', [], 'å ha'),
            ('Da møtet var slutt, hadde kunden allerede [gått].', 'После hadde нужна форма причастия.', 'å gå — gikk — har/er gått.', [], 'å gå'),
            ('Etter [at] de hadde satt opp databasen, virket alt.', '«После того как»: какое слово стоит между etter и предложением?',
             'etter at + setning.', [], '«после того как», второе слово'),
            ('[Før] han begynte hos Nordly Tech, hadde Taras jobbet hjemmefra i to år.', '«Прежде чем»: одно слово, без at.', 'før + setning, uten «at».', [],
             'прежде чем'),
            ('Pakken fra kunden er [kommet].', 'После er — форма причастия.', 'er kommet = har kommet.', [], 'å komme'),
            ('Taras ser kontoret for første gang og sier: «Så fint det [var] her!»', 'Реакция на впечатление: здесь нужен preteritum.',
             'En reaksjon akkurat nå: Så fint det var her!', [], 'å være, preteritum'),
            ('Mohammed har ikke vært i Egypt [på] tre år.', 'С ikke: какой предлог перед сроком?', 'Med «ikke»: på tre år.', [], 'три года не был'),
            ('De skrev hele rapporten [på] en time.', 'Как быстро? Какой предлог?', 'Hvor fort? På en time.', [], 'за час'),
            ('Mohammed flyttet til Norge [for] fem år siden.', '«Пять лет назад»: слово в паре с siden.', 'for … siden = tidspunkt i fortida.', [], 'пять лет назад'),
            ('Vi møtes igjen [om] seks uker.', '«Через шесть недель»: будущее.', 'om + tid = i framtida.', [], 'через шесть недель'),
        ], free=True, title='Tid: ett lite ord', hint='Hva skjedde først? Hvor lenge? Hvor fort?'),
        errors('it-g2b-err', 'В каждом предложении одна ошибка: форма глагола, før или предлог времени. Найдите и исправьте её.',
               'Раньше другого события в прошлом — hadde; «не … уже столько времени» и «за сколько» — på; после før нет at.',
               'Tid — finn feilen.', [
                   ('Da Silje kom, har møtet allerede startet.', 'Da Silje kom, hadde møtet allerede startet.',
                    '«Da Silje kom» er fortid; det som skjedde enda tidligere, får «hadde».',
                    ['Da Silje kom, var møtet allerede startet.']),
                   ('Etter at Taras har spist lunsj, gikk han tilbake til plassen sin.', 'Etter at Taras hadde spist lunsj, gikk han tilbake til plassen sin.',
                    '«Gikk» er fortid; lunsjen var før det: hadde spist.',
                    ['Etter at Taras spiste lunsj, gikk han tilbake til plassen sin.']),
                   ('Før at han flyttet til Norge, bodde Mohammed i Egypt.', 'Før han flyttet til Norge, bodde Mohammed i Egypt.',
                    'Etter «før» kommer aldri «at».'),
                   ('Jeg er lært mye de første ukene.', 'Jeg har lært mye de første ukene.',
                    '«Å lære» er ikke bevegelse eller endring: bare «har».', ['Jeg lærte mye de første ukene.']),
                   ('Jeg har ikke sett Ingrid i tre dager.', 'Jeg har ikke sett Ingrid på tre dager.',
                    'Med «ikke» heter det «på»: på tre dager.'),
                   ('Mohammed ble ferdig med alle testene for en time.', 'Mohammed ble ferdig med alle testene på en time.',
                    'Hvor fort? På en time. (For en time siden = tidspunktet.)',
                    ['Mohammed ble ferdig med alle testene for en time siden.', 'Mohammed ble ferdig med alle testene etter en time.',
                     'Mohammed ble ferdig med alle testene i løpet av en time.', 'Mohammed ble ferdig med alle testene innen en time.']),
               ]),
    ]
    words = [
        gap('it-g2c-u', 'Впишите слово с противоположным смыслом: приставка u- и нужная форма. Исходное слово — в подсказке.', [
            ('Tonen i møtet var vennlig og [uformell].', 'Ед. число, tonen → без окончания.', 'en uformell tone.', [], 'formell'),
            ('Lunsjen var et [uformelt] møte uten plan.', 'Средний род: et … møte.', 'et uformelt møte: -t i intetkjønn.', [], 'formell'),
            ('Det er en [uskreven] regel at alle spiser sammen.', 'Ед. число: en … regel.', 'en uskreven regel (også: uskrevet).', ['uskrevet'], 'skreven'),
            ('Silje liker ikke [unødvendige] møter.', 'Мн. число: … møter.', 'unødvendige møter: -e i flertall.', [], 'nødvendig'),
            ('Taras var [usikker] på ordet, så han spurte Ingrid.', 'Ед. число, о Тарасе.', 'å være usikker på noe.', [], 'sikker'),
            ('Ingrid og Mohammed er [uenige] om planen.', 'Мн. число: их двое.', 'De er uenige: -e i flertall.', [], 'enig'),
            ('Vi hadde en liten [uenighet] om fristen.', 'Нужно существительное.', 'en enighet — en uenighet.', [], 'enighet'),
            ('Det er [uvanlig] at noen bruker dress her.', 'Det er … at: прилагательные на -ig не получают -t.', 'Det er uvanlig: ingen -t etter -ig.', [], 'vanlig'),
        ], free=True, title='u- betyr «ikke»', hint='u + ord, skrevet sammen. Bøyningen er den samme som før.'),
        match('it-g2c-verbs', 'Соедините глагол с его значением.', [
            ('å sette opp', 'å gjøre noe klart til bruk', 'De setter opp utviklingsmiljøet.'),
            ('å si ifra', 'å fortelle om noe i tide', 'Si ifra hvis du blir forsinket.'),
            ('å stå fast', 'å ikke komme videre', 'Taras sto fast med en test.'),
            ('å finne ut', 'å få vite noe ved å undersøke', 'Taras noterer det han finner ut.'),
            ('å ta på seg', 'å si ja til en oppgave', 'Han tar gradvis på seg egne oppgaver.'),
            ('å slappe av', 'å hvile og ikke være stresset', 'I lunsjen kan man slappe av.'),
        ], variant='pairs'),
        gap('it-g2c-verbgap', 'Вставьте глагол из банка. Маленькое слово после него уже стоит в предложении.', [
            ('Ingrid hjelper Taras med å [sette] opp databasen.', 'Нужен глагол «… opp» — настроить.'),
            ('Du må [si] ifra hvis du ikke rekker fristen.', 'Нужен глагол «… ifra» — предупредить.'),
            ('Når jeg [står] fast, spør jeg buddyen min.', 'Нужен глагол «… fast» — застрять.'),
            ('Vi må [finne] ut hvorfor siden er så treg.', 'Нужен глагол «… ut» — выяснить.'),
            ('Taras vil gjerne [ta] på seg flere oppgaver.', 'Нужен глагол «… på seg» — взять на себя.'),
            ('I lunsjen kan alle [slappe] av og snakke om helgen.', 'Нужен глагол «… av» — отдохнуть.'),
            ('Silje [leste] gjennom notatene før møtet.', 'Глагол из урока 1: «… gjennom» — прочитать целиком.'),
        ], distractors=['gir', 'vente'], title='Verb med opp, ut, av, fast og ifra'),
    ]
    closing = [
        mc('it-g2-rep', 'Repetisjon — leksjon 1', 'Повторение грамматики урока 1: вежливые конструкции, å и at. Выберите единственно верную форму.',
           'Velg formen som er riktig i setningen.', [
               ('Taras spør buddyen sin', 'Jeg lurte på ___ du kunne vise meg kodebasen.', ['om', 'at', 'hvis'], 0,
                '«Jeg lurte på om …» — ja/nei-spørsmål i leddsetning.'),
               ('Høflig forespørsel', 'Kunne du ___ meg hvor jeg begynner?', ['vise', 'å vise', 'viser'], 0,
                'Etter modalverb kommer infinitiv uten «å».'),
               ('Ordstilling etter «om»', 'Jeg lurte på om han ___ fått tilgang.', ['ikke hadde', 'hadde ikke', 'ikke hadde å'], 0,
                'I leddsetning står «ikke» foran verbet.'),
               ('Et forsiktig ønske', 'Jeg håpet ___ en gjennomgang av Azure-oppsettet.', ['på', 'for', 'til'], 0,
                'Det heter «å håpe på noe».'),
               ('Etter en preposisjon', 'Taras er ikke vant ___ på tur i regn.', ['til å gå', 'å gå', 'til gå'], 0,
                'vant til + å + infinitiv.', {1: 'Det mangler en preposisjon: vant til.', 2: 'Det mangler «å» foran infinitiven.'}),
               ('Etter et spørreord', 'Jeg vet ikke hvor ___ når noe er galt.', ['jeg skal begynne', 'å begynne', 'skal jeg begynne'], 0,
                'Spørreord + subjekt + skal.', {1: '«Hvor å» finnes ikke på norsk.', 2: 'Leddsetning: subjektet står foran verbet.'}),
               ('En takk', 'Takk ___ du hjalp meg med testen.', ['for at', 'for å', 'at'], 0,
                'En annen person (du) → for at + setning.', {1: 'Etter «for å» kan det ikke stå et subjekt (du).', 2: 'Det heter «takk for».'}),
           ], kind='grammar'),
        write('it-g2-essay', 'essay', 'Эссе по теме урока (120–180 слов): ваши первые недели на новом месте, одна трудность и рабочая культура.',
              'Skriv en kort tekst (120–180 ord) i tre avsnitt.',
              'Tenk på en gang du var ny et sted — i en jobb, på et kurs eller i Norge. Fortell om ett konkret problem du hadde, og hvordan du fikk hjelp. Hva har du lært siden da? Sammenlign kulturen der med den du kjenner fra hjemlandet ditt. Bruk minst seks ord eller uttrykk fra leksjonen (for eksempel nyansatt, tilgang, gradvis, stå fast, be om hjelp, komme i gang, begrunnelse, tillit) og både perfektum og preteritum. Bind teksten sammen med minst to bindeord, for eksempel etter hvert, derfor, i tillegg eller samtidig.',
              [('Ett konkret problem: hva skjedde, og hvem hjalp deg?', ['da jeg', 'første dag', 'første dagen', 'første uka', 'en gang', 'hjelp', 'sto fast']),
               ('Hva du har lært siden da', ['har lært', 'har blitt', 'har fått', 'siden da', 'så langt']),
               ('Sammenligning med hjemlandet ditt', ['i hjemlandet', 'hos oss', 'annerledes', 'mens']),
               ('Et råd til en som er ny', ['anbefaler', 'råd', 'bør', 'tips'])],
              ['Da jeg var ny …', 'Problemet var at …', 'Etter at jeg hadde …', 'Siden da har jeg …', 'Etter hvert …', 'I hjemlandet mitt …, mens i Norge …', 'Jeg anbefaler deg å …'],
              [('Oppgaveløsning', 'Alle fire punktene, med et konkret problem og en sammenligning.', 2, 'points',
                ['Svarer ikke på oppgaven.', 'Ett–to punkter, uten en konkret episode.', 'Tre punkter, eller fire uten sammenligning.',
                 'Alle fire punktene, konkret og med sammenligning.']),
               ('Struktur og sammenheng', 'Tre avsnitt (episode, utvikling, sammenligning og råd) og minst to bindeord som etter hvert, derfor, i tillegg, samtidig.', 1, 'paragraphs',
                ['Ingen avsnitt; setningene henger ikke sammen.', 'Ett–to avsnitt; bare «og», «men», «så» mellom setningene.',
                 'Tre avsnitt og ett slikt bindeord, riktig brukt.', 'Tre tydelige avsnitt og minst to slike bindeord, med riktig ordstilling etter dem.']),
               ('Språklig korrekthet', 'Preteritum i episoden, «hadde» om det som skjedde før, perfektum om det du har lært; rettskriving og ordstilling.', 1, 'language',
                ['Mange feil; verbtidene kan ikke skilles.', 'Bare én verbtid, eller gjennomgående feil i partisipp.',
                 'Perfektum og preteritum er med, med enkelte feil som ikke hindrer forståelsen.',
                 'Perfektum og preteritum riktig valgt og bøyd, gjerne også «hadde» + partisipp; få andre feil.']),
               ('Ordforråd og rettskriving', 'Minst seks ord eller uttrykk fra leksjonen brukt riktig.', 1, 'lexis',
                ['Under tre ord fra leksjonen; mange skrivefeil.', 'Tre–fire ord fra leksjonen; flere skrivefeil.',
                 'Fem–seks ord fra leksjonen; enkelte skrivefeil.',
                 'Seks eller flere ord fra leksjonen, presist brukt; nesten ingen skrivefeil.'])],
              (120, 180), 10,
              'Da jeg begynte i min første jobb i Norge, var jeg nyansatt og ganske nervøs. Den første uka sto jeg fast med en oppgave i to dager. Problemet var at jeg ikke hadde fått tilgang til alle systemene, og jeg sa ikke ifra. Etter at jeg hadde bedt om hjelp, løste en kollega problemet på ti minutter.\n\nSiden da har jeg lært mye. Jeg har gradvis tatt på meg egne oppgaver, og etter hvert har det blitt lettere å stille spørsmål. I tillegg har jeg blitt godt kjent med teamet.\n\nI hjemlandet mitt er det mer hierarki, og man spør sjelden sjefen direkte. I Norge handler mye om tillit, og derfor forventer lederen at de ansatte sier ifra tidlig. Det var uvant i starten, men jeg liker det. Er du ny et sted, anbefaler jeg deg å ta en prat med en kollega før du har brukt en hel dag alene.'),
    ]
    return {'2b': time, '2c': words, '2r': closing}


def unit():
    return {'vocab_tail': vocab_tail(), 'exercises': grammar(), 'spans': spans()}


# ─── What only the author and the reviewer read ──────────────────────────────
AUTHORING = {
    'it-2c-raad': {'words': ['jeg får det ikke til', 'problemet er at …', 'har du noen tips?', 'har du prøvd å …?', 'jeg anbefaler deg å …', 'ta en prat'],
                   'grammar': 'G2 — perfektum о том, что уже сделано; G17 — «på to timer» с ikke'},
    'it-g2-rep': {'repeat': 'грамматика leksjon 1 (G1 — вежливые конструкции, G16 — å и at)'},
    'it-g2-essay': {'words': ['≥ 6 из: nyansatt', 'tilgang', 'gradvis', 'stå fast', 'be om hjelp', 'komme i gang', 'si ifra', 'begrunnelse', 'tillit'],
                    'grammar': 'G2 — preteritum в эпизоде и perfektum в итоге; G17 — «etter at … hadde»; минимум две связки (etter hvert, derfor …)'},
}

# ─── Speech tasks (see SPEECH_TASKS in norsk_it_units.py) ────────────────────
SPEECH_TASKS = {
    'it-2b-speak': [
        ('kontakt.samtale', 'p1',
         'Svarer og legger til noe kollegaen kan spørre videre om, eller svarer og spør tilbake.',
         'Svarer på spørsmålet, men så kort at praten stopper.'),
        ('kontakt.samtale', 'p2',
         'Sier hva som er annerledes, med minst ett konkret eksempel, eller svarer og spør kollegaen tilbake.',
         'Sier bare at det er bra, vanskelig eller annerledes, uten å si hvordan.'),
        ('kontakt.samtale', 'p3',
         'Forteller om minst to ting fra helgen eller om én ting med en detalj, eller svarer og spør kollegaen tilbake.',
         'Gir bare én kort opplysning, så kollegaen må dra praten videre alene.'),
        ('kontakt.samtale', 'p4',
         'Svarer og legger til noe mer: når det var, hvordan det var, eller om det frister å prøve. Et spørsmål tilbake teller '
         'også.',
         'Svarer bare ja eller nei.'),
    ],
    'it-2c-raad': [
        ('be.raad', 'p1',
         'Sier at det ikke går, og forklarer problemet så konkret at Ingrid forstår hva som skjer.',
         'Sier at det ikke går bra, men ikke hva problemet er.'),
        ('be.raad', 'p2',
         'Forteller om minst to ting som er prøvd, eller om én ting og hvordan det gikk.',
         'Sier at noe er prøvd, men ikke hva, eller nevner én ting uten å si hvordan det gikk.'),
        ('be.raad', 'p3',
         'Ber tydelig om det som trengs: et råd om hva som kan prøves nå, eller en prat på et annet tidspunkt.',
         'Gjentar problemet eller ber om hjelp helt generelt, uten å si hva Ingrid kan gjøre.'),
        ('be.raad', 'p4',
         'Gir minst ett råd som er så konkret at den nyansatte vet hva neste steg er.',
         'Vil hjelpe, men rådet er for generelt til å følge.'),
    ],
    'it-2d-talk': [
        ('fortelle.erfaringer', 'p1',
         'Gir et bilde av de første ukene: hva som er lært eller gjort, én konkret hendelse og hvordan det har vært.',
         'Nevner hva som er lært eller gjort, men uten en konkret hendelse, eller uten å si hvordan det har vært.'),
    ],
    'it-2d-write': [
        ('be.raad', None,
         'Beskriver ett konkret problem og ber Silje om råd eller en prat om det.',
         'Problemet er med, men Silje blir ikke bedt om noe, eller hun blir bedt om hjelp uten å få vite hva problemet er.'),
    ],
    'it-g2-essay': [
        ('fortelle.erfaringer', None,
         'Forteller om én konkret episode slik at leseren forstår hva som skjedde, og sier hva den førte til, eller hva som er '
         'lært siden.',
         'Episoden er bare antydet, eller teksten sier ikke hva erfaringen førte til.'),
    ],
}
NO_SPEECH_TASK = {}

# ─── Atoms (see GRAMMAR_ATOMS, CATALOG, FOCUS, … in norsk_it_units.py) ───────
GRAMMAR_ATOMS = {
    '2b': [
        ('pluperfect', 'hadde + partisipp: det som skjedde før', 'GRAMMAR',
         'Noe skjedde før noe annet i fortida: Da han kom, hadde møtet startet — ikke «har møtet startet».'),
        ('etter-at-for', 'etter at og før', 'GRAMMAR',
         'Etter at de hadde gjort det, fant de feilen. Før de fant feilen, … — aldri «før at».'),
        ('perfect-er', 'er kommet = har kommet', 'GRAMMAR',
         'Ved bevegelse og endring er både har og er riktig: PC-en er / har kommet. Andre verb har bare har: har jobbet.'),
        ('preterite-reaction', 'Dette var bra! — reaksjon nå', 'GRAMMAR',
         'En reaksjon akkurat nå står ofte i preteritum: Dette smakte godt! Så enkelt det var!'),
        ('time-pa', 'på to dager: med «ikke», eller hvor fort', 'GRAMMAR',
         'Jeg har ikke sett ham på to år. De fant feilen på ti minutter.'),
        ('time-i-siden-om', 'i, for … siden, om', 'GRAMMAR',
         'Hvor lenge: i to timer. Fortid: for tre uker siden. Framtid: om seks uker.'),
    ],
    '2c': [
        ('prefix-u', 'u- betyr «ikke»: uformell, uskreven, uenighet', 'LEXIS',
         'u- + adjektiv, partisipp eller substantiv, skrevet sammen; ordet bøyes som før: et uformelt møte.'),
        ('particle-verbs-opp-ut-av', 'Verb med opp, ut, av, fast og ifra', 'LEXIS',
         'sette opp, si ifra, stå fast, finne ut, ta på seg, slappe av: det lille ordet er en del av verbet.'),
    ],
}
CATALOG = {
    '2b:pluperfect': 'nb:tense.pluperfect',
    '2b:etter-at-for': 'nb:conjunction.etter-at',
    '2b:perfect-er': 'nb:tense.perfect-er',
    '2b:preterite-reaction': 'nb:tense.preterite-reaction',
    '2b:time-pa': 'nb:preposition.time-pa',
    '2b:time-i-siden-om': 'nb:preposition.time',
}
FOCUS = {
    'it-g2b-mc': ['2b:pluperfect', '2b:etter-at-for', '2b:perfect-er', '2b:preterite-reaction', '2b:time-pa', '2b:time-i-siden-om'],
    'it-g2b-err': ['2b:pluperfect', '2b:etter-at-for', '2b:perfect-er', '2b:time-pa'],
    'it-g2c-verbs': ['2c:particle-verbs-opp-ut-av'],
    'it-g2-rep': ['1:lurte-pa-om', '1:modal-infinitive', '1:subordinate-adverb', '1:softening-phrases',
                  '1b:preposition-infinitive', '1b:question-word-clause', '1b:preposition-at'],
    'it-g2-essay': ['2:perfect-vs-preterite'],
}
ITEM_TARGETS = {
    'it-g2b-gap': {
        's1': ['2b:pluperfect'],
        's2': ['2b:pluperfect'],
        's3': ['2b:etter-at-for'],
        's4': ['2b:etter-at-for'],
        's5': ['2b:perfect-er'],
        's6': ['2b:preterite-reaction'],
        's7': ['2b:time-pa'],
        's8': ['2b:time-pa'],
        's9': ['2b:time-i-siden-om'],
        's10': ['2b:time-i-siden-om'],
    },
    'it-g2c-u': {f's{n}': ['2c:prefix-u'] for n in range(1, 9)},
    'it-g2c-verbgap': {**{f's{n}': ['2c:particle-verbs-opp-ut-av'] for n in range(1, 7)}, 's7': ['1c:particle-verbs-opp-ned']},
}
CONTEXT = {
    'it-2c-raad': ['2:perfect-vs-preterite'],
}
WORD_TARGETS = {
    'it-2d-recall': {
        's5': '2C:jeg får det ikke til',
        's6': '2C:har du prøvd å …?',
        's7': '2C:be om hjelp',
        's8': '2D:jeg anbefaler deg å …',
        's9': '2B:etter hvert',
        's10': '2A:komme i gang',
    },
}
