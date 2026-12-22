// The Norwegian (bokmål) grammar catalogue (plan 101, session G1).
//
// DRAFT until the owner approves the list, the keys and the levels (plan 101, step 3).
//
// What is in: every fact the courses' rules explain and that a learner can get wrong on its
// own — not a full grammar of the language. What is out: anything learnt word by word (gender,
// strong verbs, irregular forms, what `bør` or `dessuten` means, which suffix a noun takes).
// Knowing `tok` says nothing about `skrev`, so such atoms stay in their course (decision Р12).

import type { GrammarCatalogSeed } from './types.js';

export const NB_GRAMMAR_CATALOG: GrammarCatalogSeed = {
  language: 'nb',
  topics: [
    {
      slug: 'noun',
      category: 'NOUNS',
      titles: { en: 'Nouns', nb: 'Substantiv', ru: 'Существительное', uk: 'Іменник' },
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
      titles: { en: 'Possession', nb: 'Eiendom', ru: 'Принадлежность', uk: 'Належність' },
      atoms: [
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
      slug: 'adjective',
      category: 'ADJECTIVES',
      titles: { en: 'Adjectives', nb: 'Adjektiv', ru: 'Прилагательное', uk: 'Прикметник' },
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
      ],
    },
    {
      slug: 'tense',
      category: 'TENSES',
      titles: { en: 'Tenses', nb: 'Verbets tider', ru: 'Времена глагола', uk: 'Часи дієслова' },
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
      ],
    },
    {
      slug: 'passive',
      category: 'VOICE',
      titles: { en: 'Passive', nb: 'Passiv', ru: 'Пассив', uk: 'Пасив' },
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
      ],
    },
    {
      slug: 'word-order',
      category: 'WORD_ORDER',
      titles: { en: 'Word order', nb: 'Ordstilling', ru: 'Порядок слов', uk: 'Порядок слів' },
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
      ],
    },
    {
      slug: 'word-formation',
      category: 'OTHER',
      titles: { en: 'Word formation', nb: 'Ordlaging', ru: 'Словообразование', uk: 'Словотвір' },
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
      ],
    },
  ],
};
