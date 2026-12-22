// The Norwegian (bokmål) grammar catalogue (plan 101, session G1).
//
// DRAFT until the owner approves the list, the keys and the levels (plan 101, step 3).
//
// What is in: the core sentence patterns of the language, and every fact the written courses
// teach (seeded or not) that a learner can get wrong on its own. What is out: anything learnt
// word by word (gender, strong verbs, irregular forms, what `bør` or `dessuten` means, which
// suffix a noun takes) — knowing `tok` says nothing about `skrev`, so such atoms stay in their
// course (decision Р12) — and style or composition, which no single answer proves.

import type { GrammarCatalogSeed } from './types.js';

export const NB_GRAMMAR_CATALOG: GrammarCatalogSeed = {
  language: 'nb',
  topics: [
    {
      slug: 'noun',
      category: 'NOUNS',
      titles: {
        en: 'Nouns',
        nb: 'Substantiv',
        ru: 'Существительное',
        uk: 'Іменник',
      },
      atoms: [
        {
          slug: 'definite-singular',
          level: 'A1',
          texts: {
            en: {
              title: 'Definite singular',
              summary: '«The» is an ending, not a separate word: bilen, boka, huset.',
            },
            nb: {
              title: 'Bestemt form entall',
              summary: 'Bestemt form lages med endelse: bilen, boka, huset.',
            },
            ru: {
              title: 'Определённая форма, единственное число',
              summary: 'Определённость выражается окончанием: bilen, boka, huset.',
            },
            uk: {
              title: 'Означена форма, однина',
              summary: 'Означеність виражається закінченням: bilen, boka, huset.',
            },
          },
        },
        {
          slug: 'indefinite-plural',
          level: 'A1',
          texts: {
            en: {
              title: 'Indefinite plural',
              summary: 'Usually -er; short neuter nouns take no ending: biler, jenter, but hus.',
            },
            nb: {
              title: 'Ubestemt form flertall',
              summary:
                'Vanligvis -er; korte intetkjønnsord får ingen endelse: biler, jenter, men hus.',
            },
            ru: {
              title: 'Неопределённая форма, множественное число',
              summary:
                'Обычно -er; короткие слова среднего рода остаются без окончания: biler, jenter, но hus.',
            },
            uk: {
              title: 'Неозначена форма, множина',
              summary:
                'Зазвичай -er; короткі слова середнього роду не мають закінчення: biler, jenter, але hus.',
            },
          },
        },
        {
          slug: 'definite-plural',
          level: 'A2',
          texts: {
            en: {
              title: 'Definite plural',
              summary: 'The ending -ene (or -a in the neuter): bilene, husene, barna.',
            },
            nb: {
              title: 'Bestemt form flertall',
              summary: 'Endelsen -ene (eller -a i intetkjønn): bilene, husene, barna.',
            },
            ru: {
              title: 'Определённая форма, множественное число',
              summary: 'Окончание -ene (в среднем роде бывает -a): bilene, husene, barna.',
            },
            uk: {
              title: 'Означена форма, множина',
              summary: 'Закінчення -ene (у середньому роді буває -a): bilene, husene, barna.',
            },
          },
        },
        {
          slug: 'definite-or-indefinite',
          level: 'A1',
          texts: {
            en: {
              title: 'Choosing the definite or the indefinite form',
              summary:
                'New — indefinite, already known — definite: Jeg leier en leilighet. Leiligheten er liten.',
            },
            nb: {
              title: 'Valg mellom bestemt og ubestemt form',
              summary:
                'Nytt – ubestemt, kjent – bestemt: Jeg leier en leilighet. Leiligheten er liten.',
            },
            ru: {
              title: 'Выбор определённой или неопределённой формы',
              summary:
                'Новое — неопределённая форма, уже известное — определённая: Jeg leier en leilighet. Leiligheten er liten.',
            },
            uk: {
              title: 'Вибір означеної чи неозначеної форми',
              summary:
                'Нове — неозначена форма, уже відоме — означена: Jeg leier en leilighet. Leiligheten er liten.',
            },
          },
        },
        {
          slug: 'double-definiteness',
          level: 'A2',
          texts: {
            en: {
              title: 'Double definiteness',
              summary:
                'With an adjective, «the» is said twice — before it and in the ending: det store huset.',
            },
            nb: {
              title: 'Dobbel bestemthet',
              summary:
                'Foran adjektiv markeres bestemthet to ganger: det store huset, den nye bilen.',
            },
            ru: {
              title: 'Двойная определённость',
              summary:
                'С прилагательным определённость выражается дважды — словом den/det/de и окончанием: det store huset.',
            },
            uk: {
              title: 'Подвійна означеність',
              summary:
                'З прикметником означеність виражається двічі — словом den/det/de і закінченням: det store huset.',
            },
          },
        },
      ],
    },
    {
      slug: 'possessive',
      category: 'PRONOUNS',
      titles: {
        en: 'Possession',
        nb: 'Eiendom',
        ru: 'Принадлежность',
        uk: 'Належність',
      },
      atoms: [
        {
          slug: 'placement',
          level: 'A1',
          texts: {
            en: {
              title: 'bilen min or min bil',
              summary:
                'After the noun — definite form: bilen min. Before it — indefinite: min bil.',
            },
            nb: {
              title: 'bilen min eller min bil',
              summary: 'Etter substantivet – bestemt form: bilen min. Foran – ubestemt: min bil.',
            },
            ru: {
              title: 'bilen min или min bil',
              summary:
                'После существительного — определённая форма: bilen min. Перед ним — неопределённая: min bil.',
            },
            uk: {
              title: 'bilen min чи min bil',
              summary:
                'Після іменника — означена форма: bilen min. Перед ним — неозначена: min bil.',
            },
          },
        },
        {
          slug: 'reflexive-sin',
          level: 'A2',
          texts: {
            en: {
              title: 'sin / si / sitt / sine or hans / hennes / deres',
              summary:
                'The owner is the subject — sin: Per tok boka si (his own). Someone else’s — Per tok boka hans.',
            },
            nb: {
              title: 'sin / si / sitt / sine eller hans / hennes / deres',
              summary:
                'Eieren er subjektet – sin: Per tok boka si (sin egen). En annens – Per tok boka hans.',
            },
            ru: {
              title: 'sin / si / sitt / sine или hans / hennes / deres',
              summary:
                'Владелец — подлежащее: sin. Per tok boka si — свою; Per tok boka hans — чужую.',
            },
            uk: {
              title: 'sin / si / sitt / sine чи hans / hennes / deres',
              summary: 'Власник — підмет: sin. Per tok boka si — свою; Per tok boka hans — чужу.',
            },
          },
        },
        {
          slug: 'genitive',
          level: 'A2',
          texts: {
            en: {
              title: 'Genitive -s and the phrases with til / på',
              summary:
                'guttens sykkel = sykkelen til gutten; husets tak = taket på huset. No apostrophe.',
            },
            nb: {
              title: 'Genitiv med -s og uttrykk med til / på',
              summary:
                'guttens sykkel = sykkelen til gutten; husets tak = taket på huset. Uten apostrof.',
            },
            ru: {
              title: 'Генитив на -s и обороты с til / på',
              summary:
                'guttens sykkel = sykkelen til gutten; husets tak = taket på huset. Апострофа нет.',
            },
            uk: {
              title: 'Генітив на -s і звороти з til / på',
              summary:
                'guttens sykkel = sykkelen til gutten; husets tak = taket på huset. Апострофа немає.',
            },
          },
        },
      ],
    },
    {
      slug: 'pronoun',
      category: 'PRONOUNS',
      titles: {
        en: 'Pronouns',
        nb: 'Pronomen',
        ru: 'Местоимения',
        uk: 'Займенники',
      },
      atoms: [
        {
          slug: 'object-form',
          level: 'A1',
          texts: {
            en: {
              title: 'Object form: meg, deg, henne, dem',
              summary: 'Hun hjelper meg. Jeg ser henne. — not «Hun hjelper jeg».',
            },
            nb: {
              title: 'Objektsform: meg, deg, henne, dem',
              summary: 'Hun hjelper meg. Jeg ser henne. – ikke «Hun hjelper jeg».',
            },
            ru: {
              title: 'Форма дополнения: meg, deg, henne, dem',
              summary: 'Hun hjelper meg. Jeg ser henne. — не «Hun hjelper jeg».',
            },
            uk: {
              title: 'Форма додатка: meg, deg, henne, dem',
              summary: 'Hun hjelper meg. Jeg ser henne. — не «Hun hjelper jeg».',
            },
          },
        },
        {
          slug: 'den-or-det',
          level: 'A1',
          texts: {
            en: {
              title: '«It»: den or det',
              summary: 'By the gender of the noun: bilen → den, huset → det.',
            },
            nb: {
              title: 'den eller det om ting',
              summary: 'Etter kjønnet på substantivet: bilen → den, huset → det.',
            },
            ru: {
              title: 'den или det о предметах',
              summary: 'По роду существительного: bilen → den, huset → det.',
            },
            uk: {
              title: 'den чи det про предмети',
              summary: 'За родом іменника: bilen → den, huset → det.',
            },
          },
        },
        {
          slug: 'reflexive',
          level: 'A2',
          texts: {
            en: {
              title: 'Verbs with meg / deg / seg',
              summary: 'The pronoun follows the subject: Jeg føler meg bra. Han føler seg syk.',
            },
            nb: {
              title: 'Refleksive verb: meg / deg / seg',
              summary: 'Pronomenet følger subjektet: Jeg føler meg bra. Han føler seg syk.',
            },
            ru: {
              title: 'Возвратные глаголы: meg / deg / seg',
              summary: 'Местоимение меняется по лицу: Jeg føler meg bra. Han føler seg syk.',
            },
            uk: {
              title: 'Зворотні дієслова: meg / deg / seg',
              summary: 'Займенник змінюється за особою: Jeg føler meg bra. Han føler seg syk.',
            },
          },
        },
        {
          slug: 'noen-or-noe',
          level: 'A2',
          texts: {
            en: {
              title: 'noen or noe',
              summary: 'What can be counted — noen: noen spørsmål. What cannot — noe: noe vann.',
            },
            nb: {
              title: 'noen eller noe',
              summary:
                'Det som kan telles – noen: noen spørsmål. Det som ikke kan telles – noe: noe vann.',
            },
            ru: {
              title: 'noen или noe',
              summary: 'Исчисляемое — noen: noen spørsmål. Неисчисляемое — noe: noe vann.',
            },
            uk: {
              title: 'noen чи noe',
              summary: 'Злічуване — noen: noen spørsmål. Незлічуване — noe: noe vann.',
            },
          },
        },
        {
          slug: 'man',
          level: 'A2',
          texts: {
            en: {
              title: 'man: people in general',
              summary: '«You», «one», «people»: Man må bestille time.',
            },
            nb: {
              title: 'man: folk generelt',
              summary: 'Når det gjelder alle eller hvem som helst: Man må bestille time.',
            },
            ru: {
              title: 'man: люди вообще',
              summary: 'Когда речь о любом человеке: Man må bestille time — «нужно записаться».',
            },
            uk: {
              title: 'man: люди взагалі',
              summary: 'Коли йдеться про будь-кого: Man må bestille time — «треба записатися».',
            },
          },
        },
        {
          slug: 'ingen-or-ikke-noen',
          level: 'B1',
          texts: {
            en: {
              title: 'ingen or ikke … noen',
              summary:
                'With two verbs only ikke … noen works: Jeg har ingen venner her. Jeg har ikke møtt noen.',
            },
            nb: {
              title: 'ingen eller ikke … noen',
              summary:
                'Med to verb brukes ikke … noen: Jeg har ingen venner her. Jeg har ikke møtt noen.',
            },
            ru: {
              title: 'ingen или ikke … noen',
              summary:
                'Если глаголов два, только ikke … noen: Jeg har ingen venner her. Jeg har ikke møtt noen.',
            },
            uk: {
              title: 'ingen чи ikke … noen',
              summary:
                'Якщо дієслів два, лише ikke … noen: Jeg har ingen venner her. Jeg har ikke møtt noen.',
            },
          },
        },
      ],
    },
    {
      slug: 'adjective',
      category: 'ADJECTIVES',
      titles: {
        en: 'Adjectives',
        nb: 'Adjektiv',
        ru: 'Прилагательное',
        uk: 'Прикметник',
      },
      atoms: [
        {
          slug: 'indefinite-agreement',
          level: 'A1',
          texts: {
            en: {
              title: 'Agreement in the indefinite form',
              summary: 'en fin bil, et fint hus, fine biler: -t in the neuter, -e in the plural.',
            },
            nb: {
              title: 'Samsvar i ubestemt form',
              summary: 'en fin bil, et fint hus, fine biler: -t i intetkjønn, -e i flertall.',
            },
            ru: {
              title: 'Согласование в неопределённой форме',
              summary:
                'en fin bil, et fint hus, fine biler: -t в среднем роде, -e во множественном числе.',
            },
            uk: {
              title: 'Узгодження в неозначеній формі',
              summary: 'en fin bil, et fint hus, fine biler: -t у середньому роді, -e у множині.',
            },
          },
        },
        {
          slug: 'definite-form',
          level: 'A2',
          texts: {
            en: {
              title: 'Definite form of the adjective: -e',
              summary:
                'After den / det / de the adjective ends in -e in every gender: den fine bilen, det fine huset.',
            },
            nb: {
              title: 'Bestemt form av adjektiv: -e',
              summary:
                'Etter den / det / de får adjektivet -e i alle kjønn: den fine bilen, det fine huset.',
            },
            ru: {
              title: 'Определённая форма прилагательного: -e',
              summary:
                'После den / det / de прилагательное получает -e в любом роде: den fine bilen, det fine huset.',
            },
            uk: {
              title: 'Означена форма прикметника: -e',
              summary:
                'Після den / det / de прикметник має -e в будь-якому роді: den fine bilen, det fine huset.',
            },
          },
        },
        {
          slug: 'comparison',
          level: 'A2',
          texts: {
            en: {
              title: 'Comparison: -ere / -est or mer / mest',
              summary:
                'Short adjectives take endings, long ones take mer / mest: finere, but mer interessant.',
            },
            nb: {
              title: 'Gradbøying: -ere / -est eller mer / mest',
              summary:
                'Korte adjektiv får endelse, lange får mer / mest: finere, men mer interessant.',
            },
            ru: {
              title: 'Степени сравнения: -ere / -est или mer / mest',
              summary:
                'Короткие прилагательные — с окончанием, длинные — с mer / mest: finere, но mer interessant.',
            },
            uk: {
              title: 'Ступені порівняння: -ere / -est чи mer / mest',
              summary:
                'Короткі прикметники — із закінченням, довгі — з mer / mest: finere, але mer interessant.',
            },
          },
        },
        {
          slug: 'superlative-definite',
          level: 'A2',
          texts: {
            en: {
              title: 'Superlative with den / det / de: -e',
              summary: 'den billigste løsningen, but Løsningen er billigst.',
            },
            nb: {
              title: 'Superlativ etter den / det / de: -e',
              summary: 'den billigste løsningen, men Løsningen er billigst.',
            },
            ru: {
              title: 'Превосходная степень после den / det / de: -e',
              summary: 'den billigste løsningen, но Løsningen er billigst.',
            },
            uk: {
              title: 'Найвищий ступінь після den / det / de: -e',
              summary: 'den billigste løsningen, але Løsningen er billigst.',
            },
          },
        },
        {
          slug: 'as-or-than',
          level: 'A2',
          texts: {
            en: {
              title: 'like … som and … enn',
              summary: 'Equal — like stor som, different — større enn.',
            },
            nb: {
              title: 'like … som og … enn',
              summary: 'Likt – like stor som, ulikt – større enn.',
            },
            ru: {
              title: 'like … som и … enn',
              summary: 'Одинаково — like stor som, по-разному — større enn.',
            },
            uk: {
              title: 'like … som і … enn',
              summary: 'Однаково — like stor som, по-різному — større enn.',
            },
          },
        },
        {
          slug: 'participle',
          level: 'B1',
          texts: {
            en: {
              title: 'Participle as an adjective',
              summary:
                'It agrees with the noun: et stengt vindu, stengte dører. Forms in -ende do not change: en spennende bok.',
            },
            nb: {
              title: 'Partisipp som adjektiv',
              summary:
                'Det bøyes etter substantivet: et stengt vindu, stengte dører. Former på -ende bøyes ikke: en spennende bok.',
            },
            ru: {
              title: 'Причастие как прилагательное',
              summary:
                'Согласуется с существительным: et stengt vindu, stengte dører. Формы на -ende не меняются: en spennende bok.',
            },
            uk: {
              title: 'Дієприкметник як прикметник',
              summary:
                'Узгоджується з іменником: et stengt vindu, stengte dører. Форми на -ende не змінюються: en spennende bok.',
            },
          },
        },
        {
          slug: 'as-noun',
          level: 'B1',
          texts: {
            en: {
              title: 'Adjective instead of a noun',
              summary: 'de unge — young people, det viktigste — the main thing.',
            },
            nb: {
              title: 'Adjektiv brukt som substantiv',
              summary: 'de unge = unge mennesker, det viktigste = den viktigste saken.',
            },
            ru: {
              title: 'Прилагательное вместо существительного',
              summary: 'de unge — молодые люди, det viktigste — самое важное.',
            },
            uk: {
              title: 'Прикметник замість іменника',
              summary: 'de unge — молоді люди, det viktigste — найважливіше.',
            },
          },
        },
        {
          slug: 'extended-participle',
          level: 'C1',
          texts: {
            en: {
              title: 'Long participle phrase before the noun',
              summary:
                'Legal and formal writing: de i fjor vedtatte endringene = endringene som ble vedtatt i fjor.',
            },
            nb: {
              title: 'Utvidet partisipp foran substantivet',
              summary:
                'Juridisk og formell stil: de i fjor vedtatte endringene = endringene som ble vedtatt i fjor.',
            },
            ru: {
              title: 'Причастный оборот перед существительным',
              summary:
                'Официальный стиль: de i fjor vedtatte endringene = endringene som ble vedtatt i fjor.',
            },
            uk: {
              title: 'Дієприкметниковий зворот перед іменником',
              summary:
                'Офіційний стиль: de i fjor vedtatte endringene = endringene som ble vedtatt i fjor.',
            },
          },
        },
      ],
    },
    {
      slug: 'adverb',
      category: 'ADVERBS',
      titles: {
        en: 'Adverbs',
        nb: 'Adverb',
        ru: 'Наречия',
        uk: 'Прислівники',
      },
      atoms: [
        {
          slug: 'from-adjective',
          level: 'A2',
          texts: {
            en: {
              title: 'Adverbs from adjectives: -t',
              summary: 'How it is done: Hun synger pent. De jobber raskt.',
            },
            nb: {
              title: 'Adverb av adjektiv: -t',
              summary: 'Hvordan noe gjøres: Hun synger pent. De jobber raskt.',
            },
            ru: {
              title: 'Наречие от прилагательного: -t',
              summary: 'Как что-то делают: Hun synger pent. De jobber raskt.',
            },
            uk: {
              title: 'Прислівник від прикметника: -t',
              summary: 'Як щось роблять: Hun synger pent. De jobber raskt.',
            },
          },
        },
        {
          slug: 'comparison',
          level: 'A2',
          texts: {
            en: {
              title: 'Comparison of adverbs',
              summary: 'Hun jobber raskere enn meg. Han løper raskest. — no den and no -e.',
            },
            nb: {
              title: 'Gradbøying av adverb',
              summary: 'Hun jobber raskere enn meg. Han løper raskest. – uten den og uten -e.',
            },
            ru: {
              title: 'Степени сравнения наречий',
              summary: 'Hun jobber raskere enn meg. Han løper raskest. — без den и без -e.',
            },
            uk: {
              title: 'Ступені порівняння прислівників',
              summary: 'Hun jobber raskere enn meg. Han løper raskest. — без den і без -e.',
            },
          },
        },
        {
          slug: 'place-or-direction',
          level: 'A2',
          texts: {
            en: {
              title: 'hjemme or hjem, ute or ut',
              summary: 'Where — with -e, where to — without: Jeg er hjemme. Jeg går hjem.',
            },
            nb: {
              title: 'hjemme eller hjem, ute eller ut',
              summary: 'Sted – med -e, retning – uten: Jeg er hjemme. Jeg går hjem.',
            },
            ru: {
              title: 'hjemme или hjem, ute или ut',
              summary: 'Где — с -e, куда — без него: Jeg er hjemme. Jeg går hjem.',
            },
            uk: {
              title: 'hjemme чи hjem, ute чи ut',
              summary: 'Де — з -e, куди — без нього: Jeg er hjemme. Jeg går hjem.',
            },
          },
        },
      ],
    },
    {
      slug: 'preposition',
      category: 'PREPOSITIONS',
      titles: {
        en: 'Prepositions',
        nb: 'Preposisjoner',
        ru: 'Предлоги',
        uk: 'Прийменники',
      },
      atoms: [
        {
          slug: 'time',
          level: 'A2',
          texts: {
            en: {
              title: 'Time: i, for … siden, om',
              summary:
                'How long — i tre år; in the past — for tre år siden; in the future — om tre år.',
            },
            nb: {
              title: 'Tid: i, for … siden, om',
              summary:
                'Hvor lenge – i tre år; i fortida – for tre år siden; i framtida – om tre år.',
            },
            ru: {
              title: 'Время: i, for … siden, om',
              summary: 'Как долго — i tre år; тому назад — for tre år siden; через — om tre år.',
            },
            uk: {
              title: 'Час: i, for … siden, om',
              summary:
                'Як довго — i tre år; тому — for tre år siden; за (у майбутньому) — om tre år.',
            },
          },
        },
      ],
    },
    {
      slug: 'tense',
      category: 'TENSES',
      titles: {
        en: 'Tenses',
        nb: 'Verbets tider',
        ru: 'Времена глагола',
        uk: 'Часи дієслова',
      },
      atoms: [
        {
          slug: 'present-form',
          level: 'A1',
          texts: {
            en: {
              title: 'Present tense: -r',
              summary: 'One form for every person: jeg jobber, hun jobber, vi bor.',
            },
            nb: {
              title: 'Presens: -r',
              summary: 'Samme form i alle personer: jeg jobber, hun jobber, vi bor.',
            },
            ru: {
              title: 'Настоящее время: -r',
              summary: 'Одна форма для всех лиц: jeg jobber, hun jobber, vi bor.',
            },
            uk: {
              title: 'Теперішній час: -r',
              summary: 'Одна форма для всіх осіб: jeg jobber, hun jobber, vi bor.',
            },
          },
        },
        {
          slug: 'ongoing',
          level: 'A2',
          texts: {
            en: {
              title: 'Happening right now: sitter og …, holder på å …',
              summary: 'Hun sitter og leser. Jeg holder på å lage mat.',
            },
            nb: {
              title: 'Pågående handling: sitter og …, holder på å …',
              summary: 'Hun sitter og leser. Jeg holder på å lage mat.',
            },
            ru: {
              title: 'Действие в процессе: sitter og …, holder på å …',
              summary: 'Hun sitter og leser. Jeg holder på å lage mat.',
            },
            uk: {
              title: 'Дія в процесі: sitter og …, holder på å …',
              summary: 'Hun sitter og leser. Jeg holder på å lage mat.',
            },
          },
        },
        {
          slug: 'preterite-weak',
          level: 'A2',
          texts: {
            en: {
              title: 'Preterite of weak verbs',
              summary: 'Four patterns: jobbet, spiste, levde, bodde.',
            },
            nb: {
              title: 'Preteritum av svake verb',
              summary: 'Fire mønstre: jobbet, spiste, levde, bodde.',
            },
            ru: {
              title: 'Претеритум слабых глаголов',
              summary: 'Четыре модели: jobbet, spiste, levde, bodde.',
            },
            uk: {
              title: 'Претеритум слабких дієслів',
              summary: 'Чотири моделі: jobbet, spiste, levde, bodde.',
            },
          },
        },
        {
          slug: 'perfect-form',
          level: 'A2',
          texts: {
            en: {
              title: 'Perfect: har + participle',
              summary:
                'har jobbet, har begynt, har sett — the participle, not the preterite: not «har begynte».',
            },
            nb: {
              title: 'Perfektum: har + partisipp',
              summary:
                'har jobbet, har begynt, har sett – partisipp, ikke preteritum: ikke «har begynte».',
            },
            ru: {
              title: 'Перфект: har + причастие',
              summary:
                'har jobbet, har begynt, har sett — причастие, а не претеритум: не «har begynte».',
            },
            uk: {
              title: 'Перфект: har + дієприкметник',
              summary:
                'har jobbet, har begynt, har sett — дієприкметник, а не претеритум: не «har begynte».',
            },
          },
        },
        {
          slug: 'perfect-or-preterite',
          level: 'A2',
          texts: {
            en: {
              title: 'Perfect or preterite',
              summary:
                'A named time — preterite: Jeg flyttet i 2019. Up to now — perfect: Jeg har bodd her i tre år.',
            },
            nb: {
              title: 'Perfektum eller preteritum',
              summary:
                'Bestemt tidspunkt – preteritum: Jeg flyttet i 2019. Fram til nå – perfektum: Jeg har bodd her i tre år.',
            },
            ru: {
              title: 'Перфект или претеритум',
              summary:
                'Названо время — претеритум: Jeg flyttet i 2019. До сих пор — перфект: Jeg har bodd her i tre år.',
            },
            uk: {
              title: 'Перфект чи претеритум',
              summary:
                'Названо час — претеритум: Jeg flyttet i 2019. Дотепер — перфект: Jeg har bodd her i tre år.',
            },
          },
        },
        {
          slug: 'pluperfect',
          level: 'B1',
          texts: {
            en: {
              title: 'Pluperfect: hadde + participle',
              summary: 'What happened before another past event: Da han kom, hadde vi spist.',
            },
            nb: {
              title: 'Pluskvamperfektum: hadde + partisipp',
              summary: 'Det som skjedde før noe annet i fortida: Da han kom, hadde vi spist.',
            },
            ru: {
              title: 'Плюсквамперфект: hadde + причастие',
              summary:
                'То, что случилось раньше другого события в прошлом: Da han kom, hadde vi spist.',
            },
            uk: {
              title: 'Плюсквамперфект: hadde + дієприкметник',
              summary:
                'Те, що сталося раніше за іншу подію в минулому: Da han kom, hadde vi spist.',
            },
          },
        },
        {
          slug: 'future-in-past',
          level: 'B2',
          texts: {
            en: {
              title: 'Future seen from the past: skulle, ville, kom til å',
              summary:
                'A plan or a guess made then: Møtet skulle begynne klokka ni. Vi trodde det ville ta to timer.',
            },
            nb: {
              title: 'Framtid i fortida: skulle, ville, kom til å',
              summary:
                'Plan eller antakelse den gangen: Møtet skulle begynne klokka ni. Vi trodde det ville ta to timer.',
            },
            ru: {
              title: 'Будущее в прошедшем: skulle, ville, kom til å',
              summary:
                'План или предположение тогда: Møtet skulle begynne klokka ni. Vi trodde det ville ta to timer.',
            },
            uk: {
              title: 'Майбутнє в минулому: skulle, ville, kom til å',
              summary:
                'План або припущення тоді: Møtet skulle begynne klokka ni. Vi trodde det ville ta to timer.',
            },
          },
        },
        {
          slug: 'future-choice',
          level: 'A2',
          texts: {
            en: {
              title: 'Talking about the future: skal, vil or kommer til å',
              summary:
                'A plan — skal; a guess — vil; a forecast from what you see — kommer til å: Det kommer til å regne.',
            },
            nb: {
              title: 'Framtid: skal, vil eller kommer til å',
              summary:
                'Plan – skal; antakelse – vil; prognose ut fra tegn – kommer til å: Det kommer til å regne.',
            },
            ru: {
              title: 'Будущее: skal, vil или kommer til å',
              summary:
                'План — skal; предположение — vil; прогноз по признакам — kommer til å: Det kommer til å regne.',
            },
            uk: {
              title: 'Майбутнє: skal, vil чи kommer til å',
              summary:
                'План — skal; припущення — vil; прогноз за ознаками — kommer til å: Det kommer til å regne.',
            },
          },
        },
        {
          slug: 'future-present',
          level: 'A2',
          texts: {
            en: {
              title: 'Present tense for the future',
              summary:
                'With a time expression the present is enough: Toget går klokka ti. Vi flytter på lørdag.',
            },
            nb: {
              title: 'Presens om framtid',
              summary:
                'Med tidsuttrykk holder det med presens: Toget går klokka ti. Vi flytter på lørdag.',
            },
            ru: {
              title: 'Настоящее время о будущем',
              summary:
                'Если время названо, хватает презенса: Toget går klokka ti. Vi flytter på lørdag.',
            },
            uk: {
              title: 'Теперішній час про майбутнє',
              summary:
                'Якщо час названо, вистачає презенса: Toget går klokka ti. Vi flytter på lørdag.',
            },
          },
        },
      ],
    },
    {
      slug: 'infinitive',
      category: 'VERBS',
      titles: {
        en: 'Infinitive',
        nb: 'Infinitiv',
        ru: 'Инфинитив',
        uk: 'Інфінітив',
      },
      atoms: [
        {
          slug: 'with-a',
          level: 'A1',
          texts: {
            en: {
              title: 'Infinitive with å',
              summary: 'After ordinary verbs and phrases: Jeg liker å lese. Det er gøy å reise.',
            },
            nb: {
              title: 'Infinitiv med å',
              summary: 'Etter vanlige verb og uttrykk: Jeg liker å lese. Det er gøy å reise.',
            },
            ru: {
              title: 'Инфинитив с å',
              summary: 'После обычных глаголов и оборотов: Jeg liker å lese. Det er gøy å reise.',
            },
            uk: {
              title: 'Інфінітив з å',
              summary: 'Після звичайних дієслів і зворотів: Jeg liker å lese. Det er gøy å reise.',
            },
          },
        },
        {
          slug: 'purpose',
          level: 'A2',
          texts: {
            en: {
              title: 'Purpose: for å',
              summary: 'Why you do it: Jeg jobber for å tjene penger. — not just «å tjene».',
            },
            nb: {
              title: 'Hensikt: for å',
              summary:
                'Hvorfor man gjør noe: Jeg jobber for å tjene penger. – ikke bare «å tjene».',
            },
            ru: {
              title: 'Цель: for å',
              summary: 'Зачем: Jeg jobber for å tjene penger. — не просто «å tjene».',
            },
            uk: {
              title: 'Мета: for å',
              summary: 'Навіщо: Jeg jobber for å tjene penger. — не просто «å tjene».',
            },
          },
        },
        {
          slug: 'after-preposition',
          level: 'B1',
          texts: {
            en: {
              title: 'Preposition + å',
              summary:
                'uten å spørre, interessert i å lære: the preposition stays, then å + infinitive.',
            },
            nb: {
              title: 'Preposisjon + å',
              summary:
                'uten å spørre, interessert i å lære: preposisjonen blir stående, så å + infinitiv.',
            },
            ru: {
              title: 'Предлог + å',
              summary:
                'uten å spørre, interessert i å lære: предлог сохраняется, за ним å + инфинитив.',
            },
            uk: {
              title: 'Прийменник + å',
              summary:
                'uten å spørre, interessert i å lære: прийменник зберігається, за ним å + інфінітив.',
            },
          },
        },
      ],
    },
    {
      slug: 'modal',
      category: 'VERBS',
      titles: {
        en: 'Modal verbs',
        nb: 'Modalverb',
        ru: 'Модальные глаголы',
        uk: 'Модальні дієслова',
      },
      atoms: [
        {
          slug: 'bare-infinitive',
          level: 'A1',
          texts: {
            en: {
              title: 'Modal verb + infinitive without å',
              summary: 'Jeg vil lære norsk. Du må hvile. — not «vil å lære».',
            },
            nb: {
              title: 'Modalverb + infinitiv uten å',
              summary: 'Jeg vil lære norsk. Du må hvile. – ikke «vil å lære».',
            },
            ru: {
              title: 'Модальный глагол + инфинитив без å',
              summary: 'Jeg vil lære norsk. Du må hvile. — не «vil å lære».',
            },
            uk: {
              title: 'Модальне дієслово + інфінітив без å',
              summary: 'Jeg vil lære norsk. Du må hvile. — не «vil å lære».',
            },
          },
        },
        {
          slug: 'polite',
          level: 'A2',
          texts: {
            en: {
              title: 'Polite requests: kunne, ville, vil gjerne',
              summary: 'The past form of a modal softens a request: Kunne du sende meg avtalen?',
            },
            nb: {
              title: 'Høflige forespørsler: kunne, ville, vil gjerne',
              summary:
                'Preteritum av modalverb gjør en forespørsel mykere: Kunne du sende meg avtalen?',
            },
            ru: {
              title: 'Вежливая просьба: kunne, ville, vil gjerne',
              summary:
                'Прошедшая форма модального глагола смягчает просьбу: Kunne du sende meg avtalen?',
            },
            uk: {
              title: 'Ввічливе прохання: kunne, ville, vil gjerne',
              summary:
                'Минула форма модального дієслова пом’якшує прохання: Kunne du sende meg avtalen?',
            },
          },
        },
        {
          slug: 'regret',
          level: 'B1',
          texts: {
            en: {
              title: 'burde / skulle ha + participle',
              summary: 'It should have been done but was not: Jeg burde ha tatt en pause.',
            },
            nb: {
              title: 'burde / skulle ha + partisipp',
              summary: 'Det var lurt, men det skjedde ikke: Jeg burde ha tatt en pause.',
            },
            ru: {
              title: 'burde / skulle ha + причастие',
              summary: 'Надо было, но не сделано: Jeg burde ha tatt en pause.',
            },
            uk: {
              title: 'burde / skulle ha + дієприкметник',
              summary: 'Треба було, але не зроблено: Jeg burde ha tatt en pause.',
            },
          },
        },
        {
          slug: 'epistemic',
          level: 'B2',
          texts: {
            en: {
              title: 'How sure you are: må, kan, bør',
              summary: 'A conclusion, not a duty: Han må ha glemt det. Det kan være en feil.',
            },
            nb: {
              title: 'Hvor sikker man er: må, kan, bør',
              summary: 'En slutning, ikke en plikt: Han må ha glemt det. Det kan være en feil.',
            },
            ru: {
              title: 'Степень уверенности: må, kan, bør',
              summary: 'Вывод, а не обязанность: Han må ha glemt det. Det kan være en feil.',
            },
            uk: {
              title: 'Ступінь упевненості: må, kan, bør',
              summary: 'Висновок, а не обов’язок: Han må ha glemt det. Det kan være en feil.',
            },
          },
        },
        {
          slug: 'hearsay-skal',
          level: 'B2',
          texts: {
            en: {
              title: 'skal ha + participle: «reportedly»',
              summary: 'You pass it on without confirming it: Han skal ha sagt opp.',
            },
            nb: {
              title: 'skal ha + partisipp: etter det som sies',
              summary: 'Man gjengir noe uten å bekrefte det: Han skal ha sagt opp.',
            },
            ru: {
              title: 'skal ha + причастие: «говорят, что»',
              summary: 'Передаём, но не подтверждаем: Han skal ha sagt opp.',
            },
            uk: {
              title: 'skal ha + дієприкметник: «кажуть, що»',
              summary: 'Передаємо, але не підтверджуємо: Han skal ha sagt opp.',
            },
          },
        },
      ],
    },
    {
      slug: 'passive',
      category: 'VOICE',
      titles: {
        en: 'Passive',
        nb: 'Passiv',
        ru: 'Пассив',
        uk: 'Пасив',
      },
      atoms: [
        {
          slug: 's-form',
          level: 'B1',
          texts: {
            en: {
              title: 's-passive',
              summary:
                'The verb takes -s, often in rules and routines: Avfallet sorteres. Oppgavene estimeres.',
            },
            nb: {
              title: 's-passiv',
              summary:
                'Verbet får -s, ofte i regler og rutiner: Avfallet sorteres. Oppgavene estimeres.',
            },
            ru: {
              title: 's-пассив',
              summary:
                'Глагол получает -s, часто в правилах и описаниях порядка: Avfallet sorteres.',
            },
            uk: {
              title: 's-пасив',
              summary: 'Дієслово отримує -s, часто в правилах і описах порядку: Avfallet sorteres.',
            },
          },
        },
        {
          slug: 'bli-form',
          level: 'B1',
          texts: {
            en: {
              title: 'bli-passive',
              summary:
                'bli in the right tense + participle: blir hentet, ble solgt, er blitt malt.',
            },
            nb: {
              title: 'bli-passiv',
              summary: 'bli i riktig tid + partisipp: blir hentet, ble solgt, er blitt malt.',
            },
            ru: {
              title: 'bli-пассив',
              summary: 'bli в нужном времени + причастие: blir hentet, ble solgt, er blitt malt.',
            },
            uk: {
              title: 'bli-пасив',
              summary:
                'bli в потрібному часі + дієприкметник: blir hentet, ble solgt, er blitt malt.',
            },
          },
        },
        {
          slug: 's-or-bli',
          level: 'B1',
          texts: {
            en: {
              title: 's-passive or bli-passive',
              summary:
                'A general rule — Flaskene leveres i butikken. A single event — Bilen ble solgt i går.',
            },
            nb: {
              title: 's-passiv eller bli-passiv',
              summary:
                'Generell regel – Flaskene leveres i butikken. Én hendelse – Bilen ble solgt i går.',
            },
            ru: {
              title: 's-пассив или bli-пассив',
              summary:
                'Общее правило — Flaskene leveres i butikken. Одно событие — Bilen ble solgt i går.',
            },
            uk: {
              title: 's-пасив чи bli-пасив',
              summary:
                'Загальне правило — Flaskene leveres i butikken. Одна подія — Bilen ble solgt i går.',
            },
          },
        },
        {
          slug: 'modal-s-form',
          level: 'B1',
          texts: {
            en: {
              title: 'Modal verb + s-passive',
              summary: 'What must or can be done: Feilen må rettes. Koden skal leses gjennom.',
            },
            nb: {
              title: 'Modalverb + s-passiv',
              summary: 'Det som må eller kan gjøres: Feilen må rettes. Koden skal leses gjennom.',
            },
            ru: {
              title: 'Модальный глагол + s-пассив',
              summary: 'Что надо или можно сделать: Feilen må rettes. Koden skal leses gjennom.',
            },
            uk: {
              title: 'Модальне дієслово + s-пасив',
              summary: 'Що треба або можна зробити: Feilen må rettes. Koden skal leses gjennom.',
            },
          },
        },
        {
          slug: 'agent-av',
          level: 'B1',
          texts: {
            en: {
              title: 'Who did it: av',
              summary: '«By» in the passive is av: Boka ble skrevet av en kjent forfatter.',
            },
            nb: {
              title: 'Den som gjør det: av',
              summary:
                'I passiv kommer den som handler, etter av: Boka ble skrevet av en kjent forfatter.',
            },
            ru: {
              title: 'Кто сделал: av',
              summary:
                'Деятель в пассиве вводится словом av: Boka ble skrevet av en kjent forfatter.',
            },
            uk: {
              title: 'Хто зробив: av',
              summary: 'Діяч у пасиві вводиться словом av: Boka ble skrevet av en kjent forfatter.',
            },
          },
        },
        {
          slug: 'fa-form',
          level: 'B2',
          texts: {
            en: {
              title: 'få-passive',
              summary:
                'The one who receives comes first: Vi fikk godkjent søknaden. Hun fikk utbetalt pengene.',
            },
            nb: {
              title: 'få-passiv',
              summary:
                'Mottakeren står først: Vi fikk godkjent søknaden. Hun fikk utbetalt pengene.',
            },
            ru: {
              title: 'få-пассив',
              summary:
                'Первым стоит тот, кто получает: Vi fikk godkjent søknaden. Hun fikk utbetalt pengene.',
            },
            uk: {
              title: 'få-пасив',
              summary:
                'Першим стоїть той, хто отримує: Vi fikk godkjent søknaden. Hun fikk utbetalt pengene.',
            },
          },
        },
        {
          slug: 'impersonal',
          level: 'B2',
          texts: {
            en: {
              title: 'Impersonal passive with det',
              summary:
                'No doer and no object in front: Det kreves dokumentasjon. Det ble bestemt at …',
            },
            nb: {
              title: 'Upersonlig passiv med det',
              summary:
                'Verken den som handler eller objektet står først: Det kreves dokumentasjon. Det ble bestemt at …',
            },
            ru: {
              title: 'Безличный пассив с det',
              summary:
                'Впереди нет ни деятеля, ни объекта: Det kreves dokumentasjon. Det ble bestemt at …',
            },
            uk: {
              title: 'Безособовий пасив з det',
              summary:
                'Попереду немає ні діяча, ні об’єкта: Det kreves dokumentasjon. Det ble bestemt at …',
            },
          },
        },
      ],
    },
    {
      slug: 'sentence',
      category: 'OTHER',
      titles: {
        en: 'Sentence types',
        nb: 'Setningstyper',
        ru: 'Типы предложений',
        uk: 'Типи речень',
      },
      atoms: [
        {
          slug: 'yes-no-question',
          level: 'A1',
          texts: {
            en: {
              title: 'Yes/no question',
              summary: 'The verb comes first: Kommer du i morgen?',
            },
            nb: {
              title: 'Ja/nei-spørsmål',
              summary: 'Verbet står først: Kommer du i morgen?',
            },
            ru: {
              title: 'Вопрос «да/нет»',
              summary: 'Первым стоит глагол: Kommer du i morgen?',
            },
            uk: {
              title: 'Питання «так/ні»',
              summary: 'Першим стоїть дієслово: Kommer du i morgen?',
            },
          },
        },
        {
          slug: 'hv-question',
          level: 'A1',
          texts: {
            en: {
              title: 'Question with a question word',
              summary: 'Question word, verb, subject: Hvor bor du? Når kommer bussen?',
            },
            nb: {
              title: 'Spørsmål med spørreord',
              summary: 'Spørreord, verb, subjekt: Hvor bor du? Når kommer bussen?',
            },
            ru: {
              title: 'Вопрос с вопросительным словом',
              summary: 'Вопросительное слово, глагол, подлежащее: Hvor bor du? Når kommer bussen?',
            },
            uk: {
              title: 'Питання з питальним словом',
              summary: 'Питальне слово, дієслово, підмет: Hvor bor du? Når kommer bussen?',
            },
          },
        },
        {
          slug: 'imperative',
          level: 'A1',
          texts: {
            en: {
              title: 'Imperative',
              summary: 'The infinitive without -e: å sende → Send! å vente → Vent!',
            },
            nb: {
              title: 'Imperativ',
              summary: 'Infinitiv uten -e: å sende → Send! å vente → Vent!',
            },
            ru: {
              title: 'Повелительная форма',
              summary: 'Инфинитив без -e: å sende → Send! å vente → Vent!',
            },
            uk: {
              title: 'Наказова форма',
              summary: 'Інфінітив без -e: å sende → Send! å vente → Vent!',
            },
          },
        },
        {
          slug: 'presenting-det',
          level: 'A1',
          texts: {
            en: {
              title: 'det for something new',
              summary:
                'What there is or what appears: Det er en kafé her. Det står en bil utenfor.',
            },
            nb: {
              title: 'Presentering med det',
              summary:
                'Det som finnes eller dukker opp: Det er en kafé her. Det står en bil utenfor.',
            },
            ru: {
              title: 'det, когда вводим новое',
              summary: 'Что где есть: Det er en kafé her. Det står en bil utenfor.',
            },
            uk: {
              title: 'det, коли вводимо нове',
              summary: 'Що де є: Det er en kafé her. Det står en bil utenfor.',
            },
          },
        },
        {
          slug: 'negative-imperative',
          level: 'A2',
          texts: {
            en: {
              title: 'Negative imperative: ikke first',
              summary: 'Ikke rør! Ikke send e-posten ennå.',
            },
            nb: {
              title: 'Nektende imperativ: ikke først',
              summary: 'Ikke rør! Ikke send e-posten ennå.',
            },
            ru: {
              title: 'Запрет: ikke перед глаголом',
              summary: 'Ikke rør! Ikke send e-posten ennå.',
            },
            uk: {
              title: 'Заборона: ikke перед дієсловом',
              summary: 'Ikke rør! Ikke send e-posten ennå.',
            },
          },
        },
        {
          slug: 'formal-subject',
          level: 'A2',
          texts: {
            en: {
              title: 'Formal subject det',
              summary: 'A sentence needs a subject: Det regner. Det er viktig å sove nok.',
            },
            nb: {
              title: 'Formelt subjekt: det',
              summary: 'Setningen må ha et subjekt: Det regner. Det er viktig å sove nok.',
            },
            ru: {
              title: 'Формальное подлежащее det',
              summary: 'Без подлежащего нельзя: Det regner. Det er viktig å sove nok.',
            },
            uk: {
              title: 'Формальний підмет det',
              summary: 'Без підмета не можна: Det regner. Det er viktig å sove nok.',
            },
          },
        },
        {
          slug: 'cleft',
          level: 'B1',
          texts: {
            en: {
              title: 'Emphasis: det er … som',
              summary: 'Det var Kari som ringte. — Kari, not somebody else.',
            },
            nb: {
              title: 'Utbrytning: det er … som',
              summary: 'Det var Kari som ringte. – Kari, ikke en annen.',
            },
            ru: {
              title: 'Выделение: det er … som',
              summary: 'Det var Kari som ringte. — именно Кари.',
            },
            uk: {
              title: 'Виділення: det er … som',
              summary: 'Det var Kari som ringte. — саме Карі.',
            },
          },
        },
      ],
    },
    {
      slug: 'word-order',
      category: 'WORD_ORDER',
      titles: {
        en: 'Word order',
        nb: 'Ordstilling',
        ru: 'Порядок слов',
        uk: 'Порядок слів',
      },
      atoms: [
        {
          slug: 'main-adverb',
          level: 'A1',
          texts: {
            en: {
              title: 'ikke, alltid, allerede in a main clause',
              summary:
                'Right after the verb that carries the tense: Jeg jobber ikke. Jeg har allerede lært det.',
            },
            nb: {
              title: 'ikke, alltid, allerede i helsetning',
              summary: 'Rett etter det bøyde verbet: Jeg jobber ikke. Jeg har allerede lært det.',
            },
            ru: {
              title: 'ikke, alltid, allerede в главном предложении',
              summary: 'Сразу после личного глагола: Jeg jobber ikke. Jeg har allerede lært det.',
            },
            uk: {
              title: 'ikke, alltid, allerede в головному реченні',
              summary:
                'Одразу після особового дієслова: Jeg jobber ikke. Jeg har allerede lært det.',
            },
          },
        },
        {
          slug: 'inversion',
          level: 'A1',
          texts: {
            en: {
              title: 'Inversion: the verb stays second',
              summary:
                'When another word opens the sentence, the verb comes before the subject: I dag jobber jeg hjemme. Derfor blir jeg ikke med.',
            },
            nb: {
              title: 'Inversjon: verbet på andre plass',
              summary:
                'Står et annet ledd først, kommer verbet før subjektet: I dag jobber jeg hjemme. Derfor blir jeg ikke med.',
            },
            ru: {
              title: 'Инверсия: глагол на втором месте',
              summary:
                'Если первым стоит другое слово, глагол идёт перед подлежащим: I dag jobber jeg hjemme. Derfor blir jeg ikke med.',
            },
            uk: {
              title: 'Інверсія: дієслово на другому місці',
              summary:
                'Якщо першим стоїть інше слово, дієслово йде перед підметом: I dag jobber jeg hjemme. Derfor blir jeg ikke med.',
            },
          },
        },
        {
          slug: 'inversion-after-clause',
          level: 'A2',
          texts: {
            en: {
              title: 'Inversion after a subordinate clause',
              summary: 'A clause in first place counts as one word: Hvis jeg har tid, kommer jeg.',
            },
            nb: {
              title: 'Inversjon etter leddsetning',
              summary: 'En leddsetning først teller som ett ledd: Hvis jeg har tid, kommer jeg.',
            },
            ru: {
              title: 'Инверсия после придаточного',
              summary:
                'Придаточное в начале занимает первое место, за ним сразу глагол: Hvis jeg har tid, kommer jeg.',
            },
            uk: {
              title: 'Інверсія після підрядного речення',
              summary:
                'Підрядне на початку займає перше місце, за ним одразу дієслово: Hvis jeg har tid, kommer jeg.',
            },
          },
        },
        {
          slug: 'adverbial-order',
          level: 'A2',
          texts: {
            en: {
              title: 'Place before time',
              summary: 'At the end of the sentence: Vi drar til Bergen på lørdag.',
            },
            nb: {
              title: 'Sted før tid',
              summary: 'Sist i setningen: Vi drar til Bergen på lørdag.',
            },
            ru: {
              title: 'Сначала место, потом время',
              summary: 'В конце предложения: Vi drar til Bergen på lørdag.',
            },
            uk: {
              title: 'Спочатку місце, потім час',
              summary: 'У кінці речення: Vi drar til Bergen på lørdag.',
            },
          },
        },
        {
          slug: 'subordinate-adverb',
          level: 'A2',
          texts: {
            en: {
              title: 'ikke before the verb in a subordinate clause',
              summary: '… fordi han ikke kommer; … at hun aldri har vært der.',
            },
            nb: {
              title: 'ikke foran verbet i leddsetning',
              summary: '… fordi han ikke kommer; … at hun aldri har vært der.',
            },
            ru: {
              title: 'ikke перед глаголом в придаточном',
              summary: '… fordi han ikke kommer; … at hun aldri har vært der.',
            },
            uk: {
              title: 'ikke перед дієсловом у підрядному реченні',
              summary: '… fordi han ikke kommer; … at hun aldri har vært der.',
            },
          },
        },
        {
          slug: 'indirect-question',
          level: 'A2',
          texts: {
            en: {
              title: 'Word order in an indirect question',
              summary:
                'The subject comes before the verb: Vet du hvor han bor? — not «hvor bor han».',
            },
            nb: {
              title: 'Ordstilling i indirekte spørsmål',
              summary: 'Subjektet står foran verbet: Vet du hvor han bor? – ikke «hvor bor han».',
            },
            ru: {
              title: 'Порядок слов в косвенном вопросе',
              summary: 'Подлежащее стоит перед глаголом: Vet du hvor han bor? — не «hvor bor han».',
            },
            uk: {
              title: 'Порядок слів у непрямому питанні',
              summary: 'Підмет стоїть перед дієсловом: Vet du hvor han bor? — не «hvor bor han».',
            },
          },
        },
        {
          slug: 'pronoun-before-ikke',
          level: 'B1',
          texts: {
            en: {
              title: 'Pronoun before ikke',
              summary:
                'Jeg kjenner ham ikke, but Jeg kjenner ikke Per. With two verbs: Jeg har ikke sett ham.',
            },
            nb: {
              title: 'Pronomen foran ikke',
              summary:
                'Jeg kjenner ham ikke, men Jeg kjenner ikke Per. Med to verb: Jeg har ikke sett ham.',
            },
            ru: {
              title: 'Местоимение перед ikke',
              summary:
                'Jeg kjenner ham ikke, но Jeg kjenner ikke Per. Если глаголов два: Jeg har ikke sett ham.',
            },
            uk: {
              title: 'Займенник перед ikke',
              summary:
                'Jeg kjenner ham ikke, але Jeg kjenner ikke Per. Якщо дієслів два: Jeg har ikke sett ham.',
            },
          },
        },
        {
          slug: 'particle-verb-object',
          level: 'B1',
          texts: {
            en: {
              title: 'Object of a particle verb',
              summary:
                'A pronoun goes in the middle: Slå den av! — not «Slå av den». A noun: Slå av maskinen!',
            },
            nb: {
              title: 'Objekt ved partikkelverb',
              summary:
                'Pronomenet står i midten: Slå den av! – ikke «Slå av den». Substantiv: Slå av maskinen!',
            },
            ru: {
              title: 'Дополнение у глагола с частицей',
              summary:
                'Местоимение — в середине: Slå den av! — не «Slå av den». Существительное: Slå av maskinen!',
            },
            uk: {
              title: 'Додаток у дієслова з часткою',
              summary:
                'Займенник — посередині: Slå den av! — не «Slå av den». Іменник: Slå av maskinen!',
            },
          },
        },
        {
          slug: 'fronted-object',
          level: 'B2',
          texts: {
            en: {
              title: 'Object in first place',
              summary: 'For emphasis or contrast: Den boka har jeg ikke lest.',
            },
            nb: {
              title: 'Objektet først',
              summary: 'For å framheve eller vise kontrast: Den boka har jeg ikke lest.',
            },
            ru: {
              title: 'Дополнение на первом месте',
              summary: 'Чтобы выделить или противопоставить: Den boka har jeg ikke lest.',
            },
            uk: {
              title: 'Додаток на першому місці',
              summary: 'Щоб виділити або протиставити: Den boka har jeg ikke lest.',
            },
          },
        },
        {
          slug: 'nested-clauses',
          level: 'C1',
          texts: {
            en: {
              title: 'A clause inside a clause',
              summary:
                'Each keeps its own word order: Jeg tror at de som ikke har svart, trenger mer tid.',
            },
            nb: {
              title: 'Leddsetning i leddsetning',
              summary:
                'Hver setning har sin egen ordstilling: Jeg tror at de som ikke har svart, trenger mer tid.',
            },
            ru: {
              title: 'Придаточное внутри придаточного',
              summary:
                'У каждого свой порядок слов: Jeg tror at de som ikke har svart, trenger mer tid.',
            },
            uk: {
              title: 'Підрядне всередині підрядного',
              summary:
                'У кожного свій порядок слів: Jeg tror at de som ikke har svart, trenger mer tid.',
            },
          },
        },
      ],
    },
    {
      slug: 'conjunction',
      category: 'CONJUNCTIONS',
      titles: {
        en: 'Linking clauses',
        nb: 'Setningskobling',
        ru: 'Связь предложений',
        uk: 'Зв’язок речень',
      },
      atoms: [
        {
          slug: 'coordinating',
          level: 'A1',
          texts: {
            en: {
              title: 'og, men, eller, for',
              summary:
                'They join two main clauses and change no word order: Han er syk, men han jobber.',
            },
            nb: {
              title: 'og, men, eller, for',
              summary:
                'De binder sammen helsetninger uten å endre ordstillingen: Han er syk, men han jobber.',
            },
            ru: {
              title: 'og, men, eller, for',
              summary:
                'Соединяют главные предложения, порядок слов не меняют: Han er syk, men han jobber.',
            },
            uk: {
              title: 'og, men, eller, for',
              summary:
                'З’єднують головні речення, порядок слів не змінюють: Han er syk, men han jobber.',
            },
          },
        },
        {
          slug: 'nar-or-da',
          level: 'A2',
          texts: {
            en: {
              title: 'når or da',
              summary:
                'Once in the past — da; every time, or in the future — når: Da jeg kom … / Når jeg kommer …',
            },
            nb: {
              title: 'når eller da',
              summary:
                'Én gang i fortida – da; hver gang eller i framtida – når: Da jeg kom … / Når jeg kommer …',
            },
            ru: {
              title: 'når или da',
              summary:
                'Один раз в прошлом — da; каждый раз или в будущем — når: Da jeg kom … / Når jeg kommer …',
            },
            uk: {
              title: 'når чи da',
              summary:
                'Один раз у минулому — da; щоразу або в майбутньому — når: Da jeg kom … / Når jeg kommer …',
            },
          },
        },
        {
          slug: 'conjunction-or-adverb',
          level: 'A2',
          texts: {
            en: {
              title: 'fordi or derfor, selv om or likevel',
              summary:
                'fordi and selv om open a subordinate clause; derfor and likevel open a new main clause.',
            },
            nb: {
              title: 'fordi eller derfor, selv om eller likevel',
              summary:
                'fordi og selv om innleder en leddsetning; derfor og likevel innleder en ny helsetning.',
            },
            ru: {
              title: 'fordi или derfor, selv om или likevel',
              summary:
                'fordi и selv om начинают придаточное, derfor и likevel — новое главное предложение.',
            },
            uk: {
              title: 'fordi чи derfor, selv om чи likevel',
              summary:
                'fordi та selv om починають підрядне речення, derfor і likevel — нове головне.',
            },
          },
        },
        {
          slug: 'preposition-or-conjunction',
          level: 'B1',
          texts: {
            en: {
              title: 'på grunn av or fordi, til tross for or selv om',
              summary: 'Before a noun — på grunn av regnet; before a clause — fordi det regner.',
            },
            nb: {
              title: 'på grunn av eller fordi, til tross for eller selv om',
              summary:
                'Foran substantiv – på grunn av regnet; foran leddsetning – fordi det regner.',
            },
            ru: {
              title: 'på grunn av или fordi, til tross for или selv om',
              summary:
                'Перед существительным — på grunn av regnet, перед придаточным — fordi det regner.',
            },
            uk: {
              title: 'på grunn av чи fordi, til tross for чи selv om',
              summary: 'Перед іменником — på grunn av regnet, перед підрядним — fordi det regner.',
            },
          },
        },
        {
          slug: 'jo-desto',
          level: 'B1',
          texts: {
            en: {
              title: 'jo … desto',
              summary: 'The more … the more: Jo mer du øver, desto bedre blir det.',
            },
            nb: {
              title: 'jo … desto',
              summary: 'To ting øker sammen: Jo mer du øver, desto bedre blir det.',
            },
            ru: {
              title: 'jo … desto',
              summary: 'Чем … тем: Jo mer du øver, desto bedre blir det.',
            },
            uk: {
              title: 'jo … desto',
              summary: 'Що … то: Jo mer du øver, desto bedre blir det.',
            },
          },
        },
        {
          slug: 'hvor-enn',
          level: 'C1',
          texts: {
            en: {
              title: 'hvor … enn',
              summary: 'No matter how: Hvor vanskelig det enn er, må vi prøve.',
            },
            nb: {
              title: 'hvor … enn',
              summary: 'Uansett hvor mye: Hvor vanskelig det enn er, må vi prøve.',
            },
            ru: {
              title: 'hvor … enn',
              summary: 'Как бы ни: Hvor vanskelig det enn er, må vi prøve.',
            },
            uk: {
              title: 'hvor … enn',
              summary: 'Хоч би як: Hvor vanskelig det enn er, må vi prøve.',
            },
          },
        },
      ],
    },
    {
      slug: 'reported',
      category: 'CONJUNCTIONS',
      titles: {
        en: 'Reported speech and indirect questions',
        nb: 'Indirekte tale og indirekte spørsmål',
        ru: 'Косвенная речь и косвенный вопрос',
        uk: 'Непряма мова й непряме питання',
      },
      atoms: [
        {
          slug: 'at-om-hv',
          level: 'A2',
          texts: {
            en: {
              title: 'at, om or a question word',
              summary:
                'Statement — at, yes/no question — om, other questions — hvor, når, hva: Jeg lurte på om …',
            },
            nb: {
              title: 'at, om eller spørreord',
              summary:
                'Påstand – at, ja/nei-spørsmål – om, andre spørsmål – hvor, når, hva: Jeg lurte på om …',
            },
            ru: {
              title: 'at, om или вопросительное слово',
              summary:
                'Утверждение — at, вопрос «да/нет» — om, другой вопрос — hvor, når, hva: Jeg lurte på om …',
            },
            uk: {
              title: 'at, om чи питальне слово',
              summary:
                'Твердження — at, питання «так/ні» — om, інше питання — hvor, når, hva: Jeg lurte på om …',
            },
          },
        },
        {
          slug: 'hv-som',
          level: 'B1',
          texts: {
            en: {
              title: 'hvem som, hva som',
              summary:
                'som is added when the question word is the subject: Jeg vet ikke hvem som ringte.',
            },
            nb: {
              title: 'hvem som, hva som',
              summary: 'som settes inn når spørreordet er subjekt: Jeg vet ikke hvem som ringte.',
            },
            ru: {
              title: 'hvem som, hva som',
              summary:
                'som нужен, если вопросительное слово — подлежащее: Jeg vet ikke hvem som ringte.',
            },
            uk: {
              title: 'hvem som, hva som',
              summary: 'som потрібен, якщо питальне слово — підмет: Jeg vet ikke hvem som ringte.',
            },
          },
        },
        {
          slug: 'backshift',
          level: 'B1',
          texts: {
            en: {
              title: 'Tense shift in reported speech',
              summary:
                'After sa, spurte the tense moves one step back: «Jeg er syk» → Han sa at han var syk.',
            },
            nb: {
              title: 'Tidsforskyvning i indirekte tale',
              summary:
                'Etter sa, spurte flyttes tida ett steg tilbake: «Jeg er syk» → Han sa at han var syk.',
            },
            ru: {
              title: 'Сдвиг времён в косвенной речи',
              summary:
                'После sa, spurte время сдвигается на шаг назад: «Jeg er syk» → Han sa at han var syk.',
            },
            uk: {
              title: 'Зсув часів у непрямій мові',
              summary:
                'Після sa, spurte час зсувається на крок назад: «Jeg er syk» → Han sa at han var syk.',
            },
          },
        },
      ],
    },
    {
      slug: 'conditional',
      category: 'MOOD',
      titles: {
        en: 'Conditional sentences',
        nb: 'Betingelsessetninger',
        ru: 'Условные предложения',
        uk: 'Умовні речення',
      },
      atoms: [
        {
          slug: 'real',
          level: 'A2',
          texts: {
            en: {
              title: 'Real condition: hvis + present',
              summary: 'It may well happen: Hvis det regner, blir vi hjemme.',
            },
            nb: {
              title: 'Reell betingelse: hvis + presens',
              summary: 'Det kan godt skje: Hvis det regner, blir vi hjemme.',
            },
            ru: {
              title: 'Реальное условие: hvis + презенс',
              summary: 'Вполне может случиться: Hvis det regner, blir vi hjemme.',
            },
            uk: {
              title: 'Реальна умова: hvis + презенс',
              summary: 'Цілком може статися: Hvis det regner, blir vi hjemme.',
            },
          },
        },
        {
          slug: 'hypothetical',
          level: 'B1',
          texts: {
            en: {
              title: 'Imagined condition: hvis + preterite, ville',
              summary: 'Not so now, only imagined: Hvis jeg var rik, ville jeg reise mye.',
            },
            nb: {
              title: 'Tenkt betingelse: hvis + preteritum, ville',
              summary: 'Ikke slik nå, bare tenkt: Hvis jeg var rik, ville jeg reise mye.',
            },
            ru: {
              title: 'Воображаемое условие: hvis + претеритум, ville',
              summary:
                'Сейчас это не так, только представим: Hvis jeg var rik, ville jeg reise mye.',
            },
            uk: {
              title: 'Уявна умова: hvis + претеритум, ville',
              summary: 'Зараз це не так, лише уявімо: Hvis jeg var rik, ville jeg reise mye.',
            },
          },
        },
        {
          slug: 'counterfactual',
          level: 'B1',
          texts: {
            en: {
              title: 'Condition in the past: hvis + hadde, ville ha',
              summary: 'Too late to change: Hvis vi hadde visst det, ville vi ha kommet.',
            },
            nb: {
              title: 'Uvirkelig fortid: hvis + hadde, ville ha',
              summary: 'For sent å endre: Hvis vi hadde visst det, ville vi ha kommet.',
            },
            ru: {
              title: 'Условие в прошлом: hvis + hadde, ville ha',
              summary: 'Уже не изменить: Hvis vi hadde visst det, ville vi ha kommet.',
            },
            uk: {
              title: 'Умова в минулому: hvis + hadde, ville ha',
              summary: 'Уже не змінити: Hvis vi hadde visst det, ville vi ha kommet.',
            },
          },
        },
        {
          slug: 'double-hadde',
          level: 'B2',
          texts: {
            en: {
              title: 'hadde in both halves',
              summary:
                'Common in speech instead of ville ha: Hadde jeg visst det, hadde jeg kommet.',
            },
            nb: {
              title: 'hadde i begge ledd',
              summary:
                'Vanlig i tale i stedet for ville ha: Hadde jeg visst det, hadde jeg kommet.',
            },
            ru: {
              title: 'hadde в обеих частях',
              summary: 'В речи часто вместо ville ha: Hadde jeg visst det, hadde jeg kommet.',
            },
            uk: {
              title: 'hadde в обох частинах',
              summary: 'У мовленні часто замість ville ha: Hadde jeg visst det, hadde jeg kommet.',
            },
          },
        },
        {
          slug: 'verb-first',
          level: 'B1',
          texts: {
            en: {
              title: 'Condition without hvis',
              summary: 'The verb opens the clause instead: Regner det i morgen, blir vi hjemme.',
            },
            nb: {
              title: 'Betingelse uten hvis',
              summary: 'Verbet står først i stedet: Regner det i morgen, blir vi hjemme.',
            },
            ru: {
              title: 'Условие без hvis',
              summary: 'Вместо hvis первым стоит глагол: Regner det i morgen, blir vi hjemme.',
            },
            uk: {
              title: 'Умова без hvis',
              summary: 'Замість hvis першим стоїть дієслово: Regner det i morgen, blir vi hjemme.',
            },
          },
        },
      ],
    },
    {
      slug: 'relative',
      category: 'OTHER',
      titles: {
        en: 'Relative clauses',
        nb: 'Relativsetninger',
        ru: 'Относительные придаточные',
        uk: 'Відносні підрядні речення',
      },
      atoms: [
        {
          slug: 'som',
          level: 'A2',
          texts: {
            en: {
              title: 'som',
              summary: '«Who», «which», «that» are one word: Folk som lyver … Boka som jeg leser …',
            },
            nb: {
              title: 'som',
              summary: 'Samme ord om personer og ting: Folk som lyver … Boka som jeg leser …',
            },
            ru: {
              title: 'som',
              summary:
                '«Который» в любом роде и числе — одно слово: Folk som lyver … Boka som jeg leser …',
            },
            uk: {
              title: 'som',
              summary:
                '«Який» у будь-якому роді й числі — одне слово: Folk som lyver … Boka som jeg leser …',
            },
          },
        },
        {
          slug: 'som-omission',
          level: 'B1',
          texts: {
            en: {
              title: 'When som can be left out',
              summary:
                'If the clause has its own subject: Boka (som) jeg leser … But only Folk som lyver …',
            },
            nb: {
              title: 'Når som kan sløyfes',
              summary:
                'Når leddsetningen har sitt eget subjekt: Boka (som) jeg leser … Men bare Folk som lyver …',
            },
            ru: {
              title: 'Когда som можно опустить',
              summary:
                'Если в придаточном есть своё подлежащее: Boka (som) jeg leser … Но только Folk som lyver …',
            },
            uk: {
              title: 'Коли som можна пропустити',
              summary:
                'Якщо в підрядному є свій підмет: Boka (som) jeg leser … Але тільки Folk som lyver …',
            },
          },
        },
        {
          slug: 'preposition',
          level: 'B1',
          texts: {
            en: {
              title: 'Preposition at the end of the clause',
              summary: 'huset som vi bor i, mannen som jeg snakket med — not «med som».',
            },
            nb: {
              title: 'Preposisjonen sist i leddsetningen',
              summary: 'huset som vi bor i, mannen som jeg snakket med – ikke «med som».',
            },
            ru: {
              title: 'Предлог в конце придаточного',
              summary: 'huset som vi bor i, mannen som jeg snakket med — не «med som».',
            },
            uk: {
              title: 'Прийменник у кінці підрядного речення',
              summary: 'huset som vi bor i, mannen som jeg snakket med — не «med som».',
            },
          },
        },
        {
          slug: 'der-hvor',
          level: 'B1',
          texts: {
            en: {
              title: 'der / hvor for a place',
              summary: 'byen der jeg vokste opp, et sted hvor vi kan slappe av.',
            },
            nb: {
              title: 'der / hvor om sted',
              summary: 'byen der jeg vokste opp, et sted hvor vi kan slappe av.',
            },
            ru: {
              title: 'der / hvor о месте',
              summary:
                '«Где» в придаточном: byen der jeg vokste opp, et sted hvor vi kan slappe av.',
            },
            uk: {
              title: 'der / hvor про місце',
              summary: '«Де» в підрядному: byen der jeg vokste opp, et sted hvor vi kan slappe av.',
            },
          },
        },
        {
          slug: 'det-som',
          level: 'B1',
          texts: {
            en: {
              title: 'det som, alt som',
              summary:
                '«What», «everything that»: Det som er viktig, er tid. Alt som skjer, blir lagret.',
            },
            nb: {
              title: 'det som, alt som',
              summary:
                'Uten et substantiv foran: Det som er viktig, er tid. Alt som skjer, blir lagret.',
            },
            ru: {
              title: 'det som, alt som',
              summary: 'То, что; всё, что: Det som er viktig, er tid. Alt som skjer, blir lagret.',
            },
            uk: {
              title: 'det som, alt som',
              summary: 'Те, що; усе, що: Det som er viktig, er tid. Alt som skjer, blir lagret.',
            },
          },
        },
        {
          slug: 'noe-som',
          level: 'B2',
          texts: {
            en: {
              title: 'noe som about the whole sentence',
              summary: 'Han svarte ikke, noe som overrasket meg. — not just «som».',
            },
            nb: {
              title: 'noe som om hele setningen',
              summary: 'Han svarte ikke, noe som overrasket meg. – ikke bare «som».',
            },
            ru: {
              title: 'noe som обо всём предложении',
              summary:
                '«Что» о целой мысли: Han svarte ikke, noe som overrasket meg. — не просто «som».',
            },
            uk: {
              title: 'noe som про все речення',
              summary:
                '«Що» про цілу думку: Han svarte ikke, noe som overrasket meg. — не просто «som».',
            },
          },
        },
        {
          slug: 'comma',
          level: 'B2',
          texts: {
            en: {
              title: 'Comma before som',
              summary:
                'Extra information — comma: Bilen min, som er gammel, … Which one — none: Biler som er gamle, …',
            },
            nb: {
              title: 'Komma foran som',
              summary:
                'Tilleggsopplysning – komma: Bilen min, som er gammel, … Nødvendig – ikke komma: Biler som er gamle, …',
            },
            ru: {
              title: 'Запятая перед som',
              summary:
                'Попутное сведение — запятая: Bilen min, som er gammel, … Уточнение, какие именно, — без неё: Biler som er gamle, …',
            },
            uk: {
              title: 'Кома перед som',
              summary:
                'Додаткова відомість — кома: Bilen min, som er gammel, … Уточнення, які саме, — без неї: Biler som er gamle, …',
            },
          },
        },
        {
          slug: 'hvis-genitive',
          level: 'C1',
          texts: {
            en: {
              title: 'hvis meaning «whose»',
              summary: 'Laws and contracts: en leverandør hvis produkter ikke er godkjent.',
            },
            nb: {
              title: 'hvis som eiendomsord',
              summary: 'I lover og kontrakter: en leverandør hvis produkter ikke er godkjent.',
            },
            ru: {
              title: 'hvis в значении «чей»',
              summary: 'Законы и договоры: en leverandør hvis produkter ikke er godkjent.',
            },
            uk: {
              title: 'hvis у значенні «чий»',
              summary: 'Закони й договори: en leverandør hvis produkter ikke er godkjent.',
            },
          },
        },
      ],
    },
    {
      slug: 'word-formation',
      category: 'OTHER',
      titles: {
        en: 'Word formation',
        nb: 'Ordlaging',
        ru: 'Словообразование',
        uk: 'Словотвір',
      },
      atoms: [
        {
          slug: 'compounds',
          level: 'A2',
          texts: {
            en: {
              title: 'Compound words',
              summary:
                'Written as one word; the last part decides the gender: et jobbintervju, en arbeidsplass.',
            },
            nb: {
              title: 'Sammensatte ord',
              summary:
                'Skrives i ett ord; siste ledd bestemmer kjønnet: et jobbintervju, en arbeidsplass.',
            },
            ru: {
              title: 'Сложные слова',
              summary:
                'Пишутся слитно; род задаёт последняя часть: et jobbintervju, en arbeidsplass.',
            },
            uk: {
              title: 'Складні слова',
              summary:
                'Пишуться разом; рід визначає остання частина: et jobbintervju, en arbeidsplass.',
            },
          },
        },
        {
          slug: 'nominalisation',
          level: 'B2',
          texts: {
            en: {
              title: 'Noun instead of a verb',
              summary:
                'Formal style: å gjennomføre testen → gjennomføringen av testen. In plain style, back to the verb.',
            },
            nb: {
              title: 'Nominalisering',
              summary:
                'Formell stil: å gjennomføre testen → gjennomføringen av testen. I klarspråk tilbake til verbet.',
            },
            ru: {
              title: 'Существительное вместо глагола',
              summary:
                'Официальный стиль: å gjennomføre testen → gjennomføringen av testen. В простом стиле — снова глагол.',
            },
            uk: {
              title: 'Іменник замість дієслова',
              summary:
                'Офіційний стиль: å gjennomføre testen → gjennomføringen av testen. У простому стилі — знову дієслово.',
            },
          },
        },
      ],
    },
  ],
};
