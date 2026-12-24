import type { HeardWord } from '../../../providers/domain/speech-result.js';

/**
 * 27 phone takes of course passages read aloud, as NB-Whisper (`first`) and Azure without the
 * passage (`second`) heard them — the measurement behind the comparison (plan 104, §1.3, 24.12.2026).
 * The passage says which words are right. Words are `text@startMs-endMs`; no audio, no ids.
 */
export const TWO_HEARINGS: ReadonlyArray<{ passage: string; first: string; second: string }> = [
  {
    passage: 'Jeg heter Anna og jeg søker på stillingen som kontormedarbeider. Jeg har jobbet med kundeservice i tre år, og jeg liker å jobbe sammen med andre.',
    first: 'jeg@2510-2990 heter@2990-3290 anna@3290-3610 og@3610-3750 jeg@3750-3830 søker@3830-4130 på@4130-4270 stillingen@4270-4570 som@4570-4770 kontormedarbeider@4770-5630 jeg@5630-5950 har@5950-6050 jobbet@6050-6290 med@6290-6410 kunnesevik@6410-6930 i@6930-7050 tre@7050-7270 år@7270-7650 og@7650-7770 jeg@7770-7870 liker@7870-8150 å@8150-8210 jobbe@8210-8410 sammen@8410-8670 med@8670-8790 andre@8790-9090 jeg@9090-9470 heteritta@9470-9930 anna@9930-10110 og@10110-10250 jeg@10250-10310 søker@10310-10610 på@10610-10730 stillingen@10730-11070 som@11070-11290 kontormedarbeider@11290-12110 jeg@12110-12430 har@12430-12550 jobbet@12550-12770 med@12770-12910 kunnesarvik@12910-13370 i@13370-13530 tre@13530-13750 år@13750-13990 og@13990-14270 jeg@14270-14350 liker@14350-14570 å@14570-14690 jobbe@14690-14910 sammen@14910-15210 med@15210-15270 andre@15270-15570',
    second: 'jeg@2920-3040 heter@3040-3240 anna@3280-3720 og@3720-3800 jeg@3800-3920 søker@3920-4240 på@4240-4320 stillingen@4320-4720 som@4720-4880 kontormedarbeider@4880-5680 jeg@5680-5800 har@5880-6120 jobbet@6120-6360 med@6360-6480 kundeservik@6480-6960 i@7000-7040 tre@7160-7360 år@7360-7680 og@7720-7800 jeg@7800-7960 liker@7960-8200 å@8200-8240 jobbe@8240-8480 sammen@8480-8760 med@8760-8880 andre@8880-9320 jeg@9400-9520 heter@9520-9840 anna@9840-10200 og@10200-10280 jeg@10280-10400 søker@10400-10720 på@10720-10800 stillingen@10800-11200 som@11200-11360 kontormedarbeider@11360-12160 jeg@12160-12280 har@12360-12560 jobbet@12560-12800 med@12840-12960 kundeservik@12960-13440 i@13480-13520 tre@13600-13720 år@13720-14160 og@14240-14320 jeg@14320-14440 liker@14480-14680 å@14680-14720 jobbe@14720-14960 sammen@14960-15240 med@15240-15360 andre@15360-15560',
  },
  {
    passage: 'Jeg heter Anna og jeg søker på stillingen som kontormedarbeider. Jeg har jobbet med kundeservice i tre år, og jeg liker å jobbe sammen med andre.',
    first: 'for@714-834 best@834-1134 scheifer@1134-1574 jeg@1574-2214 snakker@2214-2534',
    second: '',
  },
  {
    passage: 'I morgen har jeg intervju hos en stor bedrift i Oslo. Jeg er litt nervøs, men jeg har forberedt meg godt.',
    first: 'ja@3890-5930',
    second: '',
  },
  {
    passage: 'Jeg heter Anna og jeg søker på stillingen som kontormedarbeider. Jeg har jobbet med kundeservice i tre år, og jeg liker å jobbe sammen med andre.',
    first: '',
    second: '',
  },
  {
    passage: 'Backend-utvikler med fem års erfaring med C#/.NET og relasjonsdatabaser. Liker å jobbe i team og løse tekniske problemer sammen med andre.',
    first: 'bekjentutvikler@1340-1880 om@1880-2040 fem@2040-2260 års@2260-2660 erfaring@2660-3100 med@3100-3460 å@3460-3460 si@3460-3560 skjerp@3560-3980 og@3980-4180 datnett@4180-4760 og@4760-4980 relations@4980-5600 databaser@5600-6920 liker@6920-7740 å@7740-7860 jobbe@7860-8140 i@8140-8320 e@8320-8320 team@8320-8560 og@8560-8700 løse@8700-8960 kliniske@8960-9480 problemer@9480-9920 sammen@9920-10180 med@10180-10300 et@10300-10440 andre@10440-10820',
    second: 'bakken@1080-1480 utvikler@1480-2120 mot@2160-2280 fem@2280-2400 års@2440-2720 erfaring@2720-3200 med@3280-3440 sicharp@3440-3960 og@3960-4240 dot@4240-4360 net@4400-4720 og@4720-5080 relations@5120-5760 databaser@6200-7160 liker@7480-7800 å@7800-7880 jobbe@7880-8200 i@8200-8320 team@8320-8600 og@8600-8720 løse@8720-9040 tekniske@9080-9520 problemer@9520-10000 sammen@10000-10240 med@10240-10440 andre@10440-10920',
  },
  {
    passage: 'Nei, fokuser på det som er relevant for denne jobben. Bruk kulepunkter, ikke lange avsnitt. Og vær konkret: skriv «utviklet et API som håndterer 10 000 forespørsler i timen» i stedet for bare «jobbet med backend-utvikling».',
    first: 'nei@370-970 fokusere@970-1570 på@1570-1730 det@1730-1910 samme@1910-2250 er@2250-2450 relevant@2450-2910 for@2910-3310 denne@3310-3670 jobben@3670-4290 bruk@4290-4750 kule@4750-5230 punkter@5230-6130 ikke@6130-6810 lange@6810-7270 av@7270-8230 smitt@8230-8890 og@8890-9510 vær@9510-9710 ikke@9710-9830 konkret@9830-10270 skriv@10270-10790 utvikler@10790-11710 at@11710-11890 at@11890-12190 de@12190-12330 sammen@12330-13490 håndterer@13490-14470 10000@14470-16090 forespørsel@16090-17690 i@17690-18050 i@18050-19170 stedet@19170-19490 for@19490-19670 bare@19670-19990 jobbet@19990-20450 med@20450-20650 et@20650-20710 bakkent@20710-21250 utvikling@21250-21910',
    second: 'nei@790-1070 fokuserer@1150-1670 på@1670-1790 det@1790-1950 samme@1950-2270 er@2270-2430 relevant@2430-3190 for@3230-3390 denne@3390-3790 jobben@3790-4430 brukt@4550-4870 kulepunkter@5030-6470 ikke@6510-6990 lange@7070-7710 av@7990-8270 smitt@8510-8750 og@9350-9550 være@9550-9830 konkret@9910-10390 skriveutvikler@10590-11710 et@11750-12230 api@12230-12390 som@12430-12990 håndterer@13670-14630 de@15550-15790 tusen@16150-16590 forspørsel@16830-17950 i@17990-18270 timen@18270-18830 i@19070-19190 stedet@19190-19590 for@19630-19750 å@19750-19790 bare@19790-20310 jobbe@20310-20510 med@20550-20710 tilbakeutvikling@20710-21910',
  },
  {
    passage: 'Backend-utvikler med fem års erfaring med C#/.NET og relasjonsdatabaser. Liker å jobbe i team og løse tekniske problemer sammen med andre.',
    first: 'bak@530-1010 kantutviklinga@1010-1930 fem@1930-2190 års@2190-2590 erfaring@2590-3070 mathisi@3070-3630 sharabhudnet@3630-4350 variasjonsdatabaser@4350-6310 ligger@6310-7110 og@7110-7290 jobber@7290-7650 i@7650-7750 de@7750-7950 må@7950-8090 få@8090-8270 løse@8270-8590 dekniske@8590-9370 problemer@9370-9910 sammen@9910-10270 med@10270-10430 andre@10430-10910',
    second: 'det@920-1040 kan@1040-1320 utvikle@1320-1800 mot@1840-2040 fem@2120-2360 års@2360-2600 erfaring@2680-3160 med@3240-3400 seg@3560-4000 selv@4000-4200 dot@4240-4360 net@4400-4680 og@5000-5080 relasjonsdatabaser@5080-5880 liker@5880-6080 å@6080-6120 jobbe@6120-6840 i@7040-7120 team@7120-8120 over@8120-8320 løse@8320-8800 tekniske@8880-9440 problemer@9520-10040 sammen@10080-10320 med@10320-10520 andre@10520-11080',
  },
  {
    passage: 'Nei, fokuser på det som er relevant for denne jobben. Bruk kulepunkter, ikke lange avsnitt. Og vær konkret: skriv «utviklet et API som håndterer 10 000 forespørsler i timen» i stedet for bare «jobbet med backend-utvikling».',
    first: 'nei@370-1050 foksere@1050-1730 på@1730-1910 det@1910-2210 sam@2210-2370 er@2370-2630 erfaren@2630-3250 for@3250-3650 denne@3650-4170 jobben@4170-5050 grunnkoble@5050-5870 punkter@5870-6590 ikke@6590-7410 lange@7410-7890 avsnitt@7890-9090 og@9090-10010 var@10010-10190 konkret@10190-10790 skriftutvikler@10790-12490 et@12490-12750 erpi@12750-13190 samhånd@13190-14130 3@14130-14370 33000@14370-16470 forespørsel@16470-17770 i@17770-18470 døgnet@18470-18870 i@18870-19550 stedet@19550-19870 for@19870-20070 å@20070-20150 bare@20150-20390 jobbe@20390-20910 med@20910-21110 bekjent@21110-21630 utvikling@21630-22170 og@22170-22430',
    second: 'nei@750-1110 fokuserer@1550-2470 på@2470-2630 det@2630-2830 som@2830-2950 er@2950-3070 erfaring@3070-3390 for@3510-3790 denne@3870-4270 jobben@4270-4870 group@5230-5510 kulepunkter@5670-6990 ikke@7390-7590 lenge@7670-7950 av@8470-8750 smitt@8750-9270 og@9990-10070 var@10070-10390 konkret@10470-10910 skrivutvikler@11470-12550 et@12590-13110 artp@13110-13270 som@13390-14150 hånd@14230-14510 tretti@14870-15230 tre@15270-15590 ti@15950-16070 tusen@16150-16710 forspørsel@16790-18270 timen@18470-19110 i@19430-19550 stedet@19550-19990 for@19990-20150 bare@20150-20550 jobbet@20710-20990 med@20990-21150 et@21150-21230 bøken@21270-21670 utvikling@21670-22270',
  },
  {
    passage: 'Backend-utvikler med fem års erfaring med C#/.NET og relasjonsdatabaser. Liker å jobbe i team og løse tekniske problemer sammen med andre.',
    first: 'jeg@300-780 liker@780-7320 å@7320-7440 jobbe@7440-7740 i@7740-7960 chim@7960-8180 og@8180-8900 låse@8900-9440 tekniske@9440-9980 problemer@9980-10460 sammen@10460-10800 med@10800-10980 andre@10980-11400',
    second: 'på@710-790 kantutvikler@790-1590 med@1630-1830 fem@1950-2270 års@2510-2630 erfaring@2630-2990 med@3150-3310 sizarap@3430-3830 og@3870-3990 dot@3990-4110 med@4150-4510 og@4710-5070 relasjonsdatabaser@5070-6670 liker@7030-7390 å@7390-7470 jobbe@7470-7830 i@7910-8070 team@8070-8350 og@8670-9110 løse@9150-9350 tekniske@9350-9710 problemer@9990-10510 sammen@10510-10870 med@10870-11030 andre@11030-11590',
  },
  {
    passage: 'Nei, fokuser på det som er relevant for denne jobben. Bruk kulepunkter, ikke lange avsnitt. Og vær konkret: skriv «utviklet et API som håndterer 10 000 forespørsler i timen» i stedet for bare «jobbet med backend-utvikling».',
    first: 'nei@300-880 fokusere@880-1520 på@1520-1700 dem@1700-1920 som@1920-2220 er@2220-2400 relevant@2400-2860 for@2860-3180 denne@3180-3520 jobben@3520-4280 går@4280-4600 vi@4600-4760 brukt@4760-5280 golle@5280-6300 punkter@6300-6880 ikke@6880-7560 lage@7560-8280 av@8280-8900 semitt@8900-9580 og@9580-10440 var@10440-10620 konkret@10620-11040 skriftutvikler@11040-12340 at@12340-12600 vi@12600-13020 sam@13020-13280 100000@13280-14880 fores@14880-15400 på@15400-15620 syklist@15620-16100 timen@16100-16760 i@16760-17520 stedet@17520-17860 for@17860-18000 å@18000-18080 bare@18080-18340 jobbe@18340-18740 med@18740-18940 et@18940-19080 bekjent@19080-19500 utvikling@19500-20060',
    second: 'nei@710-990 fokuserer@990-1630 på@1670-1750 dem@1750-1990 som@2030-2310 er@2310-2390 relevant@2390-3030 for@3070-3230 denne@3270-3590 jobben@3590-4030 går@4510-4710 vi@4710-4790 brukt@4790-5310 golipunkter@5870-7110 ikke@7190-7470 lage@7550-7790 avsnitt@7870-9190 og@10350-10550 var@10550-10710 konkret@10750-11270 skriveutvikler@11550-12430 et@12470-12870 vis@12950-13070 som@13070-13510 hundre@13510-14030 til@14430-14550 tusen@14550-15070 for@15150-15470 sposelig@15470-15790 selv@16030-16350 i@16510-16630 timen@16630-17070 i@17430-17470 stedet@17470-17950 for@17950-18070 å@18070-18110 bare@18110-18510 jobbet@18510-18830 med@18870-19070 et@19070-19150 begrenset@19190-19670 utvikling@19670-20230',
  },
  {
    passage: 'Takk for kaffen i kjøkkenet.',
    first: 'derfor@660-1300 har@1300-1640 jeg@1640-1700 funnet@1700-1980 ikke@1980-2180 kinnet@2180-2700',
    second: 'takk@350-510 for@1030-1310 at@1350-1510 vi@1590-1670 ikke@1790-1950 kunnet@2310-2750',
  },
  {
    passage: 'Vi skal kjøre til kino.',
    first: 'vi@430-990 skal@990-1210 kjøre@1210-2090 i@2090-2410 kino@2410-3070',
    second: 'vi@820-980 skal@980-1580 kjøre@1700-2300 til@2300-2740 kino@2900-3540',
  },
  {
    passage: 'Mamma har en ny kjole.',
    first: 'mamma@590-1450 har@1450-1650 engu@1650-2190 høl@2190-2730',
    second: 'mamma@1080-1520 har@1560-1800 ennå@1800-2200 hull@2400-2920',
  },
  {
    passage: 'Et glass vann, takk.',
    first: 'et@180-820 glass@820-1220 want@1220-1640 dakk@1640-2360',
    second: 'et@590-830 glass@830-1310 vann@1310-1750 takk@1830-2030',
  },
  {
    passage: 'Læreren er her.',
    first: 'læreren@820-1840 er@1840-2120 her@2120-2580',
    second: 'læreren@1240-1920 er@1960-2320 her@2360-2880',
  },
  {
    passage: 'Min søster skal sykle til stasjonen.',
    first: 'minisøstre@180-1180 skal@1180-1420 også@1420-1620 sykle@1620-2020 i@2020-2140 stasjonen@2140-2900',
    second: 'min@590-870 søster@870-1270 skal@1270-1630 skikkelig@1750-2190 til@2190-2430 stasjonen@2470-2990',
  },
  {
    passage: 'Sjefen kjøpte en ny sykkel på mandag.',
    first: 'sjefen@690-1490 hørte@1490-2010 en@2010-2210 ny@2210-2410 sykkel@2410-2870 på@2870-3070 måneden@3070-3490',
    second: 'sjefen@870-1550 hørte@1550-2070 en@2070-2190 ny@2190-2510 sykkel@2630-2910 på@2910-2990 mandag@2990-3470',
  },
  {
    passage: 'I sommer skal vi bo i en hytte ved sjøen.',
    first: 'i@500-1000 samer@1000-1440 skal@1440-1720 vi@1720-1940 bo@1940-2180 i@2180-2360 en@2360-2480 hittil@2480-2940 vedt@2940-3180 sjøen@3180-3640',
    second: 'i@910-990 samour@990-1550 skal@1550-1870 vi@1870-1990 bo@1990-2230 i@2270-2310 en@2310-2550 hittil@2550-2990 ved@2990-3230 sjøen@3230-3790',
  },
  {
    passage: 'Etter middag drikker vi kaffe og ser på nyhetene.',
    first: 'etter@590-1310 middag@1310-1710 drikker@1710-2190 vi@2190-2290 kaffe@2290-2630 og@2630-2910 ser@2910-3090 på@3090-3350 nyfeltene@3350-4230',
    second: 'ettermiddag@1030-1750 drikker@1910-2230 vi@2230-2310 kaffe@2310-2590 og@2670-2910 se@2910-3190 på@3190-3550 nyhetene@3590-4270',
  },
  {
    passage: 'Det er ikke dyrt å ta toget fra stasjonen.',
    first: 'det@460-1060 er@1060-1180 ikke@1180-1580 gift@1580-2160 og@2160-2440 datogen@2440-3160 fra@3160-3440 stasjonen@3440-4140',
    second: 'det@800-1200 er@1200-1320 ikke@1320-1920 dyrt@1920-2200 å@2200-2240 ta@2280-2880 toget@2920-3280 fra@3360-3600 stasjonen@3680-4240',
  },
  {
    passage: 'mat, dag, tak, bil, is, sol, fin, pen',
    first: 'mat@400-1240 dag@1240-1940 dag@1940-2540 mil@2540-3220 is@3220-3840 sol@3840-4540 fin@4540-5100 bein@5100-5820 det@5820-6660 er@6660-6660 viktig@6660-6660',
    second: 'mat@830-1470 dag@1710-1830 takk@1830-2030 bil@2030-2150 i@2350-2390 sol@2390-2510 fin@2510-3870 pen@4430-5470',
  },
  {
    passage: 'takk, katt, vann, buss, hatt, natt, penn, mamma',
    first: 'takk@560-1480 katt@1480-2160 vann@2160-3000 bass@3000-4380 hat@4380-4660 natpen@4660-6300 mamma@6300-7380',
    second: 'takk@1130-1530 kat@1930-2050 vannbass@2490-3090 hatt@4410-4690 nattpenn@5170-5730 mamma@6250-7370',
  },
  {
    passage: 'tak, takk. pen, penn. fin, finn. hat, hatt.',
    first: 'dakk@4440-5840',
    second: 'takk@1430-1670 takk@4470-4670',
  },
  {
    passage: 'Backend-utvikler med fem års erfaring med C#/.NET og relasjonsdatabaser. Liker å jobbe i team og løse tekniske problemer sammen med andre.',
    first: 'bekjent@778-1298 og@1298-1358 utvikler@1358-1718 meg@1718-1878 i@1878-1998 fem@1998-2258 års@2258-2918 erfaring@2918-3418 jeg@3418-3618 meg@3618-3638 selv@3638-3818 har@3818-3998 blitt@3998-4278 med@4278-4478 vår@5066-5386 relasjons@5386-6326 dette@6326-6506 baser@6506-6946 lykker@7338-7758 å@7758-7838 jobbe@7838-8138 i@8138-8318 kjøm@8318-8718 og@8718-8978 løse@8978-9238 ikke@9238-9418 tekniske@9418-9738 problemer@9738-10218 sammen@10218-10558 med@10558-10698 andre@10698-11218',
    second: 'bøken@910-1270 til@1270-1390 titler@1390-1790 med@1790-2110 fem@2150-2430 års@2470-2790 erfaring@2990-3510 med@3550-3710 sirablut@3750-4310 med@4350-4710 og@5110-5350 relasjonsdatabaser@5350-7230 liker@7510-7910 å@7910-7950 jobbe@7950-8230 i@8230-8350 team@8350-8830 og@8830-9070 løse@9070-9270 tekniske@9270-9790 problemer@9790-10310 sammen@10350-10670 med@10670-10830 andre@10830-11270',
  },
  {
    passage: 'Nei, fokuser på det som er relevant for denne jobben. Bruk kulepunkter, ikke lange avsnitt. Og vær konkret: skriv «utviklet et API som håndterer 10 000 forespørsler i timen» i stedet for bare «jobbet med backend-utvikling».',
    first: 'nei@500-1040 fokuserer@1040-1500 på@1500-1680 det@1680-1940 som@1940-2200 er@2200-2400 relevant@2400-2840 for@2840-3540 denne@3540-3860 jobben@3860-4220 bruk@4220-4900 kullpunkter@4900-6880 ikke@6880-8660 vann@8660-8940 kan@8940-9220 svitt@9220-9800 og@9800-10520 hvar@10520-10780 konkret@10780-11700 skrift@11700-12220 utviklet@12220-13460 av@13460-14080 et@14080-14980 ipa@14980-15600 som@15600-15900 håndtreet@15900-17780 sam@17780-18360 hånd@18360-19300 håndterier@19300-23100 10000@23100-24480 fores@24480-25140 pårørs@25140-25640 selv@25640-25900 i@25900-26120 kimen@26120-26480 istedet@26480-27580 for@27580-27780 bare@27780-28240 jobbet@28240-29000 med@29000-29180 bekjentutvikling@29180-29940',
    second: 'nei@910-1150 fokuser@1150-1590 på@1590-1750 det@1750-1950 som@1950-2230 er@2270-2390 relevant@2390-2990 for@2990-3630 denne@3630-3910 jobben@3910-4470 bruk@4670-5070 kulepunkter@5910-7070 ikke@8430-8750 langt@8750-8990 unnskyld@9150-9830 og@10230-10590 var@10590-11110 konkret@11270-11830 skriv@11910-12230 utviklet@12230-13470 av@13710-14110 et@14150-14550 pi@15350-15670 som@15670-16710 håndteret@17230-17670 som@18070-18630 hånd@18710-19510 det@22670-22790 gir@22790-23510 ti@23990-24230 tusen@24230-24790 for@24870-25710 spore@25830-26030 selv@26030-26190 timen@26190-26790 i@27270-27350 stedet@27350-27750 for@27790-27990 bare@27990-28550 jobbet@28750-29070 med@29070-29230 bøcentutvikling@29230-30110',
  },
  {
    passage: 'Backend-utvikler med fem års erfaring med C#/.NET og relasjonsdatabaser. Liker å jobbe i team og løse tekniske problemer sammen med andre.',
    first: 'bakkvendt@1490-2370 og@2370-2410 utvikler@2410-2770 med@2770-2990 fem@2990-3190 års@3190-3590 erfaring@3590-4090 med@4090-4390 at@4390-4490 å@4490-5370 være@5370-5570 sånn@5570-5930 databøyser@5930-6890 liker@6890-7530 å@7530-7650 jobbe@7650-7970 i@7970-8110 cm@8110-8470 og@8470-9030 løser@9030-9350 dekniske@9350-9790 problemer@9790-10210 sammen@10210-10490 med@10490-10630 andre@10630-11010',
    second: 'bekkenet@1900-2460 utvikler@2540-3060 mot@3060-3180 fem@3180-3300 år@3340-4140 erfaring@4180-4740 med@4740-5140 tirsdag@5140-5420 nettopp@5460-5740 relasjon@5740-6100 databaser@6100-6780 liker@7260-7620 å@7620-7700 jobbe@7700-8060 i@8060-8100 team@8100-8780 og@8860-9060 løse@9060-9300 tekniske@9300-9820 problemer@9820-10300 sammen@10300-10540 med@10540-10700 andre@10700-11180',
  },
  {
    passage: 'Nei, fokuser på det som er relevant for denne jobben. Bruk kulepunkter, ikke lange avsnitt. Og vær konkret: skriv «utviklet et API som håndterer 10 000 forespørsler i timen» i stedet for bare «jobbet med backend-utvikling».',
    first: 'nei@530-1170 foksere@1170-1750 på@1750-1930 det@1930-2170 samme@2170-2590 er@2590-2730 relevant@2730-3150 for@3150-3450 denne@3450-3790 jobben@3790-4450 bruker@4450-5210 gule@5210-5410 punkter@5410-5930 ikke@5930-6310 langt@6310-6850 an@6850-7050 av@7050-7490 svind@7490-8250 og@8250-8850 var@8850-9090 konkret@9090-10010 skrift@10010-10870 utvikler@10870-11510 en@11510-11630 applaus@11630-12070 om@12070-12310 hånd@12310-12610 håndtrettere@12610-14330 10000@14330-15530 forespåseler@15530-16710 i@16710-16790 kimen@16790-17150 i@17150-17910 stedet@17910-18170 for@18170-18450 bare@18450-18950 jobbet@18950-19490 med@19490-19770 begynt@19770-20170 utvikling@20170-20710',
    second: 'nei@920-1240 vokser@1360-1840 på@1840-1960 det@1960-2200 som@2200-2560 er@2640-2720 relevant@2720-3360 for@3360-3520 denne@3520-3840 jobben@3840-4280 bruk@4680-4960 gule@4960-5120 punkter@5200-6080 ikke@6080-6480 langt@6480-6800 an@6840-7280 av@7280-7480 svind@7480-8280 og@8560-8880 var@8880-9360 konkret@9640-10200 skrivutvikler@10960-11560 en@11560-11840 api@11840-12000 som@12000-13200 håndtert@13680-14080 de@14080-14440 tusen@15000-15760 foresposelig@15840-16520 i@16520-16640 timen@16720-17320 i@17840-17920 stedet@17920-18280 for@18360-18600 bare@18600-19080 jobbet@19160-19480 med@19480-19800 bøgentutvikling@19800-20800',
  },
];

/** `jeg@0-300 bor@300-600` as heard words. */
export function heardWords(encoded: string): HeardWord[] {
  return encoded.split(' ').filter(Boolean).map((word) => {
    const [, text, start, end] = /^(.+)@(\d+)-(\d+)$/.exec(word)!;
    return { text: text!, startMs: Number(start), endMs: Number(end), confidence: null };
  });
}
