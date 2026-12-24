// The Norwegian (bokmål) grammar catalogue (plan 101, session G1).
//
// Approved by the owner on 22.12.2026 (OQ-186). Once seeded (session G3) a key never changes; titles,
// summaries, levels and order may.
//
// What is in: the grammar of the language as a whole, not only what the courses teach (owner's
// decision, 22.12.2026). Completeness was checked chapter by chapter against published outlines:
// "Norsk grammatikk" (Det Norske Akademi, 2017), the UiB and NTNU course outlines. An atom is a
// rule one answer can prove. What is out: anything learnt word by word (gender without a telling
// ending, strong verbs, irregular forms, the preposition a verb takes, what `bør` or `dessuten`
// means, derivation suffixes) — knowing `tok` says nothing about `skrev`, so such atoms stay in
// their course (decision Р12) — and style or composition, which no single answer proves.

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
          slug: 'plural-of-er-nouns',
          level: 'A2',
          texts: {
            en: {
              title: 'People in -er: lærer – lærere',
              summary: 'Nouns in -er for people take -e, then -ne: en lærer, to lærere, lærerne.',
            },
            nb: {
              title: 'Personer på -er: lærer – lærere',
              summary: 'Personord på -er får -e og så -ne: en lærer, to lærere, lærerne.',
            },
            ru: {
              title: 'Люди на -er: lærer – lærere',
              summary:
                'Названия людей на -er получают -e, потом -ne: en lærer, to lærere, lærerne.',
            },
            uk: {
              title: 'Люди на -er: lærer – lærere',
              summary: 'Назви людей на -er отримують -e, потім -ne: en lærer, to lærere, lærerne.',
            },
          },
        },
        {
          slug: 'gender-by-ending',
          level: 'A2',
          texts: {
            en: {
              title: 'Gender by the ending',
              summary:
                '-het, -sjon, -ing are not neuter: en nyhet, en stasjon. -eri, -um are neuter: et bakeri, et museum.',
            },
            nb: {
              title: 'Kjønn etter endelsen',
              summary:
                '-het, -sjon, -ing er ikke intetkjønn: en nyhet, en stasjon. -eri, -um er intetkjønn: et bakeri, et museum.',
            },
            ru: {
              title: 'Род по окончанию слова',
              summary:
                '-het, -sjon, -ing — не средний род: en nyhet, en stasjon. -eri, -um — средний: et bakeri, et museum.',
            },
            uk: {
              title: 'Рід за закінченням слова',
              summary:
                '-het, -sjon, -ing — не середній рід: en nyhet, en stasjon. -eri, -um — середній: et bakeri, et museum.',
            },
          },
        },
        {
          slug: 'uncountable',
          level: 'A2',
          texts: {
            en: {
              title: 'Nouns you cannot count',
              summary:
                'No en / et and no plural: vann, informasjon, mye informasjon — not «en informasjon».',
            },
            nb: {
              title: 'Utellelige substantiv',
              summary:
                'Uten en / et og uten flertall: vann, informasjon, mye informasjon – ikke «en informasjon».',
            },
            ru: {
              title: 'Неисчисляемые существительные',
              summary:
                'Без en / et и без множественного числа: vann, informasjon, mye informasjon — не «en informasjon».',
            },
            uk: {
              title: 'Незлічувані іменники',
              summary:
                'Без en / et і без множини: vann, informasjon, mye informasjon — не «en informasjon».',
            },
          },
        },
        {
          slug: 'measure',
          level: 'A1',
          texts: {
            en: {
              title: 'Amounts: en kopp kaffe',
              summary: 'No «of» between the measure and the thing: en kopp kaffe, to kilo poteter.',
            },
            nb: {
              title: 'Mål og mengde: en kopp kaffe',
              summary: 'Ingen preposisjon mellom målet og varen: en kopp kaffe, to kilo poteter.',
            },
            ru: {
              title: 'Мера и количество: en kopp kaffe',
              summary: 'Между мерой и веществом нет предлога: en kopp kaffe, to kilo poteter.',
            },
            uk: {
              title: 'Міра й кількість: en kopp kaffe',
              summary: 'Між мірою та речовиною немає прийменника: en kopp kaffe, to kilo poteter.',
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
        {
          slug: 'single-definiteness',
          level: 'B2',
          texts: {
            en: {
              title: 'One definite marker in names and formal style',
              summary:
                'Den norske kirke, Det hvite hus, den norske regjering — no ending on the noun.',
            },
            nb: {
              title: 'Enkel bestemmelse i navn og formell stil',
              summary:
                'Den norske kirke, Det hvite hus, den norske regjering – uten endelse på substantivet.',
            },
            ru: {
              title: 'Одинарная определённость в названиях и официальном стиле',
              summary:
                'Den norske kirke, Det hvite hus, den norske regjering — без окончания у существительного.',
            },
            uk: {
              title: 'Одинарна означеність у назвах та офіційному стилі',
              summary:
                'Den norske kirke, Det hvite hus, den norske regjering — без закінчення в іменника.',
            },
          },
        },
        {
          slug: 'generic-definite',
          level: 'B1',
          texts: {
            en: {
              title: 'Definite form for life, nature, time',
              summary: 'Speaking of something in general: Livet er kort. Naturen er vakker.',
            },
            nb: {
              title: 'Bestemt form om livet, naturen, tida',
              summary: 'Når vi snakker om noe allment: Livet er kort. Naturen er vakker.',
            },
            ru: {
              title: 'Определённая форма: жизнь, природа вообще',
              summary: 'Об общих понятиях: Livet er kort. Naturen er vakker.',
            },
            uk: {
              title: 'Означена форма: життя, природа взагалі',
              summary: 'Про загальні поняття: Livet er kort. Naturen er vakker.',
            },
          },
        },
        {
          slug: 'definite-for-own',
          level: 'B1',
          texts: {
            en: {
              title: 'Definite form instead of «my»',
              summary: 'The body and clothes: Jeg har vondt i hodet. Han vasket hendene.',
            },
            nb: {
              title: 'Bestemt form i stedet for «min»',
              summary: 'Om kropp og klær: Jeg har vondt i hodet. Han vasket hendene.',
            },
            ru: {
              title: 'Определённая форма вместо «мой»',
              summary: 'О теле и одежде: Jeg har vondt i hodet. Han vasket hendene.',
            },
            uk: {
              title: 'Означена форма замість «мій»',
              summary: 'Про тіло й одяг: Jeg har vondt i hodet. Han vasket hendene.',
            },
          },
        },
      ],
    },
    {
      slug: 'article',
      category: 'ARTICLES',
      titles: {
        en: 'Articles',
        nb: 'Artikler',
        ru: 'Артикль',
        uk: 'Артикль',
      },
      atoms: [
        {
          slug: 'indefinite',
          level: 'A1',
          texts: {
            en: {
              title: 'Indefinite article: en, ei, et',
              summary: 'It shows the gender: en bil, ei jente (or en jente), et hus.',
            },
            nb: {
              title: 'Ubestemt artikkel: en, ei, et',
              summary: 'Artikkelen viser kjønnet: en bil, ei jente (eller en jente), et hus.',
            },
            ru: {
              title: 'Неопределённый артикль: en, ei, et',
              summary: 'Артикль показывает род: en bil, ei jente (или en jente), et hus.',
            },
            uk: {
              title: 'Неозначений артикль: en, ei, et',
              summary: 'Артикль показує рід: en bil, ei jente (або en jente), et hus.',
            },
          },
        },
        {
          slug: 'profession-without',
          level: 'A1',
          texts: {
            en: {
              title: 'Jobs and nationality without an article',
              summary: 'Hun er lærer. Han er polakk. But with an adjective: Hun er en god lærer.',
            },
            nb: {
              title: 'Yrke og nasjonalitet uten artikkel',
              summary: 'Hun er lærer. Han er polakk. Men med adjektiv: Hun er en god lærer.',
            },
            ru: {
              title: 'Профессия и национальность без артикля',
              summary: 'Hun er lærer. Han er polakk. Но с прилагательным: Hun er en god lærer.',
            },
            uk: {
              title: 'Професія й національність без артикля',
              summary: 'Hun er lærer. Han er polakk. Але з прикметником: Hun er en god lærer.',
            },
          },
        },
        {
          slug: 'activity-without',
          level: 'A2',
          texts: {
            en: {
              title: 'No article for an activity or a type',
              summary: 'Not one particular thing: kjøre bil, spille gitar, ha hund. Har du bil?',
            },
            nb: {
              title: 'Ingen artikkel om aktivitet eller type',
              summary: 'Ikke en bestemt ting: kjøre bil, spille gitar, ha hund. Har du bil?',
            },
            ru: {
              title: 'Без артикля о занятии или типе вещи',
              summary: 'Речь не об одном предмете: kjøre bil, spille gitar, ha hund. Har du bil?',
            },
            uk: {
              title: 'Без артикля про заняття чи тип речі',
              summary: 'Ідеться не про один предмет: kjøre bil, spille gitar, ha hund. Har du bil?',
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
          slug: 'agreement',
          level: 'A1',
          texts: {
            en: {
              title: 'min, mi, mitt, mine',
              summary:
                'The form follows the thing owned: bilen min, huset mitt, bøkene mine. hans, hennes, deres never change.',
            },
            nb: {
              title: 'min, mi, mitt, mine',
              summary:
                'Formen følger det man eier: bilen min, huset mitt, bøkene mine. hans, hennes, deres bøyes ikke.',
            },
            ru: {
              title: 'min, mi, mitt, mine',
              summary:
                'Форма зависит от предмета: bilen min, huset mitt, bøkene mine. hans, hennes, deres не меняются.',
            },
            uk: {
              title: 'min, mi, mitt, mine',
              summary:
                'Форма залежить від предмета: bilen min, huset mitt, bøkene mine. hans, hennes, deres не змінюються.',
            },
          },
        },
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
        {
          slug: 'sin-genitive',
          level: 'B1',
          texts: {
            en: {
              title: 'Per sin bil, hvem sin',
              summary:
                'Everyday way to name the owner: Per sin bil = bilen til Per. Hvem sin jakke er dette?',
            },
            nb: {
              title: 'Per sin bil, hvem sin',
              summary:
                'Muntlig måte å nevne eieren på: Per sin bil = bilen til Per. Hvem sin jakke er dette?',
            },
            ru: {
              title: 'Per sin bil, hvem sin',
              summary:
                'Разговорный способ назвать владельца: Per sin bil = bilen til Per. Hvem sin jakke er dette?',
            },
            uk: {
              title: 'Per sin bil, hvem sin',
              summary:
                'Розмовний спосіб назвати власника: Per sin bil = bilen til Per. Hvem sin jakke er dette?',
            },
          },
        },
      ],
    },
    {
      slug: 'determiner',
      category: 'PRONOUNS',
      titles: {
        en: 'Determiners and quantity',
        nb: 'Determinativer og mengde',
        ru: 'Указательные слова и количество',
        uk: 'Вказівні слова й кількість',
      },
      atoms: [
        {
          slug: 'demonstrative',
          level: 'A1',
          texts: {
            en: {
              title: 'denne / dette / disse and den / det / de',
              summary:
                'Near — denne, far — den; the noun is definite: denne boka, det huset, disse bilene.',
            },
            nb: {
              title: 'denne / dette / disse og den / det / de',
              summary:
                'Nær – denne, lenger unna – den; substantivet er bestemt: denne boka, det huset, disse bilene.',
            },
            ru: {
              title: 'denne / dette / disse и den / det / de',
              summary:
                'Близко — denne, дальше — den; существительное в определённой форме: denne boka, det huset, disse bilene.',
            },
            uk: {
              title: 'denne / dette / disse та den / det / de',
              summary:
                'Близько — denne, далі — den; іменник в означеній формі: denne boka, det huset, disse bilene.',
            },
          },
        },
        {
          slug: 'mange-or-mye',
          level: 'A1',
          texts: {
            en: {
              title: 'mange or mye',
              summary: 'What can be counted — mange biler; what cannot — mye tid.',
            },
            nb: {
              title: 'mange eller mye',
              summary: 'Det som kan telles – mange biler; det som ikke kan telles – mye tid.',
            },
            ru: {
              title: 'mange или mye',
              summary: 'Исчисляемое — mange biler; неисчисляемое — mye tid.',
            },
            uk: {
              title: 'mange чи mye',
              summary: 'Злічуване — mange biler; незлічуване — mye tid.',
            },
          },
        },
        {
          slug: 'few-or-little',
          level: 'A2',
          texts: {
            en: {
              title: 'få or lite, noen få or litt',
              summary: 'få venner, lite tid — not enough; noen få venner, litt tid — some.',
            },
            nb: {
              title: 'få eller lite, noen få eller litt',
              summary:
                'få venner, lite tid – ikke nok; noen få venner, litt tid – en liten mengde.',
            },
            ru: {
              title: 'få или lite, noen få или litt',
              summary: 'få venner, lite tid — мало; noen få venner, litt tid — немного, но есть.',
            },
            uk: {
              title: 'få чи lite, noen få чи litt',
              summary: 'få venner, lite tid — мало; noen få venner, litt tid — трохи, але є.',
            },
          },
        },
        {
          slug: 'flere-or-mer',
          level: 'A2',
          texts: {
            en: {
              title: 'flere or mer, færre or mindre',
              summary: 'What can be counted — flere / færre biler; what cannot — mer / mindre tid.',
            },
            nb: {
              title: 'flere eller mer, færre eller mindre',
              summary:
                'Det som kan telles – flere / færre biler; det som ikke kan telles – mer / mindre tid.',
            },
            ru: {
              title: 'flere или mer, færre или mindre',
              summary: 'Исчисляемое — flere / færre biler; неисчисляемое — mer / mindre tid.',
            },
            uk: {
              title: 'flere чи mer, færre чи mindre',
              summary: 'Злічуване — flere / færre biler; незлічуване — mer / mindre tid.',
            },
          },
        },
        {
          slug: 'all-agreement',
          level: 'A2',
          texts: {
            en: {
              title: 'all, alt, alle',
              summary: 'By gender and number: all maten, alt vannet, alle barna.',
            },
            nb: {
              title: 'all, alt, alle',
              summary: 'Etter kjønn og tall: all maten, alt vannet, alle barna.',
            },
            ru: {
              title: 'all, alt, alle',
              summary: 'По роду и числу: all maten, alt vannet, alle barna.',
            },
            uk: {
              title: 'all, alt, alle',
              summary: 'За родом і числом: all maten, alt vannet, alle barna.',
            },
          },
        },
        {
          slug: 'alle-or-hele',
          level: 'A2',
          texts: {
            en: {
              title: 'alle or hele',
              summary: 'One whole thing — hele dagen; every one of many — alle dagene.',
            },
            nb: {
              title: 'alle eller hele',
              summary: 'Én ting fra start til slutt – hele dagen; hver av mange – alle dagene.',
            },
            ru: {
              title: 'alle или hele',
              summary:
                'Одно целиком — hele dagen (весь день); каждый из многих — alle dagene (все дни).',
            },
            uk: {
              title: 'alle чи hele',
              summary:
                'Одне повністю — hele dagen (увесь день); кожен із багатьох — alle dagene (усі дні).',
            },
          },
        },
        {
          slug: 'each',
          level: 'A2',
          texts: {
            en: {
              title: 'hver, hvert + singular',
              summary: 'The noun is indefinite singular: hver dag, hvert år — not «hver dagen».',
            },
            nb: {
              title: 'hver, hvert + entall',
              summary:
                'Substantivet står i ubestemt entall: hver dag, hvert år – ikke «hver dagen».',
            },
            ru: {
              title: 'hver, hvert + единственное число',
              summary:
                'Существительное в неопределённой форме: hver dag, hvert år — не «hver dagen».',
            },
            uk: {
              title: 'hver, hvert + однина',
              summary: 'Іменник у неозначеній формі: hver dag, hvert år — не «hver dagen».',
            },
          },
        },
        {
          slug: 'both',
          level: 'B1',
          texts: {
            en: {
              title: 'begge or begge deler',
              summary:
                'Two people or things — begge bilene; two different matters — begge deler: Te eller kaffe? Begge deler.',
            },
            nb: {
              title: 'begge eller begge deler',
              summary:
                'To personer eller ting – begge bilene; to ulike saker – begge deler: Te eller kaffe? Begge deler.',
            },
            ru: {
              title: 'begge или begge deler',
              summary:
                'Два человека или предмета — begge bilene; «и то и другое» — begge deler: Te eller kaffe? Begge deler.',
            },
            uk: {
              title: 'begge чи begge deler',
              summary:
                'Двоє людей або предметів — begge bilene; «і те, і те» — begge deler: Te eller kaffe? Begge deler.',
            },
          },
        },
        {
          slug: 'other',
          level: 'A2',
          texts: {
            en: {
              title: 'annen, annet, andre',
              summary: 'en annen bil, et annet hus, andre biler; definite — den andre bilen.',
            },
            nb: {
              title: 'annen, annet, andre',
              summary: 'en annen bil, et annet hus, andre biler; bestemt form – den andre bilen.',
            },
            ru: {
              title: 'annen, annet, andre',
              summary:
                'en annen bil, et annet hus, andre biler; в определённой форме — den andre bilen.',
            },
            uk: {
              title: 'annen, annet, andre',
              summary:
                'en annen bil, et annet hus, andre biler; в означеній формі — den andre bilen.',
            },
          },
        },
        {
          slug: 'same-or-such',
          level: 'B1',
          texts: {
            en: {
              title: 'samme and slik / slikt / slike',
              summary:
                'The same one — den samme bilen; that kind — en slik bil, et slikt hus, slike hus.',
            },
            nb: {
              title: 'samme og slik / slikt / slike',
              summary:
                'Den ene og samme – den samme bilen; av den typen – en slik bil, et slikt hus, slike hus.',
            },
            ru: {
              title: 'samme и slik / slikt / slike',
              summary:
                'Тот же самый — den samme bilen; такой — en slik bil, et slikt hus, slike hus.',
            },
            uk: {
              title: 'samme і slik / slikt / slike',
              summary: 'Той самий — den samme bilen; такий — en slik bil, et slikt hus, slike hus.',
            },
          },
        },
        {
          slug: 'own',
          level: 'B1',
          texts: {
            en: {
              title: 'egen, eget, egne',
              summary: 'The noun stays indefinite: min egen bil, sitt eget hus, våre egne regler.',
            },
            nb: {
              title: 'egen, eget, egne',
              summary:
                'Substantivet står i ubestemt form: min egen bil, sitt eget hus, våre egne regler.',
            },
            ru: {
              title: 'egen, eget, egne',
              summary:
                'Существительное остаётся в неопределённой форме: min egen bil, sitt eget hus, våre egne regler.',
            },
            uk: {
              title: 'egen, eget, egne',
              summary:
                'Іменник залишається в неозначеній формі: min egen bil, sitt eget hus, våre egne regler.',
            },
          },
        },
        {
          slug: 'which',
          level: 'A2',
          texts: {
            en: {
              title: 'hvilken, hvilket, hvilke',
              summary: 'By gender and number: hvilken bil, hvilket hus, hvilke bøker.',
            },
            nb: {
              title: 'hvilken, hvilket, hvilke',
              summary: 'Etter kjønn og tall: hvilken bil, hvilket hus, hvilke bøker.',
            },
            ru: {
              title: 'hvilken, hvilket, hvilke',
              summary: '«Какой» по роду и числу: hvilken bil, hvilket hus, hvilke bøker.',
            },
            uk: {
              title: 'hvilken, hvilket, hvilke',
              summary: '«Який» за родом і числом: hvilken bil, hvilket hus, hvilke bøker.',
            },
          },
        },
        {
          slug: 'what-kind',
          level: 'A2',
          texts: {
            en: {
              title: 'hva slags',
              summary:
                'Asks about the type and never changes, no article: Hva slags musikk liker du? Hva slags hus bor du i?',
            },
            nb: {
              title: 'hva slags',
              summary:
                'Spør om typen, bøyes aldri, uten artikkel: Hva slags musikk liker du? Hva slags hus bor du i?',
            },
            ru: {
              title: 'hva slags',
              summary:
                'Вопрос о типе; не меняется, без артикля: Hva slags musikk liker du? Hva slags hus bor du i?',
            },
            uk: {
              title: 'hva slags',
              summary:
                'Питання про тип; не змінюється, без артикля: Hva slags musikk liker du? Hva slags hus bor du i?',
            },
          },
        },
        {
          slug: 'som-helst',
          level: 'B1',
          texts: {
            en: {
              title: 'hvem / hva / når som helst',
              summary: '«Any»: Du kan ringe når som helst. Hvem som helst kan delta.',
            },
            nb: {
              title: 'hvem / hva / når som helst',
              summary:
                'Det spiller ingen rolle hvem eller hva: Du kan ringe når som helst. Hvem som helst kan delta.',
            },
            ru: {
              title: 'hvem / hva / når som helst',
              summary: '«Любой, что угодно»: Du kan ringe når som helst. Hvem som helst kan delta.',
            },
            uk: {
              title: 'hvem / hva / når som helst',
              summary: '«Будь-хто, будь-що»: Du kan ringe når som helst. Hvem som helst kan delta.',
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
          slug: 'subject-form',
          level: 'A1',
          texts: {
            en: {
              title: 'Subject form: jeg, du, han, hun, vi, dere, de',
              summary: 'The subject is always said: Jeg bor her. — not «Bor her».',
            },
            nb: {
              title: 'Subjektsform: jeg, du, han, hun, vi, dere, de',
              summary: 'Subjektet må alltid være med: Jeg bor her. – ikke «Bor her».',
            },
            ru: {
              title: 'Форма подлежащего: jeg, du, han, hun, vi, dere, de',
              summary: 'Подлежащее не опускают: Jeg bor her. — не «Bor her».',
            },
            uk: {
              title: 'Форма підмета: jeg, du, han, hun, vi, dere, de',
              summary: 'Підмет не пропускають: Jeg bor her. — не «Bor her».',
            },
          },
        },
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
          slug: 'det-identifying',
          level: 'A1',
          texts: {
            en: {
              title: 'Det er … when saying who or what it is',
              summary:
                'One form for people, things and the plural: Det er broren min. Det er naboene våre.',
            },
            nb: {
              title: 'Det er … når vi sier hvem eller hva det er',
              summary:
                'Samme form om personer, ting og flertall: Det er broren min. Det er naboene våre.',
            },
            ru: {
              title: 'Det er … — «это …»',
              summary:
                'Одна форма о людях, вещах и о многих: Det er broren min. Det er naboene våre.',
            },
            uk: {
              title: 'Det er … — «це …»',
              summary:
                'Одна форма про людей, речі та про багатьох: Det er broren min. Det er naboene våre.',
            },
          },
        },
        {
          slug: 'det-about-idea',
          level: 'A2',
          texts: {
            en: {
              title: 'det about a whole thought',
              summary: 'Not about one noun: Han kommer ikke. Det er synd. Jeg vet det.',
            },
            nb: {
              title: 'det om en hel tanke',
              summary: 'Ikke om ett substantiv: Han kommer ikke. Det er synd. Jeg vet det.',
            },
            ru: {
              title: 'det о целой мысли',
              summary: 'Не об одном слове: Han kommer ikke. Det er synd. Jeg vet det.',
            },
            uk: {
              title: 'det про цілу думку',
              summary: 'Не про одне слово: Han kommer ikke. Det er synd. Jeg vet det.',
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
          slug: 'seg-selv',
          level: 'B1',
          texts: {
            en: {
              title: 'seg or seg selv',
              summary:
                'Usual actions — seg: Han vasker seg. Stress on oneself — seg selv: Han snakker med seg selv.',
            },
            nb: {
              title: 'seg eller seg selv',
              summary:
                'Vanlige handlinger – seg: Han vasker seg. Når det er uventet eller trykktungt – seg selv: Han snakker med seg selv.',
            },
            ru: {
              title: 'seg или seg selv',
              summary:
                'Обычное действие — seg: Han vasker seg. «Сам с собой, самого себя» — seg selv: Han snakker med seg selv.',
            },
            uk: {
              title: 'seg чи seg selv',
              summary:
                'Звичайна дія — seg: Han vasker seg. «Сам із собою, самого себе» — seg selv: Han snakker med seg selv.',
            },
          },
        },
        {
          slug: 'self-emphasis',
          level: 'B1',
          texts: {
            en: {
              title: 'selv: without help',
              summary: 'It does not change: Hun malte huset selv. Vi lager maten selv.',
            },
            nb: {
              title: 'selv: uten hjelp',
              summary: 'Bøyes ikke: Hun malte huset selv. Vi lager maten selv.',
            },
            ru: {
              title: 'selv: сам, без помощи',
              summary: 'Не меняется: Hun malte huset selv. Vi lager maten selv.',
            },
            uk: {
              title: 'selv: сам, без допомоги',
              summary: 'Не змінюється: Hun malte huset selv. Vi lager maten selv.',
            },
          },
        },
        {
          slug: 'reciprocal',
          level: 'A2',
          texts: {
            en: {
              title: 'hverandre: each other',
              summary: 'De hjelper hverandre. — not «De hjelper seg».',
            },
            nb: {
              title: 'hverandre: gjensidig',
              summary: 'De hjelper hverandre. – ikke «De hjelper seg».',
            },
            ru: {
              title: 'hverandre: друг друга',
              summary: 'De hjelper hverandre. — не «De hjelper seg».',
            },
            uk: {
              title: 'hverandre: одне одного',
              summary: 'De hjelper hverandre. — не «De hjelper seg».',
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
          slug: 'man-object',
          level: 'B2',
          texts: {
            en: {
              title: 'man → en, ens, seg',
              summary: 'man is only a subject: Man blir glad når noen hjelper en.',
            },
            nb: {
              title: 'man → en, ens, seg',
              summary: 'man er bare subjekt: Man blir glad når noen hjelper en.',
            },
            ru: {
              title: 'man → en, ens, seg',
              summary: 'man бывает только подлежащим: Man blir glad når noen hjelper en.',
            },
            uk: {
              title: 'man → en, ens, seg',
              summary: 'man буває лише підметом: Man blir glad når noen hjelper en.',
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
        {
          slug: 'formal-de',
          level: 'C1',
          texts: {
            en: {
              title: 'Formal De, Dem, Deres',
              summary:
                'Old-fashioned polite address with a capital letter; today du is normal: Kan jeg hjelpe Dem?',
            },
            nb: {
              title: 'Høflig De, Dem, Deres',
              summary:
                'Gammeldags høflig tiltale med stor bokstav; i dag er du vanlig: Kan jeg hjelpe Dem?',
            },
            ru: {
              title: 'Вежливое De, Dem, Deres',
              summary: 'Устаревшее «Вы», с большой буквы; сейчас обычно du: Kan jeg hjelpe Dem?',
            },
            uk: {
              title: 'Ввічливе De, Dem, Deres',
              summary: 'Застаріле «Ви», з великої літери; зараз зазвичай du: Kan jeg hjelpe Dem?',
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
          slug: 'predicative-agreement',
          level: 'A1',
          texts: {
            en: {
              title: 'Agreement after er, blir',
              summary:
                'The adjective follows the subject: Bilen er fin. Huset er fint. Bilene er fine.',
            },
            nb: {
              title: 'Samsvar etter er, blir',
              summary: 'Adjektivet følger subjektet: Bilen er fin. Huset er fint. Bilene er fine.',
            },
            ru: {
              title: 'Согласование после er, blir',
              summary:
                'Прилагательное согласуется с подлежащим: Bilen er fin. Huset er fint. Bilene er fine.',
            },
            uk: {
              title: 'Узгодження після er, blir',
              summary:
                'Прикметник узгоджується з підметом: Bilen er fin. Huset er fint. Bilene er fine.',
            },
          },
        },
        {
          slug: 'no-t',
          level: 'A2',
          texts: {
            en: {
              title: 'Adjectives without -t',
              summary:
                '-ig, -sk (nationality) and -t stems: et hyggelig sted, et norsk firma, et svart hus.',
            },
            nb: {
              title: 'Adjektiv uten -t',
              summary:
                'På -ig, -sk (nasjonalitet) og -t: et hyggelig sted, et norsk firma, et svart hus.',
            },
            ru: {
              title: 'Прилагательные без -t',
              summary:
                'На -ig, -sk (национальность) и -t: et hyggelig sted, et norsk firma, et svart hus.',
            },
            uk: {
              title: 'Прикметники без -t',
              summary:
                'На -ig, -sk (національність) і -t: et hyggelig sted, et norsk firma, et svart hus.',
            },
          },
        },
        {
          slug: 'neuter-tt',
          level: 'A2',
          texts: {
            en: {
              title: 'Neuter in -tt',
              summary: 'After a stressed vowel: ny → nytt, blå → blått, fri → fritt.',
            },
            nb: {
              title: 'Intetkjønn på -tt',
              summary: 'Etter trykksterk vokal: ny → nytt, blå → blått, fri → fritt.',
            },
            ru: {
              title: 'Средний род на -tt',
              summary: 'После ударного гласного: ny → nytt, blå → blått, fri → fritt.',
            },
            uk: {
              title: 'Середній рід на -tt',
              summary: 'Після наголошеного голосного: ny → nytt, blå → blått, fri → fritt.',
            },
          },
        },
        {
          slug: 'invariable',
          level: 'A2',
          texts: {
            en: {
              title: 'Adjectives that never change',
              summary: 'Those in -e, -a and some others: et moderne hus, rosa sko, et bra svar.',
            },
            nb: {
              title: 'Adjektiv som ikke bøyes',
              summary: 'De på -e, -a og noen andre: et moderne hus, rosa sko, et bra svar.',
            },
            ru: {
              title: 'Неизменяемые прилагательные',
              summary: 'На -e, -a и некоторые другие: et moderne hus, rosa sko, et bra svar.',
            },
            uk: {
              title: 'Незмінні прикметники',
              summary: 'На -e, -a та деякі інші: et moderne hus, rosa sko, et bra svar.',
            },
          },
        },
        {
          slug: 'el-en-er',
          level: 'A2',
          texts: {
            en: {
              title: 'gammel → gamle, sulten → sultne',
              summary: 'Those in -el, -en, -er lose an e before -e: vakker → vakre.',
            },
            nb: {
              title: 'gammel → gamle, sulten → sultne',
              summary: 'De på -el, -en, -er mister en e foran -e: vakker → vakre.',
            },
            ru: {
              title: 'gammel → gamle, sulten → sultne',
              summary: 'На -el, -en, -er перед -e выпадает e: vakker → vakre.',
            },
            uk: {
              title: 'gammel → gamle, sulten → sultne',
              summary: 'На -el, -en, -er перед -e випадає e: vakker → vakre.',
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
          slug: 'after-possessive',
          level: 'A2',
          texts: {
            en: {
              title: 'min nye bil: -e after the owner',
              summary:
                'After min, hans, Karis the adjective has -e, the noun no ending: hennes nye hus.',
            },
            nb: {
              title: 'min nye bil: -e etter eieren',
              summary:
                'Etter min, hans, Karis får adjektivet -e, substantivet ingen endelse: hennes nye hus.',
            },
            ru: {
              title: 'min nye bil: -e после владельца',
              summary:
                'После min, hans, Karis у прилагательного -e, существительное без окончания: hennes nye hus.',
            },
            uk: {
              title: 'min nye bil: -e після власника',
              summary:
                'Після min, hans, Karis у прикметника -e, іменник без закінчення: hennes nye hus.',
            },
          },
        },
        {
          slug: 'without-noun',
          level: 'A2',
          texts: {
            en: {
              title: '«The red one»: den røde',
              summary: 'No word for «one»: Jeg tar den røde. Har du en større?',
            },
            nb: {
              title: 'Adjektiv uten substantiv: den røde',
              summary: 'Substantivet er kjent og blir utelatt: Jeg tar den røde. Har du en større?',
            },
            ru: {
              title: 'Без существительного: den røde',
              summary: 'Предмет уже понятен: Jeg tar den røde. Har du en større?',
            },
            uk: {
              title: 'Без іменника: den røde',
              summary: 'Предмет уже зрозумілий: Jeg tar den røde. Har du en større?',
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
          slug: 'comparative-invariable',
          level: 'A2',
          texts: {
            en: {
              title: 'The comparative does not change',
              summary: 'et større hus, større biler, den større bilen — never «størret».',
            },
            nb: {
              title: 'Komparativ bøyes ikke',
              summary: 'et større hus, større biler, den større bilen – aldri «størret».',
            },
            ru: {
              title: 'Сравнительная степень не меняется',
              summary: 'et større hus, større biler, den større bilen — никогда «størret».',
            },
            uk: {
              title: 'Вищий ступінь не змінюється',
              summary: 'et større hus, større biler, den større bilen — ніколи «størret».',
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
          slug: 'too-or-enough',
          level: 'A2',
          texts: {
            en: {
              title: 'for stor, stor nok',
              summary:
                '«Too» stands before the adjective, nok after it: Buksa er for stor. Den er ikke lang nok.',
            },
            nb: {
              title: 'for stor, stor nok',
              summary:
                'for står foran adjektivet, nok etter: Buksa er for stor. Den er ikke lang nok.',
            },
            ru: {
              title: 'for stor, stor nok',
              summary:
                'for («слишком») — перед прилагательным, nok — после: Buksa er for stor. Den er ikke lang nok.',
            },
            uk: {
              title: 'for stor, stor nok',
              summary:
                'for («занадто») — перед прикметником, nok — після: Buksa er for stor. Den er ikke lang nok.',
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
          slug: 'participle-ede',
          level: 'B2',
          texts: {
            en: {
              title: 'Participle in the definite form: -ede',
              summary: 'ladet → det ladede batteriet; skrevet → det skrevne svaret.',
            },
            nb: {
              title: 'Partisipp i bestemt form: -ede',
              summary: 'ladet → det ladede batteriet; skrevet → det skrevne svaret.',
            },
            ru: {
              title: 'Причастие в определённой форме: -ede',
              summary: 'ladet → det ladede batteriet; skrevet → det skrevne svaret.',
            },
            uk: {
              title: 'Дієприкметник в означеній формі: -ede',
              summary: 'ladet → det ladede batteriet; skrevet → det skrevne svaret.',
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
          slug: 'absolute-comparative',
          level: 'B2',
          texts: {
            en: {
              title: 'en eldre dame: comparative without comparing',
              summary: '«Rather», not «more»: en eldre dame is younger than en gammel dame.',
            },
            nb: {
              title: 'en eldre dame: komparativ uten sammenligning',
              summary:
                'Betyr «ganske», ikke «mer»: en eldre dame, en større bedrift, i lengre tid.',
            },
            ru: {
              title: 'en eldre dame: сравнительная без сравнения',
              summary:
                '«Довольно», а не «более»: en eldre dame — пожилая дама, i lengre tid — довольно долго.',
            },
            uk: {
              title: 'en eldre dame: вищий ступінь без порівняння',
              summary:
                '«Доволі», а не «більш»: en eldre dame — літня пані, i lengre tid — доволі довго.',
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
          slug: 'degree-with-comparative',
          level: 'B1',
          texts: {
            en: {
              title: 'mye bedre, but veldig bra',
              summary: 'The comparative takes mye, litt, enda: mye bedre — not «veldig bedre».',
            },
            nb: {
              title: 'mye bedre, men veldig bra',
              summary:
                'Komparativ forsterkes med mye, litt, enda: mye bedre – ikke «veldig bedre».',
            },
            ru: {
              title: 'mye bedre, но veldig bra',
              summary:
                'Сравнительную степень усиливают mye, litt, enda: mye bedre — не «veldig bedre».',
            },
            uk: {
              title: 'mye bedre, але veldig bra',
              summary: 'Вищий ступінь підсилюють mye, litt, enda: mye bedre — не «veldig bedre».',
            },
          },
        },
        {
          slug: 'lang-lenge-langt',
          level: 'A2',
          texts: {
            en: {
              title: 'lang, lenge, langt',
              summary:
                'A long thing — en lang vei, a long time — vente lenge, a long distance — bo langt unna.',
            },
            nb: {
              title: 'lang, lenge, langt',
              summary: 'En ting – en lang vei, tid – vente lenge, avstand – bo langt unna.',
            },
            ru: {
              title: 'lang, lenge, langt',
              summary: 'Предмет — en lang vei, время — vente lenge, расстояние — bo langt unna.',
            },
            uk: {
              title: 'lang, lenge, langt',
              summary: 'Предмет — en lang vei, час — vente lenge, відстань — bo langt unna.',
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
      slug: 'numeral',
      category: 'NUMERALS',
      titles: {
        en: 'Numbers',
        nb: 'Tallord',
        ru: 'Числительные',
        uk: 'Числівники',
      },
      atoms: [
        {
          slug: 'cardinal',
          level: 'A1',
          texts: {
            en: {
              title: 'Numbers above twenty',
              summary:
                'Tens first, one word: tjueen, trettifem. Above a hundred — separate words: hundre og ti.',
            },
            nb: {
              title: 'Tall over tjue',
              summary:
                'Tieren først, i ett ord: tjueen, trettifem. Over hundre – flere ord: hundre og ti.',
            },
            ru: {
              title: 'Числа больше двадцати',
              summary:
                'Сначала десятки, одним словом: tjueen, trettifem. Больше ста — раздельно: hundre og ti.',
            },
            uk: {
              title: 'Числа понад двадцять',
              summary:
                'Спочатку десятки, одним словом: tjueen, trettifem. Понад сто — окремо: hundre og ti.',
            },
          },
        },
        {
          slug: 'one-agreement',
          level: 'A2',
          texts: {
            en: {
              title: 'én or ett',
              summary: '«One» has gender: én bil, ett hus, tjueett hus. Counting: ett, to, tre.',
            },
            nb: {
              title: 'én eller ett',
              summary:
                'Tallet 1 følger kjønnet: én bil, ett hus, tjueett hus. Når vi teller: ett, to, tre.',
            },
            ru: {
              title: 'én или ett',
              summary:
                'Число 1 согласуется по роду: én bil, ett hus, tjueett hus. При счёте: ett, to, tre.',
            },
            uk: {
              title: 'én чи ett',
              summary:
                'Число 1 узгоджується за родом: én bil, ett hus, tjueett hus. Під час лічби: ett, to, tre.',
            },
          },
        },
        {
          slug: 'ordinal',
          level: 'A2',
          texts: {
            en: {
              title: 'Ordinal numbers',
              summary:
                'With den / det and a definite noun: den første dagen, det tredje året, i femte etasje.',
            },
            nb: {
              title: 'Ordenstall',
              summary:
                'Med den / det og bestemt substantiv: den første dagen, det tredje året. Uten: i femte etasje.',
            },
            ru: {
              title: 'Порядковые числительные',
              summary:
                'С den / det и определённой формой: den første dagen, det tredje året. Без них: i femte etasje.',
            },
            uk: {
              title: 'Порядкові числівники',
              summary:
                'З den / det та означеною формою: den første dagen, det tredje året. Без них: i femte etasje.',
            },
          },
        },
        {
          slug: 'date',
          level: 'A2',
          texts: {
            en: {
              title: 'Dates: den 5. mai',
              summary:
                'An ordinal, a full stop after the figure, the month in lower case: den 5. mai 2026.',
            },
            nb: {
              title: 'Dato: den 5. mai',
              summary:
                'Ordenstall, punktum etter tallet, liten bokstav i måneden: den 5. mai 2026.',
            },
            ru: {
              title: 'Дата: den 5. mai',
              summary:
                'Порядковое числительное, точка после цифры, месяц с маленькой буквы: den 5. mai 2026.',
            },
            uk: {
              title: 'Дата: den 5. mai',
              summary:
                'Порядковий числівник, крапка після цифри, місяць з малої літери: den 5. mai 2026.',
            },
          },
        },
        {
          slug: 'clock',
          level: 'A1',
          texts: {
            en: {
              title: 'The time: halv tre, kvart på',
              summary: 'halv tre = 2.30, not 3.30. ti på halv tre = 2.20, kvart over to = 2.15.',
            },
            nb: {
              title: 'Klokka: halv tre, kvart på',
              summary: 'halv tre = 2.30, ikke 3.30. ti på halv tre = 2.20, kvart over to = 2.15.',
            },
            ru: {
              title: 'Время: halv tre, kvart på',
              summary: 'halv tre = 2.30, а не 3.30. ti på halv tre = 2.20, kvart over to = 2.15.',
            },
            uk: {
              title: 'Година: halv tre, kvart på',
              summary: 'halv tre = 2.30, а не 3.30. ti på halv tre = 2.20, kvart over to = 2.15.',
            },
          },
        },
        {
          slug: 'written-numbers',
          level: 'A2',
          texts: {
            en: {
              title: 'Comma in decimals, space in thousands',
              summary: '3,5 prosent (tre komma fem), 10 000 kroner.',
            },
            nb: {
              title: 'Komma i desimaltall, mellomrom i tusen',
              summary: '3,5 prosent (tre komma fem), 10 000 kroner.',
            },
            ru: {
              title: 'Запятая в дробях, пробел в тысячах',
              summary: '3,5 prosent (tre komma fem), 10 000 kroner.',
            },
            uk: {
              title: 'Кома в дробах, пробіл у тисячах',
              summary: '3,5 prosent (tre komma fem), 10 000 kroner.',
            },
          },
        },
        {
          slug: 'fraction',
          level: 'B1',
          texts: {
            en: {
              title: 'Fractions: en tredjedel, halvannen',
              summary: 'to tredjedeler, tre fjerdedeler, en halv time, halvannen time = 1,5.',
            },
            nb: {
              title: 'Brøk: en tredjedel, halvannen',
              summary: 'to tredjedeler, tre fjerdedeler, en halv time, halvannen time = 1,5.',
            },
            ru: {
              title: 'Дроби: en tredjedel, halvannen',
              summary: 'to tredjedeler, tre fjerdedeler, en halv time, halvannen time = 1,5.',
            },
            uk: {
              title: 'Дроби: en tredjedel, halvannen',
              summary: 'to tredjedeler, tre fjerdedeler, en halv time, halvannen time = 1,5.',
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
          slug: 'place-i-or-pa',
          level: 'A1',
          texts: {
            en: {
              title: 'Place: i or på',
              summary:
                'Inside, towns, countries — i: i huset, i Norge. A surface, many institutions — på: på bordet, på skolen.',
            },
            nb: {
              title: 'Sted: i eller på',
              summary:
                'Inne i, byer, land – i: i huset, i Norge. Flate og mange institusjoner – på: på bordet, på skolen.',
            },
            ru: {
              title: 'Место: i или på',
              summary:
                'Внутри, города, страны — i: i huset, i Norge. Поверхность, многие учреждения — på: på bordet, på skolen.',
            },
            uk: {
              title: 'Місце: i чи på',
              summary:
                'Усередині, міста, країни — i: i huset, i Norge. Поверхня, багато закладів — på: på bordet, på skolen.',
            },
          },
        },
        {
          slug: 'direction-til',
          level: 'A1',
          texts: {
            en: {
              title: 'Where to: til',
              summary:
                'A goal takes til: Jeg reiser til Oslo. Where one already is — i / på: Jeg er i Oslo.',
            },
            nb: {
              title: 'Retning: til',
              summary:
                'Målet får til: Jeg reiser til Oslo. Der man allerede er – i / på: Jeg er i Oslo.',
            },
            ru: {
              title: 'Куда: til',
              summary:
                'Цель движения — с til: Jeg reiser til Oslo. Где уже находимся — i / på: Jeg er i Oslo.',
            },
            uk: {
              title: 'Куди: til',
              summary:
                'Мета руху — з til: Jeg reiser til Oslo. Де вже перебуваємо — i / på: Jeg er i Oslo.',
            },
          },
        },
        {
          slug: 'hos',
          level: 'A2',
          texts: {
            en: {
              title: "hos: at someone's place",
              summary: 'With a person, not a building: hos legen, hos Kari, hos oss.',
            },
            nb: {
              title: 'hos: der noen bor eller jobber',
              summary: 'Med en person, ikke en bygning: hos legen, hos Kari, hos oss.',
            },
            ru: {
              title: 'hos: у кого-то',
              summary: 'С человеком, а не со зданием: hos legen, hos Kari, hos oss.',
            },
            uk: {
              title: 'hos: у когось',
              summary: 'З людиною, а не з будівлею: hos legen, hos Kari, hos oss.',
            },
          },
        },
        {
          slug: 'calendar',
          level: 'A1',
          texts: {
            en: {
              title: 'When: på mandag, i mai, i 2024',
              summary:
                'A day — på; a month, a year, a season — i; the clock — no preposition: klokka to.',
            },
            nb: {
              title: 'Når: på mandag, i mai, i 2024',
              summary:
                'Dag – på; måned, år, årstid – i; klokkeslett – uten preposisjon: klokka to.',
            },
            ru: {
              title: 'Когда: på mandag, i mai, i 2024',
              summary: 'День — på; месяц, год, время года — i; часы — без предлога: klokka to.',
            },
            uk: {
              title: 'Коли: på mandag, i mai, i 2024',
              summary:
                'День — på; місяць, рік, пора року — i; години — без прийменника: klokka to.',
            },
          },
        },
        {
          slug: 'habitual-time',
          level: 'A2',
          texts: {
            en: {
              title: 'Every time: om kvelden, på mandager',
              summary: 'Usually — om kvelden, om sommeren; one time — i kveld, i sommer.',
            },
            nb: {
              title: 'Hver gang: om kvelden, på mandager',
              summary: 'Vanligvis – om kvelden, om sommeren; én gang – i kveld, i sommer.',
            },
            ru: {
              title: 'Регулярно: om kvelden, på mandager',
              summary: 'Обычно — om kvelden, om sommeren; один раз — i kveld, i sommer.',
            },
            uk: {
              title: 'Регулярно: om kvelden, på mandager',
              summary: 'Зазвичай — om kvelden, om sommeren; один раз — i kveld, i sommer.',
            },
          },
        },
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
        {
          slug: 'time-pa',
          level: 'B1',
          texts: {
            en: {
              title: 'på to år: with «not», or how fast',
              summary: 'Jeg har ikke sett ham på to år. Hun leste boka på to dager. — not i.',
            },
            nb: {
              title: 'på to år: med ikke, eller hvor fort',
              summary: 'Jeg har ikke sett ham på to år. Hun leste boka på to dager. – ikke i.',
            },
            ru: {
              title: 'på to år: с отрицанием или «за сколько»',
              summary: 'Jeg har ikke sett ham på to år. Hun leste boka på to dager. — не i.',
            },
            uk: {
              title: 'på to år: із запереченням або «за скільки»',
              summary: 'Jeg har ikke sett ham på to år. Hun leste boka på to dager. — не i.',
            },
          },
        },
        {
          slug: 'in-question',
          level: 'A2',
          texts: {
            en: {
              title: 'The preposition ends the question',
              summary: 'Hva tenker du på? Hvem snakker du med? — not «På hva tenker du?»',
            },
            nb: {
              title: 'Preposisjonen til slutt i spørsmålet',
              summary: 'Hva tenker du på? Hvem snakker du med? – sjelden «På hva tenker du?»',
            },
            ru: {
              title: 'Предлог в конце вопроса',
              summary: 'Hva tenker du på? Hvem snakker du med? — не «På hva tenker du?»',
            },
            uk: {
              title: 'Прийменник у кінці питання',
              summary: 'Hva tenker du på? Hvem snakker du med? — не «På hva tenker du?»',
            },
          },
        },
        {
          slug: 'before-at',
          level: 'B1',
          texts: {
            en: {
              title: 'Preposition + at',
              summary:
                'The preposition stays before a clause: Jeg er glad for at du kom. Vi venter på at det skal begynne.',
            },
            nb: {
              title: 'Preposisjon + at',
              summary:
                'Preposisjonen blir stående foran leddsetningen: Jeg er glad for at du kom. Vi venter på at det skal begynne.',
            },
            ru: {
              title: 'Предлог + at',
              summary:
                'Предлог сохраняется перед придаточным: Jeg er glad for at du kom. Vi venter på at det skal begynne.',
            },
            uk: {
              title: 'Прийменник + at',
              summary:
                'Прийменник зберігається перед підрядним: Jeg er glad for at du kom. Vi venter på at det skal begynne.',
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
          slug: 'perfect-er',
          level: 'B1',
          texts: {
            en: {
              title: 'er kommet beside har kommet',
              summary:
                'With movement and change both are correct: Han er / har reist. Våren er kommet.',
            },
            nb: {
              title: 'er kommet ved siden av har kommet',
              summary:
                'Ved bevegelse og endring er begge riktige: Han er / har reist. Våren er kommet.',
            },
            ru: {
              title: 'er kommet наряду с har kommet',
              summary:
                'При движении и перемене верны обе формы: Han er / har reist. Våren er kommet.',
            },
            uk: {
              title: 'er kommet поряд із har kommet',
              summary:
                'За руху чи зміни правильні обидві форми: Han er / har reist. Våren er kommet.',
            },
          },
        },
        {
          slug: 'preterite-reaction',
          level: 'B1',
          texts: {
            en: {
              title: 'Preterite for an impression now',
              summary: 'Reacting to what you see or taste: Så fint det var her! Dette smakte godt!',
            },
            nb: {
              title: 'Preteritum om inntrykk akkurat nå',
              summary: 'Når vi reagerer på noe: Så fint det var her! Dette smakte godt!',
            },
            ru: {
              title: 'Претеритум о впечатлении сейчас',
              summary:
                'Реакция на то, что видим или пробуем: Så fint det var her! Dette smakte godt!',
            },
            uk: {
              title: 'Претерит про враження зараз',
              summary:
                'Реакція на те, що бачимо чи куштуємо: Så fint det var her! Dette smakte godt!',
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
          slug: 'future-perfect',
          level: 'B2',
          texts: {
            en: {
              title: 'Done by a time in the future: skal / vil ha + participle',
              summary: 'Før jul skal jeg ha lest hele boka.',
            },
            nb: {
              title: 'Ferdig før et tidspunkt i framtida: skal / vil ha + partisipp',
              summary: 'Før jul skal jeg ha lest hele boka.',
            },
            ru: {
              title: 'Будет сделано к сроку: skal / vil ha + причастие',
              summary: 'Før jul skal jeg ha lest hele boka.',
            },
            uk: {
              title: 'Буде зроблено до терміну: skal / vil ha + дієприкметник',
              summary: 'Før jul skal jeg ha lest hele boka.',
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
        {
          slug: 'story-present',
          level: 'B2',
          texts: {
            en: {
              title: 'Present tense in a story',
              summary:
                'Makes the past vivid: Så kommer han inn og sier at alt er borte. Do not mix the tenses.',
            },
            nb: {
              title: 'Presens i fortelling',
              summary:
                'Gjør fortida levende: Så kommer han inn og sier at alt er borte. Ikke bland tidene.',
            },
            ru: {
              title: 'Настоящее время в рассказе',
              summary:
                'Оживляет прошлое: Så kommer han inn og sier at alt er borte. Времена не смешивают.',
            },
            uk: {
              title: 'Теперішній час у розповіді',
              summary:
                'Оживляє минуле: Så kommer han inn og sier at alt er borte. Часи не змішують.',
            },
          },
        },
      ],
    },
    {
      slug: 'verb',
      category: 'VERBS',
      titles: {
        en: 'Verb patterns',
        nb: 'Verbtyper og verbmønstre',
        ru: 'Глагольные конструкции',
        uk: 'Дієслівні конструкції',
      },
      atoms: [
        {
          slug: 'bli-or-vaere',
          level: 'A2',
          texts: {
            en: {
              title: 'bli or være',
              summary: 'A change — bli: Han ble syk. A state — være: Han er syk.',
            },
            nb: {
              title: 'bli eller være',
              summary: 'Endring – bli: Han ble syk. Tilstand – være: Han er syk.',
            },
            ru: {
              title: 'bli или være',
              summary:
                'Перемена — bli: Han ble syk (заболел). Состояние — være: Han er syk (болен).',
            },
            uk: {
              title: 'bli чи være',
              summary: 'Зміна — bli: Han ble syk (захворів). Стан — være: Han er syk (хворий).',
            },
          },
        },
        {
          slug: 'position-pairs',
          level: 'A2',
          texts: {
            en: {
              title: 'legge or ligge, sette or sitte',
              summary:
                'Put something — legge, sette; be there — ligge, sitte: Jeg legger boka her. Boka ligger her.',
            },
            nb: {
              title: 'legge eller ligge, sette eller sitte',
              summary:
                'Plassere noe – legge, sette; være et sted – ligge, sitte: Jeg legger boka her. Boka ligger her.',
            },
            ru: {
              title: 'legge или ligge, sette или sitte',
              summary:
                'Положить — legge, sette; лежать, сидеть — ligge, sitte: Jeg legger boka her. Boka ligger her.',
            },
            uk: {
              title: 'legge чи ligge, sette чи sitte',
              summary:
                'Покласти — legge, sette; лежати, сидіти — ligge, sitte: Jeg legger boka her. Boka ligger her.',
            },
          },
        },
        {
          slug: 's-verbs',
          level: 'A2',
          texts: {
            en: {
              title: 'Verbs in -s: trives, finnes, synes',
              summary:
                'Not a passive; the -s stays and there is no -r: Jeg trives her. Det finnes mange.',
            },
            nb: {
              title: 'Verb på -s: trives, finnes, synes',
              summary:
                'Ikke passiv; -s blir stående og -r mangler: Jeg trives her. Det finnes mange.',
            },
            ru: {
              title: 'Глаголы на -s: trives, finnes, synes',
              summary: 'Это не пассив; -s сохраняется, -r нет: Jeg trives her. Det finnes mange.',
            },
            uk: {
              title: 'Дієслова на -s: trives, finnes, synes',
              summary: 'Це не пасив; -s зберігається, -r немає: Jeg trives her. Det finnes mange.',
            },
          },
        },
        {
          slug: 'reciprocal-s',
          level: 'B1',
          texts: {
            en: {
              title: 'Vi møtes: -s meaning «each other»',
              summary: 'Vi møtes klokka to = Vi møter hverandre. De slåss. Vi ses!',
            },
            nb: {
              title: 'Vi møtes: -s betyr «hverandre»',
              summary: 'Vi møtes klokka to = Vi møter hverandre. De slåss. Vi ses!',
            },
            ru: {
              title: 'Vi møtes: -s значит «друг друга»',
              summary: 'Vi møtes klokka to = Vi møter hverandre. De slåss. Vi ses!',
            },
            uk: {
              title: 'Vi møtes: -s означає «одне одного»',
              summary: 'Vi møtes klokka to = Vi møter hverandre. De slåss. Vi ses!',
            },
          },
        },
        {
          slug: 'object-infinitive',
          level: 'B1',
          texts: {
            en: {
              title: 'se, høre, la + someone + infinitive',
              summary: 'No å: Jeg så ham komme. La meg hjelpe deg. Hun lot barna leke.',
            },
            nb: {
              title: 'se, høre, la + noen + infinitiv',
              summary: 'Uten å: Jeg så ham komme. La meg hjelpe deg. Hun lot barna leke.',
            },
            ru: {
              title: 'se, høre, la + кого-то + инфинитив',
              summary: 'Без å: Jeg så ham komme. La meg hjelpe deg. Hun lot barna leke.',
            },
            uk: {
              title: 'se, høre, la + когось + інфінітив',
              summary: 'Без å: Jeg så ham komme. La meg hjelpe deg. Hun lot barna leke.',
            },
          },
        },
        {
          slug: 'make-someone',
          level: 'B1',
          texts: {
            en: {
              title: 'få noen til å: make someone do',
              summary: 'Filmen fikk meg til å gråte. — not «gjorde meg gråte».',
            },
            nb: {
              title: 'få noen til å: være årsaken',
              summary: 'Filmen fikk meg til å gråte. – ikke «gjorde meg gråte».',
            },
            ru: {
              title: 'få noen til å: заставить, побудить',
              summary: 'Filmen fikk meg til å gråte. — не «gjorde meg gråte».',
            },
            uk: {
              title: 'få noen til å: змусити, спонукати',
              summary: 'Filmen fikk meg til å gråte. — не «gjorde meg gråte».',
            },
          },
        },
        {
          slug: 'object-complement',
          level: 'B1',
          texts: {
            en: {
              title: 'gjøre meg glad: a quality given to the object',
              summary: 'The adjective follows the object: Det gjør meg glad. Det gjorde dem glade.',
            },
            nb: {
              title: 'gjøre meg glad: egenskap ved objektet',
              summary: 'Adjektivet følger objektet: Det gjør meg glad. Det gjorde dem glade.',
            },
            ru: {
              title: 'gjøre meg glad: признак дополнения',
              summary:
                'Прилагательное согласуется с дополнением: Det gjør meg glad. Det gjorde dem glade.',
            },
            uk: {
              title: 'gjøre meg glad: ознака додатка',
              summary:
                'Прикметник узгоджується з додатком: Det gjør meg glad. Det gjorde dem glade.',
            },
          },
        },
        {
          slug: 'fa-participle',
          level: 'B1',
          texts: {
            en: {
              title: 'få gjort: manage to do',
              summary: 'få + participle: Jeg fikk ikke gjort leksene. Fikk du sendt e-posten?',
            },
            nb: {
              title: 'få gjort: klare å gjøre',
              summary: 'få + partisipp: Jeg fikk ikke gjort leksene. Fikk du sendt e-posten?',
            },
            ru: {
              title: 'få gjort: суметь сделать',
              summary: 'få + причастие: Jeg fikk ikke gjort leksene. Fikk du sendt e-posten?',
            },
            uk: {
              title: 'få gjort: встигнути зробити',
              summary: 'få + дієприкметник: Jeg fikk ikke gjort leksene. Fikk du sendt e-posten?',
            },
          },
        },
        {
          slug: 'ende-form',
          level: 'B2',
          texts: {
            en: {
              title: 'kom gående, ble sittende',
              summary:
                'How someone came, or that they stayed: Han kom løpende. Vi ble stående og prate.',
            },
            nb: {
              title: 'kom gående, ble sittende',
              summary:
                'Hvordan noen kom, eller at det varte: Han kom løpende. Vi ble stående og prate.',
            },
            ru: {
              title: 'kom gående, ble sittende',
              summary: 'Как пришёл или что остался так: Han kom løpende. Vi ble stående og prate.',
            },
            uk: {
              title: 'kom gående, ble sittende',
              summary:
                'Як прийшов або що так і залишився: Han kom løpende. Vi ble stående og prate.',
            },
          },
        },
        {
          slug: 'prefix-or-particle',
          level: 'B2',
          texts: {
            en: {
              title: 'slå av or avslå',
              summary:
                'Separate — usually literal: slå av lyset. Joined — often abstract: avslå en søknad.',
            },
            nb: {
              title: 'slå av eller avslå',
              summary: 'Løst – ofte konkret: slå av lyset. Fast – ofte abstrakt: avslå en søknad.',
            },
            ru: {
              title: 'slå av или avslå',
              summary:
                'Раздельно — чаще буквально: slå av lyset. Слитно — чаще отвлечённо: avslå en søknad.',
            },
            uk: {
              title: 'slå av чи avslå',
              summary:
                'Окремо — частіше буквально: slå av lyset. Разом — частіше абстрактно: avslå en søknad.',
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
          slug: 'noe-a',
          level: 'A2',
          texts: {
            en: {
              title: 'noe å spise, mye å gjøre',
              summary: 'å + infinitive after noe, mye, ingenting: Vil du ha noe å drikke?',
            },
            nb: {
              title: 'noe å spise, mye å gjøre',
              summary: 'å + infinitiv etter noe, mye, ingenting: Vil du ha noe å drikke?',
            },
            ru: {
              title: 'noe å spise, mye å gjøre',
              summary: 'å + инфинитив после noe, mye, ingenting: Vil du ha noe å drikke?',
            },
            uk: {
              title: 'noe å spise, mye å gjøre',
              summary: 'å + інфінітив після noe, mye, ingenting: Vil du ha noe å drikke?',
            },
          },
        },
        {
          slug: 'as-subject',
          level: 'B1',
          texts: {
            en: {
              title: 'Å + infinitive as the subject',
              summary: 'Å lære norsk tar tid. Å cannot be left out: Å vente er kjedelig.',
            },
            nb: {
              title: 'Å + infinitiv som subjekt',
              summary: 'Å lære norsk tar tid. Å kan ikke utelates: Å vente er kjedelig.',
            },
            ru: {
              title: 'Å + инфинитив как подлежащее',
              summary: 'Å lære norsk tar tid. Å нельзя опустить: Å vente er kjedelig.',
            },
            uk: {
              title: 'Å + інфінітив як підмет',
              summary: 'Å lære norsk tar tid. Å не можна пропустити: Å vente er kjedelig.',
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
          slug: 'enough-to',
          level: 'B1',
          texts: {
            en: {
              title: 'for … til å, nok til å',
              summary: 'Han er for ung til å kjøre. Hun er gammel nok til å stemme.',
            },
            nb: {
              title: 'for … til å, nok til å',
              summary: 'Han er for ung til å kjøre. Hun er gammel nok til å stemme.',
            },
            ru: {
              title: 'for … til å, nok til å',
              summary:
                '«Слишком … чтобы», «достаточно … чтобы»: Han er for ung til å kjøre. Hun er gammel nok til å stemme.',
            },
            uk: {
              title: 'for … til å, nok til å',
              summary:
                '«Занадто … щоб», «достатньо … щоб»: Han er for ung til å kjøre. Hun er gammel nok til å stemme.',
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
        {
          slug: 'negation',
          level: 'B1',
          texts: {
            en: {
              title: 'ikke with an infinitive',
              summary:
                'Both orders are used: Prøv å ikke le. Prøv ikke å le. With a purpose: for ikke å glemme det.',
            },
            nb: {
              title: 'ikke ved infinitiv',
              summary:
                'ikke står ved å: Han lovet å ikke røyke. Med formål: for ikke å glemme det.',
            },
            ru: {
              title: 'ikke при инфинитиве',
              summary:
                'ikke стоит рядом с å: Han lovet å ikke røyke. С целью: for ikke å glemme det.',
            },
            uk: {
              title: 'ikke при інфінітиві',
              summary:
                'ikke стоїть поруч з å: Han lovet å ikke røyke. З метою: for ikke å glemme det.',
            },
          },
        },
        {
          slug: 'no-question-word',
          level: 'B1',
          texts: {
            en: {
              title: 'hva jeg skal gjøre — not «hva å gjøre»',
              summary: 'After a question word comes a clause: Jeg vet ikke hva jeg skal gjøre.',
            },
            nb: {
              title: 'hva jeg skal gjøre – ikke «hva å gjøre»',
              summary: 'Etter spørreord kommer en leddsetning: Jeg vet ikke hva jeg skal gjøre.',
            },
            ru: {
              title: 'hva jeg skal gjøre — не «hva å gjøre»',
              summary:
                'После вопросительного слова нужно придаточное: Jeg vet ikke hva jeg skal gjøre.',
            },
            uk: {
              title: 'hva jeg skal gjøre — не «hva å gjøre»',
              summary: 'Після питального слова потрібне підрядне: Jeg vet ikke hva jeg skal gjøre.',
            },
          },
        },
        {
          slug: 'perfect',
          level: 'B2',
          texts: {
            en: {
              title: 'å ha + participle: done earlier',
              summary: 'Etter å ha spist gikk vi en tur. Hun angrer på å ha sagt det.',
            },
            nb: {
              title: 'å ha + partisipp: skjedde før',
              summary: 'Etter å ha spist gikk vi en tur. Hun angrer på å ha sagt det.',
            },
            ru: {
              title: 'å ha + причастие: сделано раньше',
              summary: 'Etter å ha spist gikk vi en tur. Hun angrer på å ha sagt det.',
            },
            uk: {
              title: 'å ha + дієприкметник: зроблено раніше',
              summary: 'Etter å ha spist gikk vi en tur. Hun angrer på å ha sagt det.',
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
          slug: 'drop-motion',
          level: 'A2',
          texts: {
            en: {
              title: 'Jeg skal hjem: no verb of movement',
              summary: 'With a direction gå or dra can be left out: Jeg må på jobb. Vil du ut?',
            },
            nb: {
              title: 'Jeg skal hjem: uten bevegelsesverb',
              summary: 'Med retning kan gå eller dra utelates: Jeg må på jobb. Vil du ut?',
            },
            ru: {
              title: 'Jeg skal hjem: без глагола движения',
              summary: 'Если есть направление, gå и dra можно опустить: Jeg må på jobb. Vil du ut?',
            },
            uk: {
              title: 'Jeg skal hjem: без дієслова руху',
              summary: 'Якщо є напрямок, gå та dra можна пропустити: Jeg må på jobb. Vil du ut?',
            },
          },
        },
        {
          slug: 'must-not',
          level: 'A2',
          texts: {
            en: {
              title: 'må ikke or trenger ikke',
              summary:
                'Forbidden — Du må ikke røyke her. Not necessary — Du trenger ikke (å) komme.',
            },
            nb: {
              title: 'må ikke eller trenger ikke',
              summary:
                'Forbudt – Du må ikke røyke her. Ikke nødvendig – Du trenger ikke (å) komme.',
            },
            ru: {
              title: 'må ikke или trenger ikke',
              summary: 'Нельзя — Du må ikke røyke her. Не нужно — Du trenger ikke (å) komme.',
            },
            uk: {
              title: 'må ikke чи trenger ikke',
              summary: 'Не можна — Du må ikke røyke her. Не потрібно — Du trenger ikke (å) komme.',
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
          slug: 'ha-omission',
          level: 'B2',
          texts: {
            en: {
              title: 'Du skulle sagt det: ha left out',
              summary:
                'After a past modal ha may go: Du skulle (ha) sagt det. Jeg kunne (ha) hjulpet.',
            },
            nb: {
              title: 'Du skulle sagt det: ha kan utelates',
              summary:
                'Etter modalverb i preteritum: Du skulle (ha) sagt det. Jeg kunne (ha) hjulpet.',
            },
            ru: {
              title: 'Du skulle sagt det: ha можно опустить',
              summary:
                'После модального в претеритуме: Du skulle (ha) sagt det. Jeg kunne (ha) hjulpet.',
            },
            uk: {
              title: 'Du skulle sagt det: ha можна пропустити',
              summary:
                'Після модального в претериті: Du skulle (ha) sagt det. Jeg kunne (ha) hjulpet.',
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
          slug: 's-form-limits',
          level: 'B2',
          texts: {
            en: {
              title: 'The s-passive has hardly any past tense',
              summary:
                'Present and infinitive: selges, å selges. In the past — bli: Huset ble solgt.',
            },
            nb: {
              title: 's-passiv brukes lite i fortid',
              summary: 'Presens og infinitiv: selges, å selges. I fortid – bli: Huset ble solgt.',
            },
            ru: {
              title: 's-пассив почти не бывает в прошедшем',
              summary: 'Презенс и инфинитив: selges, å selges. В прошедшем — bli: Huset ble solgt.',
            },
            uk: {
              title: 's-пасив майже не вживається в минулому',
              summary: 'Презенс та інфінітив: selges, å selges. У минулому — bli: Huset ble solgt.',
            },
          },
        },
        {
          slug: 'state-vaere',
          level: 'B1',
          texts: {
            en: {
              title: 'er malt or blir malt',
              summary: 'The result — er: Døra er malt. The action — bli: Døra blir malt nå.',
            },
            nb: {
              title: 'er malt eller blir malt',
              summary: 'Resultatet – er: Døra er malt. Handlingen – bli: Døra blir malt nå.',
            },
            ru: {
              title: 'er malt или blir malt',
              summary:
                'Результат — er: Døra er malt (покрашена). Действие — bli: Døra blir malt nå (красят).',
            },
            uk: {
              title: 'er malt чи blir malt',
              summary:
                'Результат — er: Døra er malt (пофарбовані). Дія — bli: Døra blir malt nå (фарбують).',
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
          slug: 'short-answer',
          level: 'A2',
          texts: {
            en: {
              title: 'Short answers: Ja, det gjør jeg',
              summary:
                'det + verb + subject: Er du trøtt? Ja, det er jeg. Liker du fisk? Nei, det gjør jeg ikke.',
            },
            nb: {
              title: 'Korte svar: Ja, det gjør jeg',
              summary:
                'det + verb + subjekt: Er du trøtt? Ja, det er jeg. Liker du fisk? Nei, det gjør jeg ikke.',
            },
            ru: {
              title: 'Краткий ответ: Ja, det gjør jeg',
              summary:
                'det + глагол + подлежащее: Er du trøtt? Ja, det er jeg. Liker du fisk? Nei, det gjør jeg ikke.',
            },
            uk: {
              title: 'Коротка відповідь: Ja, det gjør jeg',
              summary:
                'det + дієслово + підмет: Er du trøtt? Ja, det er jeg. Liker du fisk? Nei, det gjør jeg ikke.',
            },
          },
        },
        {
          slug: 'tag-question',
          level: 'A2',
          texts: {
            en: {
              title: '…, ikke sant?',
              summary: 'One tag for every sentence and tense: Du kommer, ikke sant?',
            },
            nb: {
              title: '…, ikke sant?',
              summary: 'Samme tillegg til alle setninger og tider: Du kommer, ikke sant?',
            },
            ru: {
              title: '…, ikke sant?',
              summary: '«Правда?» — одно и то же для любого предложения: Du kommer, ikke sant?',
            },
            uk: {
              title: '…, ikke sant?',
              summary: '«Правда?» — однаково для будь-якого речення: Du kommer, ikke sant?',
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
          slug: 'la-oss',
          level: 'A2',
          texts: {
            en: {
              title: 'La oss … !',
              summary: 'A proposal to do it together, no å: La oss gå! La oss spise nå.',
            },
            nb: {
              title: 'La oss … !',
              summary: 'Forslag om å gjøre noe sammen, uten å: La oss gå! La oss spise nå.',
            },
            ru: {
              title: 'La oss … !',
              summary: 'Предложение сделать вместе, без å: La oss gå! La oss spise nå.',
            },
            uk: {
              title: 'La oss … !',
              summary: 'Пропозиція зробити разом, без å: La oss gå! La oss spise nå.',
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
        {
          slug: 'exclamation',
          level: 'B1',
          texts: {
            en: {
              title: 'Exclamations: For en …! Så …!',
              summary: 'The subject stays before the verb: For en fin dag det er! Så flink du er!',
            },
            nb: {
              title: 'Utrop: For en …! Så …!',
              summary: 'Subjektet står foran verbet: For en fin dag det er! Så flink du er!',
            },
            ru: {
              title: 'Восклицание: For en …! Så …!',
              summary: 'Подлежащее стоит перед глаголом: For en fin dag det er! Så flink du er!',
            },
            uk: {
              title: 'Вигук: For en …! Så …!',
              summary: 'Підмет стоїть перед дієсловом: For en fin dag det er! Så flink du er!',
            },
          },
        },
        {
          slug: 'shared-part',
          level: 'B1',
          texts: {
            en: {
              title: 'Leaving out what repeats',
              summary:
                'After og and men the same subject is not repeated: Hun kom hjem og lagde middag.',
            },
            nb: {
              title: 'Utelate det som gjentas',
              summary: 'Etter og og men gjentas ikke samme subjekt: Hun kom hjem og lagde middag.',
            },
            ru: {
              title: 'Пропуск повторяющегося',
              summary:
                'После og и men то же подлежащее не повторяют: Hun kom hjem og lagde middag.',
            },
            uk: {
              title: 'Пропуск повторюваного',
              summary:
                'Після og та men той самий підмет не повторюють: Hun kom hjem og lagde middag.',
            },
          },
        },
        {
          slug: 'wish-form',
          level: 'C1',
          texts: {
            en: {
              title: 'Set wishes: Leve kongen!',
              summary:
                'An old form of the verb in fixed phrases: Leve kongen! Takk være deg. Gud bevare oss.',
            },
            nb: {
              title: 'Faste ønsker: Leve kongen!',
              summary:
                'Rester av konjunktiv i faste uttrykk: Leve kongen! Takk være deg. Gud bevare oss.',
            },
            ru: {
              title: 'Застывшие пожелания: Leve kongen!',
              summary:
                'Старая форма глагола в устойчивых оборотах: Leve kongen! Takk være deg. Gud bevare oss.',
            },
            uk: {
              title: 'Усталені побажання: Leve kongen!',
              summary:
                'Давня форма дієслова в сталих зворотах: Leve kongen! Takk være deg. Gud bevare oss.',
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
          slug: 'basic',
          level: 'A1',
          texts: {
            en: {
              title: 'Subject – verb – the rest',
              summary: 'Jeg drikker kaffe. Hun bor i Oslo. — the order shows who does what.',
            },
            nb: {
              title: 'Subjekt – verb – resten',
              summary: 'Jeg drikker kaffe. Hun bor i Oslo. – rekkefølgen viser hvem som gjør hva.',
            },
            ru: {
              title: 'Подлежащее – глагол – остальное',
              summary: 'Jeg drikker kaffe. Hun bor i Oslo. — порядок показывает, кто что делает.',
            },
            uk: {
              title: 'Підмет – дієслово – решта',
              summary: 'Jeg drikker kaffe. Hun bor i Oslo. — порядок показує, хто що робить.',
            },
          },
        },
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
          slug: 'indirect-object',
          level: 'A2',
          texts: {
            en: {
              title: 'gi noen noe, gi noe til noen',
              summary:
                'The person first without til: Hun ga meg boka. Or last with til: Hun ga boka til meg.',
            },
            nb: {
              title: 'gi noen noe, gi noe til noen',
              summary:
                'Personen først uten til: Hun ga meg boka. Eller sist med til: Hun ga boka til meg.',
            },
            ru: {
              title: 'gi noen noe, gi noe til noen',
              summary:
                'Кому — сначала и без til: Hun ga meg boka. Или в конце с til: Hun ga boka til meg.',
            },
            uk: {
              title: 'gi noen noe, gi noe til noen',
              summary:
                'Кому — спочатку й без til: Hun ga meg boka. Або в кінці з til: Hun ga boka til meg.',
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
          slug: 'subject-and-ikke',
          level: 'B1',
          texts: {
            en: {
              title: 'ikke after inversion',
              summary:
                'A pronoun comes before ikke: I dag kommer han ikke. A name may follow it: I dag kommer ikke Per.',
            },
            nb: {
              title: 'ikke ved inversjon',
              summary:
                'Pronomen foran ikke: I dag kommer han ikke. Navn kan stå etter: I dag kommer ikke Per.',
            },
            ru: {
              title: 'ikke при инверсии',
              summary:
                'Местоимение — перед ikke: I dag kommer han ikke. Имя может стоять после: I dag kommer ikke Per.',
            },
            uk: {
              title: 'ikke за інверсії',
              summary:
                "Займенник — перед ikke: I dag kommer han ikke. Ім'я може стояти після: I dag kommer ikke Per.",
            },
          },
        },
        {
          slug: 'sa-after-clause',
          level: 'B1',
          texts: {
            en: {
              title: 'så after a clause that comes first',
              summary: 'Optional after hvis or når, common in speech: Hvis du vil, så kan vi gå.',
            },
            nb: {
              title: 'så etter en leddsetning først',
              summary: 'Valgfritt etter hvis og når, vanlig i tale: Hvis du vil, så kan vi gå.',
            },
            ru: {
              title: 'så после придаточного в начале',
              summary: 'Необязательно, часто в речи после hvis и når: Hvis du vil, så kan vi gå.',
            },
            uk: {
              title: 'så після підрядного на початку',
              summary:
                "Необов'язкове, часте в мовленні після hvis та når: Hvis du vil, så kan vi gå.",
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
          slug: 'adverb-sequence',
          level: 'B2',
          texts: {
            en: {
              title: 'Several adverbs: jo, nok, vel before ikke',
              summary:
                'Short words come first, ikke after them: Han kommer nok ikke. Du vet jo ikke det.',
            },
            nb: {
              title: 'Flere adverb: jo, nok, vel foran ikke',
              summary:
                'De små ordene står først, ikke etter dem: Han kommer nok ikke. Du vet jo ikke det.',
            },
            ru: {
              title: 'Несколько наречий: jo, nok, vel перед ikke',
              summary:
                'Сначала короткие слова, потом ikke: Han kommer nok ikke. Du vet jo ikke det.',
            },
            uk: {
              title: 'Кілька прислівників: jo, nok, vel перед ikke',
              summary:
                'Спочатку короткі слова, потім ikke: Han kommer nok ikke. Du vet jo ikke det.',
            },
          },
        },
        {
          slug: 'at-clause-first',
          level: 'B2',
          texts: {
            en: {
              title: 'A clause as the subject: At du kom, …',
              summary: 'It fills the first place, the verb follows: At du kom, betyr mye for meg.',
            },
            nb: {
              title: 'Leddsetning som subjekt: At du kom, …',
              summary: 'Den fyller førsteplassen, så kommer verbet: At du kom, betyr mye for meg.',
            },
            ru: {
              title: 'Придаточное как подлежащее: At du kom, …',
              summary: 'Оно занимает первое место, за ним глагол: At du kom, betyr mye for meg.',
            },
            uk: {
              title: 'Підрядне як підмет: At du kom, …',
              summary: 'Воно посідає перше місце, за ним дієслово: At du kom, betyr mye for meg.',
            },
          },
        },
        {
          slug: 'doubling',
          level: 'B2',
          texts: {
            en: {
              title: 'Naming first, then a pronoun: Den boka, den …',
              summary: 'In speech: Den boka, den har jeg lest. Han Per, han er grei.',
            },
            nb: {
              title: 'Nevne først, så pronomen: Den boka, den …',
              summary: 'Muntlig: Den boka, den har jeg lest. Han Per, han er grei.',
            },
            ru: {
              title: 'Сначала назвать, потом местоимение: Den boka, den …',
              summary: 'В речи: Den boka, den har jeg lest. Han Per, han er grei.',
            },
            uk: {
              title: 'Спершу назвати, потім займенник: Den boka, den …',
              summary: 'У мовленні: Den boka, den har jeg lest. Han Per, han er grei.',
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
        {
          slug: 'main-order-in-at',
          level: 'C1',
          texts: {
            en: {
              title: 'Main-clause order after at',
              summary:
                'In speech after si, mene: Han sa at han kommer ikke. In writing: at han ikke kommer.',
            },
            nb: {
              title: 'Helsetningsrekkefølge etter at',
              summary:
                'I tale etter si, mene: Han sa at han kommer ikke. I skrift: at han ikke kommer.',
            },
            ru: {
              title: 'Порядок главного предложения после at',
              summary:
                'В речи после si, mene: Han sa at han kommer ikke. На письме: at han ikke kommer.',
            },
            uk: {
              title: 'Порядок головного речення після at',
              summary:
                'У мовленні після si, mene: Han sa at han kommer ikke. На письмі: at han ikke kommer.',
            },
          },
        },
      ],
    },
    {
      slug: 'negation',
      category: 'OTHER',
      titles: {
        en: 'Negation',
        nb: 'Nekting',
        ru: 'Отрицание',
        uk: 'Заперечення',
      },
      atoms: [
        {
          slug: 'jo-answer',
          level: 'A1',
          texts: {
            en: {
              title: 'ja, nei or jo',
              summary: 'jo contradicts a question with ikke: Kommer du ikke? Jo, jeg kommer.',
            },
            nb: {
              title: 'ja, nei eller jo',
              summary: 'jo svarer på et spørsmål med ikke: Kommer du ikke? Jo, jeg kommer.',
            },
            ru: {
              title: 'ja, nei или jo',
              summary: 'jo возражает на вопрос с ikke: Kommer du ikke? Jo, jeg kommer.',
            },
            uk: {
              title: 'ja, nei чи jo',
              summary: 'jo заперечує питання з ikke: Kommer du ikke? Jo, jeg kommer.',
            },
          },
        },
        {
          slug: 'only-one',
          level: 'A2',
          texts: {
            en: {
              title: 'One negation per sentence',
              summary: 'Jeg har aldri sett noen her. — not «aldri sett ingen».',
            },
            nb: {
              title: 'Bare én nekting i setningen',
              summary: 'Jeg har aldri sett noen her. – ikke «aldri sett ingen».',
            },
            ru: {
              title: 'Одно отрицание в предложении',
              summary:
                'Никогда никого — но одно отрицание: Jeg har aldri sett noen her. — не «aldri sett ingen».',
            },
            uk: {
              title: 'Одне заперечення в реченні',
              summary:
                'Ніколи нікого — але одне заперечення: Jeg har aldri sett noen her. — не «aldri sett ingen».',
            },
          },
        },
        {
          slug: 'ever-or-never',
          level: 'A2',
          texts: {
            en: {
              title: 'noen gang or aldri',
              summary: 'In a question — noen gang: Har du noen gang vært i Bergen? Never — aldri.',
            },
            nb: {
              title: 'noen gang eller aldri',
              summary: 'I spørsmål – noen gang: Har du noen gang vært i Bergen? Nei – aldri.',
            },
            ru: {
              title: 'noen gang или aldri',
              summary:
                '«Когда-нибудь» в вопросе — noen gang: Har du noen gang vært i Bergen? Никогда — aldri.',
            },
            uk: {
              title: 'noen gang чи aldri',
              summary:
                '«Коли-небудь» у питанні — noen gang: Har du noen gang vært i Bergen? Ніколи — aldri.',
            },
          },
        },
        {
          slug: 'heller-ikke',
          level: 'A2',
          texts: {
            en: {
              title: 'også or heller ikke',
              summary:
                'Agreeing with a «yes» — også, with a «no» — heller ikke: Jeg liker det heller ikke.',
            },
            nb: {
              title: 'også eller heller ikke',
              summary:
                'Enig i noe positivt – også, i noe negativt – heller ikke: Jeg liker det heller ikke.',
            },
            ru: {
              title: 'også или heller ikke',
              summary: '«Тоже» — også, «тоже не» — heller ikke: Jeg liker det heller ikke.',
            },
            uk: {
              title: 'også чи heller ikke',
              summary: '«Теж» — også, «теж не» — heller ikke: Jeg liker det heller ikke.',
            },
          },
        },
        {
          slug: 'one-part',
          level: 'B1',
          texts: {
            en: {
              title: 'Negating one part: ikke alle, ikke bare … men også',
              summary:
                'ikke stands before that part: Ikke alle kom. Hun er ikke bare flink, men også snill.',
            },
            nb: {
              title: 'Nekte ett ledd: ikke alle, ikke bare … men også',
              summary:
                'ikke står foran leddet: Ikke alle kom. Hun er ikke bare flink, men også snill.',
            },
            ru: {
              title: 'Отрицание части: ikke alle, ikke bare … men også',
              summary:
                'ikke перед этой частью: Ikke alle kom. Hun er ikke bare flink, men også snill.',
            },
            uk: {
              title: 'Заперечення частини: ikke alle, ikke bare … men også',
              summary:
                'ikke перед цією частиною: Ikke alle kom. Hun er ikke bare flink, men også snill.',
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
          slug: 'pairs',
          level: 'B1',
          texts: {
            en: {
              title: 'både … og, enten … eller, verken … eller',
              summary:
                'Both, one of two, neither: Han snakker verken norsk eller engelsk. — without ikke.',
            },
            nb: {
              title: 'både … og, enten … eller, verken … eller',
              summary:
                'Begge, én av to, ingen av dem: Han snakker verken norsk eller engelsk. – uten ikke.',
            },
            ru: {
              title: 'både … og, enten … eller, verken … eller',
              summary:
                'И … и, или … или, ни … ни: Han snakker verken norsk eller engelsk. — без ikke.',
            },
            uk: {
              title: 'både … og, enten … eller, verken … eller',
              summary:
                'І … і, або … або, ні … ні: Han snakker verken norsk eller engelsk. — без ikke.',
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
          slug: 'etter-at',
          level: 'A2',
          texts: {
            en: {
              title: 'før and etter at',
              summary:
                '«After» before a clause is etter at, and at may be left out: Etter (at) vi hadde spist, gikk vi. Før never takes at: før vi spiste.',
            },
            nb: {
              title: 'før og etter at',
              summary:
                'Foran en leddsetning står etter at, og at kan sløyfes: Etter (at) vi hadde spist, gikk vi. Men før står alltid uten at: før vi spiste.',
            },
            ru: {
              title: 'før и etter at',
              summary:
                '«После того как» — etter at, при этом at можно опустить: Etter (at) vi hadde spist, gikk vi. А før — всегда без at: før vi spiste.',
            },
            uk: {
              title: 'før та etter at',
              summary:
                '«Після того як» — etter at, при цьому at можна опустити: Etter (at) vi hadde spist, gikk vi. А før — завжди без at: før vi spiste.',
            },
          },
        },
        {
          slug: 'mens-til-siden',
          level: 'A2',
          texts: {
            en: {
              title: 'mens, til, siden',
              summary:
                'At the same time — mens, up to a moment — til, from a moment — siden: Vent til jeg kommer.',
            },
            nb: {
              title: 'mens, til, siden',
              summary: 'Samtidig – mens, fram til – til, fra da av – siden: Vent til jeg kommer.',
            },
            ru: {
              title: 'mens, til, siden',
              summary:
                'Одновременно — mens, до момента — til, с момента — siden: Vent til jeg kommer.',
            },
            uk: {
              title: 'mens, til, siden',
              summary:
                'Одночасно — mens, до моменту — til, від моменту — siden: Vent til jeg kommer.',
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
          slug: 'fordi-or-for',
          level: 'B1',
          texts: {
            en: {
              title: 'fordi or for',
              summary:
                'for only joins on a main clause: Hun ble hjemme, for hun var ikke frisk. It cannot begin the sentence.',
            },
            nb: {
              title: 'fordi eller for',
              summary:
                'for binder bare til en helsetning: Hun ble hjemme, for hun var ikke frisk. Den kan ikke stå først.',
            },
            ru: {
              title: 'fordi или for',
              summary:
                'for присоединяет главное предложение: Hun ble hjemme, for hun var ikke frisk. Начать с него нельзя.',
            },
            uk: {
              title: 'fordi чи for',
              summary:
                'for приєднує головне речення: Hun ble hjemme, for hun var ikke frisk. Почати з нього не можна.',
            },
          },
        },
        {
          slug: 'known-cause',
          level: 'B1',
          texts: {
            en: {
              title: 'siden, ettersom: a reason already known',
              summary: 'Often first: Siden du er syk, må vi vente. To answer «Hvorfor?» use fordi.',
            },
            nb: {
              title: 'siden, ettersom: kjent grunn',
              summary:
                'Ofte først: Siden du er syk, må vi vente. Som svar på «Hvorfor?» brukes fordi.',
            },
            ru: {
              title: 'siden, ettersom: известная причина',
              summary:
                'Часто в начале: Siden du er syk, må vi vente. На «Hvorfor?» отвечают fordi.',
            },
            uk: {
              title: 'siden, ettersom: відома причина',
              summary:
                'Часто на початку: Siden du er syk, må vi vente. На «Hvorfor?» відповідають fordi.',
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
          slug: 'for-at',
          level: 'B1',
          texts: {
            en: {
              title: 'for at: a purpose with another subject',
              summary: 'Jeg skriver det ned for at du ikke skal glemme det. Same subject — for å.',
            },
            nb: {
              title: 'for at: formål med et annet subjekt',
              summary: 'Jeg skriver det ned for at du ikke skal glemme det. Samme subjekt – for å.',
            },
            ru: {
              title: 'for at: цель, когда подлежащие разные',
              summary:
                'Jeg skriver det ned for at du ikke skal glemme det. Подлежащее одно — for å.',
            },
            uk: {
              title: 'for at: мета, коли підмети різні',
              summary: 'Jeg skriver det ned for at du ikke skal glemme det. Підмет один — for å.',
            },
          },
        },
        {
          slug: 'sa-at',
          level: 'B1',
          texts: {
            en: {
              title: 'så … at, slik at: a result',
              summary: 'Det var så kaldt at vi gikk inn. Skriv tydelig, slik at alle forstår.',
            },
            nb: {
              title: 'så … at, slik at: følge',
              summary: 'Det var så kaldt at vi gikk inn. Skriv tydelig, slik at alle forstår.',
            },
            ru: {
              title: 'så … at, slik at: следствие',
              summary: 'Det var så kaldt at vi gikk inn. Skriv tydelig, slik at alle forstår.',
            },
            uk: {
              title: 'så … at, slik at: наслідок',
              summary: 'Det var så kaldt at vi gikk inn. Skriv tydelig, slik at alle forstår.',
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
          slug: 'som-om',
          level: 'B2',
          texts: {
            en: {
              title: 'som om: as if',
              summary:
                'What only seems so — often in the preterite: Han oppfører seg som om han var sjefen.',
            },
            nb: {
              title: 'som om: tenkt sammenligning',
              summary:
                'Det som bare ser slik ut – ofte i preteritum: Han oppfører seg som om han var sjefen.',
            },
            ru: {
              title: 'som om: как будто',
              summary:
                'Только кажется — часто с претеритумом: Han oppfører seg som om han var sjefen.',
            },
            uk: {
              title: 'som om: ніби',
              summary:
                'Лише здається — часто з претеритом: Han oppfører seg som om han var sjefen.',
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
          slug: 'at-omission',
          level: 'B1',
          texts: {
            en: {
              title: 'Leaving out at',
              summary:
                'After tro, si, vite, håpe: Jeg tror (at) han kommer. The word order stays the same.',
            },
            nb: {
              title: 'Utelate at',
              summary:
                'Etter tro, si, vite, håpe: Jeg tror (at) han kommer. Ordstillingen er den samme.',
            },
            ru: {
              title: 'Когда at можно опустить',
              summary: 'После tro, si, vite, håpe: Jeg tror (at) han kommer. Порядок слов тот же.',
            },
            uk: {
              title: 'Коли at можна пропустити',
              summary:
                'Після tro, si, vite, håpe: Jeg tror (at) han kommer. Порядок слів той самий.',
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
        {
          slug: 'person-and-time',
          level: 'B1',
          texts: {
            en: {
              title: 'Person and time words change',
              summary: '«Jeg kommer i morgen» → Hun sa at hun kom dagen etter.',
            },
            nb: {
              title: 'Person og tidsuttrykk endres',
              summary: '«Jeg kommer i morgen» → Hun sa at hun kom dagen etter.',
            },
            ru: {
              title: 'Меняются лицо и слова времени',
              summary: '«Jeg kommer i morgen» → Hun sa at hun kom dagen etter.',
            },
            uk: {
              title: 'Змінюються особа та слова часу',
              summary: '«Jeg kommer i morgen» → Hun sa at hun kom dagen etter.',
            },
          },
        },
        {
          slug: 'command',
          level: 'B1',
          texts: {
            en: {
              title: 'A request in reported speech',
              summary: '«Ring meg!» → Hun ba meg (om å) ringe. Or: Hun sa at jeg skulle ringe.',
            },
            nb: {
              title: 'Oppfordring i indirekte tale',
              summary: '«Ring meg!» → Hun ba meg (om å) ringe. Eller: Hun sa at jeg skulle ringe.',
            },
            ru: {
              title: 'Просьба в косвенной речи',
              summary: '«Ring meg!» → Hun ba meg (om å) ringe. Или: Hun sa at jeg skulle ringe.',
            },
            uk: {
              title: 'Прохання в непрямій мові',
              summary: '«Ring meg!» → Hun ba meg (om å) ringe. Або: Hun sa at jeg skulle ringe.',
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
          slug: 'unless-or-in-case',
          level: 'B1',
          texts: {
            en: {
              title: 'med mindre, i tilfelle, så lenge',
              summary:
                '«If not» — med mindre, «just in case» — i tilfelle: Ta med paraply i tilfelle det regner.',
            },
            nb: {
              title: 'med mindre, i tilfelle, så lenge',
              summary:
                '«Hvis ikke» – med mindre, for sikkerhets skyld – i tilfelle: Ta med paraply i tilfelle det regner.',
            },
            ru: {
              title: 'med mindre, i tilfelle, så lenge',
              summary:
                '«Если только не» — med mindre, «на случай если» — i tilfelle: Ta med paraply i tilfelle det regner.',
            },
            uk: {
              title: 'med mindre, i tilfelle, så lenge',
              summary:
                '«Якщо тільки не» — med mindre, «на випадок якщо» — i tilfelle: Ta med paraply i tilfelle det regner.',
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
          slug: 'mixed',
          level: 'B2',
          texts: {
            en: {
              title: 'Then and now in one condition',
              summary:
                'The past changed the present: Hvis jeg hadde sovet i natt, ville jeg ikke vært så trøtt nå.',
            },
            nb: {
              title: 'Før og nå i samme betingelse',
              summary:
                'Fortida påvirker nåtida: Hvis jeg hadde sovet i natt, ville jeg ikke vært så trøtt nå.',
            },
            ru: {
              title: 'Прошлое и настоящее в одном условии',
              summary:
                'Прошлое повлияло на сейчас: Hvis jeg hadde sovet i natt, ville jeg ikke vært så trøtt nå.',
            },
            uk: {
              title: 'Минуле й теперішнє в одній умові',
              summary:
                'Минуле вплинуло на зараз: Hvis jeg hadde sovet i natt, ville jeg ikke vært så trøtt nå.',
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
        {
          slug: 'wish',
          level: 'B1',
          texts: {
            en: {
              title: 'Wishes: Jeg skulle ønske …, Bare …!',
              summary:
                'The verb goes one step back: Jeg skulle ønske jeg hadde mer tid. Bare det var sommer!',
            },
            nb: {
              title: 'Ønsker: Jeg skulle ønske …, Bare …!',
              summary:
                'Verbet går ett steg tilbake i tid: Jeg skulle ønske jeg hadde mer tid. Bare det var sommer!',
            },
            ru: {
              title: 'Пожелания: Jeg skulle ønske …, Bare …!',
              summary:
                'Время сдвигается назад: Jeg skulle ønske jeg hadde mer tid. Bare det var sommer!',
            },
            uk: {
              title: 'Побажання: Jeg skulle ønske …, Bare …!',
              summary:
                'Час зсувається назад: Jeg skulle ønske jeg hadde mer tid. Bare det var sommer!',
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
          slug: 'den-som',
          level: 'B1',
          texts: {
            en: {
              title: 'den som, de som',
              summary: 'About people: Den som kommer først, får velge. De som er ferdige, kan gå.',
            },
            nb: {
              title: 'den som, de som',
              summary: 'Om personer: Den som kommer først, får velge. De som er ferdige, kan gå.',
            },
            ru: {
              title: 'den som, de som',
              summary:
                '«Тот, кто; те, кто»: Den som kommer først, får velge. De som er ferdige, kan gå.',
            },
            uk: {
              title: 'den som, de som',
              summary:
                '«Той, хто; ті, хто»: Den som kommer først, får velge. De som er ferdige, kan gå.',
            },
          },
        },
        {
          slug: 'time-da',
          level: 'B2',
          texts: {
            en: {
              title: 'den dagen da …: time in the clause',
              summary:
                'After a noun of time — da, som or nothing: den dagen (da) vi møttes, hver gang (som) jeg ringer.',
            },
            nb: {
              title: 'den dagen da …: tid i leddsetningen',
              summary:
                'Etter et tidsord – da, som eller ingenting: den dagen (da) vi møttes, hver gang (som) jeg ringer.',
            },
            ru: {
              title: 'den dagen da …: время в придаточном',
              summary:
                'После слова о времени — da, som или ничего: den dagen (da) vi møttes, hver gang (som) jeg ringer.',
            },
            uk: {
              title: 'den dagen da …: час у підрядному',
              summary:
                'Після слова про час — da, som або нічого: den dagen (da) vi møttes, hver gang (som) jeg ringer.',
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
        {
          slug: 'hvilket',
          level: 'C1',
          texts: {
            en: {
              title: 'hvilket about the whole sentence',
              summary: 'A formal noe som: Fristen er utløpt, hvilket betyr at søknaden avslås.',
            },
            nb: {
              title: 'hvilket om hele setningen',
              summary: 'Formelt for noe som: Fristen er utløpt, hvilket betyr at søknaden avslås.',
            },
            ru: {
              title: 'hvilket обо всём предложении',
              summary:
                'Книжная замена noe som: Fristen er utløpt, hvilket betyr at søknaden avslås.',
            },
            uk: {
              title: 'hvilket про все речення',
              summary:
                'Книжна заміна noe som: Fristen er utløpt, hvilket betyr at søknaden avslås.',
            },
          },
        },
        {
          slug: 'som-across-clause',
          level: 'C1',
          texts: {
            en: {
              title: 'mannen som jeg trodde var syk',
              summary:
                'som reaches into a clause inside; at is dropped there: en bok (som) jeg vet er god.',
            },
            nb: {
              title: 'mannen som jeg trodde var syk',
              summary:
                'som viser inn i en indre leddsetning, og at faller bort: en bok (som) jeg vet er god.',
            },
            ru: {
              title: 'mannen som jeg trodde var syk',
              summary:
                'som относится к вложенному придаточному, at там опускают: en bok (som) jeg vet er god.',
            },
            uk: {
              title: 'mannen som jeg trodde var syk',
              summary:
                'som стосується вкладеного підрядного, at там пропускають: en bok (som) jeg vet er god.',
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
          slug: 'linking-letter',
          level: 'B1',
          texts: {
            en: {
              title: '-s- and -e- inside a compound',
              summary:
                'After -het, -sjon, -ing usually -s-: sikkerhetskrav, stasjonsby. Others are learnt: barnehage.',
            },
            nb: {
              title: '-s- og -e- i sammensetninger',
              summary:
                'Etter -het, -sjon, -ing som regel -s-: sikkerhetskrav, stasjonsby. Andre må læres: barnehage.',
            },
            ru: {
              title: '-s- и -e- внутри сложного слова',
              summary:
                'После -het, -sjon, -ing обычно -s-: sikkerhetskrav, stasjonsby. Остальные — по слову: barnehage.',
            },
            uk: {
              title: '-s- та -e- всередині складного слова',
              summary:
                'Після -het, -sjon, -ing зазвичай -s-: sikkerhetskrav, stasjonsby. Решта — за словом: barnehage.',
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
    {
      slug: 'writing',
      category: 'OTHER',
      titles: {
        en: 'Commas and spelling',
        nb: 'Tegnsetting og skrivemåte',
        ru: 'Запятые и написание',
        uk: 'Коми та написання',
      },
      atoms: [
        {
          slug: 'og-or-a',
          level: 'A1',
          texts: {
            en: {
              title: 'og or å',
              summary:
                'Between equal words — og, before an infinitive — å: Jeg liker å lese og skrive.',
            },
            nb: {
              title: 'og eller å',
              summary: 'Mellom like ledd – og, foran infinitiv – å: Jeg liker å lese og skrive.',
            },
            ru: {
              title: 'og или å',
              summary:
                'Между равными словами — og, перед инфинитивом — å: Jeg liker å lese og skrive.',
            },
            uk: {
              title: 'og чи å',
              summary:
                'Між рівними словами — og, перед інфінітивом — å: Jeg liker å lese og skrive.',
            },
          },
        },
        {
          slug: 'capital-letters',
          level: 'A1',
          texts: {
            en: {
              title: 'norsk, mandag, mai in lower case',
              summary: 'Capitals only for names: Norge, Kari, but norsk, nordmann, mandag, mai.',
            },
            nb: {
              title: 'norsk, mandag, mai med liten bokstav',
              summary: 'Stor bokstav bare i navn: Norge, Kari, men norsk, nordmann, mandag, mai.',
            },
            ru: {
              title: 'norsk, mandag, mai с маленькой буквы',
              summary:
                'С большой — только имена и названия: Norge, Kari, но norsk, nordmann, mandag, mai.',
            },
            uk: {
              title: 'norsk, mandag, mai з малої літери',
              summary:
                'З великої — лише імена та назви: Norge, Kari, але norsk, nordmann, mandag, mai.',
            },
          },
        },
        {
          slug: 'double-consonant',
          level: 'A2',
          texts: {
            en: {
              title: 'One consonant or two: grønn – grønt, tom – tomme',
              summary: 'Two before a vowel, one before -t; m is never double at the end.',
            },
            nb: {
              title: 'Enkel eller dobbel konsonant: grønn – grønt, tom – tomme',
              summary: 'Dobbel foran vokal, enkel foran -t; m dobles aldri sist i ordet.',
            },
            ru: {
              title: 'Одна согласная или две: grønn – grønt, tom – tomme',
              summary: 'Две перед гласной, одна перед -t; m в конце слова не удваивается.',
            },
            uk: {
              title: 'Одна приголосна чи дві: grønn – grønt, tom – tomme',
              summary: 'Дві перед голосною, одна перед -t; m у кінці слова не подвоюється.',
            },
          },
        },
        {
          slug: 'comma-main-clauses',
          level: 'B1',
          texts: {
            en: {
              title: 'Comma between two main clauses',
              summary:
                'Before og, men, for, eller when each has its own subject: Han kom, og hun gikk.',
            },
            nb: {
              title: 'Komma mellom to helsetninger',
              summary: 'Foran og, men, for, eller når begge har subjekt: Han kom, og hun gikk.',
            },
            ru: {
              title: 'Запятая между главными предложениями',
              summary:
                'Перед og, men, for, eller, если у каждого своё подлежащее: Han kom, og hun gikk.',
            },
            uk: {
              title: 'Кома між головними реченнями',
              summary:
                'Перед og, men, for, eller, якщо в кожного свій підмет: Han kom, og hun gikk.',
            },
          },
        },
        {
          slug: 'comma-after-clause',
          level: 'B1',
          texts: {
            en: {
              title: 'Comma after a clause that comes first',
              summary: 'Når jeg kommer hjem, lager jeg middag. Hvis du vil, kan vi gå.',
            },
            nb: {
              title: 'Komma etter leddsetning først i setningen',
              summary: 'Når jeg kommer hjem, lager jeg middag. Hvis du vil, kan vi gå.',
            },
            ru: {
              title: 'Запятая после придаточного в начале',
              summary: 'Når jeg kommer hjem, lager jeg middag. Hvis du vil, kan vi gå.',
            },
            uk: {
              title: 'Кома після підрядного на початку',
              summary: 'Når jeg kommer hjem, lager jeg middag. Hvis du vil, kan vi gå.',
            },
          },
        },
        {
          slug: 'no-comma',
          level: 'B1',
          texts: {
            en: {
              title: 'No comma before at, fordi, om',
              summary:
                'Jeg vet at han kommer. Hun ble hjemme fordi hun var syk. Nor after I dag: I dag jobber jeg.',
            },
            nb: {
              title: 'Ikke komma foran at, fordi, om',
              summary:
                'Jeg vet at han kommer. Hun ble hjemme fordi hun var syk. Heller ikke her: I dag jobber jeg.',
            },
            ru: {
              title: 'Нет запятой перед at, fordi, om',
              summary:
                'Jeg vet at han kommer. Hun ble hjemme fordi hun var syk. — не как в русском.',
            },
            uk: {
              title: 'Немає коми перед at, fordi, om',
              summary:
                'Jeg vet at han kommer. Hun ble hjemme fordi hun var syk. — не так, як в українській.',
            },
          },
        },
        {
          slug: 'hyphen',
          level: 'B2',
          texts: {
            en: {
              title: 'Hyphen: IT-avdeling, PC-en, barne- og ungdomsskole',
              summary: 'With abbreviations, and in place of a shared part.',
            },
            nb: {
              title: 'Bindestrek: IT-avdeling, PC-en, barne- og ungdomsskole',
              summary: 'Ved forkortelser og i stedet for en felles del.',
            },
            ru: {
              title: 'Дефис: IT-avdeling, PC-en, barne- og ungdomsskole',
              summary: 'При сокращениях и вместо общей части слова.',
            },
            uk: {
              title: 'Дефіс: IT-avdeling, PC-en, barne- og ungdomsskole',
              summary: 'При скороченнях і замість спільної частини слова.',
            },
          },
        },
      ],
    },
  ],
};
