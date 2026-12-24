# Речевые задачи и обороты по уровням A1–C1

**Статус: рекомендация** (решение владельца 23.12.2026, OQ-194). Для авторов курсов: что обычно учатся делать словами на каждом уровне и
какими фразами. Как вводить обороты в тексты — `texts.md` §5 и §7.

Таблицы между метками получены из `scripts/speech_map_data.py`: правьте данные и запускайте `python3 scripts/speech_map.py render`.

## 1. Как пользоваться

**Речевая задача** — то, что человек делает словами: просит, извиняется, возражает, уточняет, правильно ли понял. **Оборот** — готовая
фраза для этого: *Mener du at …?*

- **Карта советует, решает автор.** Можно пропустить задачу, взять её с другого уровня, добавить свою (ключ `egen.<имя>`), выбрать другие
  фразы. Ни скрипт, ни платформа из-за этого ничего не запрещают.
- **Если отходите от карты, причину полезно записать** одной строкой в `uttrykk_kart.md` курса, раздел «Отступления». Это не
  обязательно: запись нужна, чтобы через полгода не чинить то, что сделано намеренно.
- **Линия — это лестница.** Одно и то же дело на каждом уровне труднее: «я не понял» → «скажите иначе» → «правильно ли я понял, что…» →
  «вы намекаете, что…?». Повторить предыдущий уровень — взять ступень ниже в более трудной ситуации.
- **Фразы — образцы для норвежского.** Для другого языка берите задачи, а фразы подбирайте заново, не переводом.

## 2. Откуда взяты рекомендации

| Рекомендация | Откуда |
|---|---|
| Какие речевые задачи относятся к уровню | **источники**, у каждой задачи в §4 указаны страница или пункт |
| Лестница: одна линия через все уровни | идея из C: пункт 29 *Expressing opinions* стоит там на B1, B2 и C1. Деление на 12 линий — **наша оценка** |
| Перечень можно и нужно менять под своих учеников | C, с. 20–21: среди ошибок названа мысль, что «нужно учить всему, что есть в перечне»; на C1 содержание сильнее всего зависит от автора и цели |
| Какие фразы брать и какого они уровня | **наша оценка**: списка норвежских оборотов с уровнями мы не нашли. Частота проверена по книгам Национальной библиотеки (`phrase_freq.py`) |
| Уровни связок (§5) | справочник грамматики платформы, где он называет слово; остальное — **наша оценка** |
| Сколько задач и оборотов на юнит, когда возвращать | `texts.md` §5 и §7; источник каждого числа — там же, §14 |

- **L** — [Læreplan i norsk for voksne innvandrere](https://cdn.sanity.io/files/dc7vqrwe/production/cd00af972130453b1cb9ee655e64ac4a16923d49.pdf),
  A1–B2. Страницы — по этому файлу (букмол).
- **C** — British Council / EAQUALS,
  [Core Inventory for General English](https://www.eaquals.org/wp-content/uploads/EAQUALS_British_Council_Core_Curriculum_April2011.pdf),
  A1–C1. Написан для английского, поэтому взяты только задачи. Пункт — номер в приложении D, страницы печатные.
- **E** — CEFR, для трёх задач C1:
  - взять и удержать слово: «select a suitable phrase from a fluent repertoire of discourse functions … to get the floor, or to gain time and keep
    it» — приведено в C, с. 22–23;
  - намёк и шутка: «use language flexibly and effectively for social purposes, including emotional, allusive and joking usage» —
    [шкалы устного общения, C1](https://blogs.helsinki.fi/ceftrain/?p=132);
  - скрытый смысл: «recognise implicit meaning» —
    [общая шкала CEFR](https://www.coe.int/en/web/common-european-framework-reference-languages/table-1-cefr-3.3-common-reference-levels-global-scale), C1.

## 3. Лестница

Прочерк: отдельной задачи мы здесь не выделили. Что источники всё же называют — в §6.

<!-- ladder:start -->
| Линия | A1 | A2 | B1 | B2 | C1 |
|---|---|---|---|---|---|
| **Контакт и вежливость** | поздороваться, поблагодарить, попрощаться | пригласить, поздравить, извиниться и ответить<br>начать и закончить короткий разговор | начать, поддержать и закончить разговор | показать интерес, сочувствие, удивление | управлять тоном: юмор, намёк, дистанция |
| **Рассказать о себе и о событиях** | сказать, кто ты<br>описать людей, вещи, обычный день<br>сказать, что нравится, а что нет | рассказать о своём опыте, желаниях, планах<br>рассказать о случившемся | рассказать об опыте, чувствах, планах<br>представить себя и свои умения | описать с оттенками, чем это было важно<br>развёрнуто ответить на собеседовании | точно выразить отношение |
| **Просьба, проблема, инструкция** | сказать, что тебе нужно<br>время, числа, цена<br>спросить дорогу и место | вежливо попросить, сказать, что необходимо | описать проблему и попросить совета | дать подробную инструкцию | — |
| **Предложить и договориться** | предложить что-то простое | предложить и спросить мнение других | подключить других, внести предложение, спросить «почему» | обсудить варианты и ответить на чужие предложения | — |
| **Понять друг друга** | показать, понял ли ты | попросить повторить или сказать иначе | подтвердить, что поняли одинаково<br>сказать иначе, когда нет слова | уточнить и исправить недопонимание | прояснить то, что не сказано прямо |
| **Вести беседу** | — | — | взять слово, прервать, сменить тему и вернуться | взять инициативу, развить сказанное, дать слово другим | удержать слово и свести обсуждение к итогу |
| **Мнение и спор** | — | просто сказать, что думаешь и чувствуешь | мнение с причиной, согласие и несогласие | спорить по делу и с оттенками | признать правоту в чём-то<br>ответить на возражения |
| **Предположение и оговорка** | — | — | — | предполагать, рассуждать о вероятном | сделать оговорку, смягчить<br>рассуждать о гипотетических причинах и следствиях |
| **Объяснить и доказать** | — | — | объяснить и обосновать, что делаешь | развить довод и подкрепить примерами<br>взвесить плюсы и минусы | систематично доказывать и выделять главное |
| **Передать и обобщить** | — | передать простое сообщение | передать информацию дальше | обобщить и оценить источники | свести источники и истолковать их |
| **Выступить, выстроить текст** | — | коротко рассказать о знакомой теме | выступить с подготовленным рассказом | выступить с чёткой структурой | вести читателя по длинному тексту |
| **Оценить и покритиковать** | — | — | — | сделать обзор, назвать слабые места | дать конструктивную критику |
<!-- ladder:end -->

## 4. Задачи и образцы по уровням

Ключ — постоянное имя задачи для карт курсов. Уровня в нём нет: уровень может измениться, ключ — нет.

<!-- levels:start -->
### A1: задач 9

Пункты C этого уровня — с. 42–43.

| Ключ | Речевая задача | Образцы фраз | Источник |
|---|---|---|---|
| `kontakt.hilse` | *hilse, takke, ta farvel* — поздороваться, поблагодарить, попрощаться | Hvordan går det? · Hyggelig å møte deg. · Takk for hjelpen. · Ha det! / Vi ses. | L, с. 13; C, п. 7 |
| `fortelle.hvem` | *si hvem en er* — сказать, кто ты | Jeg heter … · Jeg kommer fra … · Jeg bor i … · Jeg jobber som … | L, с. 13; C, п. 8 |
| `fortelle.hverdag` | *beskrive mennesker, ting og hverdag* — описать людей, вещи, обычный день | Dette er … · Hun er … år. · Jeg står opp klokka … · Om kvelden … | L, с. 13; C, п. 9 |
| `fortelle.like` | *si hva en liker og ikke liker* — сказать, что нравится, а что нет | Jeg liker (ikke) … · Jeg er glad i … · Liker du …? | L, с. 13 |
| `be.trenge` | *si hva en trenger* — сказать, что тебе нужно | Jeg vil gjerne ha … · Jeg trenger … · Kan jeg få …? · Har dere …? | L, с. 13 |
| `be.tall` | *tid, tall og pris* — время, числа, цена | Hva er klokka? · Hva koster det? · Når begynner …? · Det blir … kroner. | L, с. 13; C, п. 3, 4, 5 |
| `be.vei` | *spørre om vei og sted* — спросить дорогу и место | Unnskyld, hvor er …? · Hvordan kommer jeg til …? · Gå rett fram. · ved siden av … | C, п. 6 |
| `avtale.forslag` | *foreslå noe enkelt* — предложить что-то простое | Skal vi …? · Ja, gjerne! · Nei, dessverre. | L, с. 13 |
| `forstaa.vise` | *vise om en forstår* — показать, понял ли ты | Jeg forstår ikke. · Hva betyr …? · Unnskyld, hva sa du? · Forstår du? | L, с. 13 |

### A2: задач 10

Пункты C этого уровня — с. 46–47.

| Ключ | Речевая задача | Образцы фраз | Источник |
|---|---|---|---|
| `kontakt.invitere` | *invitere, gratulere, beklage – og svare* — пригласить, поздравить, извиниться и ответить | Har du lyst til å …? · Takk for invitasjonen. · Gratulerer med …! · Beklager at … · Det gjør ingenting. | L, с. 15; C, п. 15 |
| `kontakt.kort-samtale` | *begynne og avslutte en kort samtale* — начать и закончить короткий разговор | Lenge siden sist! · Hvordan var helgen? · Nå må jeg dessverre gå. · Hyggelig å snakke med deg. · Hils …! | L, с. 15 |
| `fortelle.bakgrunn` | *fortelle om bakgrunn, ønsker og planer* — рассказать о своём опыте, желаниях, планах | Jeg har jobbet som … i to år. · Jeg har lyst til å … · Jeg har tenkt å … · Jeg håper at … | L, с. 15 |
| `fortelle.hendelse` | *fortelle om noe som har hendt* — рассказать о случившемся | For to år siden … · Det var første gang … · Plutselig … · Først …, så … Til slutt … | L, с. 15; C, п. 20 |
| `be.hoflig` | *be høflig, si hva en må* — вежливо попросить, сказать, что необходимо | Kunne du …? · Er det mulig å …? · Kan du hjelpe meg med …? · Du trenger ikke å … | L, с. 15; C, п. 12, 18 |
| `avtale.sporre` | *foreslå og spørre hva andre mener* — предложить и спросить мнение других | Hva med å …? · Hva synes du? · Passer det …? · Det passer fint. · Da sier vi det. | L, с. 15; C, п. 13, 17 |
| `forstaa.gjenta` | *be om gjentakelse eller omformulering* — попросить повторить или сказать иначе | Kan du si det en gang til? · Kan du snakke litt saktere? · Hvordan sier man … på norsk? · Kan du forklare hva … betyr? | L, с. 15 |
| `mening.enkel` | *si enkelt hva en mener og føler* — просто сказать, что думаешь и чувствуешь | Jeg synes … · Jeg tror … · Jeg er enig. / Jeg er ikke enig. · Jeg ble så glad da … | L, с. 15 |
| `formidle.beskjed` | *gi videre en enkel beskjed* — передать простое сообщение | … sa at … · Jeg skulle hilse fra … · Kan du si til … at …? · beskjed fra … | L, с. 15 |
| `presentere.kort` | *holde en kort presentasjon* — коротко рассказать о знакомой теме | I dag skal jeg fortelle om … · Først vil jeg … · Her ser dere … · Er det noen spørsmål? | L, с. 15 |

### B1: задач 12

Пункты C этого уровня — с. 52–53.

| Ключ | Речевая задача | Образцы фраз | Источник |
|---|---|---|---|
| `kontakt.samtale` | *starte, holde i gang og avslutte en samtale* — начать, поддержать и закончить разговор | Har du et øyeblikk? · Har du hørt at …? · Hvordan gikk det med …? · Jeg skal ikke forstyrre deg lenger. · Takk for praten. | L, с. 18; C, п. 40 |
| `fortelle.erfaringer` | *fortelle om erfaringer, følelser og planer* — рассказать об опыте, чувствах, планах | Det jeg husker best, er … · Jeg ble skuffet over … · Jeg har bestemt meg for å … · Jeg gleder meg til å … · Jeg angrer på at … | L, с. 17; C, п. 20, 21 |
| `fortelle.kompetanse` | *presentere seg og egen kompetanse* — представить себя и свои умения | Jeg har erfaring med … · Jeg er vant til å … · Jeg har ansvar for … · Mine sterke sider er … · Jeg er god til å … | L, с. 18 |
| `be.raad` | *beskrive et problem og be om råd* — описать проблему и попросить совета | Problemet er at … · Jeg får det ikke til. · Hva ville du ha gjort? · Har du noen tips? · Har du prøvd å …? · Jeg anbefaler deg å … | L, с. 18 |
| `avtale.innspill` | *få med andre, komme med innspill, spørre hvorfor* — подключить других, внести предложение, спросить «почему» | Hva tenker du om …? · Kan jeg foreslå noe? · Hva om vi …? · Hvorfor mener du det? · Noen innspill? | L, с. 18 |
| `forstaa.bekrefte` | *bekrefte en felles forståelse* — подтвердить, что поняли одинаково | Hvis jeg har forstått deg riktig, … · Mener du at …? · Så du mener at …? · Da er vi enige om at … · Bare for å være sikker: … | L, с. 18; C, п. 41 |
| `forstaa.omskrive` | *si det på en annen måte* — сказать иначе, когда нет слова | Jeg kommer ikke på ordet. · Det er en slags … · noe man bruker til å … · Med andre ord … · Det jeg mener, er at … | L, с. 17, 18 |
| `ordet.ta` | *ta ordet, avbryte, skifte tema og komme tilbake* — взять слово, прервать, сменить тему и вернуться | Kan jeg få si noe? · Unnskyld at jeg avbryter, men … · Kan jeg legge til noe? · Forresten, … · Tilbake til … · Når det gjelder … | L, с. 18; C, п. 42 |
| `mening.grunngi` | *si hva en mener, og hvorfor – enig eller uenig* — мнение с причиной, согласие и несогласие | Jeg mener at … · Jeg er enig i at … · Jeg er ikke helt enig. · Det har du rett i. · Det kommer an på … · Godt poeng, men … | L, с. 18; C, п. 29, 31 |
| `begrunne.handling` | *forklare og begrunne det en gjør* — объяснить и обосновать, что делаешь | Grunnen til at …, er at … · Vi valgte å … fordi … · Det er derfor … · Poenget er at … | L, с. 18 |
| `formidle.informasjon` | *videreformidle informasjon* — передать информацию дальше | Jeg fikk beskjed om at … · Ifølge … · … ba meg om å … · Det viktigste er at … · Det står at … · Jeg skal gi beskjed til … | L, с. 18 |
| `presentere.forberedt` | *holde en forberedt presentasjon* — выступить с подготовленным рассказом | Jeg skal si litt om … · La meg begynne med … · Da går vi over til … · Som dere ser, … · La meg gi et eksempel. · For å oppsummere: … | L, с. 17 |

### B2: задач 14

Пункты C этого уровня — с. 58–61.

| Ключ | Речевая задача | Образцы фраз | Источник |
|---|---|---|---|
| `kontakt.reagere` | *vise interesse, medfølelse og overraskelse* — показать интерес, сочувствие, удивление | Det skjønner jeg godt. · Så kjedelig for deg! · Det må ha vært tøft. · Det sier du ikke! · Si fra hvis det er noe jeg kan gjøre. | L, с. 20; C, п. 45 |
| `fortelle.nyansert` | *beskrive nyansert hva noe betydde* — описать с оттенками, чем это было важно | Det som gjorde sterkest inntrykk, var … · Det betydde mye for meg at … · Jeg satt igjen med en følelse av … · I ettertid ser jeg at … | L, с. 20; C, п. 20, 21 |
| `fortelle.intervju` | *svare utfyllende i et intervju* — развёрнуто ответить на собеседовании | Et godt eksempel på det er … · Det har lært meg å … · Det jeg kan bidra med, er … · Jeg trives best når … | L, с. 20 |
| `be.instruksjon` | *gi detaljerte instruksjoner* — дать подробную инструкцию | Forsikre deg om at … · Vær oppmerksom på at … · Vær nøye med å … · Pass på at … · Ta kontakt med … | L, с. 20 |
| `avtale.alternativer` | *diskutere alternativer og svare på andres forslag* — обсудить варианты и ответить на чужие предложения | Et alternativ er å … · Kan vi heller …? · Jeg liker forslaget ditt, men … · Kan vi møtes på halvveien? | L, с. 21 |
| `forstaa.presisere` | *presisere og rydde opp i misforståelser* — уточнить и исправить недопонимание | Kan du presisere …? · Har jeg misforstått, eller …? · Misforstå meg rett, men … · La meg si det på en annen måte. · Jeg uttrykte meg nok litt uklart. | L, с. 21; C, п. 41 |
| `ordet.initiativ` | *ta initiativ, følge opp og slippe andre til* — взять инициативу, развить сказанное, дать слово другим | Kan du utdype det? · For å følge opp det du sa: … · Jeg vil gjerne høre hva … tenker. · Hva legger du i …? · La oss komme tilbake til det. | L, с. 20; C, п. 43, 44 |
| `mening.saklig` | *diskutere saklig og nyansert* — спорить по делу и с оттенками | Jeg ser poenget ditt, men … · Jeg er delvis enig. · Slik jeg ser det, … · Jeg er skeptisk til … · Jeg har forståelse for at … | L, с. 20; C, п. 29, 31 |
| `sikkerhet.anta` | *anta og spekulere* — предполагать, рассуждать о вероятном | Det kan skyldes … · Det ser ut til at … · Jeg går ut fra at … · Mest sannsynlig … · Det er lite trolig at … | C, п. 25, 28 |
| `begrunne.argument` | *bygge opp et argument med eksempler* — развить довод и подкрепить примерами | For det første … For det andre … · Det henger sammen med … · Et eksempel på dette er … · Dette viser at … · Det viktigste argumentet for … er … | L, с. 20; C, п. 34 |
| `begrunne.fordeler` | *drøfte fordeler og ulemper* — взвесить плюсы и минусы | På den ene siden … På den andre siden … · Fordelen med … er at … · Ulempen er at … · Sammenlignet med … · Alt i alt … | L, с. 20 |
| `formidle.kilder` | *sammenfatte og vurdere kilder* — обобщить и оценить источники | Kort fortalt … · Hovedpoenget er at … · Rapporten konkluderer med at … · Tallene tyder på at … · Det framgår av … at … | L, с. 20, 21; C, обзор с. 10–11 |
| `presentere.struktur` | *holde en velstrukturert presentasjon* — выступить с чёткой структурой | Presentasjonen er delt i tre. · Som jeg nevnte … · La oss se nærmere på … · Dette bringer meg til … · Avslutningsvis … | L, с. 20 |
| `vurdere.anmelde` | *anmelde og kritisere* — сделать обзор, назвать слабые места | Det som fungerer godt, er … · Jeg savner … · Styrken ved … er … · Det som trekker ned, er … · Det kunne vært tydeligere. | C, п. 33 |

### C1: задач 12

Пункты C этого уровня — с. 64–69.

| Ключ | Речевая задача | Образцы фраз | Источник |
|---|---|---|---|
| `kontakt.tone` | *leke med tonen: humor, antydning, avstand* — управлять тоном: юмор, намёк, дистанция | For å si det forsiktig … · Mellom oss sagt … · Det var ikke ment som kritikk. · Med all respekt … · Satt på spissen … | E, намёк и шутка |
| `fortelle.holdning` | *uttrykke holdninger presist* — точно выразить отношение | Jeg er ambivalent til … · Det provoserer meg at … · Jeg har full tillit til … · Jeg kan ikke fri meg fra tanken på … | C, п. 21 |
| `forstaa.antydning` | *avklare det som ikke blir sagt* — прояснить то, что не сказано прямо | Skal jeg forstå det slik at …? · Antyder du at …? · Hva ligger det i …? · Jeg aner en viss skepsis. | E, скрытый смысл |
| `ordet.holde` | *holde på ordet og samle diskusjonen* — удержать слово и свести обсуждение к итогу | Jeg bare tenker høyt nå. · La meg få fullføre. · La meg prøve å samle trådene. · Kan vi lande på at …? · Da konkluderer vi med at … | E, взять и удержать слово |
| `mening.innromme` | *innrømme et poeng* — признать правоту в чём-то | Riktignok …, men … · Det skal sies at … · Jeg må gi deg rett i at … · Argumentet har noe for seg. | C, п. 35 |
| `mening.motargument` | *svare på motargumenter* — ответить на возражения | Det kan innvendes at … · Innvendingen holder ikke. · Det er en utbredt misforståelse at … · Det rokker ikke ved … · Snarere tvert imot. | C, п. 37, 38 |
| `sikkerhet.forbehold` | *ta forbehold* — сделать оговорку, смягчить | Så vidt jeg vet … · Med forbehold om at … · Det er grunn til å tro at … · I utgangspunktet … · Det er nærliggende å … | C, п. 25, 29, 30 |
| `sikkerhet.hypotese` | *drøfte årsaker og følger hypotetisk* — рассуждать о гипотетических причинах и следствиях | Gitt at … · Hadde det ikke vært for … · I verste fall … · Det kunne tenkes at … | C, п. 28 |
| `begrunne.system` | *argumentere systematisk og framheve det viktigste* — систематично доказывать и выделять главное | Det avgjørende er … · Jeg vil understreke at … · Poenget er ikke …, men … · Nettopp derfor … · Av dette følger det at … | C, п. 34, 36 |
| `formidle.tolke` | *sammenstille og tolke kilder* — свести источники и истолковать их | Sett under ett … · Kildene spriker når det gjelder … · I lys av … · Med dette menes … | C, п. 27 |
| `presentere.tekst` | *markere gangen i en lang tekst* — вести читателя по длинному тексту | Jeg kommer tilbake til dette. · Som nevnt innledningsvis … · Dette reiser spørsmålet om … · I det følgende … | C, п. 54 |
| `vurdere.kritikk` | *gi konstruktiv kritikk* — дать конструктивную критику | Jeg har et par innvendinger. · Det som kan styrkes, er … · Intensjonen er god, men … · Har du vurdert å …? · Jeg setter pris på …, samtidig … | C, п. 33 |
<!-- levels:end -->

## 5. Связки по уровням

Порядок слов после связки и выбор между двумя похожими — это грамматика, она в справочнике атомов.

<!-- connectors:start -->
| Отношение | A1 | A2 | B1 | B2 | C1 |
|---|---|---|---|---|---|
| добавить | og | også, i tillegg | dessuten, både … og | ikke bare … men også, videre | ikke minst |
| противопоставить | men | selv om, likevel | derimot, til tross for | imidlertid, mens (при сравнении) | riktignok … men, ikke desto mindre, snarere |
| причина, следствие | — | fordi, derfor | siden, på grunn av, slik at | dermed, som følge av | følgelig, i og med at |
| порядок | først, så, etterpå | før, etter at, til slutt | deretter, samtidig, etter hvert | for det første …, avslutningsvis | i det følgende |
| условие | — | hvis | med mindre, i tilfelle, så lenge | dersom, forutsatt at | gitt at, i den grad |
| источник, итог | — | — | ifølge, kort sagt | når alt kommer til alt, alt i alt | sett under ett, for så vidt |
<!-- connectors:end -->

## 6. Что источники называют, а в карте отдельно нет

| Уровень | Задача | Источник | Почему нет |
|---|---|---|---|
| A1 | передать время и место | L, с. 13 | хватает `be.tall` и `be.vei` |
| B1 | пересказать фильм или книгу | L, с. 18; C, п. 33 | это задание к тексту, а не реплика |
| B2 | планы и надежды; обобщить и оговориться; абстрактные идеи | C, п. 22, 24, 26 | близко к `fortelle.nyansert` и `begrunne.argument` |
| B2 | начать, поддержать и закончить разговор «подобающе» | L, с. 21 | ступень B1 `kontakt.samtale` и `ordet.initiativ` вместе |
| C1 | показать безразличие и другие реакции | C, п. 32 | ступень B2 `kontakt.reagere` |

Если курсу нужна любая из них — берите, это не отступление.

## 7. Ограничения

- **Носитель фразы не вычитывал.**
- Разговорные фразы в книгах редки, поэтому малая частота — повод спросить носителя, а не ошибка: *hvordan var helgen* — 144, *kan vi
  lande* — 74.
- C1 опирается только на C и E: норвежский учебный план заканчивается на B2.
- C и сам называет себя «избирательным, не полным» и основанным на опыте, а не на данных о речи (с. 20–21).
