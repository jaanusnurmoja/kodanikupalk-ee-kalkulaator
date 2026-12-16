# Kodanikupalga kalkulaator: võitjate ja kaotajate piir (1. etapp)

Haru `voitjate-kaotajate-piir`. Failid:

- `media/calculator/ubiTaxCalcCompare.js`: uued osad **14** (piiri arvutus ja diagramm) ja **15** (tulemuse vahekaardid), üks rida `wageCalc()`-i lõpus (`renderThresholdChart(c)`)
- `moodulid/osad/05-piir.phtml`: uus moodul `KalkulaatorV3M (piir)`
- `moodulid/osad/06-vahekaardid.phtml`: uus moodul `KalkulaatorV3-vahekaardid`
- `moodulid/osad/05-bottom.phtml` → `07-bottom.phtml` (ainult ümbernimetus, sisu sama); `sync.py` tunneb uusi nimesid
- `moodulid/osad/01-top.phtml`: JS-i viide `?v=20261204`
- `moodulid/kalkulaator-uus.phtml`: genereeritud (`sync.py join`)

Diff: `piir.diff`.

## Paigaldus Joomlas

1. Vaheta `ubiTaxCalcCompare.js` ja uuenda päismoodulis (`KalkulaatorV3-top`) JS-i viide (`?v=20261204`).
2. Lisa positsiooni `calc` kaks uut moodulit **tulemuste tabeli mooduli `KalkulaatorV3M (3)` järele**, selles järjekorras:
   1. `KalkulaatorV3M (piir)` (`osad/05-piir.phtml`)
   2. `KalkulaatorV3-vahekaardid` (`osad/06-vahekaardid.phtml`)
3. Moodulite järjekord positsioonis: top → (2) → diagramm → (3) → piir → vahekaardid → bottom.

Vahekaartide moodul tõstab lehe laadimisel mooduli (3) ja piiri mooduli sisu (kõik alates mooduli algusmarkerist kuni lõpumarkerini) oma kahele vahekaardile. Esimesena on avatud **tulemuste tabel**. Seega peavad moodulite algus- ja lõpukommentaarid lehele jõudma (nagu praegu). Kui neid mingil põhjusel pole, leitakse mooduli põhiplokk id järgi (`#household-note` → lähim `.result-container`; `#threshold-chart-module`).

- Kui mooduli stiil (nt "card" koos pealkirjaga) jätab tühja ümbrise, peidetakse see. Mooduli pealkirja näitamine pole seega vajalik.
- Kui piiri moodulit lehel pole, peidetakse vahekaartide riba ja tabel on näha nagu enne.
- Ilma vahekaartide moodulita näitab piiri moodul end tavalise moodulina tabeli all.

**Alternatiiv:** kui soovid, et Joomla paigutaks moodulid ise, pane (3) ja piiri moodul eraldi positsioonidesse ning vahekaartidele `{loadposition …}`. JS tunneb ära, et moodul on juba vahekaardil, ega tõsta seda.

Vana HTML uue JS-iga töötab (ilma `#tc-chart`-ita ei tehta midagi; kontrollitud). Uued moodulid vajavad uut JS-i.

## Mida diagramm näitab

Iga leibkonnatüübi ja laste arvu kohta tulp: **brutopalk, millest allpool on leibkonna netotulu kodanikupalgaga suurem kui kehtiva (valitud aasta) korra järgi.** Tulba lõpus on piir eurodes.

| Leibkond | Kehtiv kord (lisaks lapsetoetusele ja lasterikka pere toetusele) |
|---|---|
| 2 vanemat, mõlemad töötavad | mõlemal sama palk (nagu kalkulaatori leibkonnas) |
| 2 vanemat, töötab üks | mittetöötav vanem ei saa toetust; kodanikupalga korral saab täiskasvanu kodanikupalga |
| Üksikvanem, üksikvanema staatusega | üksikvanema lapse toetus iga lapse kohta |
| Üksikvanem, staatuseta | valikuga: elatisabi iga lapse kohta (siis silt "…, saab kehtivas süsteemis elatisabi") |
| Üksik eestkostja | elatisabi mõlema vanema eest (2 ×) iga lapse kohta |

- **Valikud mooduli sees** (muudavad ainult seda diagrammi): näidatavad leibkonnatüübid, elatisabi staatuseta üksikvanemale, laste arv 3–7 (vaikimisi kuni 4), piiri ühik (töötava täiskasvanu brutopalk / leibkonna brutopalk kokku).
- **Jooned:** alampalk, mediaan ja keskmine (Fabriku lähteandmetest). Sinine joon on kalkulaatorisse sisestatud palk: kui tulp ulatub sellest kaugemale, on leibkond selle palga juures võitja.
- **Kalkulaatori leibkonna rida** on esile tõstetud (2 täiskasvanut → "2 vanemat, mõlemad töötavad"; 1 täiskasvanu ja lapsed → "Üksikvanem, staatuseta"). Diagrammi kohal on lause selle leibkonna kohta ("… saab kodanikupalgaga rohkem, kui töötaja brutopalk on alla X €. Valitud palk Y € jääb sellest allapoole: leibkond on võitja.").
- "kaotab igal palgal" = piir 0 € (nt kui täiskasvanud pole sihtrühmas); "> 30 000 €" = võidab ka 30 000 € juures.
- Kitsas paigutus (kast alla 520 px) on lühemate siltidega ja väiksema joonisega; vahetub `ResizeObserver`-iga.

## Kuidas arvutatakse

Arvutus järgib kalkulaatori valikuid: kodanikupalga summa (ka lapse eraldi summa), sihtrühmad, kärped (sh lisakärbete väli), maksumudel ja selle määr päisest (`#addedTax` / `#newFlatTax`), töötaja töötuskindlustus, kogumispension, maksuvaba tulu märkeruut ning aasta.

Ühe töötaja neto brutopalga `W` juures (samad valemid mis `wageCalc()`-is brutopalga režiimis):

- kehtiv: `W − töötuskindlustus − pension − tulumaks`, tulumaks = `(W·(1−ins) − maksuvaba) · tulumaksumäär`;
- variant 1: kehtiv neto − `ühtekuuluvusmaks · W`;
- variant 2: `W·(1−ins) − ühtlane tulumaks · W`.

**Maksuvaba tulu** arvutatakse iga palga jaoks eraldi aastatulu `12·W` järgi (enne 2026. aastat maksuküür). Põhjus: kalkulaatoris täidab `revenueCalc()` välja `taxfree_sum` alati sisestatud palga järgi, seega selle välja väärtus kehtib ainult ühe palga juures.

Lapsed:

- lapsed on sihtrühmas: lapse kodanikupalk asendab lapsetoetuse, üksikvanema lapse toetuse ja elatisabi; lasterikka pere toetus säilib ainult siis, kui peretoetuste kärbe pole märgitud (sama reegel mis tabelis);
- lapsed pole sihtrühmas: kõik laste toetused jäävad mõlemas süsteemis samaks.

Piir otsitakse sammuga 50 € ja seejärel poolitusega (täpsus alla sendi).

Uued tabelid JS-i 14. osas:

- `SINGLE_PARENT_BENEFIT`: 2020–2022 19,18 €, alates 2023 80 €. 2026. aasta lisaeelarvesse tehti ettepanek tõsta see 100 eurole. Ma ei kontrollinud, kas see jõustus; kui jõustus, muuda vastava aasta rida.
- `MAINTENANCE_SUPPORT_MAX` (elatisabi): kuni 2023 100 €, alates 2024 200 €.

## Kuidas kontrollisin

jsdom-test (päris JS ja päris moodulid 02–06 PHP-ga renderdatult, Fabriku andmed stubitud):

| Kontroll | Tulemus |
|---|---|
| Piiril on kalkulaatori leibkonna "Netotulu kokku" = senine neto (2 täiskasvanut või 1 täiskasvanu, 0–5 last; aastad 2021, 2023, 2025, 2026; variant 1 ja 2; töötuskindlustus ja pension sees/väljas) | 144 juhtu, suurim vahe 0,02 € |
| 30 € allpool piiri võidab, 30 € ülalpool kaotab | kõigil juhtudel |
| Staatuse, elatisabi ja eestkostja nihe (variant 1) = `n · toetus / ühtekuuluvusmaks` | klapib (±0,5 €) |
| "2 vanemat, töötab üks" = `(2·KdP + laste KdP − laste toetused) / ühtekuuluvusmaks` | klapib |
| Lapsed sihtrühmast väljas: piir ei sõltu laste arvust | jah |
| Suurperetoetus säilib → piir kasvab | jah |
| Vahekaardid: sisu tõstetud, tabel avatud, vahetus, `aria-selected`, tühjad mooduli ümbrised peidetud | jah |
| Vana HTML (ilma uute mooduliteta) | 0 JS viga |
| SVG-s ja kirjelduses `NaN` / `undefined` | 0 |

Visuaalselt kontrollitud Chromiumis laiustel 820 ja 390 px (2026. aasta lähteandmetega: 2 vanemat ja 2 last → piir 3224 €, staatuseta üksikvanem ja 2 last → 4701 €).

## Teada märkused / järgmine etapp

- Üksik eestkostja saab kehtivas süsteemis tegelikult ka eestkostetava toetust; seda mudelis praegu pole (ainult 2 × elatisabi, nagu kokku lepitud).
- 2. etapp (plaanis): valikuline võrdlus kehtivaga, kus tulbad jagunevad kaheks (kehtiv / kodanikupalk), palgavalik (alampalk / mediaan / keskmine / oma summa / murdepunktidele liitmine-lahutamine), kättesaadav summa ja maksud, viirutus ja punane/roheline neto vahe.

---

# 1. etapi täiendus: kuidas piir tekib (haru `piir-selgitus`)

Kontrollisime üle, kas "2 vanemat, mõlemad töötavad" ja "2 vanemat, töötab üks" peaksid leibkonna kogupalgana erinema. **Variandis 1 ei tohigi nad erineda.** Tulumaks on ühe ja kahe töötajaga peres erinev (üks või kaks maksuvaba tuluosa, nt 2026 kogupalgaga 3494 €: 615 € vs 461 €), aga kummaski peres on see kehtivas ja kodanikupalga süsteemis sama. Seega taandub see vahest välja. Ühtekuuluvusmaks on protsent kogu brutopalgast. Kontroll: ühe töötajaga peres 2362 € + teise täiskasvanu kodanikupalk 517 € = 2879 € = kehtiv neto. **Variandis 2** asendab ühtlane tulumaks maksuvaba tulu, seepärast on seal kahe töötajaga pere piir madalam.

Muudatused:

- **Kirjeldus** (`#tc-desc`): lause selle kohta, miks variandis 1 on ühe ja kahe töötajaga pere piir leibkonna palgana sama ja miks variandis 2 erineb.
- **Lahtikirjutus "Kuidas piir tekib"** (`#tc-explain`, uus element mooduli 05-piir joonise all; vana HTML-i korral lisab JS selle ise). Vaikimisi näidatakse kalkulaatori leibkonda, diagrammi reale klõpsates (või Tab + Enter) seda rida. Valitud rida on raamitud. Sisu:
  - tabel: mis toetused kodanikupalgaga lisanduvad ja kaovad (täiskasvanute ja laste kodanikupalk, lapsetoetus, lasterikka pere toetus, üksikvanema lapse toetus, elatisabi) ning toetusi kokku;
  - esimese lapse näide: kui palju lapse kodanikupalk senisele laste rahale lisab. Kui see on alla veerandi lapse kodanikupalgast, öeldakse, et võit tuleb peaaegu ainult täiskasvanu kodanikupalgast;
  - variant 1: toetusi kokku / ühtekuuluvusmaks = piir leibkonna palgana; iga lapse mõju piirile; lasterikka pere toetuse kadumise mõju (kui see kärbitakse);
  - variant 2: lisamaks töötaja kohta piiri juures (ühtlane tulumaks − senine tulumaks) = lisanduvad toetused.
- Näide (2026, eestkostja, 2 last): +517 € täiskasvanu, +1034 € laste kodanikupalk, −160 € lapsetoetus, −800 € elatisabi = +591 €. 591 / 29,59 % = 1997 €. Lapse kohta saab eestkostja praegu 480 € (80 € lapsetoetust + 400 € elatisabi), lapse kodanikupalk lisab vaid 37 € ehk piirile umbes 125 €. Kolmanda lapsega kaob lasterikka pere toetus 450 € (piir umbes 1521 € madalam), seepärast on 3 lapse korral piir 534 €.
- SVG: read on `g.tc-row` (role="button", `aria-pressed`), joonis role="group".
- JS-i viide `?v=20261205`.

Test (`kalkulaator/test/piir.js` projektis): lisaks eelmistele kontrollidele vaikimisi valik, klõps, klaviatuur, toetusi kokku / määr = piir, variandi 1 ja 2 tekstid, `NaN` puudub. Kõik läbivad. Visuaalselt kontrollitud laiustel 820 ja 390 px.

## TODO (hiljem)

- Abikaasa kasutamata maksuvaba tulu ülekanne aastatel 2020–2023 (kuni 2160 € aastas, pere aastatulu kuni 50 400 €; alates 2024. aasta deklaratsioonist enam mitte, vt [EMTA](https://emta.ee/eraklient/maksud-ja-tasumine/maksusoodustused/maksusoodustuste-ulekandmine)). Mõjutaks ainult varianti 2 ja leibkonda "2 vanemat, töötab üks" (piir mõnevõrra madalam). Võimalik valikuna.

---

# Piiri diagrammi tekst Google'i tõlkes (haru `piir-tolge`)

**Probleem:** saidi Google'i tõlge (moodul 07-bottom, `googtrans` küpsis) ei tõlgi SVG `<text>` elemente, seega jäid piiri diagrammi sildid inglise jm keeles eestikeelseks.

**Lahendus:** kõik joonise tekstid on nüüd HTML-is, SVG kohal eraldi kihis. Tulbad, jooned ja ruudustik jäävad SVG-sse.

- `buildSvg` (14. osa) tagastab `div.tc-stage` = SVG + `div.tc-labels`. `text(out, x, y, s, o)` kogub sildid loendisse, `labelsHtml()` paigutab need protsentides viewBox'i suhtes (`left`/`top`, nihe `translate(0 | -50% | -100%, -0.8em)` vastavalt `text-anchor`'ile; −0,8em viib põhijoone SVG `y` peale).
- HTML-is on: rühmade pealkirjad (leibkonnatüübid), laste arv ridade ees, väärtused (`1747 €`, „kaotab igal palgal“, „> 30 000 €“), telje numbrid ja pealkiri, võrdlusjoonte sildid (alampalk, mediaan, keskmine, kalkulaatori palk).
- Kirjasuurus skaleerub koos joonisega: mooduli CSS-is `container-type: inline-size` ja `--tc-u: calc(100cqw / viewBox'i laius)`; ilma cqw-toeta brauseris jääb suurus pikslitesse (nagu viewBox'i ühik).
- Silt ei püüa klõpse (`pointer-events: none`), seega rea valik ja klaviatuur toimivad SVG ridadel nagu enne. Kiht on `aria-hidden`, sest read on SVG-s `aria-label`'iga.
- Valge serv (endine SVG `stroke`) on nüüd `text-shadow`: katab pealkirja taha jäävad jooned.
- Leibkonnatüüpide sildid valikutes (`data-tc-type-label`) kirjutatakse üle ainult siis, kui eestikeelne tekst muutub (elatisabi märkeruut). Muidu kaotaks iga uus joonistus Google'i tõlke.
- Sildid (positsioon, värv, paksus, serv) on JS-is `style`-atribuudis, nii et uus JS vana mooduli HTML-iga näeb õige välja (ainult kirjasuurus ei skaleeru).
- JS-i viide `?v=20261205b`.

Ei tõlgita endiselt: tulba hõljuksilt (SVG `<title>`) ja ekraanilugeja `aria-label` (Google ei tõlgi atribuute). Leibkonna sissetuleku diagramm (moodul 03, 10. osa) kasutab selles koodivaras samuti SVG teksti; vajadusel saab sinna sama lahenduse.

Test: lisaks eelmistele kontrollidele SVG-s pole `<text>` elemente, sildikiht on olemas ja läbipaistev klõpsudele, sildid on HTML-is, tõlgitud tüübisilt (`<font>`-iga, nagu Google selle asendab) jääb pärast uut joonistust alles. Kõik läbivad. Visuaalselt kontrollitud laiustel 820 ja 390 px (sama pilt mis enne) ning ingliskeelse tõlke imitatsiooniga (pikemad sildid mahuvad).

---

# Leibkonna diagrammi sildid Google'i tõlkes (haru `diagramm-tolge`)

Leibkonna sissetuleku diagrammil (moodul 03, JS 10. osa) olid tulpade sildid ("Tööandja kulud", "Brutopalk", "Neto: KdP 517 €", "Neto: 2026"), summad ja telje pealkiri samuti SVG `<text>`-is, nii et Google ei tõlkinud neid. Nüüd kasutab see sama lahendust mis piiri diagramm.

- Sildikihi kood on tõstetud mõlema diagrammi ühiseks: uus plokk "DIAGRAMMIDE SILDID HTML-IS" enne 10. osa (`chartStageHtml(prefix, svg, labels, width, height)`, `chartLabelSpan`). 10. osa `svgText(out, …)` ja 14. osa `text(out, …)` koguvad sildid loendisse; ümbris on `fc-stage` / `tc-stage`, kiht `fc-labels` / `tc-labels`, silt `fc-t` / `tc-t`.
- Moodulis 03-diagramm on sama skaleerimise CSS mis moodulis 05-piir (`--fc-u`, `--fc-vw`, `--fc-fs`).
- Tulba hõljuksilt (SVG `<title>`) ja SVG `aria-label` jäävad tõlkimata (atribuudid).
- JS-i viide `?v=20261205c`.

Test: pere diagrammil pole SVG-s `<text>` elemente, sildid ("Neto: 2026", "Brutopalk…", "€ kuus, kogu leibkond") on HTML-kihis, `NaN` puudub; piiri testid ja 144 leibkonna võrdlust läbivad. Pilt Chromiumis laiustel 820 ja 390 px on sama mis enne; ingliskeelse tõlke imitatsioon mahub.

---

# 2. etapp: võrdlus kehtivaga (haru `piir-vordlus`)

Piiri mooduli valikutes on uus märkeruut **„Võrdle kehtivaga“** (`#tc-compare`). Selle sisselülitamisel:

- Iga rea (leibkonnatüüp × laste arv) kohta on **kaks tulpa**: ülemine, heledam on kehtiv kord ja alumine kodanikupalgaga. Summad on € kuus **kogu leibkonna** kohta valitud palga juures.
- **„Näita palgaga“** (`#tc-wage-mode`):
  - kalkulaatori palk (vaikimisi; lisasin ise, et diagramm järgiks kalkulaatorit ka siin);
  - alampalk, mediaanpalk, keskmine palk (Fabriku lähteandmetest);
  - oma summa (`#tc-own`);
  - piir ± summa: iga rea oma piir pluss või miinus `#tc-offset`, noolte ▼▲ samm 100 €. Lahtrisse võib kirjutada ka oma summa. Nulliga on tulbad võrdsed: vahe 0 €.
- Valitud palk on alati **töötava täiskasvanu brutopalk**. Kahe töötajaga peres teenivad mõlemad sama palju. Piiri ühiku valik (`#tc-unit`) on võrdluse ajal välja lülitatud.
- **Tulba osad** (`compareSegments`):
  - leibkonna värv: kättesaadav netotulu = tööandjalt saadav neto + toetused / kodanikupalk;
  - hall: maksud ja maksed (tulumaks ja ühtekuuluvusmaks, kalkulaatoris valitud korral ka töötaja töötuskindlustus ja kogumispension);
  - sama värv mustalt viirutatud: toetuste osa, mis jääb tööandjalt saadava neto ja brutopalga vahele ehk katab osa maksudest. Brutopalgast suurem osa on puhast värvi;
  - kodanikupalga tulbas vahe kehtiva korra kättesaadava summaga: **roheline** (rohkem) või **punane** (vähem). Brutopalga sees on see viirutatud, väljaspool puhas;
  - tume kriips: brutopalga lõpp.
- Tulba järel on kättesaadav summa. Paremas veerus on vahe kehtivaga (kitsas vaates ilma €-märgita ja kodanikupalga summata).
- Kohal on HTML-legend (`#tc-legend`, tõlgitav) ja joonise kohal pealdis, nt „Palk: keskmine palk 2 126 € töötava täiskasvanu kohta“.
- **Lahtikirjutuses** (`#tc-explain`) on esimesena tabel valitud rea kohta: brutopalk, maksud ja maksed, tööandjalt kätte, toetused ja kodanikupalk, kättesaadav kokku, kehtiv / kodanikupalgaga / vahe. Selle all on lause, kui suure osa maksudest toetused katavad, ja kui palju ületab kättesaadav summa brutopalga. Selle järel on endine „Kuidas piir tekib“.
- Valikute näitamine ja peitmine käib ainult `hidden`/`disabled` atribuutidega; tekste üle ei kirjutata, seega Google'i tõlge jääb alles.

Uus JS (14. osa): `systems()`, `compareWage()`, `compareSegments()`, `buildCompareSvg()`, `compareBar()`, `hatchDefs()`, `wageCaption()`, `compareHtml()`, `syncCompareControls()`, `stepOffset()`, `COMPARE_LAYOUTS`. Testimiseks `window.thresholdCompareFor(tüüp, lapsi, palk)`. JS-i viide `?v=20261206`. Vana mooduli HTML uue JS-iga: võrdlust pole (märkeruut puudub), muu toimib.

Test (`kalkulaator/test/piir.js`):

- Kehtiva korra ja kodanikupalga kättesaadav summa = kalkulaatori tabeli `netwage_std` ja `totalnet` (2026 ja 2023, variant 1 ja 2, 1–2 täiskasvanut, 0/1/3 last, palk 900 / 1800 / 3500): 60 juhtu, suurim vahe 0,000 €.
- Tulba lõigud kõigi tüüpide, 1/2/4 lapse ja palga 0–5000 € juures:
  - kättesaadav pikkus = A;
  - viirutatud osa = min(A, bruto) − tööandja neto;
  - punane / roheline = vahe;
  - katmata maksud;
  - viirutus ainult brutopalga sees;
  - lõigud on järjest.
- Kasutajaliides:
  - legend, valikud, ühiku väljalülitus, kaks tulpa rea kohta, mustrid, SVG-s pole teksti;
  - keskmine palk, oma summa;
  - piir ± 0 → kõik vahed 0, +100 € → kõik kaotavad, −100 € → võidavad;
  - väljalülitamine.

Kõik läbivad. Visuaalselt kontrollitud laiustel 820 ja 390 px.

Võimalikud edasiarendused: slaider noolte kõrvale, vahe protsendina, võrdlusrežiimis ka võrdlusjooned (alampalk jm leibkonna bruto teljel).

---

# Tekstiparandused (haru `piir-tekstid`, alates Jaanuse commitist "Tekstiparandusi")

Jaanuse enda parandused (`639dd81`) on aluseks. Lisatud:

**1. "Riigilt" üldnimetusena.** Kehtiva korra toetuste ja kodanikupalga ühine nimetus on "riigilt saadav raha" ("toetused" jääb ainult konkreetsete toetuste nimedes: lapsetoetus, lasterikka pere toetus, üksikvanema lapse toetus). Jaanus oli sõnastanud tabeli, legendi ja hõljuksildi; täiendatud on lahtikirjutuse laused ("Riigilt ei lisandu raha…", "Riigilt lisanduv raha ületab maksude vahe…", "See on sama suur kui riigilt lisanduv raha"), laste perehüvitiste laused ("laste perehüvitised jäävad mõlemas süsteemis samaks") ja koodikommentaarid.

**2. "Rohkem / vähem" on alati "võrreldes kehtiva korraga" ja "kätte".**
- Kokkuvõttelause: "… saab kodanikupalgaga kehtiva korraga võrreldes rohkem kätte, kui töötaja brutopalk on alla X €. Valitud palk … jääb sellest allapoole: leibkonnale jääb kodanikupalgaga rohkem kätte kui kehtiva korra järgi."
- Legend: "kodanikupalgaga rohkem / vähem kätte kui kehtiva korra järgi".
- Võrdlusjoonisel on parempoolse veeru kohal päis "kodanikupalgaga võrreldes kehtivaga" (kitsas vaates "vahe kehtivaga"), tabeli veerg on "Vahe kehtivaga", tulba aria-silt ja hõljuksilt ütlevad "võrreldes kehtiva korraga" / "vahe kehtivaga".
- Võrdluse tabeli kohal on lause: "Selle palga juures jääb leibkonnale kodanikupalgaga kätte X € kuus rohkem / vähem kui kehtiva korra järgi."

**3. Ülempiirist kõrgema sissetulekuga leibkondi ei nimetata kaotajateks.**
- "kaotab igal palgal" → "alati vähem kätte" (kitsas "vähem kätte"); lai paigutus sai paremale veerule 16 ühikut juurde.
- Lause "leibkond on võitja / kaotaja" → "jääb rohkem / vähem kätte kui kehtiva korra järgi"; hõljuksilt "võidab kuni" → "saab kehtiva korraga võrreldes rohkem kätte kuni"; joonise aria-silt.
- Kalkulaatori leibkonna tüüp lauses: "lapsi üksinda kasvatav vanem" (varem "üksikvanem").
- **JS-i leibkonnatüüpide sildid (`TYPES`) on nüüd samad mis mooduli HTML-is** ("Üksikvanem, ametliku staatusega", "Kasvatab lapsi üksinda, ilma üksikvanema staatuseta", "Üksik eestkostja, kes saab kehtivas süsteemis maksimaalset elatisabi (mõlema vanema eest)"). Varem kirjutas JS esimese joonistuse ajal HTML-i sildid vanade tekstidega üle, nii et HTML-is tehtud parandused ei jõudnud lehele. Kitsa paigutuse lühisildid: "Üksinda, ilma staatuseta" ja "Üksinda, ilma staatuseta + elatisabi".
- Alles on jäänud mooduli pealkiri ja vahekaardi nimi "Võitjate ja kaotajate piir" (Jaanus otsustab, kas nimetada ümber, nt "Netotulu võidu piir").

**4. `#tc-desc` võrdlusrežiimis.** Selgitus sõltub nüüd režiimist (`describe()` jagati: `describeThreshold`, `describeCompare`, `describeCommon`):
- Piiri režiim: nagu enne (tulp näitab piiri, variandi 1/2 selgitus).
- Võrdlusrežiim: mida tähendavad kaks tulpa (ülemine kehtiv, alumine kodanikupalk) ja valitud palk (`wageDescription`), tume kriips, hall osa (maksud ja maksed: tulumaks ja ühtekuuluvusmaks / ühtlane tulumaks, valitud korral töötuskindlustus ja kogumispension), värviline osa (tööandjalt + riigilt), viirutus (riigilt saadav raha, mis katab makse), roheline ja punane vahe kehtiva korraga võrreldes. Valikuga "piir ± summa" lisandub märkus, et nulliga on tulemus sama.
- Mõlemas režiimis: kehtiv kord, lapsed ja sihtrühmad, arvutuse eeldused.

JS-i viide `?v=20261208`.

Test (`kalkulaator/test/piir.js`): võrdlusrežiimi selgitus erineb piiri selgitusest ja sisaldab viirutuse, rohelise ja "piir ± summa" lõike; ühised osad on alles; piiri ja võrdluse tekstides pole "kaotaja", "võitja" ega "kaotab"; üldnimetust "toetused" pole; HTML-i ja JS-i leibkonnatüüpide sildid on samad; eelmised kontrollid (144 leibkonda, 60 võrdlust) läbivad. Visuaalselt kontrollitud laiustel 820 ja 390 px.

---

# Maksimaalne elatisabi algses kalkulaatoris (haru `elatisabi-kalkulaatoris`, Jaanuse commiti "Arvutustes kasutatakse maksimaalset elatisabi" järel)

**Põhjus.** Piiri mooduli märkeruut "Staatuseta üksikvanem saab kehtivas süsteemis maksimaalset elatisabi" mõjutas ainult piiri ja võrdlusjoonist, kalkulaatori tabel ja diagramm elatisabi ei arvestanud. Seetõttu võisid ühe ja sama leibkonna kohta kalkulaatori ja piiri/võrdlusjoonise sõnumid minna vastuollu. Nüüd on elatisabi üks ühine valik.

**1. Uus märkeruut `#alimony_x` diagrammi juures** (`03-diagramm.phtml`): maksumudeli nuppude all, diagrammist vasakul (kitsal ekraanil nuppude all, diagrammi kohal). Silt on sama mis piiri mooduli märkeruudul. Märkeruut on peidus (`hidden`), kui leibkonnas pole täpselt ühte täiskasvanut ja vähemalt ühte last (muul juhul valik tulemust ei muuda). Valik jääb peidetuna kehtima ja kehtib piiri joonisel edasi.

**2. Üks ühine valik, kaks märkeruutu** (JS 7b. osa: `isAlimonyMax`, `syncAlimonyBoxes`, `setAlimonyMax`). `#alimony_x` ja piiri mooduli `#tc-alimony` peegeldavad üksteist: kumbki muutus kutsub `setAlimonyMax()`, mis kirjutab valiku mõlemasse ja käivitab `wageCalc()` (see joonistab ka piiri). `readSettings().alimony` loeb sama valikut. Algseisu loetakse märkeruutudelt (brauseri taastatud olek).

**3. Elatisabi on kalkulaatori laste raha osa** (`readHousehold`): `hh.alimony = lapsi × MAINTENANCE_SUPPORT_MAX[aasta]` (1 täiskasvanu, valik märgitud), `hh.childStd` sisaldab seda.
- Kodanikupalga korral elatisabi kaob, kui lapsed on sihtrühmas (lapse kodanikupalk asendab selle). Kui lapsed pole sihtrühmas, jääb see mõlemasse süsteemi (`hh.alimonyKept`, nagu muud laste perehüvitised), seega vahet ei muuda. Sama reegel on piiri joonise `childMoney()`-s.
- Tabel: "Netotulu kokku" ja "Riigilt tagasi" senise korra read, maksukoormus ja protsendid arvutuvad juba `childStd`-ist. Rea silt saab juurde "ja elatisabi" (`#ubi_label_alimony`, näidatakse/peidetakse klassiga `d-none`).
- Märkus tabeli kohal (`describeHousehold`): "…maksimaalne elatisabi X €… elatisabi selles mudelis ei lisandu" / "senised perehüvitised ja elatisabi säilivad".
- Diagramm: uus lõik `ali` ("Elatisabi (max.)", legendis) senise korra tulbas (ja kodanikupalga tulbas, kui lapsed pole sihtrühmas); diagrammi all märkus "Senise korra tulbas on lastele arvestatud ka maksimaalne elatisabi (2 × 200 €)".

**4. Selgitus võrdlus-/piirijoonise kohal** (`describeCommon`, mõlemas režiimis): "Staatuseta üksikvanema kehtivas korras on arvestatud maksimaalne elatisabi X € lapse kohta (sama valik, mis kalkulaatori diagrammi ja tabeli juures)." või "… elatisabi ei arvestata (märkeruut …)". See on Jaanuse pakutud alternatiivne lahendus lisaks märkeruudule.

JS-i viide `?v=20261212`.

**Test** (`kalkulaator/test/piir.js`, jsdom): märkeruudu nähtavus (0 last / 2 täiskasvanut / 1 + lapsed); tabeli senise korra neto kasvab `lapsi × max`; kodanikupalga neto ei muutu; märkuse ja diagrammi tekstid; mõlemasuunaline sünkroon; **piir (`thresholdFor`) ilma valiku ülekirjutuseta kattub kalkulaatori tabeli netovõrdsusega** (2026, 2024, 2023; 1–3 last; suurim vahe 0,000 €); lapsed sihtrühmast väljas: elatisabi ei muuda vahet; võrdlusrežiimi selgituses on märge. Uuendatud ka vana sildiregex pärast Jaanuse sõnastusmuudatust ("saab kehtivas süsteemis maksimaalset elatisabi").

**Küsimus Jaanusele:** mooduli pealkiri ja vahekaardi nimi on endiselt "Võitjate ja kaotajate piir". Kas nimetada ümber, nt "Netotulu võidu piir"?

---

# Mooduli pealkiri ja vahekaardi nimi (haru `piir-pealkiri`)

Vana pealkiri "Võitjate ja kaotajate piir" asendati Jaanuse valitud pealkirjaga **"Brutopalga maksimumid, mis toovad netovõidu"**. Sama tekst on nii mooduli pealkirjas (`05-piir.phtml`, `h2`) kui ka vahekaardi nimes (`06-vahekaardid.phtml`); vahekaart võib kitsal ekraanil murduda kahele reale (nupp on `flex-wrap`-ris). Uuendatud on ka `moodulid/README.md` ja JS-i kommentaarid (14. osa, `wageCalc`). Muud tekstid ei ole muutunud (nähtavates tekstides "võitja/kaotaja" nagu varem puudub).

JS-i viide `?v=20261217`. Test (`kalkulaator/test/piir.js`) läbib. Kontrollitud Chromiumis laiustel 820 ja 390 px: vahekaardi nimi ja pealkiri mahuvad (390 px juures pealkiri kahel real, vahekaart ühel).
