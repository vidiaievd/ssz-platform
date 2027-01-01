"""Leksjon 4 of «Norsk på jobb — IT» — Prosjektets stadier.

The first unit written against the platform's grammar catalogue (plan 101; the course's map is
docs/courses/norsk_it/grammatikk_atomer.md). Its closing module holds three rules instead of one:

    4   Ordbygning            the unit's own topic
    4b  Grammatikk B1         the B1 atoms the map gives this unit
    4c  Ord og verb           one word family and the particle verbs of the unit's texts

and `4r`, the exercises that belong to no single rule: the mixed repetition and the essay.
"""
from norsk_it_author import (ANSWER_IS_WELL_SAID, W_LEXIS, W_STRUCT, adj, dictation, errors, gap, listen, match, mc, noun,
                             other, rg, sa, schema, sort, speak, verb, write)

RU_SA = 'Ответьте на вопросы по тексту {} своими словами.'
RU_MC = 'Выберите значение слова из текста {}.'
RU_GAP = 'Вставьте подходящее слово из банка.'
RU_RECALL = 'Впишите слово сами — банка слов нет. Подсказка — перевод под предложением.'
NB_MC = 'Velg riktig betydning.'


def vocab():
    return {
        '4A': ('4A — Idé og behovsanalyse', [
            noun('henvendelse', 'm', 'обращение, запрос', 'henvendelsen', 'henvendelser', 'henvendelsene'),
            noun('kjede', 'm', 'сеть (магазинов)', 'kjeden', 'kjeder', 'kjedene'),
            noun('handlekurv', 'm', 'корзина покупок', 'handlekurven', 'handlekurver', 'handlekurvene'),
            noun('behovsanalyse', 'm', 'анализ потребностей', 'behovsanalysen', 'behovsanalyser', 'behovsanalysene'),
            verb('kartlegge', 'картировать, изучить структуру (проблемы)', 'kartlegger', 'kartla', 'kartlagt'),
            noun('brukerintervju', 'n', 'интервью с пользователем', 'brukerintervjuet', 'brukerintervjuer', 'brukerintervjuene'),
            other('avtale et møte', 'назначить встречу, договориться о встрече'),
            other('hvis jeg har forstått … riktig', 'если я правильно понял(а) …'),
        ]),
        '4B': ('4B — Kravspesifikasjonen', [
            adj('håndterbar', 'выполнимый, посильный', 'håndterbart', 'håndterbare'),
            noun('brukerreise', 'm', 'путь пользователя (user journey)', 'brukerreisen', 'brukerreiser', 'brukerreisene'),
            noun('brukerhistorie', 'm', 'пользовательская история (user story)', 'brukerhistorien', 'brukerhistorier', 'brukerhistoriene'),
            noun('akseptansekriterium', 'n', 'критерий приёмки', 'akseptansekriteriet', 'akseptansekriterier', 'akseptansekriteriene'),
            noun('visning', 'm', 'отображение, представление', 'visningen', 'visninger', 'visningene'),
            noun('leveringsadresse', 'm', 'адрес доставки', 'leveringsadressen', 'leveringsadresser', 'leveringsadressene'),
            noun('endepunkt', 'n', 'эндпоинт (API)', 'endepunktet', 'endepunkter', 'endepunktene'),
            other('ifølge', 'по словам, согласно', 'PREPOSITION'),
            other('mener du at …?', 'ты имеешь в виду, что …?'),
            other('da er vi enige om at …', 'значит, мы договорились, что …'),
        ]),
        '4C': ('4C — Utvikling og testing', [
            verb('koble (til)', 'подключить (к чему-то)', 'kobler', 'koblet', 'koblet'),
            noun('totalsum', 'm', 'итоговая сумма', 'totalsummen', 'totalsummer', 'totalsummene'),
            noun('automatisk test', 'm', 'автоматический тест', 'den automatiske testen', 'automatiske tester', 'de automatiske testene'),
            adj('systematisk', 'систематический', 'systematisk', 'systematiske'),
            noun('unntak', 'n', 'исключение', 'unntaket', 'unntak', 'unntakene'),
            noun('feilmelding', 'm', 'сообщение об ошибке', 'feilmeldingen', 'feilmeldinger', 'feilmeldingene'),
            noun('standardpris', 'm', 'стандартная цена', 'standardprisen', 'standardpriser', 'standardprisene'),
            noun('utrulling', 'm', 'развёртывание, раскатка (релиза)', 'utrullingen', 'utrullinger', 'utrullingene'),
            other('få ansvar for', 'получить ответственность за, взять на себя (участок работы)'),
            other('som forventet', 'как ожидалось, как и должно быть'),
            other('så du mener at …?', 'то есть ты хочешь сказать, что …?'),
        ]),
        '4D': ('4D — Lansering, drift og videreutvikling', [
            noun('sjekkliste', 'm', 'чек-лист', 'sjekklisten', 'sjekklister', 'sjekklistene'),
            verb('rulle ut', 'выкатить (релиз), развернуть', 'ruller ut', 'rullet ut', 'rullet ut'),
            noun('overvåkning', 'm', 'мониторинг', 'overvåkningen'),
            verb('varsle', 'оповещать, уведомлять', 'varsler', 'varslet', 'varslet'),
            noun('andel', 'm', 'доля', 'andelen', 'andeler', 'andelene'),
            verb('utvide', 'расширять', 'utvider', 'utvidet', 'utvidet'),
            noun('nedgang', 'm', 'снижение', 'nedgangen', 'nedganger', 'nedgangene'),
            verb('følge med (på)', 'следить (за), отслеживать', 'følger med', 'fulgte med', 'fulgt med'),
            verb('konkludere', 'делать вывод', 'konkluderer', 'konkluderte', 'konkludert'),
            adj('estimert', 'оценочный, предполагаемый', 'estimert', 'estimerte'),
            noun('prosjektløp', 'n', 'ход проекта, жизненный цикл проекта', 'prosjektløpet', 'prosjektløp', 'prosjektløpene'),
            noun('drift', 'm', 'эксплуатация, сопровождение системы', 'driften'),
            other('ha … på plass', 'чтобы … было готово, настроено (на месте)'),
            other('likevel', 'всё же, тем не менее', 'ADVERB'),
            other('bare for å være sikker', 'просто чтобы убедиться, на всякий случай'),
        ]),
    }


def texts():
    a = [
        listen('it-4a-listen', '4A', 'Lytt — idé og behovsanalyse', [
            ('', 'Hva slags firma er Fjordhandel?', ['En kjede med nettbutikker for interiør', 'Et firma som lager betalingsløsninger', 'Et transportfirma'], 0,
             '«… Fjordhandel AS, en kjede med nettbutikker for interiør.»'),
            ('', 'Hva vil Silje gjøre før teamet foreslår en løsning?', ['Forstå problemet skikkelig', 'Lage en enkel testversjon', 'Avtale en pris med kunden'], 0,
             '«Før vi foreslår en løsning, bør vi forstå problemet skikkelig.»'),
            ('', 'Hvem skal se på analysedataene?', ['Taras og Ingrid', 'Silje og Kristian', 'Bare Kristian'], 0,
             '«Taras og Ingrid setter av tid til å se på analysedataene når de kommer.»'),
        ]),
        sa('it-4a-sa', '4A', 'Husker du teksten? — 4A', RU_SA.format('4A'), [
            ('Hva slags problem har Fjordhandel?', [['avbryter', 'avbryte', 'avbrutt', 'fullfører ikke', 'betaler ikke', 'uten å betale', 'før de betaler']],
             'Mange kunder legger varer i handlekurven, men avbryter kjøpet før de betaler.',
             '«… mange kunder legger varer i handlekurven, men avbryter kjøpet før de betaler.»', 'avbryter kjøpet før de betaler'),
            ('Hva vil Silje be kunden om?', [['analysedataene', 'analysedata', 'dataene', 'data', 'tilgang']],
             'Hun vil be om tilgang til analysedataene.',
             '«Kunne vi be om tilgang til analysedataene deres …?»', 'be om tilgang til analysedataene'),
            ('Hvor lang er analysefasen?', [['to uker', '2 uker']], 'Den er på to uker.',
             '«… først en kort analysefase på to uker.»', 'analysefase på to uker'),
            ('Hvorfor skriver Kristian en e-post til teamet?', [['forstå', 'forstår', 'forståelse']],
             'For at alle skal forstå problemet på samme måte.',
             '«… for at alle skal forstå problemet på samme måte.»', 'for at alle skal forstå'),
            ('Hva finner Kristian ut etter en uke?', [['fraktkostnaden', 'fraktkostnadene', 'fraktprisen', 'frakten', 'frakt'], ['sent', 'overrasket', 'overraskelse', 'til slutt', 'slutten']],
             'At fraktkostnaden vises så sent at mange kunder blir overrasket.',
             '«Fraktkostnaden vises så sent i prosessen at mange kunder blir overrasket …»', 'vises så sent i prosessen'),
        ]),
        rg('it-4a-rg', '4A', 'Idé og behovsanalyse', [
            ('Fjordhandel vet allerede hvor i prosessen kundene forsvinner.', False, 'Det må teamet finne ut i behovsanalysen.', 'det er nettopp det vi må finne ut i behovsanalysen'),
            ('Silje vil forstå problemet før teamet foreslår en løsning.', True, 'Det sier hun selv.', 'bør vi forstå problemet skikkelig'),
            ('Teamet begynner å bygge en løsning med en gang.', False, 'Først kommer analysefasen; den handler ikke om å bygge noe.', 'Målet med denne fasen er ikke å bygge noe ennå'),
            ('Kristian vil vite hvem som bruker nettbutikken.', True, 'Unge, eldre, mobil eller PC.', 'for å forstå hvem som faktisk bruker nettbutikken'),
            ('En misforståelse i starten er lett og billig å rette senere.', False, 'Den blir dyr senere.', 'En misforståelse i starten blir dyr senere'),
            ('Kundene blir overrasket over fraktkostnaden.', True, 'Den vises for sent.', 'mange kunder blir overrasket'),
        ]),
        mc('it-4a-mc', 'Hva betyr ordet? — 4A', RU_MC.format('4A'), NB_MC, [
            ('en henvendelse fra en ny kunde', 'en henvendelse', ['en melding fra noen som vil ha hjelp', 'en faktura som sendes til kunden', 'en klage på en kollega i teamet'], 0,
             'En henvendelse = noen tar kontakt og spør om noe.'),
            ('de kartlegger problemet sammen med kunden', 'å kartlegge', ['å undersøke og få oversikt', 'å løse noe så raskt som mulig', 'å skjule noe for andre'], 0,
             'Å kartlegge = å undersøke grundig og få oversikt.'),
            ('nettopp det vi må finne ut i behovsanalysen', 'en behovsanalyse', ['en liste over feil i systemet', 'en undersøkelse av hva kunden trenger', 'en plan for lanseringen'], 1,
             'Behov + analyse: hva trenger kunden, og hvorfor?'),
            ('Kristian avtaler et møte med Fjordhandel', 'å avtale et møte', ['å bestemme tid og sted sammen', 'å flytte møtet til en annen dag', 'å si nei til et møte'], 0,
             'Å avtale et møte = begge sier ja til når og hvor man møtes.'),
            ('gjennomføre noen brukerintervjuer', 'et brukerintervju', ['et jobbintervju med en utvikler', 'en samtale med en som bruker produktet', 'et møte i teamet'], 1,
             'Bruker + intervju: man spør brukeren om erfaringer og behov.'),
        ]),
        gap('it-4a-gap', RU_GAP, [
            ('Prosjektet starter med en [henvendelse] fra en ny kunde.', 'Нужно слово «обращение».'),
            ('Mange legger varer i [handlekurven] uten å kjøpe dem.', 'Нужно слово «корзина» в определённой форме.'),
            ('Først [kartlegger] teamet problemet sammen med kunden.', 'Нужен глагол «изучать, картировать».'),
            ('Teamet trenger [tilgang] til analysedataene.', 'Слово из урока 2: «доступ».'),
            ('Silje foreslår noen [brukerintervjuer] for å forstå kundene bedre.', 'Нужно слово «интервью с пользователями» (мн. число).'),
            ('Mange kunder [avbryter] kjøpet når de ser prisen på frakt.', 'Нужен глагол «прерывать».'),
        ], distractors=['arbeidsflyt', 'dukker'], title='Ord fra tekst 4A'),
    ]
    b = [
        listen('it-4b-listen', '4B', 'Lytt — kravspesifikasjonen', [
            ('', 'Hva foreslår Kristian?', ['Å vise fraktkostnaden tidligere', 'Å gjøre frakten gratis', 'Å lage en ny nettbutikk'], 0,
             '«Jeg foreslår at vi viser fraktkostnaden tidligere i kjøpsprosessen.»'),
            ('', 'Hva synes Ingrid om forslaget?', ['Det er mulig å gjennomføre', 'Det er altfor dyrt', 'Det er umulig teknisk'], 0,
             '«Det høres håndterbart ut.»'),
            ('', 'Hva skjer med kravspesifikasjonen til slutt?', ['Den blir lagt inn i backloggen', 'Den blir sendt tilbake til kunden', 'Den blir slettet'], 0,
             '«Kravspesifikasjonen blir lagt inn i backloggen …»'),
        ]),
        sa('it-4b-sa', '4B', 'Husker du teksten? — 4B', RU_SA.format('4B'), [
            ('Når i prosessen skal kunden se fraktkostnaden, ifølge Kristian?', [['tidligere', 'tidlig', 'før']],
             'Tidligere i kjøpsprosessen, ikke bare helt til slutt.',
             '«… viser fraktkostnaden tidligere i kjøpsprosessen.»', 'fraktkostnaden tidligere'),
            ('Må teamet lage et helt nytt API?', [['nei', 'ikke', 'allerede']],
             'Nei, API-et finnes allerede.', '«Ifølge Fjordhandel finnes API-et allerede.»', 'finnes API-et allerede'),
            ('Hvorfor bruker Kristian enkle ord i brukerhistoriene?', [['forstå', 'forstår', 'forståelig', 'lett å lese']],
             'For at også kunden skal forstå dem.',
             '«Han bruker enkle ord for at også kunden skal forstå dem.»', 'for at også kunden'),
            ('Hva skjer med prisen hvis kunden endrer leveringsadresse?', [['oppdateres', 'oppdatert', 'endres', 'endrer seg']],
             'Prisen oppdateres automatisk.', '«Prisen oppdateres automatisk hvis kunden endrer leveringsadresse.»', 'Prisen oppdateres automatisk'),
            ('Hvorfor er akseptansekriterier nyttige, ifølge Silje?', [['ferdig', 'uklart', 'uklare', 'tydelig']],
             'De gjør det lettere å vite når noe faktisk er ferdig.',
             '«… de gjør det lettere å vite når noe faktisk er ferdig.»', 'lettere å vite når noe'),
        ]),
        match('it-4b-match', 'Соедините начало и конец предложения по тексту 4B.', [
            ('Kravspesifikasjonen er', 'dokumentet som beskriver løsningen.', 'Det er dokumentet Kristian skriver.'),
            ('Fraktprisen hentes basert på', 'adressen og innholdet i handlekurven.', 'Ingrid forklarer hva som trengs for å finne prisen.'),
            ('En brukerhistorie begynner med', '«Som kunde vil jeg …».', 'Slik er formatet teamet kjenner.'),
            ('Akseptansekriteriene gjør det lettere å vite', 'når noe faktisk er ferdig.', 'Det sier Silje.'),
            ('Løsningen skal fungere', 'på både mobil og PC.', 'Det er ett av akseptansekriteriene.'),
            ('Til slutt legges kravspesifikasjonen', 'inn i backloggen.', '«Kravspesifikasjonen blir lagt inn i backloggen …»'),
        ]),
        mc('it-4b-mc', 'Hva betyr ordet? — 4B', RU_MC.format('4B'), NB_MC, [
            ('Det høres håndterbart ut', 'håndterbar', ['mulig å klare', 'laget for hånd', 'veldig dyr'], 0,
             'Håndterbar = ikke for vanskelig eller for stort.'),
            ('kravene som konkrete brukerhistorier', 'en brukerhistorie', ['en fortelling om firmaets fortid', 'et krav skrevet fra brukerens side', 'en liste over alle brukerne'], 1,
             'Bruker + historie: hva brukeren vil gjøre, og hvorfor.'),
            ('derfor bruker vi akseptansekriterier', 'et akseptansekriterium', ['et krav som må oppfylles før noe er ferdig', 'en pris som kunden allerede har sagt ja til', 'en feil som teamet velger å akseptere'], 0,
             'Alle akseptansekriteriene må være oppfylt før oppgaven er ferdig.'),
            ('på et tidligere tidspunkt i brukerreisen', 'en brukerreise', ['en tur firmaet betaler', 'alle stegene en bruker går gjennom', 'en opplæring for nye brukere'], 1,
             'Brukerreisen går fra første besøk til ferdig kjøp.'),
            ('kalle det riktige endepunktet', 'et endepunkt', ['adressen et program bruker for å nå API-et', 'slutten på et prosjekt', 'den siste siden i en rapport'], 0,
             'Et endepunkt i et API = et fast sted der programmet henter eller sender data.'),
        ]),
        gap('it-4b-gap', RU_GAP, [
            ('Kristian skriver en [brukerhistorie] for hvert behov kunden har.', 'Нужно слово «пользовательская история».'),
            ('Mohammed tester løsningen mot alle [akseptansekriteriene].', 'Нужно слово «критерии приёмки» в определённой форме.'),
            ('Oppgaven er ikke stor, og teamet synes den høres [håndterbar] ut.', 'Нужно прилагательное «посильный».'),
            ('Systemet henter prisen fra et [endepunkt] i API-et.', 'Нужно слово «эндпоинт».'),
            ('Dataene finnes allerede i API-et, [ifølge] kunden.', 'Нужно слово «по словам».'),
            ('Si ifra hvis noe i kravene er [uklart].', 'Слово из урока 3: «неясный» в среднем роде.'),
        ], distractors=['blokkering', 'tilnærming'], title='Ord fra tekst 4B'),
        write('it-4b-write', 'free', 'Напишите свою пользовательскую историю с критериями приёмки (50–80 слов) по образцу «Som … vil jeg …, slik at …».',
              'Skriv en brukerhistorie med akseptansekriterier (50–80 ord).',
              'Velg en funksjon du savner i en app eller nettbutikk du bruker. Skriv først en brukerhistorie etter mønsteret «Som … vil jeg …, slik at …». Skriv så minst tre akseptansekriterier. Til slutt skriver du én setning om hvorfor funksjonen er viktig. Bruk «for å» eller «for at».',
              [('En brukerhistorie: hvem, hva og hvorfor', ['som', 'vil jeg', 'slik at']),
               ('Minst tre akseptansekriterier', ['vises', 'oppdateres', 'fungerer', 'kan', 'skal']),
               ('Hvorfor funksjonen er viktig', ['for å', 'for at', 'viktig'])],
              ['Som … vil jeg …, slik at …', 'Akseptansekriterier: …', '… vises …', '… oppdateres automatisk hvis …', 'Funksjonen er viktig for at …'],
              [('Oppgaveløsning', 'Brukerhistorie, tre akseptansekriterier og en begrunnelse.', 2, 'points',
                ['Ikke en brukerhistorie.', 'Bare brukerhistorien, eller bare kriteriene.', 'Brukerhistorie og ett–to kriterier.',
                 'Brukerhistorie, minst tre konkrete kriterier og en begrunnelse.']),
               ('Struktur og sammenheng', 'Fast format: historie, kriterier, begrunnelse.', 1, 'paragraphs', W_STRUCT),
               ('Språklig korrekthet', '«slik at» i brukerhistorien og «for å» / «for at» i begrunnelsen, med riktig ordstilling.', 1, 'language',
                ['Verken «slik at» eller «for å / for at»; mange feil.', 'Én av dem, men med feil form eller ordstilling.',
                 'Begge er med, med én feil.', 'Begge er riktig brukt; nesten ingen andre feil.']),
               ('Ordforråd og rettskriving', 'Ord fra leksjonen, sammensatte ord i ett ord.', 1, 'lexis', W_LEXIS)],
              (50, 80), 9,
              'Brukerhistorie: Som kunde vil jeg lagre varer i en ønskeliste, slik at jeg kan kjøpe dem senere.\n\nAkseptansekriterier:\n- En vare kan lagres både fra produktsiden og fra handlekurven.\n- Listen vises på både mobil og PC.\n- Prisen i listen oppdateres automatisk.\n\nFunksjonen er viktig for at kunden ikke skal glemme varene. I dag må jeg skrive dem ned for å huske dem.'),
    ]
    c = [
        listen('it-4c-listen', '4C', 'Lytt — utvikling og testing', [
            ('', 'Hvem jobber med frontend-visningen?', ['Ingrid', 'Taras', 'Mohammed'], 0,
             '«… mens Ingrid jobber med frontend-visningen.»'),
            ('', 'Hvorfor måtte Taras optimalisere en spørring?', ['Den var veldig treg', 'Den viste feil pris', 'Kunden ba om det'], 0,
             '«Den var så treg at kunden måtte vente i flere sekunder.»'),
            ('', 'Når retter Taras feilen?', ['Samme dag', 'Neste morgen', 'Etter lanseringen'], 0,
             '«Taras retter feilen samme dag …»'),
        ]),
        sa('it-4c-sa', '4C', 'Husker du teksten? — 4C', RU_SA.format('4C'), [
            ('Hva har Taras endret i API-et?', [['fraktkostnaden', 'fraktkostnad', 'fraktprisen', 'prisen', 'frakten'], ['med en gang', 'allerede', 'tidligere', 'tidlig', 'før betaling', 'ikke bare ved betaling']],
             'API-et returnerer nå fraktkostnaden med en gang, ikke bare ved betaling.',
             '«… slik at det returnerer fraktkostnaden med en gang.»', 'returnerer fraktkostnaden'),
            ('Hvor i handlekurven plasserer Ingrid den nye informasjonen?', [['totalsummen', 'summen', 'totalsum', 'totalen']],
             'Rett under totalsummen.', '«Jeg legger til fraktkostnaden rett under totalsummen.»', 'rett under totalsummen'),
            ('Hva sjekker de automatiske testene?', [['prisen', 'pris', 'funksjonen', 'funksjon', 'adressen']],
             'At funksjonen virker, blant annet at prisen oppdateres når adressen endres.',
             '«… blant annet at prisen oppdateres riktig når adressen endres.»', 'automatiske tester som sjekker'),
            ('Når viser siden en feilmelding?', [['adresse', 'adressen', 'adresser']],
             'Når kunden ikke har lagt inn adresse.',
             '«… hvis kunden ikke har lagt inn adresse i det hele tatt.»', 'viser siden en feilmelding'),
            ('Hvordan løser Taras problemet?', [['standard', 'standardpris', 'standardprisen', 'fast pris'], ['adressen', 'adresse', 'fraktpris', 'pris', 'standardpris', 'standardprisen']],
             'Han legger til en standard fraktpris som vises før adressen er kjent.',
             '«Jeg legger til en standard fraktpris …»', 'standard fraktpris'),
        ]),
        rg('it-4c-rg', '4C', 'Utvikling og testing', [
            ('Taras har ansvar for backend-endringene.', True, 'Ingrid jobber med frontend.', 'Taras får ansvar for backend-endringene'),
            ('Mohammed tester bare med én adresse.', False, 'Han tester med flere ulike adresser.', 'testet med flere ulike adresser'),
            ('Fraktprisen er riktig i de fleste tilfeller.', True, 'Mohammed fant ett unntak.', 'oppdateres riktig i de fleste tilfeller'),
            ('Mohammed logger feilen han finner.', True, 'Han har logget unntaket.', 'ett unntak, som jeg har logget'),
            ('Teamet visste om feilen fra før.', False, 'Taras sier at de ikke har tenkt på det.', 'Det har vi ikke tenkt på'),
            ('Neste morgen er det fortsatt en blokkering igjen.', False, 'Teamet har ingen blokkeringer igjen.', 'neste morgen har teamet ingen blokkeringer igjen'),
        ]),
        match('it-4c-uttrykk', 'Что вы скажете? Соедините реплику или ситуацию с подходящим ответом.', [
            ('Kunden: «Vi rekker ikke å svare før i mai.»', '«Hvis jeg har forstått deg riktig, trenger dere mer tid?»',
             'Du gjentar med egne ord det kunden har sagt om tiden.'),
            ('Kollegaen: «Siden er helt tom på telefonen min.»', '«Mener du at løsningen ikke virker på mobil?»',
             'Du spør hva kollegaen mener, før du leter etter feilen.'),
            ('Kollegaen: «Kunden svarer aldri på e-post.»', '«Så du mener at vi heller bør ringe?»',
             'Du trekker en slutning og sjekker om den er riktig.'),
            ('Alle har sagt ja til torsdag, og møtet er slutt.', '«Da er vi enige om at vi lanserer på torsdag.»',
             'Du oppsummerer avtalen før alle går.'),
            ('Kunden vil gjerne møte oss og snakke om kravene.', '«Kunne vi avtale et møte neste uke?»',
             'Å avtale et møte = å bestemme tid og sted sammen.'),
            ('Sjefen: «Hvordan gikk testene i natt?»', '«Bra, alt fungerte som forventet.»',
             'Som forventet = slik vi trodde det skulle gå.'),
        ], variant='pairs'),
        gap('it-4c-gap', RU_GAP, [
            ('Ingrid [kobler] den nye siden til API-et.', 'Нужен глагол «подключать».'),
            ('Teamet skriver [automatiske] tester som kjøres hver natt.', 'Нужно прилагательное «автоматические».'),
            ('I dette prosjektet får Mohammed [ansvar] for all testing.', 'Нужно слово «ответственность».'),
            ('Alt fungerte, med ett [unntak].', 'Нужно слово «исключение».'),
            ('Brukeren forsto ikke hva [feilmeldingen] betydde.', 'Нужно слово «сообщение об ошибке» в определённой форме.'),
            ('Taras måtte [optimalisere] en treg spørring.', 'Глагол из урока 1: «оптимизировать».'),
        ], distractors=['tilnærming', 'estimerer'], title='Ord fra tekst 4C'),
        speak('it-4c-read', 'read', 'Les høyt — etter testingen',
              'Прочитайте вслух два отрывка из текста 4C. Можно записать до трёх дублей.',
              'Les teksten høyt og tydelig. Du kan ta opp inntil tre ganger.', [
                  {'label': 'Taras om endringen', 'seconds': (12, 50, 20),
                   'text': 'Jeg har endret API-et slik at det returnerer fraktkostnaden med en gang, ikke bare ved betaling. Jeg måtte også optimalisere en spørring mot prisdatabasen. Den var så treg at kunden måtte vente i flere sekunder.',
                   'focus': [('fraktkostnaden', 'Hovedtrykk på første del: FRAKT-kostnaden.'),
                             ('spørring', 'Kort ø og dobbel r.'),
                             ('sekunder', 'Trykk på andre staving: se-KUN-der.')],
                   'note': 'Teksten er modellsvaret. Lytt etter at «så treg at» leses som én enhet, uten pause før «at».'},
                  {'label': 'Mohammed om testingen', 'seconds': (12, 50, 20),
                   'text': 'Jeg har testet med flere ulike adresser, mot alle akseptansekriteriene i brukerhistorien, og fraktprisen oppdateres riktig i de fleste tilfeller. Men jeg fant ett unntak, som jeg har logget.',
                   'focus': [('brukerhistorien', 'Hovedtrykk på første del: BRU-kerhistorien. Les ordet uten pause i midten.'),
                             ('tilfeller', 'Trykk på første staving: TIL-feller.'),
                             ('unntak', 'Trykk på første staving: UNN-tak.')],
                   'note': 'Teksten er modellsvaret. Lytt etter at de lange sammensatte ordene leses i ett, uten pause mellom delene.'},
              ], [('pron', 2), ('flow', 1), ('acc', 1)], 7),
    ]
    d = [
        listen('it-4d-listen', '4D', 'Lytt — lansering og drift', [
            ('', 'Når er funksjonen klar til lansering?', ['Fredag ettermiddag', 'Mandag morgen', 'Midt i helgen'], 0,
             '«Fredag ettermiddag er funksjonen klar til lansering.»'),
            ('', 'Hvem får endringen først?', ['En liten andel av brukerne', 'Alle brukerne samtidig', 'Bare de ansatte i Fjordhandel'], 0,
             '«Da lanserer vi til en liten andel av brukerne først …»'),
            ('', 'Hvor lenge skal teamet følge med på tallene?', ['To uker til', 'Én dag til', 'Ut året'], 0,
             '«… følge med på tallene i to uker til før de konkluderer.»'),
        ]),
        sa('it-4d-sa', '4D', 'Husker du teksten? — 4D', RU_SA.format('4D'), [
            ('Hva bruker Silje før teamet ruller ut endringen?', [['sjekkliste', 'sjekklisten', 'liste']],
             'Hun går gjennom en kort sjekkliste sammen med teamet.', '«Silje går gjennom en kort sjekkliste sammen med teamet …»', 'går gjennom en kort sjekkliste'),
            ('Hva gjør loggingen som Taras har lagt til?', [['varsler', 'varsle', 'varsel', 'beskjed', 'sier ifra', 'sier fra']],
             'Den varsler teamet hvis fraktberegningen feiler.', '«… logging som varsler oss hvis fraktberegningen feiler.»', 'logging som varsler oss'),
            ('Hvorfor lanserer de til få brukere først?', [['feil', 'feilen', 'problemer', 'problem']],
             'For at en eventuell feil ikke skal treffe alle.', '«… for at en eventuell feil ikke skal treffe alle.»', 'eventuell feil ikke skal treffe alle'),
            ('Hva viser tallene mandag morgen?', [['nedgang', 'færre', 'gått ned', 'mindre']],
             'En liten nedgang i antall avbrutte kjøp.', '«Vi ser allerede en liten nedgang …»', 'en liten nedgang'),
            ('Hvilken idé har Kristian til en senere sprint?', [['leveringsdato', 'leveringsdatoen', 'dato', 'datoen', 'leveringstid', 'leveringstiden']],
             'Å vise en estimert leveringsdato sammen med fraktprisen.', '«… en estimert leveringsdato sammen med fraktprisen.»', 'estimert leveringsdato'),
        ]),
        match('it-4d-match', 'Кто что делает в тексте 4D? Соедините начало и конец предложения.', [
            ('Før utrullingen går Silje', 'gjennom en kort sjekkliste.', 'Hun gjør det sammen med teamet fredag.'),
            ('Taras har lagt til', 'logging som varsler teamet.', 'Slik ser de med en gang hvis noe feiler.'),
            ('Først får bare', 'en liten andel av brukerne endringen.', '«Da lanserer vi til en liten andel av brukerne først …»'),
            ('Support sender', 'spørsmål om fraktprisen rett til teamet.', '«… sender support dem rett til oss.»'),
            ('Mandag morgen ser Kristian', 'på tallene sammen med teamet.', 'De ser en liten nedgang i avbrutte kjøp.'),
            ('Ideen om leveringsdato legges', 'i backloggen til senere.', '«Vi tar det ikke nå, men det er verdt å huske på.»'),
        ]),
        gap('it-4d-gap', RU_GAP, [
            ('Med automatisk [overvåkning] oppdager teamet feil før kundene gjør det.', 'Нужно слово «мониторинг».'),
            ('Systemet [varsler] teamet når noe går galt.', 'Нужен глагол «оповещать».'),
            ('Først får bare en liten [andel] av kundene den nye versjonen.', 'Нужно слово «доля».'),
            ('Hvis alt går bra, kan teamet [utvide] til alle kundene.', 'Нужен глагол «расширить».'),
            ('Etter lanseringen er løsningen i [drift].', 'Нужно слово «эксплуатация».'),
            ('Tallene ser bra ut, men teamet venter [likevel] med å konkludere.', 'Нужно слово «всё же».'),
        ], distractors=['begrunnelse', 'unntak'], title='Ord fra tekst 4D'),
        gap('it-4d-recall', RU_RECALL, [
            ('Alt startet med en [henvendelse] fra en kunde.', 'Слово из 4A: «обращение».', 'Også riktig: en forespørsel.', ['forespørsel'], 'обращение'),
            ('Teamet må [kartlegge] problemet før de velger en løsning.', 'Глагол из 4A.', 'å kartlegge — kartla — har kartlagt.', [], 'картировать (проблему)'),
            ('Bare for å være [sikker]: Har alle fått den nye versjonen?', 'Реплика из 4D.', 'Bare for å være sikker … — en høflig måte å spørre en gang til på.', [], 'просто чтобы убедиться'),
            ('Hvis jeg har [forstått] deg riktig, starter vi på mandag.', 'Реплика из 4A.', 'Hvis jeg har forstått deg riktig, … — så sjekker du at du har rett.', ['skjønt', 'oppfattet'], 'если я правильно понял'),
            ('Da er vi [enige] om at vi venter til fredag.', 'Реплика из 4B.', 'vi er enige, med -e. Med denne setningen oppsummerer du avtalen.', [], 'значит, мы договорились'),
            ('Fredag [ruller] teamet ut den nye versjonen.', 'Глагол из 4D: «… ut» — выкатить.', 'å rulle ut — rullet ut.', [], 'выкатывает (… ut)'),
            ('Vi må [følge] med på tallene i to uker.', 'Глагол из 4D: «… med på» — следить за.', 'å følge med på — fulgte med på.', [], 'следить (… med på)'),
            ('Før vi lanserer, må overvåkningen være på [plass].', 'Оборот из 4D.', 'å ha noe på plass = det er klart og virker.', [], 'на месте, готово'),
        ], free=True, title='Ord og uttrykk fra leksjon 4 — skriv selv'),
        gap('it-4d-rep', 'Повторение слов уроков 1–3: вставьте слово из банка.', [
            ('Oppgaven må [ferdigstilles] før sprinten er over.', 'Глагол из урока 3: «завершить» в s-пассиве.'),
            ('Teamet [estimerte] oppgaven til tre dager.', 'Глагол из урока 3: «оценили».'),
            ('Taras er ikke [nyansatt] lenger, han har jobbet her i flere måneder.', 'Слово из урока 2: «новый сотрудник».'),
            ('All koden ligger i samme [kodebase].', 'Слово из урока 2: «кодовая база».'),
            ('Det tar mye tid å [vedlikeholde] gammel kode.', 'Глагол из урока 1: «поддерживать (код)».'),
            ('En tydelig [arbeidsflyt] gjør at alle vet hva som skal gjøres først.', 'Слово из урока 1: «рабочий процесс».'),
        ], distractors=['prøvetid', 'blokkering'], title='Repetisjon — ord fra leksjon 1–3'),
        speak('it-4d-status', 'dialogue', 'Ring kunden — etter lanseringen',
              'Вы — Kristian и звоните клиенту после запуска. Ответьте на четыре реплики (8–40 секунд каждая). Прежде чем отвечать, переспросите: «Mener du at …?», «Hvis jeg har forstått deg riktig, …». В конце подтвердите договорённость: «Da er vi enige om at …».',
              'Du er Kristian og snakker med Fjordhandel på telefonen. Svar kunden.', [
                  {'label': 'Hvem fikk endringen?', 'situation': 'Mandag etter lanseringen. Forklar hva dere gjorde, og hvorfor.',
                   'partner': 'Hei, Kristian! Fikk alle kundene våre den nye visningen på fredag?', 'seconds': (8, 40, 10),
                   'note': 'Modell: «Nei, ikke med en gang. På fredag rullet vi den ut til en liten andel av kundene, for at en eventuell feil ikke skulle treffe alle. Så utvidet vi i løpet av helgen.» Lytt etter: verb + «ut», «for at» med eget subjekt, preteritum.',
                   'model': 'Nei, ikke med en gang. På fredag rullet vi den ut til en liten andel av kundene, for at en eventuell feil ikke skulle treffe alle. Så utvidet vi i løpet av helgen.'},
                  {'label': 'Er vi ferdige?', 'situation': 'Kunden har sett på tallene. Spør hva kunden mener, før du svarer.',
                   'partner': 'Færre avbryter kjøpet nå. Da trenger vi vel ikke å gjøre noe mer?', 'seconds': (8, 40, 10),
                   'note': 'Modell: «Mener du at prosjektet er ferdig? Det er så tidlig at vi ikke kan konkludere ennå. Vi bør følge med på tallene i to uker til.» Lytt etter: et spørsmål som sjekker meningen, «så … at», «ikke» foran verbet.',
                   'model': 'Mener du at prosjektet er ferdig? Det er så tidlig at vi ikke kan konkludere ennå. Vi bør følge med på tallene i to uker til.'},
                  {'label': 'Et nytt ønske', 'situation': 'Kunden har et ønske. Gjenta med egne ord det du har forstått.',
                   'partner': 'Mange spør support om når varen kommer. Det burde de kunne se selv.', 'seconds': (8, 40, 10),
                   'note': 'Modell: «Hvis jeg har forstått deg riktig, vil dere vise leveringsdatoen sammen med prisen? Det er en god idé. Vi har den allerede i backloggen.» Lytt etter: «hvis jeg har forstått …» eller et annet uttrykk som sjekker forståelsen, og inversjon etter leddsetningen (vil dere).',
                   'model': 'Hvis jeg har forstått deg riktig, vil dere vise leveringsdatoen sammen med prisen? Det er en god idé. Vi har den allerede i backloggen.'},
                  {'label': 'Avslutt samtalen', 'situation': 'Samtalen er snart slutt. Oppsummer det dere er enige om.',
                   'partner': 'Greit. Hva gjør vi videre?', 'seconds': (8, 40, 10),
                   'note': 'Modell: «Da er vi enige om at vi følger med på tallene i to uker til. Etterpå ringer jeg deg, slik at vi kan bestemme neste steg sammen.» Lytt etter: «da er vi enige om at», «slik at».',
                   'model': 'Da er vi enige om at vi følger med på tallene i to uker til. Etterpå ringer jeg deg, slik at vi kan bestemme neste steg sammen.'},
              ], [(('content', 'Innhold', 'Hvert svar gjør det situasjonen ber om, med fakta fra leksjonen: å forklare, å spørre hva kunden mener, å gjenta med egne ord eller å oppsummere avtalen.',
                    ['Svarer ikke på det kunden sier.', 'Svarer, men gjør ikke det situasjonen ber om, eller svarer bare med stikkord.',
                     'Gjør noe av det situasjonen ber om, eller alt, men med en feil i fakta.',
                     'Gjør det situasjonen ber om, lett å forstå og med riktige fakta.']), 2),
                  (('lang', 'Språk', 'Uttrykk som passer når man sjekker, bekrefter eller forklarer (for eksempel «Mener du at …?», «Hvis jeg har forstått deg riktig, …», «Da er vi enige om at …», «for at», «slik at»), med riktig ordstilling etterpå.',
                    ANSWER_IS_WELL_SAID), 1),
                  ('pron', 2), ('flow', 1)], 11),
    ]
    return {'4A': a, '4B': b, '4C': c, '4D': d}


def grammar():
    building = [
        mc('it-g4-mc', 'Partisipp som adjektiv', 'Выберите единственно верную форму причастия. Остальные варианты — ошибки.',
           'Velg formen som er riktig i setningen.', [
               ('et-ord', 'Kristian har et ___ møte med kunden i morgen.', ['planlagt', 'planlagte', 'planlegging'], 0,
                'Et møte → planlagt.', {1: '«Planlagte» står i flertall eller bestemt form.', 2: '«Planlegging» er et substantiv.'}),
               ('flertall', 'Vi vil redusere antall ___ kjøp.', ['avbrutte', 'avbrutt', 'avbryte'], 0,
                'Flere kjøp → partisippet får -e: avbrutte.', {1: '«Avbrutt» brukes om ett kjøp.'}),
               ('bestemt form', 'Den ___ leveringsdatoen er torsdag.', ['estimerte', 'estimert', 'estimere'], 0,
                'Bestemt form (den … datoen) → -e: estimerte.'),
               ('etter «er»', 'Dokumentasjonen er ikke ___ ennå.', ['oppdatert', 'oppdatere', 'oppdatering'], 0,
                'Etter «er» beskriver partisippet dokumentasjonen: oppdatert.'),
               ('bestemt form, -et', 'Det ___ problemet tok hele dagen.', ['uventede', 'uventet', 'uvente'], 0,
                'Partisipp på -et får -ede i bestemt form: det uventede problemet.'),
               ('en-ord', 'Teamet trenger en ___ liste over feil.', ['oppdatert', 'oppdaterte', 'oppdaterer'], 0,
                'En liste → oppdatert, uten -e.'),
           ], kind='grammar'),
        gap('it-g4-form', 'Образуйте от глагола в подсказке существительное — действие (-ing / -ning) или человека (-er) — либо причастие, которое описывает существительное.', [
            ('Nordly Tech jobber med [utvikling] av programvare.', 'Действие от «å utvikle».', 'å utvikle → utvikling.', ['utviklingen', 'utviklinga'], 'å utvikle'),
            ('Taras jobber som [utvikler] hos Nordly Tech.', 'Человек от «å utvikle».', 'å utvikle → en utvikler.', [], 'å utvikle'),
            ('Rett etter [lanseringen] ser teamet på tallene.', 'Действие от «å lansere».', 'å lansere → en lansering, lanseringen.', ['lansering', 'lanseringa'], 'å lansere'),
            ('Vi trenger en [tester] som kan gå gjennom funksjonen.', 'Человек от «å teste».', 'å teste → en tester.', [], 'å teste'),
            ('Teamet fant en god [løsning] på problemet.', 'Действие / результат от «å løse»: здесь -ning.', 'å løse → en løsning.', [], 'å løse'),
            ('Før hver sprint har teamet et møte om [planlegging].', 'Действие от «å planlegge».', 'å planlegge → planlegging.', ['planleggingen', 'planlegginga'], 'å planlegge'),
            ('Kunden venter på den [bestilte] varen.', 'Причастие от «å bestille» как прилагательное: не забудьте окончание.', 'den + partisipp med -e: den bestilte varen.', [], 'å bestille → «заказанный»'),
            ('Alle [lagrede] filer blir slettet etter et år.', 'Причастие от «å lagre» как прилагательное: множественное число.', 'lagret → flertall: lagrede (eller lagrete) filer.', ['lagrete'], 'å lagre → «сохранённые»'),
        ], free=True, title='Fra verb til substantiv og adjektiv',
            hint='Действие → -ing (у некоторых глаголов -ning). Человек → -er. Причастие перед существительным изменяется, как прилагательное.'),
    ]
    purpose = [
        mc('it-g4b-mc', 'for å, for at, slik at, så … at', 'Выберите единственно верный вариант: цель или следствие.',
           'Velg det som er riktig i setningen.', [
               ('Samme person', 'Kristian ringer Fjordhandel ___ avtale et møte.', ['for å', 'for at', 'slik at'], 0,
                'Kristian ringer, og Kristian avtaler: samme person → for å + infinitiv.',
                {1: 'Etter «for at» må det stå et subjekt: for at de skal …'}),
               ('To ulike subjekter', 'Vi viser fraktprisen tidlig ___ kunden skal slippe overraskelser.', ['for at', 'for å', 'for det'], 0,
                'Vi viser, men kunden slipper: nytt subjekt → for at + setning.', {1: '«For å» kan ikke ha et eget subjekt (kunden).'}),
               ('Hvor treg?', 'Siden var ___ treg at mange ga opp.', ['så', 'for', 'veldig'], 0,
                'så + adjektiv + at = så mye at noe skjer.', {1: '«For treg» kan ikke følges av «at».', 2: '«Veldig treg» kan ikke følges av «at».'}),
               ('Resultat', 'Ingrid har endret visningen ___ prisen står rett under totalsummen.', ['slik at', 'for å', 'slik'], 0,
                'slik at + setning = resultatet av endringen.', {2: '«Slik» alene er ikke nok: det mangler «at».'}),
               ('Ordstilling', 'Vi tester grundig for at det ___ nye feil.', ['ikke skal dukke opp', 'skal ikke dukke opp', 'ikke å dukke opp'], 0,
                'Leddsetning etter «for at»: «ikke» står foran verbet.'),
               ('Samme person', 'Taras skriver ned alt ___ detaljene.', ['for å huske', 'å huske', 'for at huske'], 0,
                'Samme person og et formål → for å + infinitiv.'),
           ], kind='grammar'),
        schema('it-g4b-ss', 'Formål og følge — bygg leddsetningen',
               'Соберите придаточное предложение цели или следствия: союз, подлежащее, ikke / alltid / ofte, глагол, остальное.',
               'Bygg leddsetningen av bitene. Én bit passer ikke.',
               'После for at, slik at и så … at — порядок придаточного: ikke, alltid, ofte стоят перед глаголом.', [
                   ('Vi lanserer til få brukere først. En eventuell feil skal ikke treffe alle.',
                    [('for at', 'subjunksjon'), ('en eventuell feil', 'subjekt'), ('ikke', 'adverbial'), ('skal treffe', 'verbal'), ('alle', 'sluttfelt')],
                    ['for å'], '«Feilen» er et nytt subjekt → for at. «Ikke» står foran «skal».', {2: 'I leddsetning står «ikke» foran verbet.'}),
                   ('Taras retter feilen i dag. Mohammed skal rekke testingen.',
                    [('for at', 'subjunksjon'), ('Mohammed', 'subjekt'), ('skal rekke', 'verbal'), ('testingen', 'sluttfelt')],
                    ['for å'], 'Taras retter, Mohammed tester: to personer → for at.', {0: 'Nytt subjekt → for at, ikke for å.'}),
                   ('Ingrid har endret siden. Prisen vises alltid øverst.',
                    [('slik at', 'subjunksjon'), ('prisen', 'subjekt'), ('alltid', 'adverbial'), ('vises', 'verbal'), ('øverst', 'sluttfelt')],
                    ['som'], 'Resultatet av endringen → slik at. «Alltid» står foran verbet.', {2: 'I leddsetning står «alltid» foran verbet.'}),
                   ('Spørringen var så treg … Kunden måtte ofte vente.',
                    [('at', 'subjunksjon'), ('kunden', 'subjekt'), ('ofte', 'adverbial'), ('måtte vente', 'verbal')],
                    ['som'], 'så treg + at. «Ofte» står foran verbet.', {0: 'Etter «så treg» kommer «at», ikke «som».'}),
               ], sub_hint='for at, slik at eller at'),
        errors('it-g4b-err', 'В каждом предложении одна ошибка: союз цели или следствия либо порядок слов. Найдите и исправьте её.',
               'То же лицо → for å; другое подлежащее → for at; после så + прилагательное — at; ikke стоит перед глаголом.',
               'Formål og følge — finn feilen.', [
                   ('Silje ringer for avtale et nytt møte.', 'Silje ringer for å avtale et nytt møte.', 'Samme person: for å + infinitiv.'),
                   ('Vi skriver enkelt for å alle skal forstå kravene.', 'Vi skriver enkelt for at alle skal forstå kravene.', 'Nytt subjekt (alle) → for at.',
                    ['Vi skriver enkelt slik at alle skal forstå kravene.', 'Vi skriver enkelt så alle skal forstå kravene.']),
                   ('Testen var så lang som vi måtte ta en pause.', 'Testen var så lang at vi måtte ta en pause.', 'så + adjektiv + at.'),
                   ('Vi varsler kunden for at han skal ikke bli overrasket.', 'Vi varsler kunden for at han ikke skal bli overrasket.', 'Leddsetning: «ikke» foran verbet.'),
                   ('Taras har endret koden slik siden lastes raskere.', 'Taras har endret koden slik at siden lastes raskere.', 'slik at + setning.',
                    ['Taras har endret koden så siden lastes raskere.', 'Taras har endret koden så at siden lastes raskere.']),
               ]),
    ]
    words = [
        sort('it-g4c-sort', 'Med eller uten -s-?', 'Как соединяются части слова — с -s- или без? Разложите слова по двум группам.',
             'Settes ordene sammen med eller uten -s-?', [
                 ('med', 'med -s-', 'Første del slutter på -ing, eller du må lære ordet. Behov, kjøp og levering får -s-.'),
                 ('uten', 'uten -s-', 'Første del slutter på -e eller -er, eller du må lære ordet. Krav, feil og bruker får ikke -s-.'),
             ], [
                 ('utvikling + miljø', 'med', 'Utvikling slutter på -ing → utviklingsmiljø.'),
                 ('levering + adresse', 'med', 'Levering slutter på -ing → leveringsadresse.'),
                 ('betaling + modul', 'med', 'Betaling slutter på -ing → betalingsmodul.'),
                 ('behov + analyse', 'med', 'Et ord du må lære: behovsanalyse.'),
                 ('kjøp + prosess', 'med', 'Et ord du må lære: kjøpsprosess.'),
                 ('bruker + historie', 'uten', 'Bruker slutter på -er → brukerhistorie.'),
                 ('akseptanse + kriterium', 'uten', 'Akseptanse slutter på -e → akseptansekriterium.'),
                 ('krav + spesifikasjon', 'uten', 'Et ord du må lære: kravspesifikasjon.'),
                 ('feil + melding', 'uten', 'Et ord du må lære: feilmelding.'),
                 ('prosjekt + leder', 'uten', 'Et ord du må lære: prosjektleder.'),
             ]),
        gap('it-g4c-build', 'Составьте из двух слов одно и впишите его в нужной форме. Пишите слитно.', [
            ('Kunden kan endre [leveringsadressen] før han betaler.', 'Одно слово, после -ing нужна -s-.', 'levering + s + adresse, i ett ord.', ['leveringsadresse'], 'levering + adresse'),
            ('Alle utviklerne har samme [utviklingsmiljø].', 'Одно слово, после -ing нужна -s-.', 'utvikling + s + miljø, i ett ord.', [], 'utvikling + miljø'),
            ('En god [behovsanalyse] tar tid.', 'Одно слово; behov соединяется через -s-.', 'behov + s + analyse, i ett ord.', [], 'behov + analyse'),
            ('Kunden må godkjenne [kravspesifikasjonen] før vi begynner.', 'Одно слово, без -s-.', 'krav + spesifikasjon, i ett ord, i bestemt form.', [], 'krav + spesifikasjon'),
            ('Oppgaven har fire [akseptansekriterier].', 'Одно слово, без -s-, мн. число.', 'akseptanse + kriterier, i ett ord.', [], 'akseptanse + kriterier'),
            ('Fjordhandel har en erfaren [prosjektleder].', 'Одно слово, без -s-.', 'prosjekt + leder, i ett ord.', [], 'prosjekt + leder'),
        ], free=True, title='Skriv det sammensatte ordet',
            hint='После -ing почти всегда -s-. Всё слово пишется слитно, без дефиса.'),
        errors('it-g4c-err', 'В каждом предложении одна ошибка: раздельное написание, пропущенная -s- или неверный род. Найдите и исправьте её.',
               'Сложное слово пишется слитно; после -ing нужна -s-; слова на -ing не бывают среднего рода.',
               'Sammensatte ord og kjønn — finn feilen.', [
                   ('Kristian har skrevet en ny krav spesifikasjon.', 'Kristian har skrevet en ny kravspesifikasjon.', 'Sammensatte ord skrives i ett ord.'),
                   ('Pakken ble sendt til feil leveringadresse.', 'Pakken ble sendt til feil leveringsadresse.', 'Etter -ing: -s-.'),
                   ('Teamet har et lansering hver fredag.', 'Teamet har en lansering hver fredag.', 'Ord på -ing er aldri intetkjønn.',
                    ['Teamet har én lansering hver fredag.']),
                   ('Vi mangler to bruker historier til neste sprint.', 'Vi mangler to brukerhistorier til neste sprint.', 'Sammensatte ord skrives i ett ord.'),
                   ('Prosjektet startet med en kort behovanalyse.', 'Prosjektet startet med en kort behovsanalyse.', 'Behov får -s-: behovsanalyse.'),
               ]),
        match('it-g4c-verbs', 'Соедините глагол с его значением.', [
            ('å rulle ut', 'å gjøre noe tilgjengelig for brukerne', 'Teamet ruller ut en ny versjon.'),
            ('å legge til', 'å sette inn noe nytt i tillegg', 'Taras legger til en standard fraktpris.'),
            ('å koble til', 'å lage en forbindelse mellom to ting', 'Ingrid kobler visningen til endepunktet.'),
            ('å finne ut', 'å få vite noe ved å undersøke', 'Teamet må finne ut hvor kundene forsvinner.'),
            ('å følge med på', 'å se jevnlig hvordan noe går', 'Man ser på tallene, men gjør ikke noe med dem ennå.'),
            ('å følge opp', 'å gjøre mer med en sak til den er ferdig', 'Kristian tar kontakt med kunden igjen.'),
        ], variant='pairs'),
        gap('it-g4c-verbgap', 'Вставьте глагол из банка. Маленькое слово после него уже стоит в предложении.', [
            ('På torsdag skal vi [rulle] ut en ny versjon av appen.', 'Нужен глагол «… ut» — выкатить.'),
            ('Ingrid [legger] til en kommentar i koden.', 'Нужен глагол «… til» — добавить.'),
            ('Mohammed skal [finne] ut hvorfor testen feiler.', 'Нужен глагол «… ut» — выяснить.'),
            ('Silje [følger] med på hvor mange feil som blir logget.', 'Нужен глагол «… med på» — следить за.'),
            ('Hva gjør vi hvis det [dukker] opp et nytt problem?', 'Глагол из урока 3: «… opp» — возникнуть.'),
            ('Taras [setter] av tid til å skrive dokumentasjon.', 'Глагол из урока 3: «… av tid» — выделить время.'),
        ], distractors=['kobler', 'tar'], title='Verb med ut, til, med og opp'),
    ]
    closing = [
        mc('it-g4-rep', 'Repetisjon — leksjon 1–3', 'Повторение грамматики уроков 1–3: пассив, perfektum, косвенный вопрос, порядок слов. Выберите единственно верную форму.',
           'Velg formen som er riktig i setningen.', [
               ('Modalverb + passiv', 'Dokumentasjonen skal ___ før hver lansering.', ['oppdateres', 'oppdatert', 'blir oppdatert'], 0,
                'Regel med modalverb → s-passiv: skal oppdateres.', {2: 'Etter «skal» kan det ikke stå et finitt verb («blir»).'}),
               ('Konkret hendelse', 'Den nye versjonen ___ i går kveld.', ['ble lansert', 'lanseres', 'ble lansere'], 0,
                '«I går kveld» er en konkret hendelse → ble + partisipp.', {1: 'S-passiv i presens passer ikke med «i går kveld».'}),
               ('«Så langt»', 'Så langt ___ to feil.', ['har vi funnet', 'vi har funnet', 'har vi finne'], 0,
                '«Så langt» → perfektum, og verbet står på plass nummer to.'),
               ('Indirekte spørsmål', 'Taras lurer på ___ dataene finnes allerede.', ['om', 'at', 'hvis'], 0,
                'Ja/nei-spørsmål i leddsetning → om.'),
               ('Leddsetning med «hvis»', 'Hvis kunden ___ inn adressen, vises en standardpris.', ['ikke har lagt', 'har ikke lagt', 'ikke har legge'], 0,
                'I leddsetning står «ikke» foran verbet.'),
           ], kind='grammar'),
        write('it-g4-essay', 'essay', 'Эссе по теме урока (120–180 слов): проект от идеи до результата, в котором вы участвовали.',
              'Skriv en kort tekst (120–180 ord) i tre avsnitt.',
              'Fortell om et prosjekt du har vært med på, fra idé til ferdig resultat — på jobb, på studiet eller hjemme. Hvorfor startet dere, hvilke steg gikk dere gjennom, og hva ville du gjort annerledes? Bruk minst seks ord fra leksjonen (for eksempel henvendelse, kartlegge, brukerhistorie, unntak, feilmelding, godkjenne, rulle ut, varsle, utvide, følge med på, drift) og forklar formål eller resultat minst tre ganger med «for å», «for at», «slik at» eller «så … at». Bind teksten sammen med minst to bindeord, for eksempel likevel, derfor, i tillegg eller samtidig.',
              [('Ideen: hvorfor prosjektet startet', ['idé', 'behov', 'problem', 'startet', 'ønsket']),
               ('Stegene: hva dere gjorde, i rekkefølge', ['først', 'så', 'deretter', 'etterpå', 'til slutt']),
               ('Resultatet', ['resultat', 'resultatet', 'ferdig', 'lansert', 'fungerte', 'virker', 'i drift']),
               ('Hva du ville gjort annerledes', ['neste gang', 'annerledes', 'bedre', 'ville'])],
              ['Prosjektet startet fordi …', 'Først kartla vi …', '… for at alle skulle …', '… så … at vi måtte …', 'Resultatet ble …', 'Neste gang vil jeg …'],
              [('Oppgaveløsning', 'Alle fire punktene: idé, steg, resultat, hva du ville gjort annerledes.', 2, 'points',
                ['Svarer ikke på oppgaven.', 'Ett–to punkter.', 'Tre punkter, eller fire svært kort.', 'Alle fire punktene, konkret og med eksempler.']),
               ('Struktur og sammenheng', 'Tre avsnitt (idé, steg, vurdering), tydelig rekkefølge, minst to bindeord som likevel, derfor, i tillegg.', 1, 'paragraphs',
                ['Ingen avsnitt; setningene henger ikke sammen.', 'Ett–to avsnitt; bare «og», «men», «så» mellom setningene.',
                 'Tre avsnitt og ett bindeord til, riktig brukt.', 'Tre tydelige avsnitt og minst to slike bindeord, med riktig ordstilling etter dem.']),
               ('Språklig korrekthet', 'Formål og følge: for å, for at, slik at, så … at — med riktig ordstilling.', 1, 'language',
                ['Ingen setning med formål eller følge; mange feil.', 'Én slik setning, eller flere med feil konjunksjon.',
                 'To slike setninger, riktig bygget; enkelte andre feil.', 'Tre eller flere, riktig valgt og riktig bygget; få andre feil.']),
               ('Ordforråd og rettskriving', 'Minst seks ord fra leksjonen; sammensatte ord i ett ord.', 1, 'lexis',
                ['Under tre ord fra leksjonen; mange skrivefeil.', 'Tre–fire ord fra leksjonen; flere sammensatte ord er delt.',
                 'Fem–seks ord fra leksjonen; enkelte skrivefeil.', 'Seks eller flere ord fra leksjonen, presist brukt; sammensatte ord skrevet riktig.'])],
              (120, 180), 10,
              'I fjor laget vi et bookingsystem for et lite treningssenter. Alt startet med en henvendelse fra eieren: Mange ringte for å bestille time, og telefonen var så opptatt at noen ga opp.\n\nFørst kartla vi problemet sammen med eieren. Så skrev vi noen enkle brukerhistorier for at alle skulle forstå hva systemet skulle gjøre. Etter tre uker var den første versjonen klar til testing. Vi fant ett unntak: Systemet viste en feilmelding hvis to kunder valgte samme time. Vi rettet feilen, og eieren godkjente løsningen. Likevel rullet vi den først ut til en liten andel av kundene. Senere utvidet vi til alle.\n\nNå er systemet i drift, og resultatet er tydelig: Ifølge eieren ringer telefonen mye mindre. Neste gang vil jeg snakke mer med kundene i starten, slik at vi forstår behovene deres bedre. Jeg vil også sette opp overvåkning med en gang, for at systemet skal varsle oss før kundene oppdager feilen.'),
    ]
    return {'4': building, '4b': purpose, '4c': words, '4r': closing}


def pending():
    return {'4D': [
        dictation('it-4d-dict', 'Diktat — leksjon 4', 'Диктант по словам урока 4: слушайте и записывайте по одному предложению.', [
            ('Alt startet med en henvendelse fra en kunde.', 'henvendelse — i ett ord, med «nv».', ['henvendelse']),
            ('Løsningen har fire akseptansekriterier.', 'akseptansekriterier — i ett ord, uten -s-.', ['akseptansekriterier']),
            ('Siden var så treg at mange avbrøt kjøpet.', 'avbrøt — preteritum av å avbryte.', ['avbrøt']),
            ('Kunden kan endre leveringsadressen selv.', 'leveringsadressen — i ett ord, med -s-.', ['leveringsadressen']),
            ('Teamet ruller ut endringen på fredag.', 'ruller — dobbel l; «rulle ut» i to ord.', ['ruller']),
        ]),
    ]}


def spans():
    """Expressions highlighted in the reader: sub-lesson → [(phrase as the text has it, when it is used)]."""
    return {
        '4A': [
            ('Hvis jeg har forstått deg riktig', 'Проверить, что поняли верно: дальше повторяете услышанное своими словами. После этой части глагол стоит сразу: «…, vet ingen …». Вместо deg — dere, det.'),
            ('avtaler et møte', 'Назначить встречу: å avtale et møte. Не «å gjøre et møte».'),
        ],
        '4B': [
            ('Mener du at', 'Уточнить мысль собеседника: «ты имеешь в виду, что …?». Дальше — ваш вариант того, что он хотел сказать.'),
            ('Ifølge', 'Назвать источник: «по словам …». После ifølge … глагол стоит сразу: «Ifølge Fjordhandel finnes …».'),
            ('Da er vi enige om at', 'Подвести итог договорённости перед тем, как идти дальше: «значит, мы договорились, что …».'),
        ],
        '4C': [
            ('får ansvar for', 'Получить участок работы: å få ansvar for. Уже отвечать за что-то — å ha ansvar for.'),
            ('som forventet', 'Как ожидалось: всё прошло так, как и должно.'),
            ('Så du mener at', 'Сделать вывод из сказанного и проверить его: «то есть ты хочешь сказать, что …?».'),
        ],
        '4D': [
            ('Bare for å være sikker', 'Переспросить вежливо, даже если ответ почти известен: «просто чтобы убедиться».'),
            ('på plass', 'Å ha noe på plass — чтобы что-то было готово и работало.'),
            ('Likevel', 'Вопреки сказанному: «всё же». Глагол стоит сразу после: «Likevel følger Taras med …».'),
        ],
    }


def unit():
    return {'vocab': vocab(), 'exercises': {**texts(), **grammar()}, 'pending': pending(), 'spans': spans()}


# ─── What only the author and the reviewer read ──────────────────────────────
AUTHORING = {
    'it-4b-write': {'words': ['brukerhistorie', 'akseptansekriterium', 'krav', 'handlekurv', 'visning', 'oppdatere'],
                    'grammar': 'G15 — «slik at» в истории, «for å» / «for at» в обосновании'},
    'it-4d-status': {'words': ['mener du at …?', 'hvis jeg har forstått … riktig', 'da er vi enige om at …', 'rulle ut', 'følge med på'],
                     'grammar': 'G15 — for å / for at / slik at / så … at; глаголы rulle ut, følge med på'},
    'it-4d-rep': {'repeat': 'лексика leksjon 1–3'},
    'it-g4-rep': {'repeat': 'грамматика leksjon 1–3 (G1 — косвенный вопрос, G2 — perfektum, G3 — пассив)'},
    'it-g4-essay': {'words': ['≥ 6 из: henvendelse', 'kartlegge', 'brukerhistorie', 'unntak', 'feilmelding', 'godkjenne',
                              'rulle ut', 'varsle', 'utvide', 'følge med på', 'drift'],
                    'grammar': 'G15 — минимум три предложения с for å / for at / slik at / så … at; G4 — сложные слова слитно'},
}

# ─── Atoms (see GRAMMAR_ATOMS, CATALOG, FOCUS, … in norsk_it_units.py) ───────
GRAMMAR_ATOMS = {
    '4': [
        ('noun-from-verb', 'Verb → substantiv: -ing / -ning', 'LEXIS',
         'Handlingen eller resultatet: å utvikle → utvikling, å løse → løsning.'),
        ('person-from-verb', 'Verb → person: -er', 'LEXIS',
         'Den som gjør handlingen: å utvikle → en utvikler, å lede → en leder.'),
        ('participle-adjective', 'Partisipp som adjektiv', 'GRAMMAR',
         'Partisippet bøyes som et adjektiv: et planlagt møte, avbrutte kjøp, den planlagte sprinten, det uventede '
         'problemet.'),
    ],
    '4b': [
        ('purpose-for-a', 'Formål: for å + infinitiv', 'GRAMMAR',
         'Samme person gjør begge deler: Kristian ringer for å avtale et møte — ikke bare «å» eller «for».'),
        ('purpose-for-at', 'Formål med nytt subjekt: for at … skal', 'GRAMMAR',
         'En annen person eller ting: Han skriver enkelt for at kunden skal forstå — ikke «for å kunden».'),
        ('result-sa-at', 'Følge: slik at, så … at', 'GRAMMAR',
         'Resultatet: API-et er endret slik at prisen vises tidlig. Grad: så treg at kunden måtte vente — ikke '
         '«så treg som».'),
    ],
    '4c': [
        ('compound-one-word', 'Sammensatte ord i ett ord', 'GRAMMAR',
         'krav + spesifikasjon → en kravspesifikasjon: i ett ord, og siste del bestemmer kjønnet.'),
        ('linking-s', 'Binde-s: leveringsadresse', 'GRAMMAR',
         'Etter -ing, -sjon og -het nesten alltid -s-: utviklingsmiljø. Etter -e og -er som regel ikke: brukerhistorie. '
         'Korte ord må læres: behovsanalyse, kravspesifikasjon.'),
        ('gender-by-ending', 'Ord på -ing er aldri intetkjønn', 'GRAMMAR',
         'en lansering, en løsning, en spesifikasjon — ikke «et lansering».'),
        ('particle-verbs', 'Verb med ut, til, med og opp', 'LEXIS',
         'rulle ut, legge til, koble til, finne ut, følge med på, følge opp: det lille ordet er en del av verbet.'),
    ],
}
# ─── Speech tasks (see SPEECH_TASKS in norsk_it_units.py) ────────────────────
SPEECH_TASKS = {
    'it-4d-status': [
        ('begrunne.handling', 'p1',
         'Sier at ikke alle kundene fikk endringen med en gang, og forklarer hvorfor det ble gjort slik.',
         'Sier hvem som fikk endringen, eller hva som ble gjort, men gir ingen grunn.'),
        ('forstaa.bekrefte', 'p2',
         'Sjekker først hva kunden mener, og svarer så på det.',
         'Sjekker hva kunden mener, men svarer ikke etterpå, eller sjekker først når svaret er gitt.'),
        ('forstaa.bekrefte', 'p3',
         'Sier med egne ord hva kunden ønsker, slik at kunden kan si om det er riktig forstått.',
         'Viser til ønsket, men så generelt at kunden ikke vet om det er forstått, eller gjentar bare kundens egne ord.'),
        ('forstaa.bekrefte', 'p4',
         'Oppsummerer hva de to er enige om å gjøre videre. Avtalen og neste steg kan være det samme.',
         'Sier hva som skjer videre, men ikke at det er noe de er enige om, eller sier at de er enige, uten å si om hva.'),
    ],
    'it-g4-essay': [
        ('fortelle.erfaringer', None,
         'Forteller om ett prosjekt fra start til resultat, slik at leseren kan følge stegene, og vurderer det: hva som var bra, '
         'eller hva som burde vært gjort annerledes.',
         'Stegene er med, men uten egen vurdering, eller fortellingen hopper over starten eller resultatet.'),
    ],
}
NO_SPEECH_TASK = {
    'it-4b-write': 'fast format (brukerhistorie og kriterier); begrunnelsen er bare én setning',
}
CATALOG = {
    '4:participle-adjective': 'nb:adjective.participle',
    '4b:purpose-for-a': 'nb:infinitive.purpose',
    '4b:purpose-for-at': 'nb:conjunction.for-at',
    '4b:result-sa-at': 'nb:conjunction.sa-at',
    '4c:compound-one-word': 'nb:word-formation.compounds',
    '4c:linking-s': 'nb:word-formation.linking-letter',
    '4c:gender-by-ending': 'nb:noun.gender-by-ending',
}
FOCUS = {
    'it-g4-mc': ['4:participle-adjective'],
    'it-g4b-mc': ['4b:purpose-for-a', '4b:purpose-for-at', '4b:result-sa-at', '1:subordinate-adverb'],
    'it-g4b-ss': ['4b:purpose-for-at', '4b:result-sa-at', '1:subordinate-adverb'],
    'it-g4b-err': ['4b:purpose-for-a', '4b:purpose-for-at', '4b:result-sa-at', '1:subordinate-adverb'],
    'it-g4c-err': ['4c:compound-one-word', '4c:linking-s', '4c:gender-by-ending'],
    'it-g4c-verbs': ['4c:particle-verbs'],
    'it-g4-rep': ['3:modal-s-passive', '3:bli-passive', '2:inversion', '1:lurte-pa-om', '1:subordinate-adverb'],
    'it-g4-essay': ['4b:purpose-for-a', '4b:purpose-for-at', '4b:result-sa-at'],
}
ITEM_TARGETS = {
    'it-g4-form': {
        's1': ['4:noun-from-verb'],
        's2': ['4:person-from-verb'],
        's3': ['4:noun-from-verb'],
        's4': ['4:person-from-verb'],
        's5': ['4:noun-from-verb'],
        's6': ['4:noun-from-verb'],
        's7': ['4:participle-adjective'],
        's8': ['4:participle-adjective'],
    },
    'it-g4c-sort': {f'i{n}': ['4c:linking-s'] for n in range(1, 11)},
    'it-g4c-build': {
        's1': ['4c:linking-s', '4c:compound-one-word'],
        's2': ['4c:linking-s', '4c:compound-one-word'],
        's3': ['4c:linking-s', '4c:compound-one-word'],
        's4': ['4c:compound-one-word'],
        's5': ['4c:compound-one-word'],
        's6': ['4c:compound-one-word'],
    },
    'it-g4c-verbgap': {f's{n}': ['4c:particle-verbs'] for n in range(1, 7)},
}
CONTEXT = {
    'it-4b-write': ['4b:result-sa-at', '4b:purpose-for-a', '4b:purpose-for-at'],
    'it-4d-status': ['4b:purpose-for-at', '4b:result-sa-at', '4c:particle-verbs'],
}
WORD_TARGETS = {
    'it-4b-gap': {'s5': '4B:ifølge'},
    'it-4c-gap': {'s3': '4C:få ansvar for'},
    'it-4d-gap': {'s6': '4D:likevel'},
    'it-4d-recall': {
        's3': '4D:bare for å være sikker',
        's4': '4A:hvis jeg har forstått … riktig',
        's5': '4B:da er vi enige om at …',
        's8': '4D:ha … på plass',
    },
}
