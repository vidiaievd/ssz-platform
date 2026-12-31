"""Leksjon 1 of «Norsk på jobb — IT» — Å søke jobb i IT-bransjen: what plan 102 added to it.

The leksjon was seeded before the authoring scripts existed: its first exercises and its word list
live in the JSON, and `patch_unit1` in norsk_it_units.py edits them in place. This file holds the rest:

    vocab_tail()   the unit's expressions, appended to the word lists (an item's id is its place in
                   the list, so nothing is ever put in front of what is there)
    1b             Grammatikk B1 — the infinitive and «at»
    1c             Ord og verb — people in -er and the particle verbs of the unit's texts
    1r             the essay, which belongs to no single rule
"""
from norsk_it_author import errors, gap, match, mc, other, write


def vocab_tail():
    return {
        '1A': [
            other('ta kontakt med', 'связаться с (кем-то)'),
            other('ha erfaring med', 'иметь опыт (в чём-то)'),
        ],
        '1B': [
            other('jeg er interessert i å …', 'мне интересно …, я хотел(а) бы …'),
            other('se fram til å …', 'с нетерпением ждать (чего-то)'),
            other('i stedet for', 'вместо'),
        ],
        '1C': [
            other('jeg er vant til å …', 'я привык(ла) …'),
            other('jeg er god til å …', 'у меня хорошо получается …'),
            other('takk for at …', 'спасибо, что …'),
            other('gi beskjed', 'сообщить, дать знать'),
        ],
        '1D': [
            other('i tillegg', 'кроме того, вдобавок'),
        ],
    }


def spans():
    """Expressions highlighted in the reader: sub-lesson → [(phrase as the text has it, when it is used)]."""
    return {
        '1A': [
            ('har erfaring med', 'Рассказать об опыте: å ha erfaring med + то, с чем вы работали. Предлог всегда med, не «i».'),
            ('Ta kontakt med', 'Предложить связаться: å ta kontakt med + человек. Часто в конце письма или объявления.'),
        ],
        '1B': [
            ('i stedet for', 'Вместо чего-то. Дальше существительное или å + глагол: «i stedet for å skrive».'),
            ('jeg er interessert i å', 'Вежливо сказать, чего вы хотите на работе. После i å — инфинитив. О предмете — просто i: «interessert i stillingen».'),
            ('Jeg ser fram til å', 'Обычная последняя фраза делового письма: «жду вашего ответа». После til å — инфинитив.'),
        ],
        '1C': [
            ('Takk for at', 'Поблагодарить за то, что кто-то сделал. После at — целое предложение: «Takk for at dere …».'),
            ('jeg er vant til å', 'Сказать, что для вас это привычно. После til å — инфинитив.'),
            ('Jeg er god til å', 'Назвать свою сильную сторону спокойно, без хвастовства. После til å — инфинитив.'),
            ('gir beskjed', 'Å gi beskjed — сообщить, когда что-то станет известно. Попросить: «Gi beskjed hvis …».'),
        ],
        '1D': [
            ('I tillegg', 'Добавить ещё один пункт: «кроме того». Глагол стоит сразу после: «I tillegg får du …».'),
        ],
    }


def expressions():
    """`it-1d-uttrykk`: the unit's expressions as answers. Placed in 1D by patch_unit1."""
    return match('it-1d-uttrykk', 'Что вы скажете? Соедините вопрос или ситуацию с подходящей фразой.', [
        ('Har du jobbet med SQL før?', 'Ja, jeg har erfaring med SQL fra forrige jobb.', '«Å ha erfaring med» — om det du har jobbet med.'),
        ('Klarer du å jobbe selvstendig?', 'Ja, jeg er vant til å planlegge dagen min selv.', '«Å være vant til å» — om det som er normalt for deg.'),
        ('Hva er du flink til?', 'Jeg er god til å finne feil i gammel kode.', '«God til å» — om en sterk side.'),
        ('Hvorfor vil du jobbe akkurat hos oss?', 'Jeg er interessert i å jobbe mer med Azure.', '«Interessert i å» — om det du har lyst til å gjøre.'),
        ('Intervjuet er slutt, og du vil takke.', 'Takk for at dere tok dere tid til å snakke med meg.', '«Takk for at» + en hel setning.'),
        ('Du skriver den siste setningen i søknaden.', 'Jeg ser fram til å høre fra dere.', 'En vanlig avslutning i en formell e-post.'),
    ], variant='pairs')


def grammar():
    infinitive = [
        mc('it-g1b-mc', 'å eller at?', 'Выберите единственно верный вариант: å + инфинитив или at + предложение.',
           'Velg det som er riktig i setningen.', [
               ('Etter en preposisjon', 'Jeg er interessert i ___ mer om sky.', ['å lære', 'lære', 'å lærer'], 0,
                'Preposisjon + å + infinitiv: interessert i å lære.', {1: 'Etter «i» mangler det «å».', 2: '«Lærer» er presens; etter «å» står infinitiv.'}),
               ('En takk', 'Takk ___ du tok deg tid til et intervju.', ['for at', 'for å', 'for'], 0,
                'En annen person (du) → for at + setning.', {1: 'Etter «for å» kan det ikke stå et subjekt (du).', 2: 'Foran en hel setning må «at» være med.'}),
               ('Etter et spørreord', 'Taras vet ikke hva ___ skrive i søknaden.', ['han skal', 'å', 'skal han'], 0,
                'Spørreord + subjekt + skal: hva han skal skrive.', {1: '«Hva å» finnes ikke på norsk.', 2: 'Leddsetning: subjektet står foran verbet.'}),
               ('Handlingen først', '___ CV-en tok hele kvelden.', ['Å skrive', 'Skrive', 'Skriver'], 0,
                'Når handlingen står først, trenger den «å»: Å skrive CV-en tok …'),
               ('Et råd', 'Husk å ___ for lange avsnitt.', ['ikke skrive', 'skrive ikke', 'ikke skriver'], 0,
                '«Ikke» står ved «å», foran infinitiven: å ikke skrive.', {1: '«Ikke» kan ikke stå etter infinitiven.'}),
               ('Etter «uten»', 'Taras sendte søknaden uten ___ den en gang til.', ['å lese', 'lese', 'at lese'], 0,
                'uten + å + infinitiv: uten å lese.', {2: 'Etter «at» må det stå en hel setning.'}),
           ], kind='grammar'),
        gap('it-g1b-gap', 'Впишите одно маленькое слово. Банка слов нет: чего не хватает — å, at, ikke, предлога, подлежащего или модального глагола?', [
            ('Silje er interessert [i] å vite mer om bakgrunnen hans.', 'Нужен предлог после interessert.', 'interessert i å + infinitiv.', [], 'предлог'),
            ('Taras er vant [til] å jobbe alene.', 'Нужен предлог после vant.', 'vant til å + infinitiv.', ['med'], 'предлог'),
            ('Han gikk ut av rommet uten [å] si ha det.', 'После uten — глагол в инфинитиве.', 'uten å + infinitiv.', [], 'å или at?'),
            ('Takk for [at] dere hadde tid til meg.', 'Дальше целое предложение с подлежащим dere.', 'for at + setning.', [], 'å или at?'),
            ('Teamet er fornøyd med [at] Taras takket ja.', 'Дальше целое предложение с подлежащим Taras.', 'med at + setning.', [], 'å или at?'),
            ('[Å] forhandle om lønn er vanlig i Norge.', 'Действие стоит первым — что нужно перед инфинитивом?', 'Å + infinitiv som subjekt.', [], 'å или at?'),
            ('Erik forklarer Taras hvordan [han] skal skrive en norsk CV.', 'После вопросительного слова нужно подлежащее.', 'hvordan + subjekt + skal — ikke «hvordan å skrive».',
             ['man'], 'он'),
            ('Taras skriver ned spørsmålene sine for [ikke] å glemme noe.', 'Нужно отрицание: чтобы не забыть.', 'for ikke å glemme (eller: for å ikke glemme).', [], 'не'),
            ('[Kunne] du vente et øyeblikk?', 'Вежливая просьба: глагол kan в прошедшей форме.', 'kan → kunne: høfligere, men det handler ikke om fortid.', [], 'kan → вежливее'),
            ('Jeg [vil] gjerne ha et svar før fredag.', 'Вежливое желание: модальный глагол + gjerne.', 'vil gjerne + infinitiv.', ['ville', 'skulle'], 'я бы хотел(а) — глагол перед gjerne'),
        ], free=True, title='å, at eller et annet lite ord?'),
        errors('it-g1b-err', 'В каждом предложении одна ошибка: å, at, место ikke или вопросительное слово. Найдите и исправьте её.',
               'То же лицо → предлог + å; другое лицо → предлог + at; после вопросительного слова — подлежащее; ikke стоит рядом с å.',
               'Infinitiv og «at» — finn feilen.', [
                   ('Søkeren er interessert i jobbe med sky.', 'Søkeren er interessert i å jobbe med sky.', 'Preposisjon + å + infinitiv.'),
                   ('Takk for du hjalp meg med søknaden.', 'Takk for at du hjalp meg med søknaden.', 'Ny person (du) → for at + setning.'),
                   ('Taras er usikker på hva å svare Silje.', 'Taras er usikker på hva han skal svare Silje.', 'Spørreord + subjekt + skal — ikke «hva å».',
                    ['Taras er usikker på hva han bør svare Silje.', 'Taras er usikker på hva han kan svare Silje.',
                     'Taras er usikker på hva han må svare Silje.', 'Taras er usikker på hva man skal svare Silje.']),
                   ('Skrive en god søknad tar tid.', 'Å skrive en god søknad tar tid.', 'Handlingen er subjekt: Å + infinitiv.',
                    ['Det å skrive en god søknad tar tid.', 'Det tar tid å skrive en god søknad.']),
                   ('Prøv å snakke ikke for fort på intervjuet.', 'Prøv å ikke snakke for fort på intervjuet.', '«Ikke» står ved «å», ikke etter infinitiven.',
                    ['Prøv ikke å snakke for fort på intervjuet.']),
               ]),
    ]
    words = [
        gap('it-g1c-person', 'Впишите, кто это делает: образуйте слово на -er от глагола в подсказке и поставьте его в нужную форму.', [
            ('Firmaet trenger to nye [utviklere].', 'Мн. число, неопределённая форма.', 'en utvikler — to utviklere.', [], 'å utvikle'),
            ('Tre [søkere] kommer til intervju denne uka.', 'Мн. число, неопределённая форма.', 'en søker — tre søkere.', ['jobbsøkere', 'arbeidssøkere'], 'å søke'),
            ('Silje jobber som [leder] for et lite team.', 'После «jobber som» — ед. число без артикля.', 'å lede → en leder; etter «som» uten artikkel.', ['teamleder'], 'å lede'),
            ('De femten [utviklerne] er fordelt på tre team.', 'Мн. число, определённая форма: de …', 'de femten utviklerne.', [], 'å utvikle'),
            ('Den forrige [arbeidsgiveren] til Taras var et utenlandsk firma.', 'Сложное слово, ед. число, определённая форма: den …',
             'arbeid + s + giver → den forrige arbeidsgiveren.', [], 'arbeid + å gi'),
            ('Hver [søker] må sende både CV og søknad.', 'После hver — ед. число.', 'hver søker.', ['jobbsøker', 'arbeidssøker'], 'å søke'),
        ], free=True, title='Hvem er det? Ord på -er', hint='en selger — selgeren — selgere — selgerne'),
        match('it-g1c-verbs', 'Соедините глагол с его значением.', [
            ('å lære opp', 'å vise en ny kollega hvordan jobben gjøres', 'Firmaet lærer opp nye utviklere.'),
            ('å stoppe opp', 'å slutte med det man gjør, et øyeblikk', 'Taras ser annonsen og stopper opp.'),
            ('å møte opp', 'å komme til et avtalt sted', 'Taras møter opp på kontoret.'),
            ('å korte ned', 'å gjøre en tekst mindre lang', 'Erik vil korte ned profilteksten.'),
            ('å lese gjennom', 'å lese alt, fra begynnelse til slutt', 'Erik leser gjennom søknaden.'),
            ('å takke ja', 'å si at man vil ha det man får tilbud om', 'Taras takker ja til stillingen.'),
        ], variant='pairs'),
        gap('it-g1c-verbgap', 'Вставьте глагол из банка. Маленькое слово после него уже стоит в предложении.', [
            ('Nordly Tech [lærer] opp nye kollegaer de første ukene.', 'Нужен глагол «… opp» — обучать.'),
            ('Teksten er for lang. Kan du [korte] den ned litt?', 'Нужен глагол «… ned» — сократить.'),
            ('Silje [leser] gjennom alle søknadene før hun ringer noen.', 'Нужен глагол «… gjennom» — прочитать целиком.'),
            ('Du må [møte] opp i resepsjonen klokka ni.', 'Нужен глагол «… opp» — прийти в назначенное место.'),
            ('Lønnen er god, så hun vil [takke] ja til tilbudet.', 'Нужен глагол «… ja» — принять предложение.'),
            ('Han leser fort, men [stopper] opp ved et vanskelig ord.', 'Нужен глагол «… opp» — остановиться на миг.'),
        ], distractors=['svarer', 'sende'], title='Verb med opp, ned, gjennom og ja'),
    ]
    closing = [
        write('it-g1-essay', 'essay', 'Эссе по теме урока (120–180 слов): как искать работу в IT в Норвегии и у вас на родине.',
              'Skriv en kort tekst (120–180 ord) i tre avsnitt.',
              'Hvordan søker man jobb i IT-bransjen i Norge, og hva er annerledes i hjemlandet ditt? Skriv om CV, søknad og intervju, sammenlign med ditt land, og gi et råd til en venn som skal søke jobb i Norge. Bruk minst seks ord fra leksjonen (for eksempel ferdighet, trives, hjemmekontor, smidig, kjennskap, lære opp, strukturere, code review, tilbakemelding) og minst to høflige konstruksjoner (kunne/ville, «jeg lurte på om», «jeg håpet på»). Bind teksten sammen med minst to bindeord, for eksempel i tillegg, i stedet for, derfor eller til slutt.',
              [('Hvordan man søker jobb i Norge: CV, søknad, intervju', ['CV', 'søknad', 'intervju']),
               ('Hva som er annerledes i hjemlandet ditt', ['i hjemlandet', 'i mitt land', 'annerledes', 'hos oss']),
               ('Hva du synes er vanskeligst, og hvorfor', ['vanskelig', 'fordi']),
               ('Et råd: hvordan spør man høflig om lønn eller hjemmekontor? Gi et eksempel.',
                ['lurte på om', 'håpet på', 'kunne', 'ville det være'])],
              ['I Norge er det vanlig å …', 'I hjemlandet mitt …', 'I tillegg …', '… i stedet for …',
               'Det vanskeligste for meg er …, fordi …', 'Mitt råd er …', 'For eksempel kan man si: «Jeg lurte på om …»'],
              [('Oppgaveløsning', 'Alle fire punktene, med egne eksempler og sammenligning.', 2, 'points',
                ['Svarer ikke på oppgaven.', 'Ett–to punkter, uten egne eksempler.', 'Tre punkter, eller fire uten sammenligning.',
                 'Alle fire punktene, konkret og med sammenligning.']),
               ('Struktur og sammenheng', 'Tre avsnitt (Norge, sammenligning, råd) og minst to bindeord som i tillegg, i stedet for, derfor, til slutt.', 1, 'paragraphs',
                ['Ingen avsnitt; setningene henger ikke sammen.', 'Ett–to avsnitt; bare «og», «men», «så» mellom setningene.',
                 'Tre avsnitt og ett slikt bindeord, riktig brukt.', 'Tre tydelige avsnitt og minst to slike bindeord, med riktig ordstilling etter dem.']),
               ('Språklig korrekthet', 'Rettskriving, ordstilling (V2, leddsetning), bøyning; høflige konstruksjoner i rådet.', 1, 'language',
                ['Mange feil i stavemåte og ordstilling; vanskelig å forstå.', 'Gjennomgående feil i V2/leddsetning eller bøyning.',
                 'Enkelte feil som ikke hindrer forståelsen; minst én høflig konstruksjon.', 'Få feil; to eller flere høflige konstruksjoner brukt riktig.']),
               ('Ordforråd og rettskriving', 'Minst seks ord fra leksjonen brukt riktig; variasjon.', 1, 'lexis',
                ['Under tre ord fra leksjonen; mange skrivefeil.', 'Tre–fire ord fra leksjonen; flere skrivefeil.',
                 'Fem–seks ord fra leksjonen; enkelte skrivefeil.', 'Seks eller flere ord fra leksjonen, presist brukt; nesten ingen skrivefeil.'])],
              (120, 180), 10,
              'I Norge søker man ofte jobb via Finn.no. En norsk CV er kort, gjerne bare én side, med kulepunkter i stedet for lange avsnitt. I søknaden bør man være konkret og nøktern: Arbeidsgivere vil se ferdigheter og resultater, ikke skryt. På intervjuet er tonen uformell, men man bør være godt forberedt.\n\nI hjemlandet mitt er CV-en ofte lengre, og mange legger ved bilde. I tillegg er intervjuet mer formelt, og man snakker sjelden om lønn. Det vanskeligste for meg i Norge er derfor å forhandle, fordi jeg er redd for å virke frekk.\n\nMitt råd til en venn er å søke uansett, selv om norsken ikke er perfekt. Mange firmaer lærer deg opp, og de fleste team jobber smidig og trives med code review og tilbakemelding. Hvis du vil ha hjemmekontor, kan du si: «Jeg lurte på om det ville være mulig å jobbe hjemmefra to dager i uka?» Og om lønn: «Jeg håpet på noe nærmere 600 000.»'),
    ]
    return {'1b': infinitive, '1c': words, '1r': closing}


def unit():
    return {'vocab_tail': vocab_tail(), 'exercises': grammar(), 'spans': spans()}


# ─── What only the author and the reviewer read ──────────────────────────────
AUTHORING = {
    'it-1c-interview': {'words': ['ha erfaring med', 'være vant til å', 'være god til å', 'sette pris på'],
                        'grammar': 'G16 — предлог + å: vant til å, god til å'},
    'it-g1-essay': {'words': ['≥ 6 из: ferdighet', 'trives', 'hjemmekontor', 'smidig', 'kjennskap', 'lære opp',
                              'strukturere', 'code review', 'arbeidsflyt', 'vedlikeholde'],
                    'grammar': 'G1 — минимум две вежливые конструкции в пункте «råd»; минимум две связки (i tillegg, i stedet for …)'},
}

# ─── Speech tasks (see SPEECH_TASKS in norsk_it_units.py) ────────────────────
SPEECH_TASKS = {
    'it-1b-write': [
        ('fortelle.kompetanse', None,
         'Leseren får vite hva søkeren kan: rolle eller bakgrunn og minst to konkrete ferdigheter, oppgaver eller resultater.',
         'Noe av dette er med, men rollen eller bakgrunnen mangler, eller det er færre enn to konkrete ting.'),
    ],
    'it-1c-interview': [
        ('fortelle.kompetanse', 'p1',
         'Forteller om egen jobb eller utdanning med minst én konkret opplysning, og sier hvorfor stillingen er interessant '
         'eller passer.',
         'Bare én av delene er med, eller alt er sagt i generelle ord.'),
        ('fortelle.kompetanse', 'p2',
         'Viser vilje til å lære og støtter det med noe konkret fra egen erfaring: noe som er kjent fra før, eller noe som er '
         'lært tidligere.',
         'Sier at det er greit eller interessant å lære nytt, men ikke noe konkret om seg selv.'),
        ('fortelle.kompetanse', 'p3',
         'Nevner minst én sterk side, så konkret at Silje forstår hva den betyr i arbeidet: en oppgave, et eksempel eller '
         'nytten for teamet.',
         'Nevner sterke sider, men bare som generelle egenskaper, uten å si hva de betyr i arbeidet.'),
        ('be.hoflig', 'p4',
         'Stiller minst ett konkret spørsmål om jobben, teamet eller firmaet, og formulerer det høflig.',
         'Spør om noe, men så generelt at Silje ikke vet hva hun skal svare, eller formulerer det som et krav.'),
    ],
    'it-1d-call': [
        ('be.hoflig', 'p1',
         'Ber høflig om høyere lønn eller om at tilbudet blir vurdert på nytt. Å si hvilken lønn man håpet på, teller også.',
         'Viser at lønnen ikke er høy nok, men sier ikke hva som er ønsket, eller stiller et direkte krav.'),
        ('avtale.sporre', 'p3',
         'Gjør det klart at datoen ikke passer, og foreslår selv et annet tidspunkt som Silje kan ta stilling til.',
         'Sier nei eller forklarer hvorfor det er vanskelig, men kommer ikke med noe eget forslag.'),
    ],
    'it-1d-write': [
        ('be.hoflig', None,
         'Ber høflig om å få oppstartsdatoen bekreftet skriftlig, slik at Silje forstår hva hun skal gjøre.',
         'Nevner oppstartsdatoen eller en bekreftelse, men det er uklart hva Silje skal gjøre, eller det er skrevet som et krav.'),
    ],
    'it-g1-essay': [
        ('mening.grunngi', None,
         'Egen mening kommer tydelig fram på minst ett punkt, for eksempel hva som er vanskeligst, og den er begrunnet.',
         'Egen mening er med, men uten grunn, eller grunnen forklarer ikke meningen.'),
    ],
}
NO_SPEECH_TASK = {
    'it-1a-speak': 'korte faktasvar fra teksten: muntlig forståelse, ikke en egen talehandling',
    'it-1d-call p2': 'svaret er bare ja eller nei til et tilbud',
}

# ─── Atoms (see GRAMMAR_ATOMS, CATALOG, FOCUS, … in norsk_it_units.py) ───────
GRAMMAR_ATOMS = {
    '1b': [
        ('preposition-infinitive', 'Preposisjon + å: interessert i å, uten å', 'GRAMMAR',
         'Samme person: preposisjon + å + infinitiv (interessert i å lære, vant til å jobbe, uten å lese) — ikke «interessert i lære».'),
        ('preposition-at', 'Preposisjon + at: takk for at', 'GRAMMAR',
         'En annen person: preposisjon + at + setning med eget subjekt (takk for at dere ville møte meg) — ikke «takk for dere …».'),
        ('infinitive-subject', 'Å + infinitiv først i setningen', 'GRAMMAR',
         'Handlingen er subjekt: Å forhandle er normalt i Norge — ikke «Forhandle er normalt».'),
        ('infinitive-negation', '«ikke» ved infinitiv', 'GRAMMAR',
         '«Ikke» står ved «å», ikke etter infinitiven: prøver å ikke håpe, for ikke å glemme (også: for å ikke glemme).'),
        ('question-word-clause', 'hva jeg skal — ikke «hva å»', 'GRAMMAR',
         'Etter et spørreord kommer subjekt + skal/kan/bør: Han vet ikke hva han skal si — ikke «hva å si».'),
    ],
    '1c': [
        ('er-noun-forms', 'Personer på -er: utvikler, utviklere, utviklerne', 'GRAMMAR',
         'en utvikler — utvikleren — utviklere — utviklerne; ikke «utviklerer».'),
        ('person-words', 'Hvem gjør jobben? søker, leder, arbeidsgiver', 'LEXIS',
         'å søke → en søker, å lede → en leder, å eie → en produkteier, å gi → en arbeidsgiver.'),
        ('particle-verbs-opp-ned', 'Verb med opp, ned, gjennom og ja', 'LEXIS',
         'lære opp, stoppe opp, møte opp, korte ned, lese gjennom, takke ja: det lille ordet er en del av verbet.'),
    ],
}
CATALOG = {
    '1b:preposition-infinitive': 'nb:infinitive.after-preposition',
    '1b:preposition-at': 'nb:preposition.before-at',
    '1b:infinitive-subject': 'nb:infinitive.as-subject',
    '1b:infinitive-negation': 'nb:infinitive.negation',
    '1b:question-word-clause': 'nb:infinitive.no-question-word',
    '1c:er-noun-forms': 'nb:noun.plural-of-er-nouns',
}
FOCUS = {
    'it-g1b-mc': ['1b:preposition-infinitive', '1b:preposition-at', '1b:question-word-clause', '1b:infinitive-subject',
                  '1b:infinitive-negation'],
    'it-g1b-err': ['1b:preposition-infinitive', '1b:preposition-at', '1b:question-word-clause', '1b:infinitive-subject',
                   '1b:infinitive-negation'],
    'it-g1c-verbs': ['1c:particle-verbs-opp-ned'],
    'it-g1-essay': ['1:polite-modal', '1:lurte-pa-om', '1:softening-phrases'],
}
ITEM_TARGETS = {
    'it-g1b-gap': {
        's1': ['1b:preposition-infinitive'],
        's2': ['1b:preposition-infinitive'],
        's3': ['1b:preposition-infinitive'],
        's4': ['1b:preposition-at'],
        's5': ['1b:preposition-at'],
        's6': ['1b:infinitive-subject'],
        's7': ['1b:question-word-clause'],
        's8': ['1b:infinitive-negation'],
        's9': ['1:polite-modal'],
        's10': ['1:polite-modal'],
    },
    'it-g1c-person': {f's{n}': ['1c:er-noun-forms', '1c:person-words'] for n in range(1, 7)},
    'it-g1c-verbgap': {f's{n}': ['1c:particle-verbs-opp-ned'] for n in range(1, 7)},
}
CONTEXT = {
    'it-1c-interview': ['1b:preposition-infinitive'],
}
WORD_TARGETS = {
    'it-1d-recall': {
        's5': '1C:jeg er vant til å …',
        's6': '1B:jeg er interessert i å …',
        's7': '1A:ta kontakt med',
        's8': '1C:gi beskjed',
    },
}
