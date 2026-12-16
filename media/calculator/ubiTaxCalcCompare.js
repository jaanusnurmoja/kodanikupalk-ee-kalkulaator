/* ============================================================================
 * ubiTaxCalcCompare.js
 * Kodanikupalga (UBI) kalkulaatori arvutus- ja kasutajaliidese loogika.
 *
 * Sisu:
 *   1. Jagatud olek
 *   2. Üldised abifunktsioonid (round, getFieldFloatValue, writeValues, ...)
 *   3. Aasta ja aastapõhised parameetrid
 *   4. Lehe käitumine (varem HTML-i inline-skriptides)
 *   5. Inimeste ja kulukärbete arvutus (calcPeople, calcReduction, ...) ning
 *      lapse eraldi kodanikupalk (märkeruut "Lastele teises suuruses")
 *   6. revenueCalc  - brutotulu (annual_revenue) ja maksuvaba tulu (taxfree_sum)
 *   7. wageCalc     - palgakalkulatsioon (tavaline ja UBI-variant) ja protsendid;
 *                     leibkonna vaade (2 täiskasvanut, lapsed) tulemustabelis
 *   8. displayAlert, outputCalc
 *   9. Diagrammid ja "sama suured kulud" lause
 *  10. Leibkonna kuise sissetuleku diagramm (moodul "KalkulaatorV3M (4)"; kutsutakse wageCalc()-ist)
 *  11. Tulemuse lause ("see leibkond saab kodanikupalgaga X € võrra rohkem"; element #result-sentence
 *      diagrammimoodulis; kutsutakse wageCalc()-ist)
 *  12. Maksumudeli valik diagrammi juures (variant 1 / 2; nupud name="taxscenario_chart" diagrammimoodulis,
 *      tegelik valik on mooduli (3) nuppudel name="taxscenario"; kutsutakse wageCalc()-ist)
 *  13. Täiendavate kärbete kerimisväli diagrammi all (nooled muudavad Fabriku välja #all_value_eur_custom
 *      100 mln € sammuga; näit loetakse väljalt; kutsutakse wageCalc()-ist)
 *  14. Brutopalga maksimumid, mis toovad netovõidu (piiri diagramm): brutopalk, millest allpool leibkond kodanikupalgaga võidab, leibkonnatüübi
 *      ja laste arvu järgi (moodul "KalkulaatorV3M (piir)"; kutsutakse wageCalc()-ist)
 *  15. Tulemuse vahekaardid: tulemuste tabel ja piiri diagramm ühel alal (moodul "KalkulaatorV3-vahekaardid")
 *
 * HTML-i käsitlejad (onclick="outputCalc();..." jms) kutsuvad neid funktsioone
 * nimepidi, seega kõik avalikud nimed on säilitatud.
 *
 * NB! Kood loeb ja kirjutab arvutuse vahetulemusi DOM-i väljadest (.value /
 * .innerHTML, ehk sõnedena). See on tahtlikult säilitatud: ümberstruktureerimine
 * ei tohi muuta ümardamist ega arvutusjärjekorda.
 * ========================================================================= */


/* ---------------------------------------------------------------------------
 * 1. JAGATUD OLEK
 *    Varem deklareeriti osa neist HTML-i inline-skriptides; väärtused omistavad
 *    init*-funktsioonid (vt 4. osa), mida HTML kutsub samas kohas kui varem.
 * ------------------------------------------------------------------------- */
var i3 = false;        // true = "netotulu" (input_3) režiim; seab netWageFirst(), loeb writeValues()
var year;              // lehe aasta (initUbiModel); loeb ka taxfree_sum käsitleja (minmax(value, year))
var eur;               // brutopalga sisend (setEurGross)
var ubiAmount;         // kodanikupalga summa kuus (setUbiAmount)
var people = [];       // sihtrühmade (täiskasvanu / pensionär / laps) elemendid, vt checkPeople()
var peopleTotal;       // valitud sihtrühmade inimeste arv
var grossNeed;         // aastane brutovajadus
var reductionTotal;    // kärbete summa
var realNeed;          // tegelik rahavajadus = grossNeed - reductionTotal
var incomeTaxTotal;    // tulumaksu kogulaekumine
var declaredIncome;    // deklareeritud tulu (ilma toetusteta)
var newFlatTax;        // uus ühtne tulumaksumäär, %
var addedTax;          // lisanduv maksumäär, %
var reducer = [];      // kärpekohtade nimed ja väärtused (ubiCostReducers)
var ubiChildCustom = false; // true = kasutaja muutis lapse summat ise; siis see ei järgi enam põhisummat
var personValues = null;    // tulemustabeli ühe täiskasvanu väärtused, kui leibkonna vaade on neid üle kirjutanud

// Eesti sotsiaalmaksu määr (33%)
var SOCIALTAX_RATE = 0.33;


/* ---------------------------------------------------------------------------
 * 2. ÜLDISED ABIFUNKTSIOONID
 * ------------------------------------------------------------------------- */
function byId(id) {
  return document.getElementById(id);
}

function round(n, dec) {
  var x = Math.round(n * Math.pow(10, dec));
  return (x / Math.pow(10, dec)).toFixed(dec);
}

function resetValues(form) {
  for (var i = 0; i < form.elements.length; i++) {
    if (form.elements[i].type == "text") {
      form.elements[i].value = "";
    }
  }
}

function netWageFirst(i3checked = false) {
  i3 = i3checked;
}

function getFieldFloatValue(fieldId) {
  var element = document.getElementById(fieldId);
  var valattr = element.value ? element.value : element.innerHTML;
  return parseFloat(valattr.replace(",", ".").replace(/\s/g, ""));
}

function writeValues(fieldId, value) {
  // NB: includes() teine argument on siin negatiivne, mis käitub nagu 0 ehk
  // otsitakse sõne kogu ID-st (mitte lõpust). Säilitatud täpselt sellisena.
  if (!fieldId.includes("_ubi_ubi", -8)) {
    if (i3 === true && (fieldId.includes("_ubi", -4) || fieldId.includes("_std", -4))) {
      document.getElementById(fieldId).innerHTML = value;
    }
    if (document.getElementById(fieldId + "_ubi") && i3 === false) {
      document.getElementById(fieldId + "_ubi").innerHTML = value;
    }
    if (document.getElementById(fieldId + "_std")) {
      document.getElementById(fieldId + "_std").innerHTML = value;
    }
  }
  var i = 2;
  var extraField;
  while ((extraField = document.getElementById(fieldId + "_std_" + i))) {
    extraField.innerHTML = value;
    i++;
  }
}

// Lisab/eemaldab elemendilt "tuhmi" stiili (kasutusel variandi 1/2 tabeliridadel)
function setMuted(el, muted) {
  ["text-muted", "font-weight-light"].forEach(function (cls) {
    if (muted) el.classList.add(cls);
    else el.classList.remove(cls);
  });
}

// Näitab/peidab elemendi Bootstrapi klassiga d-none
function setHidden(el, hidden) {
  if (hidden) el.classList.add("d-none");
  else el.classList.remove("d-none");
}

// Sisse lülitatud sihtrühmade inimeste arv
function calcPeopleFull() {
  var peopleTotal = 0;
  var peopleOpt = document.getElementsByName("peopleOpt");
  for (var opt of peopleOpt) {
    if (opt.checked) {
      peopleTotal += parseInt(opt.value);
    }
  }
  return peopleTotal;
}


/* ---------------------------------------------------------------------------
 * 3. AASTA JA AASTAPÕHISED PARAMEETRID
 *    Varem oli sama if/else-ahel kopeeritud viide funktsiooni.
 *    Uue aasta lisamiseks: SUPPORTED_YEARS + SOCIALTAX_MIN (+ vajadusel
 *    getIncomeTaxRate / getTaxFreeYearDefault).
 * ------------------------------------------------------------------------- */

// Aastad, mille raadionupud (year2027 jne) lehel on; kontrollitakse selles järjekorras
var SUPPORTED_YEARS = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020];

// Sotsiaalmaksu kuumäär (riigieelarve seadus, sotsiaalmaksuseaduse § 2.1 alusel)
var SOCIALTAX_MIN = {
  2020: 178.2,
  2021: 192.72,
  2022: 192.72,
  2023: 215.82,
  2024: 239.25,
  2025: 270.6,
  2026: 292.38,
  // 2027: kuumäär 946 € x 33% = 312,18 €. Kuumäär on eelmise aasta alampalk (2023-2026 klapib):
  // 946 € on 2026. aasta alampalk (alates 1. aprillist). 2027. aasta alampalk 997 € läheb
  // 2028. aasta kuumääraks (997 x 33% = 329,01 €). Kinnitub riigieelarve seadusega (eelnõu 1037 SE).
  2027: 312.18,
};

// Lehelt valitud aasta (raadionupp) või undefined, kui ükski pole valitud.
// Aasta nuppu, mida lehel (veel) pole, jäetakse vahele: nii ei lähe uus JS katki
// ka siis, kui HTML-moodul on uuendamata (nt 2027 nupp puudub).
function getCheckedYear() {
  for (var k = 0; k < SUPPORTED_YEARS.length; k++) {
    var radio = document.getElementById("year" + SUPPORTED_YEARS[k]);
    if (radio && radio.checked === true) {
      return SUPPORTED_YEARS[k];
    }
  }
  return undefined;
}

/*
  Aasta, mille kohta kalkulatsioon käib. Sõltub sellest, millised lähteandmed me avame..
*/
function getYear() {
  if (document.getElementById("ubi_model_base_data___year_ro")) {
    return document.getElementById("ubi_model_base_data___year_ro").innerHTML;
  } else {
    return document.getElementById("ubi_model_calculated___year_ro").innerHTML;
  }
}

// undefined, kui aastat tabelis pole (nagu varem: muutuja jäi määramata)
function getSocialTaxMin(y) {
  return SOCIALTAX_MIN[Number(y)];
}

function getIncomeTaxRate(y) {
  return y >= 2025 ? 0.22 : 0.2;
}

// Maksuvaba tulu aastas
function getTaxFreeYearDefault(y) {
  if (y >= 2026) return 8400;
  if (y >= 2023) return 7848;
  return 6000;
}

// Kogumispensioni II samba kinnipeetav osa sotsiaalmaksust (2021. aastal 0)
function getFundedPensionFromSocialTax(y) {
  return y == 2021 ? 0 : 0.04;
}

/*
  Senise korra järgi lastele makstavad toetused (perehüvitiste seadus), eurot kuus.
    child12    - lapsetoetus 1. ja 2. lapsele (lapse kohta)
    child3plus - lapsetoetus 3. ja iga järgmisele lapsele (lapse kohta)
    large3to6  - suurpere toetus (lasterikka pere toetus), 3-6 lapsega perele (pere kohta)
    large7plus - suurpere toetus, 7 ja enama lapsega perele (pere kohta)
  Allikad: Sotsiaalministeerium (perehüvitiste seaduse muudatused 2023; laste ja perede toetamise KKK;
  perepoliitiliste meetmete ülevaade 2025) ja riigikogu eelnõu seletuskiri. 2023. aastal oli suurpere
  toetus ajutiselt 650/850 (alates 2024 450/650). 2025. ja 2026. aastal muudatusi ei ole,
  summasid ei indekseerita. 2027: muudatusi pole leitud, seega on summad 2026. aasta omad
  (eeldus; mudelis ei ole arvestatud üksikvanema lisatoetust).
  Uue aasta lisamiseks: lisa siia rida (ja SUPPORTED_YEARS + SOCIALTAX_MIN).
*/
var CHILD_BENEFITS = {
  2020: { child12: 60, child3plus: 100, large3to6: 300, large7plus: 400 },
  2021: { child12: 60, child3plus: 100, large3to6: 300, large7plus: 400 },
  2022: { child12: 60, child3plus: 100, large3to6: 300, large7plus: 400 },
  2023: { child12: 80, child3plus: 100, large3to6: 650, large7plus: 850 },
  2024: { child12: 80, child3plus: 100, large3to6: 450, large7plus: 650 },
  2025: { child12: 80, child3plus: 100, large3to6: 450, large7plus: 650 },
  2026: { child12: 80, child3plus: 100, large3to6: 450, large7plus: 650 },
  2027: { child12: 80, child3plus: 100, large3to6: 450, large7plus: 650 },
};

// Laste raha senise korra järgi kuus: lapsetoetus + suurpere toetus (nullid, kui aastat tabelis pole)
function getChildBenefits(y, children) {
  var b = CHILD_BENEFITS[Number(y)];
  if (!b || !(children > 0)) return { allowance: 0, largeFamily: 0, total: 0 };
  var allowance = Math.min(children, 2) * b.child12 + Math.max(children - 2, 0) * b.child3plus;
  var largeFamily = children >= 7 ? b.large7plus : children >= 3 ? b.large3to6 : 0;
  return { allowance: allowance, largeFamily: largeFamily, total: allowance + largeFamily };
}

// Maksuvaba tulu ülempiir kuus sisestusvälja jaoks
function minmax(n, y) {
  var tfp = document.getElementById("taxfree_period");
  var i = tfp.options[tfp.selectedIndex].value;
  var min = 0;
  var max = (getTaxFreeYearDefault(y) / 12) * i;

  if (n < min) n = round(min, 2);
  if (n > max) n = max;
  return n || "";
}

// Tööaeg ja perioodi kordaja: tunnipalga (period == 1) korral korrutatakse tundidega,
// aastapalga (period == 3) korral jagatakse 12 kuuks
function getPeriodInfo() {
  var workhours = getFieldFloatValue("workhours");
  var period = getFieldFloatValue("period");
  return {
    period: period,
    workhours: period == 1 ? workhours : 1,
    nper: period == 3 ? 12 : 1,
  };
}


/* ---------------------------------------------------------------------------
 * 4. LEHE KÄITUMINE (varem HTML-i inline-skriptides)
 * ------------------------------------------------------------------------- */

// Kärbete välja "100M" lülitus topeltklõpsul
function toggleVals() {
  let numField = document.getElementById("all_value_eur_custom");
  numField.classList.toggle("100M");
  numField.value = numField.classList.contains("100M") ? numField.step : numField.min;
}

/* tagamaks seda, et checked kaoks ja ilmuks html'i */
function toggleChecked(element) {
  if (!element.checked) {
    element.removeAttribute("checked");
  } else {
    element.setAttribute("checked", "checked");
  }
}

/*
  Kodanikupalga kalkulaator - moodustame märkeruudud, et valida kodanikupalga sihtrühmad.
  Vaikimisi on märgitud kõik, st eeldatakse, et makstakse kõigile.
*/
function checkPeople() {
  people["adult"] = document.getElementById("ubi_model_base_data___income_tax_payers_ro");
  people["old"] = document.getElementById("ubi_model_base_data___pension_receivers_ro");
  people["child"] = document.getElementById("ubi_model_base_data___others_inc_children_ro");
  for (var category in people) {
    var cb = document.createElement("input");
    cb.type = "checkbox";
    cb.id = category;
    cb.name = "peopleOpt";
    cb.value = parseInt(people[category].innerHTML);
    cb.style = "display:inline;margin-left:5px;";
    cb.setAttribute("checked", "checked");
    cb.setAttribute("onclick", "toggleChecked(this);calcPeople(this);outputCalc();");
    people[category].setAttribute("style", "display:inline-block;margin-right:5px");
    people[category].parentElement.appendChild(cb);
  }
}

function GetSelectValue() {
  var period = document.getElementById("period");
  return period.options[period.selectedIndex].value;
}

function ChangeTFMLabel(period) {
  var unitLabel = Number(period) == 3 ? "aastas" : "kuus";
  document.getElementById("period_unit").innerHTML = unitLabel;
}

function ChangeFundedPensionLabel(year) {
  // (kunagi sõltus tekst aastast; praegu on alati sama)
  document.getElementById("fundedPensionLabel").innerHTML = "Kogumispension (II sammas)";
}

function GetRadiobuttonValue(fieldName) {
  var field = document.forms["wage"].elements[fieldName];
  for (var i = 0; i < field.length; i++) {
    if (field[i].checked) {
      return field[i].value;
    }
  }
}

// NB: parameeter `year` on tahtlikult sama nimega kui globaalne muutuja: siin
// muudetakse ainult kohalikku koopiat (nagu varemgi), globaalset aastat mitte.
function toggleAnnualRevenueVisibility(year, show) {
  var revenue_row = document.getElementById("revenue_row");
  var taxfree_x = document.getElementById("taxfree_x");

  var checkedYear = getCheckedYear();
  if (checkedYear !== undefined) year = checkedYear;

  if (year >= 2018 && taxfree_x.checked) {
    revenue_row.style.display = "table-row";
    taxfree_heading.style.display = "table-row";
    taxfree_row.style.display = "table-row";
    taxfree_period_row.style.display = "table-row";
  } else {
    revenue_row.style.display = "none";
    taxfree_heading.style.display = "none";
    taxfree_row.style.display = "none";
    taxfree_period_row.style.display = "none";
  }
}

function toggleRowVisibility(show) {
  document.getElementById("hours_row").style.display = show ? "table-row" : "none";
}

function toggleRadioVisibility(year, show) {
  var fp2014 = document.getElementById("fp2014");
  var pension_x = document.getElementById("pension_x");

  var checkedYear = getCheckedYear();
  if (checkedYear !== undefined) year = checkedYear;

  if (year == 2017 && pension_x.checked) {
    fp2014.style.display = "table-row";
  } else {
    fp2014.style.display = "none";
  }
}

function setUbiAmount(value) {
  ubiAmount = value;
}

function setEurGross(v) {
  eur = v;
}

function userLanguage(objSelect) {
  var lingua = objSelect.options[objSelect.selectedIndex];
  window.location.href = lingua.value;
}

/* --- Lehe algväärtustamine: HTML kutsub neid samas kohas, kus varem oli vastav inline-kood --- */

// Vaikimisi kodanikupalk = lapse miinimum (algandmed)
function initUbiAmountFromBaseData() {
  ubiAmount = parseFloat(
    document.getElementById("ubi_model_base_data___alt_child_std_ro").innerHTML
  ).toFixed(2);
  setUbiAmount(ubiAmount);
}

// Vaikimisi brutopalk = keskmine brutopalk
function initEurFromBaseData() {
  eur = parseFloat(
    document.getElementById("ubi_model_base_data___avg_gross_wage_ro").innerHTML
  ).toFixed(2);
  setEurGross(eur);
}

function initMedianAndMinWageHint() {
  var median = document.getElementById("ubi_model_base_data___median_gross_wage_ro").innerHTML;
  document.getElementById("medianhint").innerHTML = median;
  var minWage = document.getElementById("ubi_model_base_data___min_wage_ro").innerHTML;
  document.getElementById("minwagehint").innerHTML = minWage;
}

// Brutopalga väljade algseis (varem <script onpageshow=...> lehe lõpus)
function initGrossWageFields() {
  document.getElementById("eur").value = eur;
  document.getElementById("grosswage").value = eur;
  document.getElementById("grosswage_std").value = eur;
  document.getElementById("grosswage_ubi").value = eur;
  eur = document.getElementById("eur").value;
}

// Kodanikupalga mudeli algseis: summa, inimeste arv, kärped, maksumäärad, aasta
function initUbiModel() {
  document.getElementById("ubi-amount").value = ubiAmount;
  document.getElementById("ubiPerYear").value = 12 * ubiAmount;
  ubiAmount = document.getElementById("ubi-amount").value;
  initUbiChildFields();

  peopleTotal = calcPeopleFull();
  grossNeed = calcGrossNeed();
  document.getElementById("targetPpl").innerHTML = peopleTotal;
  document.getElementById("grossNeed").innerHTML = round(grossNeed, 2);

  ubiCostReducers();

  reductionTotal = calcReductionFull();
  document.getElementById("reduceBy").innerHTML = reductionTotal.toFixed(2);

  incomeTaxTotal = parseFloat(document.getElementById("ubi_model_base_data___income_tax_total_ro").innerHTML);
  // enne oli ubi_model_base_data___decl_income_total_ro
  declaredIncome = parseFloat(document.getElementById("ubi_model_base_data___decl_income_no_benefits_ro").innerHTML);

  realNeed = grossNeed - reductionTotal;
  document.getElementById("realNeed").innerHTML = round(realNeed, 2);

  newFlatTax = (100 * (incomeTaxTotal + realNeed)) / declaredIncome;
  addedTax = (100 * realNeed) / declaredIncome;
  console.log(
    "newFlatTax (" + newFlatTax + ")= (100 * (" + incomeTaxTotal + "+" + realNeed + ")) / " + declaredIncome +
      " ehk " + (100 * (incomeTaxTotal + realNeed)) / declaredIncome
  );

  document.getElementById("newFlatTax").innerHTML = newFlatTax.toFixed(2);
  document.getElementById("addedTax").innerHTML = addedTax.toFixed(2);

  year = getYear();
  document.getElementById("year" + year).setAttribute("checked", "checked");
  document.getElementById("yearToObserve").innerHTML = year;
}

// Lehe laadimisel: lükka vaikimisi valitud sisendirežiimi raadionuppu, et käivituksid olemasolevad kuulajad
function clickDefaultInputMode() {
  const defaultRadio = document.querySelector('input[name="input"]:checked');
  if (defaultRadio) {
    defaultRadio.dispatchEvent(new Event("click"));
  }
}

/* ---------------------------------------------------------------------------
 * 5. INIMESED JA KULUKÄRPED
 * ------------------------------------------------------------------------- */

// Sihtrühma märkeruut muutus: uuenda inimeste arvu ja sellest sõltuvaid kärbeid
function calcPeople(ch) {
  syncChildUbiAvailability();
  if (ch.type == "checkbox") {
    if (ch.checked === true) {
      peopleTotal += parseInt(ch.value);
    } else {
      peopleTotal -= parseInt(ch.value);
    }
  }
  toggleCostReducers(ch, peopleTotal);
}

// Loob iga kärpekoha juurde märkeruudu (id = sihtrühm + "_value_eur_" + järjekorranumber)
function ubiCostReducers(element = null, ind = null) {
  var i = ind === null ? 0 : ind;
  var nameField;
  var valueField;
  var optional;
  var r;
  while (document.getElementById("ubi_cost_cut_opt_values___ubi_cost_cutting_opts_id_ro_" + i)) {
    nameField = document.getElementById("ubi_cost_cut_opt_values___ubi_cost_cutting_opts_id_ro_" + i);
    valueField = document.getElementById("ubi_cost_cut_opt_values___value_eur_ro_" + i);
    optional = document
      .getElementById("ubi_cost_cut_opt_values___optional_ro_" + i)
      .children[0].classList.contains("icon-checkmark");
    console.log("Check optional: " + optional);
    r = {
      name: nameField.innerHTML.replace(/\n/g, "").replace("<br>", ""),
      value: Number(valueField.innerHTML),
    };
    reducer[i] = r;
    var target = r.name.includes("Pere")
      ? "child"
      : r.name.includes("Pension")
      ? "old"
      : r.name.includes("määramata")
      ? "all"
      : "adult";
    if (element !== null) {
      target = element.id;
    }

    var cb = document.createElement("input");
    cb.type = "checkbox";
    cb.id = target + "_value_eur_" + i;
    cb.name = "reductionValue";
    cb.value = r.value;
    cb.style = "display:inline;float:right";
    cb.setAttribute("onclick", "toggleChecked(this);calcReduction(this,true);outputCalc();");
    if (optional === false) cb.setAttribute("checked", "checked");
    valueField.setAttribute("style", "display:inline;margin-right:5px;");
    valueField.parentElement.appendChild(cb);
    i++;
  }
}

// Kärbete lisaväli (Fabrik, id="all_value_eur_custom", name="reductionValueCustom"): kasutaja oma summa või
// kerimisvälja (13. osa) 100 mln € sammud. Tühi, vigane või puuduv väli = 0.
function customReductionValue() {
  var field = document.getElementById("all_value_eur_custom");
  return field === null ? 0 : parseFloat(field.value) || 0;
}

function calcReductionFull() {
  var total = 0;
  var reductionValue = document.getElementsByName("reductionValue");
  for (var row of reductionValue) {
    if ((row.checked === true || (row.type == "text" && row.value > 0)) && row.disabled === false) {
      total += parseFloat(row.value);
    }
  }
  // Lisaväli on name="reductionValueCustom", seega ülaltoodud tsükkel seda ei näe. Ilma siinse liitmiseta
  // kustutas näiteks kodanikupalga summa muutus (calcReduction(ubi-amount)) lisakärbe arvutusest, kuigi väli näitas seda edasi.
  return total + customReductionValue();
}

function calcReduction(element = null, click = false, gross = null) {
  console.log("Esialgne kärbe = " + reductionTotal);
  if (element.type == "checkbox") {
    if (element.checked === true && element.disabled === false) {
      console.log(reductionTotal + "+" + element.value);
      reductionTotal += parseFloat(element.value);
      console.log("=" + reductionTotal);
    } else if (
      (element.checked === true && element.disabled === true) ||
      (element.checked === false && click === true)
    ) {
      console.log(reductionTotal + "-" + element.value);
      reductionTotal -= parseFloat(element.value);
      console.log("=" + reductionTotal);
    }
  } else if (element.id === "ubi-amount") {
    // Kodanikupalga summa muutus kärbete summat ei muuda (varem liideti siin kärbetele ka kuusumma)
    reductionTotal = calcReductionFull();
    console.log("=" + reductionTotal);
  } else {
    // Lisaväli (#all_value_eur_custom): calcReductionFull() sisaldab selle väärtust juba
    reductionTotal = calcReductionFull();
    console.log("=" + reductionTotal);
  }
  if (gross === null) gross = grossNeed;
  document.getElementById("grossNeed").innerHTML = gross.toFixed(2);
  document.getElementById("reduceBy").innerHTML = reductionTotal.toFixed(2);
  realNeed = gross - reductionTotal;
  document.getElementById("realNeed").innerHTML =
    realNeed.toFixed(2) + " (" + gross.toFixed(2) + " - " + reductionTotal.toFixed(2) + ")";
  // NB: fpp_1 oli varem implitsiitne globaalne element (window.fpp_1); nüüd selgesõnaline
  var fppValue = document.getElementById("fpp_1").value;
  newFlatTax = (100 * (incomeTaxTotal + realNeed)) / (declaredIncome - fppValue);
  addedTax = (100 * realNeed) / (declaredIncome - fppValue);
  document.getElementById("newFlatTax").innerHTML = newFlatTax.toFixed(2);
  document.getElementById("addedTax").innerHTML = addedTax.toFixed(2);
}

function toggleCostReducers(element, peopleTotal) {
  if (element.id == "ubi-amount") {
    ubiAmount = element.value;
    grossNeed = calcGrossNeed();
    calcReduction(element, false, grossNeed);
  } else {
    var reducerCbList = document.getElementsByName("reductionValue");
    var reducersFound = false;
    for (var i = 0; i < reducerCbList.length; i++) {
      if (document.getElementById(element.id + "_value_eur_" + i)) {
        reducersFound = true;
        if (element.checked === false) {
          reducerCbList[i].setAttribute("disabled", "disabled");
        } else {
          reducerCbList[i].removeAttribute("disabled");
        }
        grossNeed = calcGrossNeed();
        calcReduction(reducerCbList[i], false, grossNeed);
        document.getElementById("targetPpl").innerHTML = peopleTotal;
      }
    }
    // Sihtrühmal, kellel pole oma kärpekohta (nt "Ülejäänud"), ei jõua tsükkel ühegi reani: uuenda vajalik kate,
    // maksumäärad ja sihtrühma inimeste arv ikkagi (varem jäid need eelmise klõpsu väärtustele)
    if (!reducersFound) {
      grossNeed = calcGrossNeed();
      calcReduction(document.getElementById("ubi-amount"), false, grossNeed);
      document.getElementById("targetPpl").innerHTML = peopleTotal;
    }
  }
}

/* --- Lapse eraldi kodanikupalk (märkeruut "Lastele teises suuruses") ---
   Väljad: ubi-amount-child (kuusumma) ja ubiChildPerYear (readonly, aastasumma), peidetud kuni
   märkeruut ubi_child_x on valitud. Väljad on pakis #ubi-child-box.
   Kõik allolevad funktsioonid taluvad, et neid elemente lehel pole (vana HTML + uus JS). */

// Märgitud sihtrühmade inimesed eraldi: täiskasvanud (täiskasvanud + pensionärid) ja lapsed
function countTargetGroups() {
  var counts = { adults: 0, children: 0 };
  var peopleOpt = document.getElementsByName("peopleOpt");
  for (var opt of peopleOpt) {
    if (!opt.checked) continue;
    if (opt.id === "child") counts.children += parseInt(opt.value);
    else counts.adults += parseInt(opt.value);
  }
  return counts;
}

// Kas lastele on määratud eraldi kodanikupalga summa (märkeruut sees ja väli nähtav)
function isChildUbiSeparate() {
  var cb = byId("ubi_child_x");
  return cb !== null && cb.checked === true && isChildGroupTargeted();
}

/*
  Kui lapsed pole kodanikupalga sihtrühmas, jätkub laste osas senine perehüvitiste süsteem ja lapse eraldi summal
  pole mõtet: märkeruut "Lastele teises suuruses" ja lapse summa väli lülitatakse välja. Märkeruudu seis ja
  sisestatud summa jäävad alles ning kehtivad uuesti, kui lapsed on taas sihtrühmas.
*/
function syncChildUbiAvailability() {
  var off = !isChildGroupTargeted();
  var hint = "Lapsed pole kodanikupalga sihtrühmas, neile jätkub senine perehüvitiste süsteem";
  var cb = byId("ubi_child_x");
  var field = byId("ubi-amount-child");
  var label = document.querySelector('label[for="ubi_child_x"]');
  if (cb !== null) {
    cb.disabled = off;
    cb.title = off ? hint : "";
  }
  if (field !== null) field.disabled = off;
  if (label !== null) {
    label.title = off ? hint : "";
    label.style.opacity = off ? "0.5" : "";
  }
  updateAltSentenceVisibility();
}

// Kas lapsed kuuluvad kodanikupalga sihtrühma (sihtrühma märkeruut "child"; ilma märkeruuduta loetakse: jah)
function isChildGroupTargeted() {
  var childGroup = byId("child");
  return childGroup === null || childGroup.checked === true;
}

// Kas mõni täiskasvanute sihtrühm (pensionisaajad, ülejäänud) on märgitud; ilma sihtrühma märkeruutudeta loetakse: jah
function isAdultGroupTargeted() {
  if (document.getElementsByName("peopleOpt").length === 0) return true;
  return countTargetGroups().adults > 0;
}

/*
  Täiskasvanu kodanikupalk kuus: väli "ubi-amount" (nimisumma), kui täiskasvanute sihtrühm on märgitud,
  muidu 0 (nt kui sihtrühmaks on märgitud ainult lapsed). Lapse summat see ei puuduta: see jääb nimisummaks
  või lapse eraldi väljaks (getChildUbiMonthly).
*/
function getAdultUbiMonthly(ubiPerMonth) {
  return isAdultGroupTargeted() ? ubiPerMonth : 0;
}

/*
  Suurperetoetuse säilimine kodanikupalga korra korral.
  Fabriku kärpekohtade loetelus on suurperetoetus kas koos lapsetoetustega ühes reas ("Peretoetused: kõik
  asendatavad, v.a. van. hüv.", opt_name_ro = 1; nii on seni olnud kõik aastad) või eraldi reas (opt_name_ro = 16).
  Lapsetoetuste enda eraldi rea opt_name_ro on 17; see suurperetoetuse säilimist ei mõjuta, küll aga lapsetoetuse
  säilimist (isChildAllowanceKept: read 1 ja 17 - kui need pole kärbitud, jääb lapsetoetus kodanikupalga korral alles).
  ubiCostReducers annab rea märkeruudule id "child_value_eur_<nr>"; sama prefiksi saavad aga ka teised
  "Pere"-nimelised read (nt vanemahüvitis), seega ainult prefiksi järgi ei piisa.
  Õige rea tunneb ära samas tr-is oleva välja ubi_cost_cut_opt_values___opt_name_ro_<nr> järgi: selle
  sisu peab olema üks FAMILY_BENEFIT_CUT_OPT_NAMES väärtustest (1 või 16).
  Kui selline kärbe (kõik sellised read) pole märgitud, siis suurperetoetust ei kärbita ja see säilib: see
  lisatakse kodanikupalga variandi netotulule ja riigilt laekuva raha hulka (readHousehold: hh.largeKept).
  Märkeruudu seis loetakse `checked` järgi. Kui sihtrühm "lapsed" on maha võetud, on kärpekohad välja lülitatud
  ja senised perehüvitised säilivad täies mahus (readHousehold: hh.keepsOldBenefits); seda funktsiooni siis ei vaadata.
  Kui sellist märkeruutu lehel pole (nt aasta lähteandmetes pole kärpekohta), käitutakse nagu varem: ei säili.
*/
var FAMILY_BENEFIT_CUT_OPT_NAMES = [1, 16]; // 1 = lapsetoetused + suurperetoetused koos, 16 = ainult suurperetoetused
var CHILD_ALLOWANCE_CUT_OPT_NAMES = [1, 17]; // 1 = lapsetoetused + suurperetoetused koos, 17 = ainult lapsetoetused

function getFamilyBenefitCutBoxes(optNames) {
  optNames = optNames || FAMILY_BENEFIT_CUT_OPT_NAMES;
  var boxes = [];
  var prefix = "child_value_eur_";
  var all = document.getElementsByName("reductionValue");
  for (var i = 0; i < all.length; i++) {
    var id = all[i].id;
    if (id.indexOf(prefix) !== 0) continue;
    var optName = byId("ubi_cost_cut_opt_values___opt_name_ro_" + id.slice(prefix.length));
    if (optName !== null && optNames.indexOf(Number(optName.innerHTML.replace(/<[^>]*>/g, "").trim())) !== -1) {
      boxes.push(all[i]);
    }
  }
  return boxes;
}

function areCutBoxesUnchecked(boxes) {
  if (boxes.length === 0) return false;
  return boxes.every(function (box) {
    return box.checked !== true;
  });
}

function isLargeFamilyBenefitKept() {
  return areCutBoxesUnchecked(getFamilyBenefitCutBoxes(FAMILY_BENEFIT_CUT_OPT_NAMES));
}

// Lapsetoetus (mitte suurperetoetus) säilib kodanikupalga korral, kui lapsetoetuste kärbe (opt_name_ro 1 või 17) pole märgitud
function isChildAllowanceKept() {
  return areCutBoxesUnchecked(getFamilyBenefitCutBoxes(CHILD_ALLOWANCE_CUT_OPT_NAMES));
}

/*
  Aastane brutovajadus (grossNeed).
  Eraldi lapse summa korral: (täiskasvanud + pensionärid) * põhisumma + lapsed * lapse summa.
  Muidu kõik märgitud sihtrühmad * põhisumma (nagu varem).
*/
function calcGrossNeed() {
  var ppl = countTargetGroups();
  if (isChildUbiSeparate()) {
    return 12 * (ppl.adults * ubiAmount + ppl.children * byId("ubi-amount-child").value);
  }
  return 12 * (ppl.adults + ppl.children) * ubiAmount;
}

// Lapse väli saab algväärtuseks põhisumma (vaikimisi on need samad)
function initUbiChildFields() {
  var childField = byId("ubi-amount-child");
  if (childField === null) return;
  childField.value = ubiAmount;
  updateUbiChildPerYear();
}

// Lapse aastasumma (readonly väli) = 12 * lapse kuusumma
function updateUbiChildPerYear() {
  var yearField = byId("ubiChildPerYear");
  if (yearField !== null) yearField.value = 12 * getFieldFloatValue("ubi-amount-child");
}

// Kuni kasutaja pole lapse summat ise muutnud, järgib see põhisummat
function syncChildUbiWithMain() {
  var childField = byId("ubi-amount-child");
  if (childField !== null && !ubiChildCustom) childField.value = byId("ubi-amount").value;
}

// Lapse kodanikupalk kuus leibkonna arvutuse jaoks: eraldi väli, kui see on sees, muidu põhisumma
function getChildUbiMonthly(ubiPerMonth) {
  return isChildUbiSeparate() ? getFieldFloatValue("ubi-amount-child") : ubiPerMonth;
}

/*
  Põhisumma (ubi-amount) või lapse summa (ubi-amount-child) muutus: uuenda aastasummad, päise arvud
  (vajalik kate, maksumäärad) ja alles seejärel tulemustabel.
  NB: varem kutsus ubi-amount käsitleja outputCalc() enne calcPeople()-t, mistõttu tabel kasutas viimast
  klahvivajutust eelmise maksumääraga; nüüd on järjekord päis -> tabel.
*/
function onUbiAmountChange(el) {
  if (el.id === "ubi-amount-child") ubiChildCustom = true;
  else setUbiAmount(el.value);
  syncChildUbiWithMain();
  calcPeople(byId("ubi-amount"));
  outputCalc(); // uuendab ka aastasummade väljad (ubiPerYear, ubiChildPerYear)
}

// Märkeruut "Lastele teises suuruses": näita/peida lapse väljad ja arvuta uuesti
function toggleChildUbi(cb) {
  setHidden(byId("ubi-child-box"), !cb.checked);
  if (cb.checked) syncChildUbiWithMain();
  updateUbiChildPerYear();
  updateAltSentenceVisibility();
  calcPeople(byId("ubi-amount"));
  outputCalc();
}

// Lause "sama suured kulud nagu kõigile võrdse ... korral" kehtib ainult siis, kui kõik saavad sama summa
function updateAltSentenceVisibility() {
  var box = byId("altSentence");
  if (box !== null) setHidden(box, isChildUbiSeparate());
}


/* ---------------------------------------------------------------------------
 * 6. revenueCalc: brutotulu (annual_revenue) ja maksuvaba tulu summa (taxfree_sum)
 *    Sisendirežiimid: input_1 = tööandja kulu, input_2 = brutopalk, input_3 = netotulu
 * ------------------------------------------------------------------------- */

// Loeb sisendid ja aastapõhised parameetrid ühte objekti
function readRevenueContext() {
  var c = {};
  c.eur = getFieldFloatValue("eur");
  var tfp = document.getElementById("taxfree_period");
  c.i = tfp.options[tfp.selectedIndex].value; // maksuvaba tulu periood: "1" (kuus) või "12" (aastas)

  var p = getPeriodInfo();
  c.workhours = p.workhours;
  c.nper = p.nper;

  c.year = getCheckedYear();
  c.itr = getIncomeTaxRate(c.year);
  c.socialtaxMin = getSocialTaxMin(c.year);
  c.tfYearDefault = getTaxFreeYearDefault(c.year);
  c.str = SOCIALTAX_RATE;

  c.uip1 = document.getElementById("ui1_x").checked ? 0.008 : 0; // tööandja töötuskindlustus
  c.uip2 = document.getElementById("ui2_x").checked ? 0.016 : 0; // töötaja töötuskindlustus
  c.fp1 = document.getElementById("pension_x").checked ? 0.02 : 0; // kogumispension

  c.socialtaxX = document.getElementById("socialtax_x").checked === true;
  c.in1 = document.getElementById("input_1").checked === true;
  c.in2 = document.getElementById("input_2").checked === true;
  c.in3 = document.getElementById("input_3").checked === true;
  return c;
}

// input_1: tööandja kulust brutotulu
function annualRevenueFromEmployerCost(c) {
  if (c.socialtaxX && c.eur * c.workhours < c.socialtaxMin) return 0;
  if (c.socialtaxX && c.eur * c.workhours < (c.socialtaxMin / c.str) * (1 + c.str + 1 * c.uip1)) {
    return round((((c.eur * c.workhours - c.socialtaxMin) / (1 + 1 * c.uip1)) * 12) / c.nper, 2);
  }
  return round((((c.eur * c.workhours) / (1 + c.str + 1 * c.uip1)) * 12) / c.nper, 2);
}

// input_2: brutopalgast brutotulu
function annualRevenueFromGross(c) {
  return round((c.eur * c.workhours * 12) / c.nper, 2);
}

// input_3: netotulust brutotulu (maksuvaba tulu sõltub brutotulust, seega lahendatakse X)
function annualRevenueFromNet(c) {
  var n; // maksuvaba tulu (kohandatud perioodile)
  var X = round(
    ((c.eur * c.workhours * 12) / c.nper / (1 - c.itr) - 25200 * (1 - (c.fp1 + 1 * c.uip2))) /
      (-(9 / 5) * (1 - (c.fp1 + 1 * c.uip2)) - 1 + 1 / (1 - c.itr)),
    2
  );
  if (X < 0) n = 0;
  else if (
    ((c.eur * c.workhours * 12) / c.nper) * (1 - (c.fp1 + 1 * c.uip2)) < c.tfYearDefault &&
    X > c.tfYearDefault
  )
    n = c.eur * c.workhours;
  else if (X > c.tfYearDefault) n = (c.tfYearDefault * c.nper) / 12;
  else n = round((X * c.nper) / 12, 2);
  var incomeTaxRate =
    (c.eur * c.workhours * (1 - (1 * c.fp1 + 1 * c.uip2)) * 12) / c.nper - n <= 0 ? 0 : c.itr;
  return round(
    (round(
      ((c.eur * c.workhours - 1 * n) / (1 - incomeTaxRate) + 1 * n) / (1 - (1 * c.fp1 + 1 * c.uip2)),
      2
    ) *
      12) /
      c.nper,
    2
  );
}

// Arvutab annual_revenue välja väärtuse (null = tühjendada)
function calcAnnualRevenue(c) {
  if (document.getElementById("taxfree_x").checked !== true) return null;
  if (c.in1) return annualRevenueFromEmployerCost(c);
  if (c.in2) return annualRevenueFromGross(c);
  if (c.in3) return annualRevenueFromNet(c);
  return undefined; // ükski režiim pole valitud: välja ei muudeta
}

// Arvutab taxfree_sum välja väärtuse; undefined = välja ei muudeta
function calcTaxFreeSumFromRevenue(c, annualRevenueValue) {
  var insurance = 1 - (1 * c.fp1 + 1 * c.uip2);
  if (annualRevenueValue > 25200 && c.year < 2026) return round(0, 2);
  if (annualRevenueValue * insurance < c.tfYearDefault) {
    if (c.in3) return round((((c.eur * c.workhours * 12) / c.nper) * c.i) / 12, 2);
    if (c.in2) return round((((c.eur * c.workhours * insurance * 12) / c.nper) * c.i) / 12, 2);
    if (c.in1) {
      if (c.socialtaxX && c.eur * c.workhours < (c.socialtaxMin / c.str) * (1 + c.str + 1 * c.uip1)) {
        return round(
          (((((c.eur * c.workhours - c.socialtaxMin) / (1 + 1 * c.uip1)) * insurance * 12) / c.nper) * c.i) / 12,
          2
        );
      }
      return round(
        (((((c.eur * c.workhours) / (1 + c.str + 1 * c.uip1)) * insurance * 12) / c.nper) * c.i) / 12,
        2
      );
    }
    return undefined;
  }
  if (annualRevenueValue < 14400 || c.year >= 2026) return round((c.tfYearDefault * c.i) / 12, 2);
  return round(
    (round(c.tfYearDefault - (c.tfYearDefault * (annualRevenueValue - 14400)) / 10800, 2) * c.i) / 12,
    2
  );
}

function revenueCalc() {
  var ubiPerMonth = getFieldFloatValue("ubi-amount");
  document.getElementById("ubiPerYear").value = 12 * ubiPerMonth;
  updateUbiChildPerYear();

  var c = readRevenueContext();
  var annual_revenue = document.getElementById("annual_revenue");
  var tfs = document.getElementById("taxfree_sum");

  var revenue = calcAnnualRevenue(c);
  if (revenue !== undefined) annual_revenue.value = revenue;

  // NB: loetakse välja väärtus tagasi (sõnena), nagu varem
  var tfsValue = calcTaxFreeSumFromRevenue(c, annual_revenue.value);
  if (tfsValue !== undefined) tfs.value = tfsValue;
}


/* ---------------------------------------------------------------------------
 * 7. wageCalc: palgakalkulatsioon (tavaline ja UBI-variant) ja protsendid
 *
 *    Samm-sammuline arvutus; vahetulemused jäävad DOM-i väljadesse:
 *      readWageContext -> calcTaxFreeMinimum -> calcGrossWage -> calcSocialTax
 *      -> calcInsuranceAndPension -> calcIncomeTax -> calcUbiTaxFields
 *      -> calcNetWage -> applyTaxScenario -> calcWageFund
 *      -> calcGrossTaxAndBurden -> calcChartValues -> calcPercentages
 *    Järjekord on oluline: hilisemad sammud loevad varasemate sammude väljakirjutatud väärtusi.
 * ------------------------------------------------------------------------- */

// Loeb sisendid, aastapõhised parameetrid ja märkeruutude seisu ühte objekti
function readWageContext() {
  var c = {};
  c.eur = getFieldFloatValue("eur");

  // kodanikupalga sisendid
  c.ubiPerMonth = getFieldFloatValue("ubi-amount"); // nimisumma
  c.ubiAdult = getAdultUbiMonthly(c.ubiPerMonth); // täiskasvanu tegelik kodanikupalk (0, kui täiskasvanud pole sihtrühmas)
  byId("ubi").innerHTML = c.ubiAdult;
  byId("ubiPerYear").value = 12 * c.ubiPerMonth;
  updateUbiChildPerYear();
  c.newFlatTax = byId("newFlatTax").innerHTML; // sõne, % (uus ühtne tulumaks)
  c.addedTax = byId("addedTax").innerHTML; // sõne, % (lisanduv ühtekuuluvusmaks)

  var p = getPeriodInfo();
  c.workhours = p.workhours;
  c.period = p.period;
  c.nper = p.nper;
  c.annualRevenue = getFieldFloatValue("annual_revenue");

  c.year = getCheckedYear();
  if (c.year === undefined) c.year = getYear();

  c.tfYearDefault = getTaxFreeYearDefault(c.year);
  c.tfMonthDefault = c.tfYearDefault / 12;
  byId("tfm").innerHTML = c.tfMonthDefault;

  var tfp = byId("taxfree_period");
  c.i = tfp.options[tfp.selectedIndex].value; // maksuvaba tulu periood: "1" või "12"
  c.tfs1 =
    getFieldFloatValue("taxfree_sum") / c.i > c.tfMonthDefault
      ? c.tfMonthDefault * c.i
      : getFieldFloatValue("taxfree_sum") / c.i;

  c.socialtaxMin = getSocialTaxMin(c.year);
  c.itr = getIncomeTaxRate(c.year); // tulumaksumäär
  c.loc = 0.1196; // maksutulu kohalikele omavalitsustele: 1. jaanuarist 2020 11,96% (TuMS §5)
  c.str = SOCIALTAX_RATE;

  // töötuskindlustusmakse määrad (UIP): tööandja 0,8%, töötaja 1,6%
  var uip1 = 0.008;
  byId("ui1").innerHTML = round(uip1 * 100, 1);
  var uip2 = 0.016;
  byId("ui2").innerHTML = round(uip2 * 100, 1);
  c.uip1 = byId("ui1_x").checked ? uip1 : 0;
  c.uip2 = byId("ui2_x").checked ? uip2 : 0;

  // kogumispension: fp1 = 2% palgast, fp2 = 4% sotsiaalmaksust
  var pensionX = byId("pension_x").checked;
  c.fp1 = pensionX ? 0.02 : 0;
  c.fp2 = pensionX ? getFundedPensionFromSocialTax(c.year) : 0;

  c.taxfreeX = byId("taxfree_x").checked;
  c.socialtaxX = byId("socialtax_x").checked === true;
  c.in1 = byId("input_1").checked === true;
  c.in2 = byId("input_2").checked === true;
  c.in3 = byId("input_3").checked === true;
  c.hh = readHousehold(c);
  return c;
}

// Maksuvaba tulu (tfm) ja sellest lähtuv maksuvaba osa (taxfree)
function calcTaxFreeMinimum(c) {
  var tfm2018;
  if (byId("F1").checked) {
    if ((c.tfs1 * c.nper) / c.i > (c.tfMonthDefault * c.nper) / c.i) tfm2018 = c.tfMonthDefault;
    else if (c.tfs1 < 0) tfm2018 = 0;
    else tfm2018 = round(c.tfs1 * c.nper, 2);
  } else if (byId("F2").checked) {
    if (c.annualRevenue > 25200 && c.year < 2026) tfm2018 = 0;
    else if (c.annualRevenue < 14400 || c.year >= 2026) tfm2018 = (c.tfYearDefault * c.nper) / 12;
    else
      tfm2018 = round(
        (round(c.tfYearDefault - (c.tfYearDefault * (c.annualRevenue - 14400)) / 10800, 2) * c.nper) / 12,
        2
      );
  }

  c.tfm = tfm2018 * 1;
  byId("tfm").innerHTML = c.taxfreeX ? c.tfm : 0;
  c.taxfree = c.taxfreeX ? c.tfm : 0;
}

/*
  Variant 1 (ühtekuuluvusmaks + senine tulumaks), "netotulu" režiim: brutopalk G, mille juures tööandjalt
  kättesaadav osa (G miinus töötaja töötuskindlustus ja pension, tulumaks ning ühtekuuluvusmaks) on
  täpselt sisestatud neto miinus kodanikupalk (N). Sama valem, mida kasutab calcIncomeTax / calcUbiTaxFields:
    maksustatav = G * (1 - ins), ins = töötaja töötuskindlustus + pension
    tulumaks    = r * (maksustatav - maksuvaba), kui maksustatav ületab maksuvaba, muidu 0
    ühtekuuluvusmaks = a * G (alus on kogu brutopalk, nagu calcUbiTaxFields)
  Tulumaksu hargnemine sõltub UBI-variandi enda brutopalgast (mitte sisestatud netost ega senise korra brutost),
  seega on kaks lahendit; valitakse see, mille eeldus kehtib:
    A) maksustatav <= maksuvaba (tulumaksu pole):  G = N / (1 - ins - a)
    B) maksustatav > maksuvaba:  G = (N - r * maksuvaba) / ((1 - ins) * (1 - r) - a)
  (Varem kasutati siin senise korra tulumaksu otsust, mis tehti kogu neto põhjal: vt MUUDATUSED-netotulu.md.)
  Kontrollarvutus (vana kommentaar): kui neto on 1000 ja ubi 362, ühtekuuluvusmaks 28.32% ja tulumaks nagu on,
  siis bruto peab olema 1079,897999820151 (parameetrid, mille all see leiti, pole teada).
*/
function grossUbiFromNetVariant1(c) {
  var a = c.addedTax / 100;
  var ins = c.fp1 + c.uip2;
  var netFromEmployer = c.netFromEmployer; // sisestatud neto - kodanikupalk, mitte alla 0 (vt wageCalc)
  var grossWithoutIncomeTax = netFromEmployer / (1 - ins - a);
  if (grossWithoutIncomeTax * (1 - ins) <= c.taxfree) return grossWithoutIncomeTax;
  var denominator = (1 - ins) * (1 - c.itr) - a;
  if (!(denominator > 0)) return grossWithoutIncomeTax;
  return (netFromEmployer - c.itr * c.taxfree) / denominator;
}

// UBI-variandi brutopalk "netotulu" režiimis (input_3); mõlemad maksustsenaariumid
function calcGrossWageUbiFromNet(c) {
  var grosswage_ubi = byId("grosswage_ubi");
  getTaxScenarios().forEach((variant) => {
    if (variant.checked === true && variant.value == 2) {
      // variant 2: üks ja ainus tulumaks
      grosswage_ubi.innerHTML = round(
        c.netFromEmployer / (1 - c.newFlatTax / 100 - (c.fp1 + c.uip2)),
        2
      );
    } else {
      // variant 1: ühtekuuluvusmaks + tulumaks
      grosswage_ubi.innerHTML = round(grossUbiFromNetVariant1(c), 2);
    }
  });
}

// Brutopalk valitud sisendirežiimi järgi; seab ka i3 (netotulu režiim)
function calcGrossWage(c) {
  var grosswage = byId("grosswage");
  var i3checked = false;

  if (c.in1) {
    // tööandja kulust
    if (c.socialtaxX && c.sum < c.socialtaxMin) grosswage.value = "NaN";
    else if (c.socialtaxX && c.sum < (c.socialtaxMin / c.str) * (1 + c.str + 1 * c.uip1))
      grosswage.value = round((c.sum - c.socialtaxMin) / (1 + 1 * c.uip1), 2);
    else grosswage.value = round(c.sum / (1 + c.str + 1 * c.uip1), 2);
  } else if (c.in2) {
    grosswage.value = round(c.sum, 2);
  } else if (c.in3) {
    i3checked = true;
    grosswage.value = round(
      ((c.sum - c.taxfree) / (1 - c.incomeTaxRate) + c.taxfree) / (1 - (c.fp1 + 1 * c.uip2)),
      2
    );
    calcGrossWageUbiFromNet(c);
  }

  netWageFirst(i3checked);

  writeValues(grosswage.id, grosswage.value);
  if (i3 === true) writeValues(byId("grosswage_ubi").id, byId("grosswage_ubi").innerHTML);
}

// Sotsiaalmaks ühelt brutopalgalt: 33%, kuid sotsiaalmaksu kuumäärast mitte vähem (kui märkeruut "socialtax_x" on valitud)
function socialTaxFor(gross, c) {
  return c.socialtaxX && gross * c.str < c.socialtaxMin ? round(c.socialtaxMin, 2) : round(gross * c.str, 2);
}

// Sotsiaalmaks (miinimumkuumääraga)
function calcSocialTax(c) {
  var socialtax = byId("socialtax");
  var socialtax_ubi = byId("socialtax_ubi");
  var grosswage = byId("grosswage");
  var grosswage_ubi = byId("grosswage_ubi");

  if (c.in1 && c.socialtaxX && c.sum < c.socialtaxMin) socialtax.value = "NaN";
  else if (c.in1 && c.socialtaxX && c.sum < (c.socialtaxMin / c.str) * (1 + c.str + 1 * c.uip1))
    socialtax.value = round(c.socialtaxMin, 2);
  else {
    // iga variandi sotsiaalmaks arvutatakse oma brutopalgast eraldi: kui ainult ühe variandi sotsiaalmaks jäi
    // kuumäära alla, jäi teise väli varem uuendamata (nt senise korra 292,38 eelmise arvutuse jäägina)
    socialtax.value = socialTaxFor(grosswage.value, c);
    // kodanikupalk katab neto üksi: palka pole, seega pole ka sotsiaalmaksu (kuumäär ei kehti nullpalgale)
    if (i3 === true)
      socialtax_ubi.innerHTML = c.ubiCoversNet ? round(0, 2) : socialTaxFor(grosswage_ubi.innerHTML, c);
  }
  writeValues(socialtax.id, socialtax.value);
  if (i3 === true) writeValues(socialtax_ubi.id, socialtax_ubi.innerHTML);
}

// Töötuskindlustusmaksed ja kogumispensioni makse
function calcInsuranceAndPension(c) {
  var grosswage = byId("grosswage");
  var grosswage_ubi = byId("grosswage_ubi");
  var ui_employer = byId("ui_employer");
  var ui_employer_ubi = byId("ui_employer_ubi");
  var ui_employee = byId("ui_employee");
  var ui_employee_ubi = byId("ui_employee_ubi");
  var fpp_1 = byId("fpp_1");
  var fpp_1_ubi = byId("fpp_1_ubi");

  ui_employer.value = round(grosswage.value * 1 * c.uip1, 2);
  writeValues(ui_employer.id, ui_employer.value);
  if (i3 === true) {
    ui_employer_ubi.innerHTML = round(grosswage_ubi.innerHTML * 1 * c.uip1, 2);
    writeValues(ui_employer_ubi.id, ui_employer_ubi.innerHTML);
  }
  ui_employee.value = round(grosswage.value * 1 * c.uip2, 2);
  writeValues(ui_employee.id, ui_employee.value);
  if (i3 === true) {
    ui_employee_ubi.innerHTML = round(grosswage_ubi.innerHTML * 1 * c.uip2, 2);
    writeValues(ui_employee_ubi.id, ui_employee_ubi.innerHTML);
  }
  fpp_1.value = round(grosswage.value * c.fp1, 2);
  writeValues(fpp_1.id, fpp_1.value);
  if (i3 === true) {
    fpp_1_ubi.innerHTML = round(grosswage_ubi.innerHTML * c.fp1, 2);
    writeValues(fpp_1_ubi.id, fpp_1_ubi.innerHTML);
  }
}

// Tulumaks ühelt brutopalgalt: 0, kui palk jääb maksuvabast osast (koos töötaja kindlustusmaksetega) alla
function incomeTaxOn(gross, uiEmployee, pension, c) {
  if (gross < c.taxfree + gross * (1 * c.uip2 + c.fp1)) return round(0, 2);
  return round((gross - uiEmployee - pension - c.taxfree) * c.itr, 2);
}

// Tulumaks
function calcIncomeTax(c) {
  var grosswage = byId("grosswage");
  var grosswage_ubi = byId("grosswage_ubi");
  var ui_employee = byId("ui_employee");
  var ui_employee_ubi = byId("ui_employee_ubi");
  var fpp_1 = byId("fpp_1");
  var fpp_1_ubi = byId("fpp_1_ubi");
  var incometax = byId("incometax");
  var incometax_ubi = byId("incometax_ubi");

  // senise korra ja kodanikupalga variandi tulumaks otsustatakse kumbki oma brutopalga järgi
  // (varem nullis üks tingimus mõlemad, kui ainult ühe variandi palk jäi maksuvaba osast alla)
  incometax.value = incomeTaxOn(grosswage.value, ui_employee.value, fpp_1.value, c);
  if (i3 === true)
    incometax_ubi.innerHTML = incomeTaxOn(grosswage_ubi.innerHTML, ui_employee_ubi.innerHTML, fpp_1_ubi.innerHTML, c);
  writeValues(incometax.id, incometax.value);
  if (i3 === true) writeValues(incometax_ubi.id, incometax_ubi.innerHTML);
}

// Kodanikupalga lisamaksu (ubicontrib) ja uue ühtse tulumaksu (flatincometax) summad
function calcUbiTaxFields(c) {
  var grosswage_ubi = byId("grosswage_ubi");
  byId("ubicontrib").innerHTML = round((grosswage_ubi.innerHTML * c.addedTax) / 100, 2);
  byId("flatincometax").innerHTML = round(grosswage_ubi.innerHTML * (c.newFlatTax / 100), 2);
}

// Netopalk
function calcNetWage(c) {
  var netwage = byId("netwage");
  netwage.innerHTML = round(
    byId("grosswage").value - byId("ui_employee").value - byId("fpp_1").value - byId("incometax").value,
    2
  );
  writeValues(netwage.id, netwage.innerHTML);
}

function getTaxScenarios() {
  return document.getElementsByName("taxscenario");
}

// Töötaja neto kodanikupalga variandis ja tabeliridade esiletõstmine valitud maksustsenaariumi järgi
// (variant 1: ühtekuuluvusmaks + tulumaks; variant 2: üks ja ainus tulumaks)
function applyTaxScenario(c) {
  var grosswage = byId("grosswage");
  var grosswage_ubi = byId("grosswage_ubi");
  var ui_employee = byId("ui_employee");
  var fpp_1 = byId("fpp_1");
  var netwage = byId("netwage");
  var workNetWage = byId("worknetwage");
  var newFlatTaxField = byId("flatincometax");
  var addedTaxField = byId("ubicontrib");
  var row_incometax1 = byId("incometax1");
  var row_incometax2 = byId("incometax2");
  var row_cohesiontax = byId("cohesiontax");

  getTaxScenarios().forEach((variant) => {
    if (variant.checked === true && variant.value == 2) {
      if (i3 === true) {
        console.log(c.sum);
        console.log(c.ubiPerMonth);
        console.log(grosswage_ubi.innerHTML);
        console.log(c.newFlatTax);
        console.log(grosswage_ubi.innerHTML);
      } else {
        workNetWage.innerHTML = round(
          grosswage.value - ui_employee.value - fpp_1.value - newFlatTaxField.innerHTML,
          2
        );
      }
      setMuted(row_incometax1, true);
      setMuted(row_cohesiontax, true);
      setMuted(row_incometax2, false);
    } else {
      if (i3 === true) {
        workNetWage.innerHTML = c.netFromEmployer;
      } else {
        workNetWage.innerHTML = round(netwage.innerHTML - addedTaxField.innerHTML, 2);
      }
      setMuted(row_incometax1, false);
      setMuted(row_cohesiontax, false);
      setMuted(row_incometax2, true);
    }
  });
}

// Palgafond (tööandja kulu kokku) ja töötaja kogu neto (palk + kodanikupalk)
function calcWageFund(c) {
  var grosswage = byId("grosswage");
  var ui_employer = byId("ui_employer");
  var socialtax = byId("socialtax");
  var wagefund = byId("wagefund");
  var totalNet = byId("totalnet");

  wagefund.value = round(1 * grosswage.value + 1 * ui_employer.value + 1 * socialtax.value, 2);

  if (i3 === true) {
    var wagefund_ubi = byId("wagefund_ubi");
    var wagefund_std = byId("wagefund_std");
    // kodanikupalk katab neto üksi: töötaja kogu neto on kodanikupalk (mitte sisestatud väiksem summa)
    totalNet.innerHTML = c.ubiCoversNet ? round(c.ubiAdult, 2) : round(parseFloat(c.sum), 2);
    wagefund_ubi.innerHTML = round(
      1 * byId("grosswage_ubi").innerHTML + 1 * byId("ui_employer_ubi").innerHTML + 1 * byId("socialtax_ubi").innerHTML,
      2
    );
    writeValues(wagefund_ubi.id, wagefund_ubi.innerHTML);
    wagefund_std.innerHTML = round(
      1 * byId("grosswage_std").innerHTML + 1 * byId("ui_employer_std").innerHTML + 1 * byId("socialtax_std").innerHTML,
      2
    );
    writeValues(wagefund_std.id, wagefund_std.innerHTML);
  } else {
    totalNet.innerHTML = round(parseFloat(byId("worknetwage").innerHTML) + parseFloat(c.ubiAdult), 2);
    writeValues(wagefund.id, wagefund.value);
  }
}

// Maksukoormus: bruto miinus neto (tavaline ja kodanikupalga variant)
function calcGrossTaxAndBurden(c) {
  var wageBase = byId("pct1").checked === true; // 100% = palgafond, muidu brutopalk
  var usedWage = wageBase ? byId("wagefund").value : byId("grosswage").value;
  var usedWageUbi = wageBase ? byId("wagefund_ubi").innerHTML : byId("grosswage_ubi").innerHTML;

  var grossTax = byId("grosstax");
  var grossTaxStd = byId("grosstax_std");
  var taxBurden = byId("taxburden");
  var taxBurdenStd = byId("taxburden_std");

  grossTax.innerHTML = round(usedWageUbi - byId("worknetwage").innerHTML, 2);
  grossTaxStd.innerHTML = round(usedWage - byId("netwage").innerHTML, 2);
  taxBurdenStd.innerHTML = round(grossTaxStd.innerHTML - byId("ubi_std").innerHTML, 2);
  taxBurden.innerHTML = round(usedWageUbi - byId("totalnet").innerHTML, 2);
}

// Sektordiagrammide väärtused (kohalik omavalitsus, riik, kogumispension, töötaja)
function calcChartValues(c) {
  var grosswage = byId("grosswage");
  var grosswage_ubi = byId("grosswage_ubi");
  var ui_employer = byId("ui_employer");
  var ui_employee = byId("ui_employee");
  var socialtax = byId("socialtax");
  var incometax = byId("incometax");
  var localtaxes = byId("localtaxes");
  var taxes = byId("taxes");
  var pension = byId("pension");
  var ubiPerMonth = c.ubiAdult; // täiskasvanu tegelik kodanikupalk

  localtaxes.value = round(grosswage.value * c.loc, 2); // KOV-i osa
  pension.value = round(grosswage.value * (c.fp1 + c.fp2), 2);
  taxes.value = round(
    1 * ui_employer.value +
      1 * ui_employee.value +
      1 * socialtax.value +
      1 * incometax.value -
      1 * grosswage.value * c.fp2 -
      1 * localtaxes.value,
    2
  );

  var ui_employer_ubi = byId("ui_employer_ubi");
  var ui_employee_ubi = byId("ui_employee_ubi");
  var socialtax_ubi = byId("socialtax_ubi");
  var incometax_ubi = byId("incometax_ubi");
  var addedTaxField = byId("ubicontrib");
  var localtaxes_ubi = byId("localtaxes_ubi");
  var taxes_ubi = byId("taxes_ubi");
  var pension_ubi = byId("pension_ubi");
  var ubiamount = byId("ubiamount");
  var workernet = byId("workernet");
  var totalNet = byId("totalnet");

  localtaxes_ubi.value = round(1 * grosswage_ubi.innerHTML * c.loc, 2);
  pension_ubi.value = round(grosswage_ubi.innerHTML * (c.fp1 + c.fp2), 2);
  var tuv = round(
    1 * ui_employer_ubi.innerHTML +
      1 * ui_employee_ubi.innerHTML +
      1 * socialtax_ubi.innerHTML +
      1 * incometax_ubi.innerHTML -
      1 * grosswage_ubi.innerHTML * c.fp2 -
      1 * localtaxes_ubi.value +
      1 * addedTaxField.innerHTML,
    2
  );

  taxes_ubi.value = tuv - ubiPerMonth < 0 ? 0 : tuv - ubiPerMonth;
  ubiamount.value = ubiPerMonth - tuv < 0 ? 0 : ubiPerMonth - tuv;
  workernet.value = totalNet.innerHTML - ubiamount.value;
  byId("ubi-chart").innerHTML = ubiPerMonth;
  byId("grosswage-chart").innerHTML = grosswage_ubi.innerHTML;
  byId("grosswage-chart-std").innerHTML = grosswage.value;
  // diagrammid jäävad ühe täiskasvanu kohta ka siis, kui tulemustabel näitab leibkonda (vt applyHousehold)
  var chartNetWage = byId("netwage_chart");
  if (chartNetWage !== null) chartNetWage.value = byId("netwage").innerHTML;

  console.log("localtaxes " + localtaxes.value);
  console.log("localtaxes ubi " + localtaxes_ubi.value);
  console.log("taxes " + taxes.value);
  console.log("employer " + ui_employer_ubi.innerHTML);
  console.log("employee " + ui_employee_ubi.innerHTML);
  console.log("socialtax ubi " + socialtax_ubi.innerHTML);
  console.log("incometax ubi " + incometax_ubi.innerHTML);
  console.log("grosswage ubi " + grosswage_ubi.innerHTML);
  console.log("addedtaxfield " + addedTaxField.innerHTML);
  console.log("ubipermonth " + ubiPerMonth);
  console.log("taxes ubi " + taxes_ubi.value);
  console.log("pension " + pension.value);
  console.log("pension ubi " + pension_ubi.value);
}

// Protsent: 100 * osa / alus, kahe komakohaga
function pct(part, base) {
  return round((100 * part) / base, 2);
}

/*
  Protsendiveerud. Kolm varianti erinevad ainult selle poolest, mida loetakse 100 protsendiks:
    den.std      - tavavariandi (std) veergude alus
    den.ubi      - kodanikupalga (ubi) veergude alus
    den.mixedUbi - lisamaksu, tulumaksu jm kodanikupalga rea väljade alus
    den.mixedStd - bruto maksukoormuse, UBI ja maksukoormuse std-väljade alus
    den.incomeTaxUbi - kas incometax_pct_ubi arvutatakse (ainult brutopalga baasil)
    den.zeroGuard    - socialtax_pct tühja väärtuse asendus 0-ga (ainult palgafondi baasil)
    den.hh           - leibkond (readHousehold): täiskasvanute arv korrutab kõik ühe täiskasvanu summad,
                       netotulu ridadele lisanduvad laste raha (childStd / childUbi).
                       Ühe täiskasvanu ja ilma lasteta (vaikimisi) on tulemus sama mis varem.
*/
function writePercents(den) {
  var hh = den.hh;
  var K = hh.adults;
  var socialtax_pct = byId("socialtax_pct");
  var grosswage_pct = byId("grosswage_pct");
  var ui_employer_pct = byId("ui_employer_pct");
  var ui_employee_pct = byId("ui_employee_pct");
  var fpp_1_pct = byId("fpp_1_pct");
  var incometax_pct = byId("incometax_pct");
  var netwage_pct = byId("netwage_pct");
  var wagefund_pct = byId("wagefund_pct");

  // tavavariant
  socialtax_pct.value = pct(K * byId("socialtax").value, den.std);
  if (den.zeroGuard) socialtax_pct.value = socialtax_pct.value || 0;
  writeValues(socialtax_pct.id, socialtax_pct.value);
  grosswage_pct.value = pct(K * byId("grosswage").value, den.std);
  writeValues(grosswage_pct.id, grosswage_pct.value);
  ui_employer_pct.value = pct(K * byId("ui_employer").value, den.std);
  writeValues(ui_employer_pct.id, ui_employer_pct.value);
  ui_employee_pct.value = pct(K * byId("ui_employee").value, den.std);
  writeValues(ui_employee_pct.id, ui_employee_pct.value);
  fpp_1_pct.value = pct(K * byId("fpp_1").value, den.std);
  writeValues(fpp_1_pct.id, fpp_1_pct.value);
  incometax_pct.value = pct(K * byId("incometax").value, den.std);
  writeValues(incometax_pct.id, incometax_pct.value);
  netwage_pct.innerHTML = pct(K * byId("netwage").innerHTML, den.std);
  writeValues(netwage_pct.id, netwage_pct.innerHTML);
  // "Netotulu kokku" (std): leibkonnas lisanduvad lastele makstavad toetused (writeValues kopeeris ülemise rea väärtuse)
  if (hh.childStd > 0) byId("netwage_pct_std").innerHTML = pct(K * byId("netwage").innerHTML + hh.childStd, den.std);
  wagefund_pct.value = pct(K * byId("wagefund").value, den.std);
  writeValues(wagefund_pct.id, wagefund_pct.value);

  // kodanikupalga variant
  byId("wagefund_pct_ubi").innerHTML = pct(K * byId("wagefund_ubi").innerHTML, den.ubi);
  byId("socialtax_pct_ubi").innerHTML = pct(K * byId("socialtax_ubi").innerHTML, den.ubi);
  byId("ui_employer_pct_ubi").innerHTML = pct(K * byId("ui_employer_ubi").innerHTML, den.ubi);
  byId("ui_employee_pct_ubi").innerHTML = pct(K * byId("ui_employee_ubi").innerHTML, den.ubi);
  byId("grosswage_pct_ubi").innerHTML = pct(K * byId("grosswage_ubi").innerHTML, den.ubi);
  byId("fpp_1_pct_ubi").innerHTML = pct(K * byId("fpp_1_ubi").innerHTML, den.ubi);
  if (den.incomeTaxUbi) byId("incometax_pct_ubi").innerHTML = pct(K * byId("incometax_ubi").innerHTML, den.ubi);
  byId("ubicontrib_pct").innerHTML = pct(K * byId("ubicontrib").innerHTML, den.mixedUbi);
  byId("flatincometax_pct").innerHTML = pct(K * byId("flatincometax").innerHTML, den.mixedUbi);
  byId("worknetwage_pct").innerHTML = pct(K * byId("worknetwage").innerHTML, den.mixedUbi);
  var totalNet = byId("totalnet");
  var netwage = byId("netwage");
  byId("diff").innerHTML = round((K * totalNet.innerHTML + hh.ubiExtra) / (K * netwage.innerHTML + hh.childStd), 2);
  console.log(totalNet.innerHTML + "/" + netwage.innerHTML);
  byId("totalnet_pct").innerHTML = pct(K * totalNet.innerHTML + hh.ubiExtra, den.mixedUbi);
  byId("grosstax_pct").innerHTML = pct(K * byId("grosstax").innerHTML, den.mixedUbi);
  byId("taxburden_pct").innerHTML = pct(K * byId("taxburden").innerHTML - hh.ubiExtra, den.mixedUbi);
  byId("grosstax_pct_std").innerHTML = pct(K * byId("grosstax_std").innerHTML, den.mixedStd);
  byId("ubi_pct").innerHTML = pct(K * byId("ubi").innerHTML + hh.ubiExtra, den.mixedStd);
  // "Riigilt tagasi" std veerg: protsent ainult siis, kui lastele makstakse senise korra järgi midagi (muidu tühi, nagu varem)
  byId("ubi_pct_std").innerHTML = hh.childStd > 0 ? pct(hh.childStd, den.mixedStd) : "";
  byId("taxburden_pct_std").innerHTML = pct(K * getFieldFloatValue("taxburden_std") - hh.childStd, den.mixedStd);
}

// Valib protsendiveergude aluse (pct1 = palgafond, pct2 = brutopalk, pct3 = netotulu).
// Alused on leibkonna kohta (K * ühe täiskasvanu väärtus; netotulul ka laste raha).
function calcPercentages(c) {
  var hh = c.hh;
  var K = hh.adults;
  if (byId("pct1").checked === true) {
    var wagefundValue = K * byId("wagefund").value;
    writePercents({
      std: wagefundValue,
      // kodanikupalk katab neto üksi: KdP palgafond on 0, protsendid arvutatakse senise korra palgafondi alusel
      ubi: c.ubiCoversNet ? wagefundValue : K * byId("wagefund_ubi").innerHTML,
      mixedUbi: wagefundValue,
      mixedStd: wagefundValue,
      incomeTaxUbi: false,
      zeroGuard: true,
      hh: hh,
    });
  }
  if (byId("pct2").checked === true) {
    // Ajalugu: lisamaksu ja uue ühtse tulumaksu protsendi aluseks võeti grosswage_ubi; see ühtlustas
    // protsendi lehe ülaosas ja tabelis (enne oli tabelis väiksem).
    var grossStd = K * byId("grosswage").value;
    // kodanikupalk katab neto üksi: KdP bruto on 0, protsendid arvutatakse senise korra brutopalga alusel
    // (0-ga jagamine annaks NaN / Infinity)
    var grossUbi = c.ubiCoversNet ? grossStd : K * byId("grosswage_ubi").innerHTML;
    writePercents({
      std: grossStd,
      ubi: grossUbi,
      mixedUbi: grossUbi,
      mixedStd: grossStd,
      incomeTaxUbi: true,
      zeroGuard: false,
      hh: hh,
    });
  }
  if (byId("pct3").checked === true) {
    // Ajalugu: kodanikupalga ja segaväljade alus oli enne netwage, nüüd totalNet (töötaja kogu neto).
    // Leibkonnas on alus kogu leibkonna neto: tööandjalt saadu + laste raha.
    var totalNetValue = K * byId("totalnet").innerHTML + hh.ubiExtra;
    writePercents({
      std: K * byId("netwage").innerHTML + hh.childStd,
      ubi: totalNetValue,
      mixedUbi: totalNetValue,
      mixedStd: totalNetValue,
      incomeTaxUbi: false,
      zeroGuard: false,
      hh: hh,
    });
  }
}

/* ---------------------------------------------------------------------------
 * 7b. LEIBKOND tulemustabelis: märkeruut "2 täiskasvanut" (adults2_x) ja laste arv (children_count)
 *
 *    wageCalc arvutab alati ühe täiskasvanu väärtused (nagu varem). Leibkonna vaade lisandub
 *    selle peale: protsendid arvutatakse leibkonna summadest (writePercents) ja pärast seda
 *    kirjutab applyHousehold tabeli eurod üle:
 *      - eurod * täiskasvanute arv (1 või 2; mõlemal sama tulu)
 *      - Netotulu kokku, senise korra järgi: + lastetoetus ja suurpere toetus (CHILD_BENEFITS)
 *      - Netotulu kokku, kodanikupalgaga: + laste kodanikupalk (laste arv * lapse summa) ja säilinud
 *        suurperetoetus ja lapsetoetus (kui vastav kärbe pole märgitud, vt isLargeFamilyBenefitKept, isChildAllowanceKept)
 *      - "Riigilt tagasi" ja "Tegelik (neto) maksukoormus" ridadel samad lisandused
 *    Üks täiskasvanu ja 0 last (vaikimisi): tabelit ei muudeta.
 *    Diagrammid jäävad ühe täiskasvanu kohta (nende väärtused salvestab calcChartValues).
 *
 *    NB: tulemustabeli spanid on ka arvutuse vahemälu (hilisemad sammud loevad neid), seepärast
 *    salvestatakse ühe täiskasvanu väärtused (personValues) ja taastatakse enne järgmist arvutust.
 * ------------------------------------------------------------------------- */

// Spanid, mille väärtus korrutatakse täiskasvanute arvuga
var HOUSEHOLD_SCALED_FIELDS = [
  "wagefund_std", "wagefund_ubi", "socialtax_std", "socialtax_ubi",
  "ui_employer_std", "ui_employer_ubi", "grosswage_std", "grosswage_ubi",
  "fpp_1_std", "fpp_1_ubi", "ui_employee_std", "ui_employee_ubi",
  "incometax_std", "incometax_std_2", "incometax_ubi", "ubicontrib", "flatincometax",
  "netwage", "worknetwage", "grosstax_std", "grosstax",
];

// Spanid, mille väärtuses on ka laste raha (kirjutatakse eraldi)
var HOUSEHOLD_NET_FIELDS = ["netwage_std", "totalnet", "ubi", "ubi_std", "taxburden_std", "taxburden"];

/*
  Maksimaalne elatisabi kehtivas süsteemis (üksik täiskasvanu, lapsed; staatuseta üksikvanem).
  Üks ühine valik kahe märkeruudu jaoks: #alimony_x (kalkulaatori diagrammi juures, maksumudeli nuppude all) ja
  #tc-alimony (piiri mooduli valikud). Märkeruudud peegeldavad üksteist: kumbki muutus kutsub setAlimonyMax(), mis
  kirjutab valiku mõlemasse ja arvutab uuesti (wageCalc joonistab ka piiri diagrammi). Algseisu loetakse märkeruutudelt
  (brauser võib lehe uuesti laadimisel märkeruudu oleku taastada).
  Mõju: ainult kehtiva korra lastele laekuvale rahale (n * MAINTENANCE_SUPPORT_MAX[aasta]). Kodanikupalga korral kaob
  elatisabi, kui lapsed on sihtrühmas (lapse kodanikupalk asendab selle), muidu säilib mõlemas süsteemis (nagu muud
  laste perehüvitised). Sama reegel on piiri joonise childMoney()-s.
*/
var alimonyMax = null;

function isAlimonyMax() {
  if (alimonyMax === null) {
    alimonyMax = ["alimony_x", "tc-alimony"].some(function (id) {
      var box = byId(id);
      return box !== null && box.checked === true;
    });
  }
  return alimonyMax;
}

function syncAlimonyBoxes() {
  var on = isAlimonyMax();
  ["alimony_x", "tc-alimony"].forEach(function (id) {
    var box = byId(id);
    if (box !== null && box.checked !== on) box.checked = on;
  });
}

function setAlimonyMax(on) {
  alimonyMax = on === true;
  syncAlimonyBoxes();
  wageCalc();
}

// Loeb leibkonna sisendid. Puuduvad väljad (vana HTML) tähendavad: 1 täiskasvanu, 0 last.
function readHousehold(c) {
  var adultsBox = byId("adults2_x");
  var countField = byId("children_count");
  var children = countField !== null ? parseInt(countField.value, 10) : 0;
  if (!(children > 0)) children = 0; // tühi, NaN või negatiivne -> 0
  var hh = {
    adults: adultsBox !== null && adultsBox.checked === true ? 2 : 1,
    children: children,
    allowance: 0, // lapsetoetus kuus (senine kord)
    largeFamily: 0, // suurpere toetus kuus (senine kord)
    childStd: 0, // laste raha kuus senise korra järgi (lapsetoetus + suurperetoetus + valikul maksimaalne elatisabi)
    alimony: 0, // maksimaalne elatisabi kuus senise korra järgi (ainult 1 täiskasvanu + lapsed + märgitud valik)
    alimonyKept: 0, // kodanikupalga korra korral säilinud elatisabi kuus (ainult kui keepsOldBenefits)
    childUbiOn: false, // kas lapsed kuuluvad kodanikupalga sihtrühma (märkeruut "child")
    childUbiEach: 0, // kodanikupalk ühele lapsele kuus
    childUbi: 0, // laste kodanikupalk kuus kokku
    keepsOldBenefits: false, // lapsed pole sihtrühmas: senine perehüvitiste süsteem jätkub (lapsetoetus + suurperetoetus)
    allowanceKept: 0, // kodanikupalga korra korral säilinud lapsetoetus kuus (kui keepsOldBenefits või lapsetoetuste kärbe pole märgitud, vt isChildAllowanceKept)
    largeKept: 0, // kodanikupalga korra korral säilinud suurperetoetus kuus (vt isLargeFamilyBenefitKept)
    ubiExtra: 0, // laste kodanikupalk + säilinud perehüvitised: riigilt laekuv raha lisaks täiskasvanute kodanikupalgale
  };
  if (children > 0) {
    var benefits = getChildBenefits(c.year, children);
    hh.allowance = benefits.allowance;
    hh.largeFamily = benefits.largeFamily;
    hh.alimony = hh.adults === 1 && isAlimonyMax() ? children * (MAINTENANCE_SUPPORT_MAX[Number(c.year)] || 0) : 0;
    hh.childStd = benefits.total + hh.alimony;
    hh.childUbiOn = isChildGroupTargeted();
    hh.childUbiEach = getChildUbiMonthly(c.ubiPerMonth);
    hh.childUbi = hh.childUbiOn ? children * hh.childUbiEach : 0;
    /*
      Lapsed pole sihtrühmas: nende senised perehüvitised on kärpekohtadena välja lülitatud (toggleCostReducers),
      seega neid ei kärbita ja kodanikupalga korral jätkub laste osas senine süsteem: lapsetoetus ja suurperetoetus
      säilivad täies mahus. Muidu säilib suurperetoetus ainult siis, kui suurperetoetuse kärbe (opt_name_ro 1 või 16)
      ja lapsetoetus ainult siis, kui lapsetoetuste kärbe (opt_name_ro 1 või 17) pole märgitud.
    */
    hh.keepsOldBenefits = !hh.childUbiOn;
    hh.allowanceKept = hh.allowance > 0 && (hh.keepsOldBenefits || isChildAllowanceKept()) ? hh.allowance : 0;
    hh.largeKept = hh.largeFamily > 0 && (hh.keepsOldBenefits || isLargeFamilyBenefitKept()) ? hh.largeFamily : 0;
    hh.alimonyKept = hh.keepsOldBenefits ? hh.alimony : 0;
    hh.ubiExtra = hh.childUbi + hh.allowanceKept + hh.largeKept + hh.alimonyKept;
  }
  return hh;
}

function savePersonValues() {
  personValues = {};
  HOUSEHOLD_SCALED_FIELDS.concat(HOUSEHOLD_NET_FIELDS).forEach(function (id) {
    var el = byId(id);
    if (el !== null) personValues[id] = el.innerHTML;
  });
}

// Taastab ühe täiskasvanu väärtused, kui eelmine arvutus kirjutas tabeli leibkonna väärtustega üle
function restorePersonValues() {
  if (personValues === null) return;
  for (var id in personValues) byId(id).innerHTML = personValues[id];
  personValues = null;
}

// Kirjutab summa (2 komakohta); mittearvuline väärtus (tühi, NaN) jäetakse nagu on
function setAmount(id, value) {
  var el = byId(id);
  if (el !== null && isFinite(value)) el.innerHTML = round(value, 2);
}

// Span -> arv (NaN, kui tühi või mittearvuline)
function spanNumber(id) {
  var el = byId(id);
  return el === null ? NaN : parseFloat(el.innerHTML);
}

function formatEur(value) {
  return round(value, 2);
}

// Selgitus tulemustabeli kohal: mis leibkonna kohta numbrid on ja kust laste raha tuleb
function describeHousehold(hh) {
  var parts = [hh.adults === 2 ? "2 täiskasvanut (mõlemal sama tulu)" : "1 täiskasvanu"];
  if (hh.children > 0) parts.push(hh.children === 1 ? "1 laps" : hh.children + " last");
  var text = "Tulemus leibkonnale: " + parts.join(", ") + ". Summad on kogu leibkonna kohta kuus.";
  if (hh.children > 0) {
    text += " Lastele laekub senise korra järgi " + formatEur(hh.childStd) + " € (lapsetoetus " + formatEur(hh.allowance) + " €";
    if (hh.largeFamily > 0) text += ", suurperetoetus " + formatEur(hh.largeFamily) + " €";
    if (hh.alimony > 0) text += ", maksimaalne elatisabi " + formatEur(hh.alimony) + " €";
    text += ")";
    if (hh.childUbiOn) {
      text += "; kodanikupalgaga " + hh.children + " × " + formatEur(hh.childUbiEach) + " = " + formatEur(hh.childUbi) + " €";
      if (hh.allowanceKept > 0) text += ", lisaks säilib lapsetoetus " + formatEur(hh.allowanceKept) + " €";
      if (hh.largeKept > 0) text += ", lisaks säilib suurperetoetus " + formatEur(hh.largeKept) + " €";
      if (hh.alimony > 0) text += ", elatisabi selles mudelis ei lisandu";
    } else {
      text += "; kodanikupalka lastele ei maksta (lapsed pole sihtrühmas), seega senised perehüvitised" + (hh.alimony > 0 ? " ja elatisabi" : "") + " säilivad";
    }
    text += ".";
  }
  return text;
}

function applyHousehold(c) {
  var hh = c.hh;
  var K = hh.adults;
  var note = byId("household-note");
  var isHousehold = K !== 1 || hh.children > 0;
  if (note !== null) {
    setHidden(note, !isHousehold);
    if (isHousehold) note.innerHTML = describeHousehold(hh);
  }
  var extraLabel = byId("ubi_label_extra");
  if (extraLabel !== null) setHidden(extraLabel, !(hh.childStd > 0));
  var alimonyLabel = byId("ubi_label_alimony");
  if (alimonyLabel !== null) setHidden(alimonyLabel, !(hh.alimony > 0));
  syncAlimonyBoxes();
  // Elatisabi märkeruut diagrammi juures on mõttekas vaid ühe täiskasvanu ja laste korral (ülejäänud valikuga ei muutu midagi)
  var alimonyBox = byId("alimony_x");
  var alimonyWrap = byId("fc-alimony");
  if (alimonyBox !== null && alimonyWrap !== null) alimonyWrap.hidden = !(hh.adults === 1 && hh.children > 0);
  if (!isHousehold) return;

  // net- ja maksukoormuse read: arvutatakse ühe täiskasvanu väärtustest, enne kui need üle kirjutatakse
  var net = {
    netStd: K * spanNumber("netwage_std") + hh.childStd,
    totalNet: K * spanNumber("totalnet") + hh.ubiExtra,
    ubi: K * spanNumber("ubi") + hh.ubiExtra,
    burdenStd: K * spanNumber("taxburden_std") - hh.childStd,
    burden: K * spanNumber("taxburden") - hh.ubiExtra,
  };

  savePersonValues();
  HOUSEHOLD_SCALED_FIELDS.forEach(function (id) {
    setAmount(id, K * spanNumber(id));
  });
  setAmount("netwage_std", net.netStd);
  setAmount("totalnet", net.totalNet);
  setAmount("ubi", net.ubi);
  if (hh.childStd > 0) setAmount("ubi_std", hh.childStd);
  setAmount("taxburden_std", net.burdenStd);
  setAmount("taxburden", net.burden);
}

function wageCalc() {
  restorePersonValues();
  var c = readWageContext();
  calcTaxFreeMinimum(c);
  c.sum = c.eur * c.workhours; // arvutuse alus: sisestatud summa
  // Netotulu režiim: tööandjalt vajalik neto = sisestatud neto miinus täiskasvanu kodanikupalk, kuid mitte alla 0
  c.netFromEmployer = Math.max(0, c.sum - c.ubiAdult);
  // Sisestatud neto <= täiskasvanu kodanikupalk: kodanikupalk katab selle üksi, tööandja kulu kodanikupalgaga on 0
  c.ubiCoversNet = c.in3 && c.ubiAdult > 0 && c.sum <= c.ubiAdult;
  c.incomeTaxRate = c.sum - c.taxfree <= 0 ? 0 : c.itr;
  calcGrossWage(c);
  calcSocialTax(c);
  calcInsuranceAndPension(c);
  calcIncomeTax(c);
  calcUbiTaxFields(c);
  calcNetWage(c);
  applyTaxScenario(c);
  calcWageFund(c);
  calcGrossTaxAndBurden(c);
  calcChartValues(c);
  calcPercentages(c);
  // Diagrammi mudel koostatakse enne leibkonna ülekirjutust (tabeli spanid on veel ühe täiskasvanu väärtused),
  // joonistatakse pärast. Ilma moodulita (#family-chart puudub) on mudel null ja midagi ei toimu. Vt 10. osa.
  var chartModel = buildFamilyChartModel(c);
  applyHousehold(c);
  renderFamilyChart(chartModel);
  // Lause tulemuse kohta loeb tabeli spane, kuhu applyHousehold on leibkonna väärtused juba kirjutanud. Vt 11. osa.
  renderResultSentence(c);
  // Märkus sissetulekulahtri juures (netotulu <= kodanikupalk). Vt 11. osa.
  renderNetUbiNote(c);
  // Maksumudeli valik diagrammi juures peegeldab tabeli valikut. Vt 12. osa.
  syncTaxScenarioButtons();
  // Täiendavate kärbete kerimisväli näitab Fabriku välja #all_value_eur_custom praegust väärtust. Vt 13. osa.
  syncCutStepper();
  // Brutopalga maksimumide ("piiri") diagramm (moodul "KalkulaatorV3M (piir)"); ainult loeb c-d. Vt 14. osa.
  renderThresholdChart(c);
}


/* ---------------------------------------------------------------------------
 * 8. HOIATUS JA ÜLDINE ARVUTUS
 * ------------------------------------------------------------------------- */
function resetAlert() {
  var sta = document.getElementById("socialtaxalert");
  sta.style.display = "none";
}

// Hoiatus, kui sisestatud summa on väiksem sotsiaalmaksu kuumäärast (tööandja kulu režiimis)
function displayAlert() {
  var sum = getFieldFloatValue("eur") * getPeriodInfo().workhours;
  var sta = document.getElementById("socialtaxalert");
  var tooSmall =
    sum * 1 < getSocialTaxMin(getCheckedYear()) &&
    byId("input_1").checked === true &&
    byId("socialtax_x").checked === true;
  sta.style.display = tooSmall ? "block" : "none";
}

function outputCalc() {
  revenueCalc();
  wageCalc();
}

// Maksuvaba tulu / aastatulu väljade lukustus vastavalt valitud raadionupule
function disable() {
  var controlPairs = { F1: "taxfree_sum", F2: "annual_revenue" };
  var disabledClass = "disabled_1 vis input-mini R W120";
  var enabledClass = "vis input-mini R W120";

  for (var i in controlPairs) {
    var toggle = document.getElementById(i);
    var field = document.getElementById(controlPairs[i]);
    if (toggle.checked === true) {
      field.removeAttribute("disabled");
      field.className = enabledClass;
    } else {
      field.setAttribute("disabled", "disabled");
      field.className = disabledClass;
    }
  }
}


/* ---------------------------------------------------------------------------
 * 9. DIAGRAMMID JA "SAMA SUURED KULUD" LAUSE
 * ------------------------------------------------------------------------- */

// Google Charts: lae pakett ja joonista uuesti, kui aken muutub. HTML kutsub seda samas kohas kui varem.
function initCharts() {
  google.load("visualization", "1", {
    packages: ["corechart"],
  });

  /* Set a callback to run when the Google Visualization API is loaded.*/
  google.setOnLoadCallback(drawChart);

  $(window).resize(function () {
    drawChart();
  });
}

function drawPieChart(containerId, rows, colors) {
  var data = new google.visualization.DataTable();
  data.addColumn("string", "Topping");
  data.addColumn("number", "Slices");
  data.addRows(rows);

  var chart = new google.visualization.PieChart(document.getElementById(containerId));
  var options = {
    width: 360,
    height: 240,
    colors: colors,
    backgroundColor: "#f5f7fa",
    is3D: true,
    legend: "right",
    legendTextStyle: {
      color: "#555555",
    },
    chartArea: {
      width: "100%",
      height: "100%",
    },
  };
  chart.draw(data, options);
}

function drawChart() {
  // tavaline palk
  var A = getFieldFloatValue("taxes");
  var B = getFieldFloatValue("localtaxes");
  // diagramm näitab ühe täiskasvanu palka (tulemustabeli netwage võib olla leibkonna summa)
  var C = getFieldFloatValue(byId("netwage_chart") !== null ? "netwage_chart" : "netwage");
  var D = getFieldFloatValue("pension");
  drawPieChart(
    "chart_div",
    [
      ["Riigile laekub maksudena " + round(A, 2), A],
      ["KOV-le laekub maksudena " + round(B, 2), B],
      ["Töötaja saab palgana kätte " + round(C, 2), C],
      ["Kogumispensioni fondi laekub " + round(D, 2), D],
    ],
    ["#63d937", "#cd74e2", "#1aaef8", "#fdbe6f"]
  );

  // kodanikupalgaga
  var A = getFieldFloatValue("taxes_ubi");
  var B = getFieldFloatValue("localtaxes_ubi");
  var C = getFieldFloatValue("workernet");
  var D = getFieldFloatValue("ubiamount");
  var E = getFieldFloatValue("pension_ubi");
  drawPieChart(
    "chart_div_ubi",
    [
      ["Riigile laekub maksudena " + round(A, 2), A],
      ["KOV-le laekub maksudena " + round(B, 2), B],
      ["Üksikisikule tööandjalt ja riigilt " + round(C, 2), C],
      ["... js riigilt veel lisaks " + round(D, 2), D],
      ["Kogumispensioni fondi laekub " + round(E, 2), E],
    ],
    ["#63d937", "#cd74e2", "#1aaef8", "#0000f1", "#fdbe6f"]
  );
}

/* --- "Kui kodanikupalk oleks täiskasvanule X ja lapsele Y, siis kulud oleksid sama suured" lause --- */

/**
 * Elementide ID-d ühes objektis.
 * NB: tahtlikult `var` + uus nimi, mitte tippkihi `const UBI_AMOUNT_ID` jms: kui leht laeb vana
 * HTML-i (kus samad `const`-id on veel inline-skriptis) uue JS-iga, annaks topeltdeklaratsioon
 * SyntaxError'i ja kogu inline-plokk jääks tööle panemata.
 */
var ADULT_AMOUNT_IDS = {
  ubi: "ubi-amount",
  childMinimum: "ubi_model_base_data___alt_child_std_ro",
  childOfficial: "ubi_model_base_data___child_per_month_ro",
  childrenCount: "ubi_model_base_data___others_inc_children_ro",
  pensionersCount: "ubi_model_base_data___pension_receivers_ro",
  taxpayersCount: "ubi_model_base_data___income_tax_payers_ro",
};

/**
 * Abifunktsioon HTML-elemendi väärtuse lugemiseks ja numbriks teisendamiseks
 * Väärtus loetakse kas 'value' (input/textarea) või 'textContent' (span/div) atribuudist
 */
function getNumericValue(elementId) {
  const el = document.getElementById(elementId);
  if (!el) {
    console.warn(`Element ID-ga ${elementId} puudub.`);
    return 0;
  }
  // Eeldab, et väärtus on kas inputi sees või tekstisisuna.
  const rawValue = el.value !== undefined ? el.value : el.textContent;
  // Asendab koma punktiga ja parsimine numbriks.
  const num = parseFloat(String(rawValue).replace(",", ".").replace(/[^\d.]/g, "")) || 0;
  return num;
}

/**
 * Arvutab uue täiskasvanu määra ja uuendab teksti lehel.
 *
 * Lause struktuur lehel:
 *   Kui kodanikupalk oleks (olnud) <span id="sametax">täiskasvanule <span id="altAdult"></span> € ja lapsele <span id="altChild"></span> €</span>
 *   <span id="or">või</span> <span id="sametaxB">lapsele <span id="altChildB"></span> € ja täiskasvanule <span id="altAdultB"></span> €,
 *   siis oleksid kulud ja maksuvajadused (olnud) sama suured nagu kõigile võrdse <span id="equalUbi"></span> € korral
 */
function updateAdultAmount() {
  // Eraldi lapse summa korral see lause ei kehti (põhisumma on siis ainult täiskasvanu summa)
  updateAltSentenceVisibility();

  // Iga tsükli alguses loetakse kõik väärtused dünaamiliselt
  const U = getNumericValue(ADULT_AMOUNT_IDS.ubi); // Võrdne UBI
  const C = getNumericValue(ADULT_AMOUNT_IDS.childMinimum); // Lapse miinimum
  const COF = getNumericValue(ADULT_AMOUNT_IDS.childOfficial); // Ametlik lapsestandard
  const NC = getNumericValue(ADULT_AMOUNT_IDS.childrenCount); // Laste arv
  const NA_pensioners = getNumericValue(ADULT_AMOUNT_IDS.pensionersCount); // Pensionäride arv
  const NA_taxpayers = getNumericValue(ADULT_AMOUNT_IDS.taxpayersCount); // Tulumaksumaksjate arv

  // Täiskasvanute koguarv
  const NA = NA_pensioners + NA_taxpayers;

  if (U <= 0 || NA <= 0) {
    // Ei saa arvutada, kui UBI või täiskasvanute arv on 0
    return;
  }

  // 1. Arvuta täiskasvanu määr (A)
  // A = U + (U - C) * (NC / NA)
  const A = U + (U - C) * (NC / NA);
  const B = U + (U - COF) * (NC / NA);

  // 2. Vorminda tulemus
  const adultAmountFormatted = A.toFixed(2).replace(".", ",");
  const adultAmountFormattedB = B.toFixed(2).replace(".", ",");

  // 3. Uuenda lauset
  setHidden(document.getElementById("sametax"), C == U);
  setHidden(document.getElementById("or"), C == U || COF == U);
  setHidden(document.getElementById("sametaxB"), COF == U);

  document.getElementById("altAdult").innerHTML = adultAmountFormatted;
  document.getElementById("altChild").innerHTML = C;
  document.getElementById("altAdultB").innerHTML = adultAmountFormattedB;
  document.getElementById("altChildB").innerHTML = COF;
  document.getElementById("equalUbi").innerHTML = U;
}

/**
 * Käivitab funktsiooni sisendvälja muutmisel ja lehe laadimisel.
 */
function initializeCalculator() {
  const ubiInput = document.getElementById(ADULT_AMOUNT_IDS.ubi);

  if (ubiInput) {
    // Kuula 'input' sündmust ubi-amount väljal
    ubiInput.addEventListener("input", updateAdultAmount);
  }

  // Käivita kord lehe laadimisel (vajalik juhul, kui ubi-amount on juba seadistatud)
  updateAdultAmount();
}


/* ---------------------------------------------------------------------------
 * DIAGRAMMIDE SILDID HTML-IS (kasutavad 10. ja 14. osa)
 *
 *   Google'i lehetõlge (moodul KalkulaatorV3-bottom) ei tõlgi SVG <text> elemente. Seepärast joonistavad
 *   diagrammid SVG-sse ainult tulbad ja jooned; tekstid kogutakse loendisse ({ x, y, s, o }: koordinaadid
 *   viewBox'i ühikutes, y = põhijoon nagu SVG-s) ja chartStageHtml() paneb need SVG kohale HTML-kihti.
 *   Asukoht on protsentides, kirjasuurus viewBox'i ühikutes (--<p>-fs). Mooduli CSS skaleerib selle koos
 *   joonisega (container-type + cqw); ilma selle CSS-ita jääb suurus pikslitesse. Kiht ei püüa klõpse ja on
 *   ekraanilugejale peidetud (SVG-l on oma aria-label).
 *   o: size, anchor ("start" | "middle" | "end"), color, bold, halo (valge serv, katab taha jäävad jooned).
 * ------------------------------------------------------------------------- */
var CHART_LABEL_SHIFT = { start: "0", middle: "-50%", end: "-100%" };
var CHART_LABEL_HALO =
  "-1.5px -1.5px 0 #fff,1.5px -1.5px 0 #fff,-1.5px 1.5px 0 #fff,1.5px 1.5px 0 #fff,0 -1.5px 0 #fff,0 1.5px 0 #fff,-1.5px 0 0 #fff,1.5px 0 0 #fff";

function chartLabelEsc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function chartLabelPct(v) {
  return Math.round(v * 100000) / 1000 + "%";
}

function chartLabelSpan(prefix, t, width, height) {
  var o = t.o || {};
  var size = o.size || 12;
  // −0,8em: span'i ülaserv põhijoonest kõrgemale, et tähtede alus jääks SVG y peale
  return (
    '<span class="' + prefix + '-t" style="position:absolute;left:' + chartLabelPct(t.x / width) + ";top:" + chartLabelPct(t.y / height) +
    ";transform:translate(" + CHART_LABEL_SHIFT[o.anchor || "start"] + ",-0.8em);white-space:nowrap;line-height:1;" +
    "--" + prefix + "-fs:" + size + ";font-size:" + size + "px;color:" + (o.color || "#1f1f1f") +
    (o.bold ? ";font-weight:700" : "") + (o.halo ? ";text-shadow:" + CHART_LABEL_HALO : "") + '">' + chartLabelEsc(t.s) + "</span>"
  );
}

// SVG + sildikiht ühes ümbrises (<prefix>-stage); prefix = mooduli CSS-i eesliide (fc, tc)
function chartStageHtml(prefix, svg, labels, width, height) {
  var spans = labels
    .map(function (t) {
      return chartLabelSpan(prefix, t, width, height);
    })
    .join("");
  return (
    '<div class="' + prefix + '-stage" style="position:relative">' + svg +
    '<div class="' + prefix + '-labels" style="position:absolute;inset:0;pointer-events:none;--' + prefix + "-vw:" + width + '" aria-hidden="true">' +
    spans + "</div></div>"
  );
}


/* ---------------------------------------------------------------------------
 * 10. LEIBKONNA KUISE SISSETULEKU DIAGRAMM
 *     (moodul "KalkulaatorV3M (4)" failis kalkulaator-uus.phtml; eeskujuks horisontaalsed virnatulbad)
 *
 *   Tulbad (kõik summad € kuus kogu leibkonna kohta), järjekorras ülevalt alla:
 *     1. Tööandja kulud  = brutopalk + sotsiaalmaks (+ tööandja töötuskindlustus, kui valitud)
 *     2. Brutopalk       = tööandjalt kättesaadav neto + mahaarvamised
 *                          (variant 1: ühtekuuluvusmaks + tulumaks; variant 2: ühtlane tulumaks)
 *     3. Neto: KdP <summa> €  = tööandjalt kättesaadav neto + vanemate ja laste kodanikupalk
 *                               + suurperetoetus, kui lapsetoetuste / suurperetoetuse kärbe (child_value_eur_<nr>
 *                               real, mille opt_name_ro_<nr> = 1 või 16) pole märgitud.
 *                               Silt: "Neto: KdP 600 €"; kui lapse summa erineb täiskasvanu omast, teisel real
 *                               "(laps 300 €)" (vt netUbiLabel).
 *     4. Neto: <aasta>        = tööandjalt kättesaadav neto + senise korra järgi lastele makstav raha
 *                               (lapsetoetus ja lasterikka pere toetus, vt CHILD_BENEFITS)
 *   "Netotulu" sisendirežiimis (input_3) on brutopalk senise korra ja kodanikupalga korral erinev;
 *   siis on tööandja kulude ja brutopalga tulbad mõlema variandi kohta eraldi (senine / KdP).
 *
 *   Seos arvutusega: wageCalc() kutsub buildFamilyChartModel(c) enne applyHousehold()-i (tulemustabeli
 *   spanid on siis veel ühe täiskasvanu väärtused) ja renderFamilyChart(model) pärast seda.
 *   Diagramm EI kirjuta ühtegi arvutuse välja ega muuda tulemustabelit; ta ainult loeb neid.
 *   Kui lehel pole elementi #family-chart (moodulit pole lisatud), tagastab mudel null ja midagi ei juhtu.
 *
 *   Elemendid moodulis: #family-chart-legend, #family-chart-desc, #family-chart (SVG joonistatakse siia).
 *   Kõik abifunktsioonid on kinnises plokis; globaalseks tehakse ainult kaks nime.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  // Lõigud: võti -> silt ja värv. Värvid emp/coh/tax/par/l36/l7/kid on samad mis eeskujul;
  // dark = number lõigu sees valge (tume taust), muidu tume.
  var SEGMENTS = {
    gross: { label: "Brutopalk", color: "#4F6D88", dark: true },
    social: { label: "Sotsiaalmaks", color: "#A64B4B", dark: true },
    uiEr: { label: "Töötuskindlustus (tööandja)", color: "#9BBB59", dark: false },
    emp: { label: "Tööandjalt kättesaadav", color: "#8CA3B8", dark: false },
    uiEe: { label: "Töötuskindlustus (töötaja)", color: "#C3D69B", dark: false },
    pens: { label: "Kogumispension (II sammas)", color: "#F79646", dark: false },
    coh: { label: "Ühtekuuluvusmaks", color: "url(#fc-hatch)", dark: false },
    tax: { label: "Tulumaks", color: "#FFC000", dark: false },
    flat: { label: "Ühtlane tulumaks", color: "#FFC000", dark: false },
    par: { label: "Täiskasvanute kodanikupalk", color: "#31869B", dark: true },
    l36: { label: "Lasterikka pere toetus (3–6 last)", color: "#8064A2", dark: true },
    l7: { label: "Lasterikka pere toetus (7+ last)", color: "#5B4580", dark: true },
    kid: { label: "Laps", color: "#A9D7E2", dark: false },
    ali: { label: "Elatisabi (max.)", color: "#E3B7A0", dark: false },
    alw: { label: "Lapsetoetus (säilib)", color: "#7FBCCB", dark: false },
  };
  // Legendi ja lõikude järjekord
  var SEGMENT_ORDER = ["gross", "social", "uiEr", "emp", "uiEe", "pens", "coh", "tax", "flat", "par", "l36", "l7", "kid", "alw", "ali"];
  var HATCH_CSS = "repeating-linear-gradient(45deg,#FFC000 0 3px,#8CA3B8 3px 6px)";

  // Joonise mõõdud (viewBox-i ühikutes). Lai paigutus (>= 500 px) ja kitsas paigutus (telefon, külgveerg):
  // kitsas jagab tulba sildi kaheks reaks ja kasutab väiksemat viewBox-i, et kiri jääks loetavaks.
  var LAYOUTS = {
    wide: { name: "wide", labelWidth: 150, barWidth: 290, rightMargin: 60, barHeight: 24, barGap: 5, top: 10, fLabel: 13, fSeg: 12, fTotal: 15, fAxis: 12, wrap: 0, minSeg: 30 },
    compact: { name: "compact", labelWidth: 104, barWidth: 200, rightMargin: 54, barHeight: 32, barGap: 6, top: 10, fLabel: 11, fSeg: 10.5, fTotal: 13, fAxis: 10.5, wrap: 17, minSeg: 26 },
  };
  var WIDE_MIN_PX = 500;

  var lastSignature = "";
  var lastModel = null;
  var watching = false;

  /* ----- väikesed abifunktsioonid ----- */
  function el(id) {
    return document.getElementById(id);
  }

  function toNum(v) {
    v = parseFloat(v);
    return isFinite(v) ? v : 0; // tühi / "NaN" -> 0
  }

  function fieldNum(id) {
    var e = el(id);
    return e === null ? 0 : toNum(e.value);
  }

  function spanNum(id) {
    var e = el(id);
    return e === null ? 0 : toNum(e.innerHTML);
  }

  function cents(v) {
    return Math.round(v * 100) / 100;
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Täisarv tuhandete eraldajaga: 2 092
  function fmt(v) {
    return Math.round(v).toLocaleString("et-EE").replace(/[  ]/g, " ");
  }

  // Summa eesti kirjaviisis, ilma lõpu ,00-ta: 592,71 / 493
  function plainAmount(v) {
    return cents(v).toFixed(2).replace(/\.00$/, "").replace(".", ",");
  }

  // Eraldamatu tühik enne €-märki, et summa ei jääks ridade vahel pooleks
  function eurText(v) {
    return plainAmount(v) + "\u00a0€";
  }

  // Protsent sõnena (päisest): "28,32%"
  function percentText(v) {
    v = parseFloat(v);
    return isFinite(v) ? v.toFixed(2).replace(".", ",") + "%" : "–";
  }

  function taxScenario() {
    var radios = getTaxScenarios();
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked === true) return Number(radios[i].value);
    }
    return 1;
  }

  // Iga lapse lapsetoetus kuus (1. ja 2. laps child12, edasi child3plus); tühi, kui aastat tabelis pole
  function childAllowanceList(y, children) {
    var b = CHILD_BENEFITS[Number(y)];
    var list = [];
    if (!b) return list;
    for (var i = 0; i < children; i++) list.push(i < 2 ? b.child12 : b.child3plus);
    return list;
  }

  /* ----- MUDEL: loeb kalkulaatori vahetulemused ja koostab tulbad ----- */

  // Senise korra väärtused ühe täiskasvanu kohta (peidetud sisendid; leibkond neid üle ei kirjuta)
  function readStdPerAdult() {
    return {
      gross: fieldNum("grosswage"),
      social: fieldNum("socialtax"),
      uiEr: fieldNum("ui_employer"),
      uiEe: fieldNum("ui_employee"),
      pens: fieldNum("fpp_1"),
      tax: fieldNum("incometax"),
    };
  }

  // Kodanikupalga variandi väärtused ühe täiskasvanu kohta (spanid; leibkond pole veel peale kirjutatud)
  function readUbiPerAdult() {
    return {
      gross: spanNum("grosswage_ubi"),
      social: spanNum("socialtax_ubi"),
      uiEr: spanNum("ui_employer_ubi"),
      uiEe: spanNum("ui_employee_ubi"),
      pens: spanNum("fpp_1_ubi"),
      tax: spanNum("incometax_ubi"),
      coh: spanNum("ubicontrib"),
      flat: spanNum("flatincometax"),
    };
  }

  function addSeg(list, key, value) {
    var v = cents(value);
    if (v > 0) list.push({ k: key, v: v });
  }

  function makeBar(label, segs) {
    var total = 0;
    segs.forEach(function (s) {
      total += s.v;
    });
    return { label: label, segs: segs, total: cents(total) };
  }

  // Tööandja kulud: brutopalk + sotsiaalmaks + tööandja töötuskindlustus (viimane ainult kui valitud, muidu 0)
  function costBar(label, p, K) {
    var segs = [];
    addSeg(segs, "gross", K * p.gross);
    addSeg(segs, "social", K * p.social);
    addSeg(segs, "uiEr", K * p.uiEr);
    return makeBar(label, segs);
  }

  // Maksud, mis brutopalgast maha lähevad (ühe täiskasvanu kohta)
  function wageDeductions(p, scenario, withCohesion) {
    var d = p.uiEe + p.pens;
    if (!withCohesion) return d + p.tax;
    return d + (scenario === 2 ? p.flat : p.coh + p.tax);
  }

  // Brutopalga tulp: tööandjalt kättesaadav neto + mahaarvamised.
  // withCohesion = kodanikupalga variandi maksud (variant 2: ühtlane tulumaks; variant 1: ühtekuuluvusmaks + tulumaks)
  function grossBar(label, p, K, scenario, withCohesion) {
    var segs = [];
    addSeg(segs, "emp", Math.max(0, K * (p.gross - wageDeductions(p, scenario, withCohesion))));
    addSeg(segs, "uiEe", K * p.uiEe);
    addSeg(segs, "pens", K * p.pens);
    if (withCohesion && scenario === 2) {
      addSeg(segs, "flat", K * p.flat);
    } else {
      if (withCohesion) addSeg(segs, "coh", K * p.coh);
      addSeg(segs, "tax", K * p.tax);
    }
    return makeBar(label, segs);
  }

  /*
    Kodanikupalga neto tulba silt.
    Kõigile ühesugune summa või ainult täiskasvanud sihtrühmas: "Neto: KdP 600 €".
    Lapse summa erineb täiskasvanu (tegelikust) summast: "Neto: KdP 600 €" ja teisel real "(laps 300 €)".
    Ainult lapsed sihtrühmas: "Neto: KdP 0 €" ja "(laps 300 €)" (sama, mis täiskasvanule 0 ja lapsele 300).
  */
  function netUbiLabel(hh, ubiMonthly) {
    var label = "Neto: KdP " + eurText(ubiMonthly);
    var childDiffers = hh.children > 0 && hh.childUbiOn && cents(hh.childUbiEach) !== cents(ubiMonthly);
    return childDiffers ? label + "\n(laps " + eurText(hh.childUbiEach) + ")" : label;
  }

  // Leibkonna kirjeldus diagrammi vasakul
  function describeHouseholdChart(c, hh, scenario) {
    var K = hh.adults;
    var what = c.in1 ? "tööandja kulu" : c.in3 ? "netotulu" : "brutopalk";
    var amount = toNum(c.sum);
    var parents = K === 2 ? "täiskasvanute " + what + ": 2\u00a0×\u00a0" + eurText(amount) : "täiskasvanu " + what + ": " + eurText(amount);
    var desc = {
      household: "Lapsi: " + hh.children + ", täiskasvanuid: " + K + ", " + parents,
      model: "Mudel: kodanikupalk " + eurText(c.ubiPerMonth),
      tax:
        scenario === 2
          ? "ühtlane tulumaks " + percentText(c.newFlatTax) + " kogu brutotulult"
          : "ühtekuuluvusmaks " + percentText(c.addedTax) + " kogu brutotulult, tulumaks endisel kujul",
      note: "",
    };
    if (!isAdultGroupTargeted()) {
      desc.model = isChildGroupTargeted()
        ? "Mudel: kodanikupalk ainult lastele, " + eurText(getChildUbiMonthly(c.ubiPerMonth))
        : "Mudel: kodanikupalka ei maksta, sihtrühmi pole märgitud";
    } else if (hh.children > 0 && hh.childUbiOn && isChildUbiSeparate()) {
      desc.model += ", lapse kodanikupalk " + eurText(hh.childUbiEach);
    }
    if (hh.keepsOldBenefits) {
      desc.note = "Lapsed ei kuulu selles mudelis kodanikupalga sihtrühma, seega säilib neile senine perehüvitiste süsteem (lapsetoetus ja suurperetoetus" + (hh.alimonyKept > 0 ? ", elatisabi" : "") + ").";
    } else if (hh.allowanceKept > 0 || hh.largeKept > 0) {
      desc.note +=
        (desc.note ? " " : "") +
        (hh.allowanceKept > 0 && hh.largeKept > 0
          ? "Lapsetoetus ja lasterikka pere toetus säilivad kodanikupalgaga (nende kärbe pole märgitud)."
          : hh.allowanceKept > 0
          ? "Lapsetoetus säilib kodanikupalgaga (lapsetoetuste kärbe pole märgitud)."
          : "Lasterikka pere toetus säilib kodanikupalgaga (lasterikka pere toetuse kärbe pole märgitud).");
    }
    if (hh.alimony > 0) {
      desc.note += (desc.note ? " " : "") + "Senise korra tulbas on lastele arvestatud ka maksimaalne elatisabi (" + hh.children + "\u00a0×\u00a0" + eurText(hh.alimony / hh.children) + ").";
    }
    return desc;
  }

  /*
    Koostab diagrammi mudeli. Tagastab null, kui diagrammimoodulit lehel pole.
    c = wageCalc() kontekst (c.sum, c.year, c.hh jm), kutsutakse enne applyHousehold()-i.
  */
  function buildFamilyChartModel(c) {
    if (el("family-chart") === null || !c || !c.hh) return null;
    var hh = c.hh;
    var K = hh.adults;
    var scenario = taxScenario();
    var std = readStdPerAdult();
    var ubi = readUbiPerAdult();
    var ubiMonthly = toNum(c.ubiAdult); // täiskasvanu tegelik kodanikupalk (0, kui täiskasvanud pole sihtrühmas)

    // Tööandjalt kättesaadav neto ühe täiskasvanu kohta: senine kord; kodanikupalgaga.
    // Netotulu režiimis (input_3) on sisestatud summa neto koos kodanikupalgaga (nagu tulemustabelis).
    var empStd = Math.max(0, std.gross - std.uiEe - std.pens - std.tax);
    var empUbi = c.in3
      ? Math.max(0, toNum(c.sum) - ubiMonthly)
      : Math.max(0, ubi.gross - wageDeductions(ubi, scenario, true));

    // Netotulu režiimis on brutopalk kahes süsteemis erinev: siis tööandja kulude ja brutopalga tulbad eraldi
    var differ = Math.abs(std.gross - ubi.gross) > 0.005;

    var bars = [];
    if (differ) {
      bars.push(costBar("Tööandja kulud: senine", std, K));
      bars.push(costBar("Tööandja kulud: KdP", ubi, K));
      bars.push(grossBar("Brutopalk: senine", std, K, scenario, false));
      bars.push(grossBar("Brutopalk: KdP", ubi, K, scenario, true));
    } else {
      bars.push(costBar("Tööandja kulud", ubi, K));
      bars.push(grossBar("Brutopalk", ubi, K, scenario, true));
    }

    // Neto kodanikupalgaga: tööandjalt + vanemate kodanikupalk + (säilinud) lasterikka pere toetus + iga lapse kodanikupalk
    var netUbi = [];
    addSeg(netUbi, "emp", K * empUbi);
    addSeg(netUbi, "par", K * ubiMonthly);
    if (hh.largeKept > 0) addSeg(netUbi, hh.children >= 7 ? "l7" : "l36", hh.largeKept);
    if (hh.childUbiOn) {
      for (var i = 0; i < hh.children; i++) addSeg(netUbi, "kid", hh.childUbiEach);
      addSeg(netUbi, "alw", hh.allowanceKept);
    } else if (hh.keepsOldBenefits) {
      // lapsed pole sihtrühmas: iga lapse senine lapsetoetus säilib (nagu senise korra tulbas)
      childAllowanceList(c.year, hh.children).forEach(function (v) {
        addSeg(netUbi, "kid", v);
      });
      addSeg(netUbi, "ali", hh.alimonyKept);
    }
    bars.push(makeBar(netUbiLabel(hh, ubiMonthly), netUbi));

    // Neto senise korra järgi: tööandjalt + lasterikka pere toetus + iga lapse lapsetoetus
    var netStd = [];
    addSeg(netStd, "emp", K * empStd);
    if (hh.largeFamily > 0) addSeg(netStd, hh.children >= 7 ? "l7" : "l36", hh.largeFamily);
    childAllowanceList(c.year, hh.children).forEach(function (v) {
      addSeg(netStd, "kid", v);
    });
    addSeg(netStd, "ali", hh.alimony);
    bars.push(makeBar("Neto: " + c.year, netStd));

    var has = function (segs) {
      return segs.some(function (s) {
        return s.k === "kid";
      });
    };
    var kidWhat = has(netUbi) && has(netStd) && hh.childUbiOn ? "kodanikupalk / lapsetoetus " + c.year : has(netStd) ? "lapsetoetus " + c.year : "kodanikupalk";
    return {
      bars: bars,
      parentsLabel: K === 1 ? "Täiskasvanu kodanikupalk" : "Täiskasvanute kodanikupalk",
      kidLabel: "Laps (" + kidWhat + ")",
      desc: describeHouseholdChart(c, hh, scenario),
    };
  }

  /* ----- JOONISTAMINE ----- */
  function segmentLabel(model, key) {
    if (key === "par") return model.parentsLabel;
    if (key === "kid") return model.kidLabel;
    return SEGMENTS[key].label;
  }

  // Lõigud, mis diagrammil tegelikult olemas on (legendi jaoks)
  function presentKeys(model) {
    var seen = {};
    model.bars.forEach(function (b) {
      b.segs.forEach(function (s) {
        seen[s.k] = true;
      });
    });
    return SEGMENT_ORDER.filter(function (k) {
      return seen[k] === true;
    });
  }

  // Telje samm: 1, 2, 2,5 või 5 * 10^n, nii et ruudustikus oleks umbes 5-6 joont
  function niceStep(max) {
    if (!(max > 0)) return 200;
    var raw = max / 6;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var options = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < options.length; i++) {
      if (options[i] * mag >= raw) return options[i] * mag;
    }
    return 10 * mag;
  }

  // Tekst kogutakse loendisse ja joonistatakse HTML-ina SVG kohale (vt "DIAGRAMMIDE SILDID HTML-IS")
  function svgText(out, x, y, s, o) {
    o = o || {};
    out.push({ x: Number(x), y: Number(y), s: String(s), o: { size: o.size || 13, anchor: o.anchor, bold: o.bold, color: o.fill || "#262626" } });
  }

  // Tulba silt ridadeks (kuni 2); " €" seotakse eelneva numbriga, et summat ei lõhutaks.
  // Selgesõnaline reavahetus "\n" (nt "Neto: KdP 600 €\n(laps 300 €)") jagab sildi alati kaheks reaks.
  function labelLines(label, maxChars) {
    label = label.replace(/ €/g, "\u00a0€");
    if (label.indexOf("\n") !== -1) return label.split("\n").slice(0, 2);
    if (!maxChars || label.length <= maxChars) return [label];
    var words = label.split(" ");
    var first = words[0];
    var i = 1;
    while (i < words.length && (first + " " + words[i]).length <= maxChars) first += " " + words[i++];
    return i < words.length ? [first, words.slice(i).join(" ")] : [first];
  }

  function svgLabel(out, x, cy, lines, L) {
    var lh = L.fLabel * 1.15;
    var first = cy - ((lines.length - 1) * lh) / 2 + L.fLabel * 0.35;
    lines.forEach(function (line, i) {
      svgText(out, x, (first + i * lh).toFixed(1), line, { anchor: "end", size: L.fLabel });
    });
  }

  function buildSvg(model, L) {
    var x0 = L.labelWidth;
    var labels = []; // tekstid HTML-kihis (svgText)
    var max = 0;
    model.bars.forEach(function (b) {
      if (b.total > max) max = b.total;
    });
    var step = niceStep(max);
    var axisMax = Math.max(step, Math.ceil(max / step - 1e-9) * step);
    var scale = L.barWidth / axisMax;

    var y = L.top;
    var bodies = "";
    model.bars.forEach(function (b) {
      var x = x0;
      var cy = y + L.barHeight / 2;
      var base = (cy + L.fSeg * 0.35).toFixed(1);
      svgLabel(labels, x0 - 8, cy, labelLines(b.label, L.wrap), L);
      b.segs.forEach(function (s) {
        var w = s.v * scale;
        var def = SEGMENTS[s.k];
        bodies +=
          '<rect x="' + x.toFixed(2) + '" y="' + y + '" width="' + w.toFixed(2) + '" height="' + L.barHeight +
          '" fill="' + def.color + '" stroke="#fff" stroke-width="1.5"><title>' +
          esc(segmentLabel(model, s.k) + ": " + fmt(s.v) + " €") + "</title></rect>";
        if (w > L.minSeg) {
          svgText(labels, x + w / 2, base, fmt(s.v), { anchor: "middle", size: L.fSeg, fill: def.dark ? "#fff" : "#1f1f1f" });
        }
        x += w;
      });
      svgText(labels, x + 6, (cy + L.fTotal * 0.35).toFixed(1), fmt(b.total), { size: L.fTotal, bold: true });
      y += L.barHeight + L.barGap;
    });

    var grid = "";
    for (var v = 0; v <= axisMax + 1e-9; v += step) {
      var gx = (x0 + v * scale).toFixed(2);
      grid += '<line x1="' + gx + '" x2="' + gx + '" y1="' + (L.top - 6) + '" y2="' + y + '" stroke="#d9d9d9"/>';
      svgText(labels, gx, y + L.fAxis + 4, fmt(v), { anchor: "middle", size: L.fAxis, fill: "#595959" });
    }
    svgText(labels, x0 + L.barWidth / 2, y + 2 * L.fAxis + 10, "€ kuus, kogu leibkond", { anchor: "middle", size: L.fAxis, fill: "#595959" });

    var width = x0 + L.barWidth + L.rightMargin;
    var height = y + 2 * L.fAxis + 20;
    var defs =
      '<defs><pattern id="fc-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      '<rect width="7" height="7" fill="#8CA3B8"/><rect width="3.5" height="7" fill="#FFC000"/></pattern></defs>';
    var summary = model.bars
      .map(function (b) {
        return b.label.replace("\n", " ") + " " + fmt(b.total);
      })
      .join(", ");
    var svg =
      '<svg class="fc-svg" viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="' +
      esc("Leibkonna kuine sissetulek, € kuus: " + summary) + '">' + defs + grid + bodies + "</svg>";
    return chartStageHtml("fc", svg, labels, width, height);
  }

  function renderLegend(model) {
    var box = el("family-chart-legend");
    if (box === null) return;
    box.innerHTML = presentKeys(model)
      .map(function (k) {
        var swatch = k === "coh" ? HATCH_CSS : SEGMENTS[k].color;
        return '<span><i style="background:' + swatch + '"></i>' + esc(segmentLabel(model, k)) + "</span>";
      })
      .join("");
  }

  function renderDescription(model) {
    var box = el("family-chart-desc");
    if (box === null) return;
    var d = model.desc;
    box.innerHTML =
      '<h3 class="fc-desc-title">Leibkond - ' +
      esc(d.household) + "</h3>" +
      '<h3 class="fc-desc-title">' + esc(d.model) + ", " +
      esc(d.tax) + "</h3>" +
      (d.note ? '<p class="fc-note">' + esc(d.note) + "</p>" : "");
  }

  // Paigutus sõltub diagrammi kasti laiusest; peidetud kasti (laius 0, nt mobiilivaheleht) puhul lai
  function layoutFor(box) {
    var w = box.clientWidth;
    return w > 0 && w < WIDE_MIN_PX ? LAYOUTS.compact : LAYOUTS.wide;
  }

  // Joonistab uuesti, kui kasti laius (ja sellega paigutus) muutub: akna suuruse muutus või vaheleht avatakse
  function watchResize(box) {
    if (watching) return;
    watching = true;
    var redraw = function () {
      if (lastModel !== null) renderFamilyChart(lastModel);
    };
    if (typeof ResizeObserver === "function") new ResizeObserver(redraw).observe(box);
    else window.addEventListener("resize", redraw);
  }

  /*
    Joonistab mudeli. Arvutus käivitub HTML-i käsitlejatest sageli kaks korda toimingu kohta;
    kui mudel ja paigutus pole viimasest joonistamisest muutunud, ei tehta midagi.
  */
  function renderFamilyChart(model) {
    var box = el("family-chart");
    if (box === null || model === null) return;
    lastModel = model;
    var layout = layoutFor(box);
    var signature = layout.name + JSON.stringify(model);
    watchResize(box);
    if (signature === lastSignature && box.firstChild !== null) return;
    lastSignature = signature;
    renderLegend(model);
    renderDescription(model);
    box.innerHTML = buildSvg(model, layout);
  }

  window.buildFamilyChartModel = buildFamilyChartModel;
  window.renderFamilyChart = renderFamilyChart;
})();


/* ---------------------------------------------------------------------------
 * 11. TULEMUSE LAUSE ("see leibkond saab kodanikupalgaga X € võrra rohkem")
 *     (element #result-sentence diagrammimoodulis "KalkulaatorV3M (diagramm)"; kutsutakse wageCalc()-ist)
 *
 *   Lause võtab numbrid tulemustabelist PÄRAST leibkonna ülekirjutust (applyHousehold), st samad
 *   leibkonna kuusummad, mida kasutaja tabelis näeb:
 *     - brutopalga ja tööandja kulu režiimis: rea "Netotulu kokku" kodanikupalgaga ja senise korra
 *       järgi väärtuste vahe;
 *     - netotulu režiimis (input_3) on täiskasvanute neto mõlemas süsteemis sama (sisestatud summa),
 *       seega ei oleks neto vahe sisuline. Siis võrreldakse tööandja kulu (palgafondi) ja laste raha.
 *   Netotulu režiimis, kui sisestatud neto on täiskasvanu kodanikupalgast väiksem või sellega võrdne
 *   (c.ubiCoversNet), on tööandja kulu kodanikupalgaga 0: siis on lause coveredSentence. Lisaks näitab
 *   renderNetUbiNote märkust sissetulekulahtri juures (#netubi-note).
 *   Lause EI kirjuta ühtegi arvutuse välja; ta ainult loeb neid. Kui lehel pole elementi
 *   #result-sentence (moodulit pole lisatud), ei juhtu midagi. Kui arvutuse tulemus pole arv
 *   (tühi sisend, "NaN"), lause peidetakse.
 *   Sõnastus on TEXT-objektis allpool: muuda seal. Globaalseks tehakse ainult üks nimi.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  // {household} = leibkonna kirjeldus sulgudes, {amount} = summa (läheb paksu kirja).
  var TEXT = {
    adults: ["1 täiskasvanu", "2 täiskasvanut"],
    child: "1 laps",
    children: "{n} last",
    // sisendi nimetus leibkonna kirjelduses (c.in1 / c.in2 / c.in3)
    wageWord: { 1: "tööandja kulu", 2: "brutopalk", 3: "netotulu" },

    // brutopalga ja tööandja kulu režiim: võrreldakse leibkonna netotulu
    more: "See leibkond ({household}) saab kodanikupalgaga kuus {amount} võrra rohkem kui senise korra järgi.",
    less: "See leibkond ({household}) saab kodanikupalgaga kuus {amount} võrra vähem kui senise korra järgi.",
    same: "See leibkond ({household}) saab kodanikupalgaga kuus sama palju kui senise korra järgi.",

    // netotulu režiim: täiskasvanute neto on sama, võrreldakse tööandja kulu
    costLess: "Selle leibkonna ({household}) soovitava täiskasvanu(te) netotulu tagamiseks ühes kuus peab tööandja kulutama {amount} võrra vähem kui senise korra järgi.",
    costMore: "Selle leibkonna ({household}) soovitava täiskasvanu(te) netotulu tagamiseks ühes kuus peab tööandja kulutama {amount} võrra rohkem kui senise korra järgi.",
    costSame: "Selle leibkonna ({household}) soovitava täiskasvanu(te) netotulu tagamiseks ühes kuus peab tööandja kulutama sama palju kui senise korra järgi.",
    // netotulu režiim, lapsed: lisalause
    kidsMore: " Lisanduv laste raha on kodanikupalgaga {amount} võrra suurem kui senise korra järgi.",
    kidsLess: " Lisanduv laste raha on kodanikupalgaga {amount} võrra väiksem kui senise korra järgi.",

    // netotulu režiim, sisestatud neto <= kodanikupalk: kodanikupalk katab selle, tööandja kulu on 0
    // ({cost} = senise korra tööandja kulu)
    coveredMore: "Selle leibkonna ({household}) soovitava täiskasvanu(te) netotulu tagamiseks ei pea tööandja kodanikupalgaga ühes kuus midagi kulutama (senise korra järgi peab tööandja kulutama {cost}). Kodanikupalk tagab täiskasvanu(te)le soovitust {amount} võrra suurema netotulu.",
    coveredSame: "Selle leibkonna ({household}) soovitava täiskasvanu(te) netotulu tagab kodanikupalk üksi: tööandja ei pea kodanikupalgaga ühes kuus midagi kulutama (senise korra järgi peab tööandja kulutama {cost}).",
    // märkus sissetulekulahtri juures (#netubi-note); {ubi} = täiskasvanu kodanikupalk
    noteLess: "Sisestatud netotulu on kodanikupalgast ({ubi}) väiksem: kodanikupalk katab selle üksi ja tööandja kulu on kodanikupalgaga 0 €.",
    noteSame: "Sisestatud netotulu on sama suur kui kodanikupalk ({ubi}): kodanikupalk katab selle üksi ja tööandja kulu on kodanikupalgaga 0 €.",
    noteBase: " Kodanikupalga veeru protsendid on seetõttu senise korra alusel.",
  };
  var TONES = ["is-more", "is-less", "is-same", "is-info"];

  var lastKey = null;

  // Tabeli span -> arv (NaN, kui tühi või mittearvuline)
  function spanValue(id) {
    var e = document.getElementById(id);
    return e === null ? NaN : parseFloat(e.innerHTML);
  }

  function cents(v) {
    return Math.round(v * 100) / 100;
  }

  // Summa eesti kirjaviisis: tuhandete eraldaja eraldamatu tühik, koma, lõpu ,00 ära; "1 500" / "312,4" -> "312,40"
  function eurText(v) {
    var s = cents(Math.abs(v)).toFixed(2).replace(/\.00$/, "").split(".");
    var whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (v < 0 ? "−" : "") + whole + (s.length > 1 ? "," + s[1] : "") + " €";
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Leibkonna kirjeldus: "2 täiskasvanut, 3 last, brutopalk 2 × 1 500 €"; null, kui sisestatud summa pole arv
  function householdText(c, hh) {
    var sum = parseFloat(c.sum);
    if (!isFinite(sum)) return null;
    var parts = [TEXT.adults[hh.adults === 2 ? 1 : 0]];
    if (hh.children > 0) parts.push(hh.children === 1 ? TEXT.child : TEXT.children.replace("{n}", hh.children));
    var word = TEXT.wageWord[c.in1 ? 1 : c.in3 ? 3 : 2];
    parts.push(word + " " + (hh.adults === 2 ? "2 × " : "") + eurText(sum));
    return parts.join(", ");
  }

  // Täidab malli: {household}, {amount} ja {cost} (senise korra tööandja kulu); summa läheb paksu kirja
  function fill(template, household, amount, cost) {
    return template
      .replace("{household}", function () {
        return esc(household);
      })
      .replace("{amount}", function () {
        return "<strong>" + esc(eurText(amount)) + "</strong>";
      })
      .replace("{cost}", function () {
        return "<strong>" + esc(eurText(cost)) + "</strong>";
      });
  }

  // Brutopalga ja tööandja kulu režiim: leibkonna netotulu kodanikupalgaga miinus senise korra järgi
  function netSentence(household) {
    var diff = cents(spanValue("totalnet") - spanValue("netwage_std"));
    if (!isFinite(diff)) return null;
    if (diff === 0) return { tone: "is-same", html: fill(TEXT.same, household, 0) };
    return diff > 0
      ? { tone: "is-more", html: fill(TEXT.more, household, diff) }
      : { tone: "is-less", html: fill(TEXT.less, household, -diff) };
  }

  // Netotulu režiim: laste raha lisalause. Laste vahe võetakse otse sisenditest,
  // mitte neto spanidest, et sentide ümardusvahe ei annaks "0,01 € vähem".
  function kidsText(household, hh) {
    var kids = cents(hh.ubiExtra - hh.childStd);
    if (kids > 0) return fill(TEXT.kidsMore, household, kids);
    if (kids < 0) return fill(TEXT.kidsLess, household, -kids);
    return "";
  }

  // Netotulu režiim, sisestatud neto <= täiskasvanu kodanikupalk (c.ubiCoversNet): tööandja kulu kodanikupalgaga on 0.
  // Kasu = leibkonna täiskasvanute kodanikupalk miinus soovitud neto; senise korra tööandja kulu tuleb tabelist.
  function coveredSentence(c, household) {
    var hh = c.hh;
    var stdCost = cents(spanValue("wagefund_std"));
    if (!isFinite(stdCost)) return null;
    var gain = cents(hh.adults * (c.ubiAdult - c.sum));
    var html = gain > 0 ? fill(TEXT.coveredMore, household, gain, stdCost) : fill(TEXT.coveredSame, household, 0, stdCost);
    return { tone: "is-info", html: html + kidsText(household, hh) };
  }

  // Netotulu režiim: tööandja kulu (palgafond) ja laste raha.
  function costSentence(household, hh) {
    var cost = cents(spanValue("wagefund_ubi") - spanValue("wagefund_std"));
    if (!isFinite(cost)) return null;
    var html;
    if (cost === 0) html = fill(TEXT.costSame, household, 0);
    else if (cost < 0) html = fill(TEXT.costLess, household, -cost);
    else html = fill(TEXT.costMore, household, cost);
    return { tone: "is-info", html: html + kidsText(household, hh) };
  }

  function buildSentence(c) {
    var household = householdText(c, c.hh);
    if (household === null) return null;
    if (c.ubiCoversNet && c.sum > 0) return coveredSentence(c, household);
    return c.in3 ? costSentence(household, c.hh) : netSentence(household);
  }

  /*
    Kirjutab lause elementi #result-sentence. Arvutus käivitub HTML-i käsitlejatest sageli kaks korda
    toimingu kohta; kui lause pole muutunud, ei puututa DOM-i (ekraanilugeja ei loe sama lauset uuesti).
    c = wageCalc() kontekst; kutsutakse pärast applyHousehold()-i.
  */
  function renderResultSentence(c) {
    var box = document.getElementById("result-sentence");
    if (box === null || !c || !c.hh) return;
    var result = buildSentence(c);
    var key = result === null ? "" : result.tone + "|" + result.html;
    if (key === lastKey) return;
    lastKey = key;
    TONES.forEach(function (tone) {
      box.classList.remove(tone);
    });
    if (result === null) {
      box.innerHTML = "";
      setHidden(box, true);
      return;
    }
    box.classList.add(result.tone);
    box.innerHTML = result.html;
    setHidden(box, false);
  }

  /*
    Märkus sissetulekulahtri juures (#netubi-note): ainult netotulu režiimis, kui 0 < neto <= täiskasvanu
    kodanikupalk. Kui sama tekst on juba kirjas, DOM-i ei puututa (ekraanilugeja ei loe sama märkust uuesti).
    Elementi pole vaja olemas olla: siis ei juhtu midagi.
  */
  var lastNote = null;
  function renderNetUbiNote(c) {
    var box = document.getElementById("netubi-note");
    if (box === null || !c) return;
    var text = "";
    var sum = parseFloat(c.sum);
    if (c.in3 && c.ubiAdult > 0 && sum > 0 && cents(sum) <= cents(c.ubiAdult)) {
      text = (cents(sum) < cents(c.ubiAdult) ? TEXT.noteLess : TEXT.noteSame).replace("{ubi}", eurText(c.ubiAdult));
      // kodanikupalga veeru protsendid on senise korra alusel, välja arvatud siis, kui alus on netotulu (pct3)
      if (byId("pct3").checked !== true) text += TEXT.noteBase;
    }
    if (text === lastNote) return;
    lastNote = text;
    box.textContent = text;
    setHidden(box, text === "");
  }

  window.renderResultSentence = renderResultSentence;
  window.renderNetUbiNote = renderNetUbiNote;
})();


/* ---------------------------------------------------------------------------
 * 12. MAKSUMUDELI VALIK DIAGRAMMI JUURES (variant 1 / variant 2)
 *     (nupud name="taxscenario_chart" diagrammimoodulis "KalkulaatorV3M (diagramm)"; kutsutakse wageCalc()-ist)
 *
 *   Tegelik valik on endiselt mooduli (3) raadionuppudel name="taxscenario": need loevad
 *   applyTaxScenario(), calcGrossWageUbiFromNet() ja diagramm. Diagrammi nupud valivad ainult sama
 *   nupu tabelis ja käivitavad wageCalc() (täpselt nagu tabeli nupud), ning wageCalc() peegeldab
 *   tabeli valiku tagasi diagrammi nuppudesse. Seega on valik alati ühes kohas ja kahes kohas näha.
 *
 *   TÄHELEPANU: diagrammi nupud EI TOHI kasutada nime "taxscenario". Mõlemad getElementsByName("taxscenario")
 *   tsüklid (applyTaxScenario, calcGrossWageUbiFromNet) on kirjutatud nii, et käivitub kõigi mitte-"2 märgitud"
 *   nuppude haru ja "viimane võidab". See toimib ainult praeguse kahe nupu järjekorra tõttu; kolmas ja neljas
 *   samanimeline nupp (diagramm on lehel tabelist ees) annaks variandi 2 korral variandi 1 tulemuse.
 *   Kui lehel pole mooduli (3) nuppe, ei tee diagrammi nupud midagi ja jäävad variandi 1 peale.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  var CHART_BUTTONS = "taxscenario_chart";

  // Märgitud maksustsenaarium mooduli (3) nuppude järgi; null, kui nuppe pole
  function tableScenario() {
    var radios = getTaxScenarios();
    if (radios.length === 0) return null;
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked === true) return Number(radios[i].value);
    }
    return 1;
  }

  // Märgib diagrammi nuppudest selle, mille väärtus on value
  function markChartButtons(value) {
    var buttons = document.getElementsByName(CHART_BUTTONS);
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].checked = Number(buttons[i].value) === value;
    }
  }

  // Diagrammi nupu käsitleja (onchange): vali sama nupp tabelis ja arvuta uuesti
  function setTaxScenario(value) {
    var radios = getTaxScenarios();
    var target = null;
    for (var i = 0; i < radios.length; i++) {
      if (Number(radios[i].value) === Number(value)) target = radios[i];
    }
    if (target === null) {
      markChartButtons(tableScenario() || 1); // mooduli (3) nuppe pole: ära valeta
      return;
    }
    target.checked = true;
    wageCalc();
  }

  // Peegeldab tabeli valiku diagrammi nuppudesse; kutsutakse wageCalc() lõpust
  function syncTaxScenarioButtons() {
    var value = tableScenario();
    if (value !== null) markChartButtons(value);
  }

  window.setTaxScenario = setTaxScenario;
  window.syncTaxScenarioButtons = syncTaxScenarioButtons;
})();


/* ---------------------------------------------------------------------------
 * 13. TÄIENDAVATE KÄRPETE KERIMISVÄLI (100 mln € sammuga)
 *     (element #fc-cut-stepper diagrammimoodulis "KalkulaatorV3M (diagramm)"; kutsutakse wageCalc()-ist)
 *
 *   Kerimisväli ei salvesta midagi ise: see juhib Fabriku välja #all_value_eur_custom (kärpekohtade tabeli juures,
 *   name="reductionValueCustom", step="100000000", min="0"). Noole klõps seab välja uue väärtuse ja käivitab
 *   väljal "change" sündmuse, mis kutsub välja enda HTML-i käsitleja onchange="calcReduction(this);outputCalc();".
 *   Seega on arvutus täpselt sama, mis siis, kui kasutaja kirjutaks summa väljale ise.
 *
 *   Vastupidi: kerimisvälja näit loetakse alati väljalt, igal wageCalc()-i käigul (ka siis, kui kasutaja kirjutas väljale
 *   oma arvu või tegi sellel topeltklõpsu, vt toggleVals). Kui arv pole sammu kordne (nt 150 000 000), näitab
 *   kerimisväli seda tavalise väärtusena ja märkus ütleb, kuhu nooled selle viivad (nagu brauseri enda number-välja nooled:
 *   lähima sammuni üles / alla).
 *
 *   Ilma väljata (nt Fabriku grupp #group162 pole lehel) jääb kerimisväli peidetuks (d-none) ja midagi ei toimu.
 *   Samm ja miinimum loetakse välja atribuutidest step ja min (vaikimisi 100 000 000 ja 0). HTML-i nuppude
 *   aria-label tekstid ("100 miljoni euro võrra") on kirjas käsitsi: kui muudad välja sammu, muuda ka need.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  var FIELD_ID = "all_value_eur_custom";
  var DEFAULT_STEP = 100000000;
  var EPS = 1e-9;
  var lastKey = null;

  function field() {
    return document.getElementById(FIELD_ID);
  }

  function toNumber(value, fallback) {
    var n = parseFloat(value);
    return isFinite(n) ? n : fallback;
  }

  function stepOf(f) {
    var step = toNumber(f.step, DEFAULT_STEP); // step="any" -> vaikesamm
    return step > 0 ? step : DEFAULT_STEP;
  }

  // Tühi või vigane väli = 0 (nagu customReductionValue() arvutuses)
  function valueOf(f) {
    return toNumber(f.value, 0);
  }

  // Väärtus sammu kordsena; ujukomamüra (nt 2.9999999999) loetakse täisarvuks
  function stepsIn(value, step) {
    var q = value / step;
    var r = Math.round(q);
    return Math.abs(q - r) < EPS ? r : q;
  }

  // Lähim sammu kordne üles (direction > 0) või alla (direction < 0), mitte alla miinimumi
  function nextValue(value, direction, step, min) {
    var q = stepsIn(value, step);
    var n = direction > 0 ? Math.floor(q) + 1 : Math.ceil(q) - 1;
    return Math.max(min, n * step);
  }

  // 300000000 -> "300 mln €", 1200000000 -> "1 200 mln €", 150000 -> "0,15 mln €" (tühikud on mittemurduvad)
  function mln(value) {
    var m = Math.round((value / 1e6) * 100) / 100;
    return m.toLocaleString("et-EE", { maximumFractionDigits: 2 }).replace(/[  ]/g, " ") + " mln €";
  }

  function eur(value) {
    return Math.round(value).toLocaleString("et-EE").replace(/[  ]/g, " ") + " €";
  }

  function hide(el, on) {
    if (el !== null) el.classList.toggle("d-none", on);
  }

  function noteText(value, step, min) {
    return (
      "Kärpekohtade lahtrisse on kirjutatud oma summa " + eur(value) + ". Nooled viivad selle " + mln(step) + " sammule: " +
      "▼ " + mln(nextValue(value, -1, step, min)) + ", ▲ " + mln(nextValue(value, 1, step, min)) + "."
    );
  }

  /*
    Uuendab kerimisvälja näidu välja praeguse väärtuse järgi; kutsutakse wageCalc() lõpust ja nooltelt.
    Kui väärtus pole muutunud, ei puututa DOM-i (väljund on ekraanilugejale elav piirkond, ei loe sama väärtust uuesti).
  */
  function syncCutStepper() {
    var box = document.getElementById("fc-cut-stepper");
    if (box === null) return;
    var f = field();
    if (f === null) {
      lastKey = null;
      hide(box, true);
      return;
    }
    var value = valueOf(f);
    var step = stepOf(f);
    var min = toNumber(f.min, 0);
    var key = value + "|" + step + "|" + min;
    hide(box, false);
    if (key === lastKey) return;
    lastKey = key;

    var out = document.getElementById("fc-cuts-value");
    if (out !== null) out.textContent = mln(value);
    var down = box.querySelector('[data-cuts-dir="-1"]');
    if (down !== null) down.setAttribute("aria-disabled", value <= min ? "true" : "false");

    var note = document.getElementById("fc-cuts-note");
    var offGrid = value > min && stepsIn(value, step) !== Math.round(stepsIn(value, step));
    if (note !== null) {
      note.textContent = offGrid || value < min ? noteText(value, step, min) : "";
      hide(note, !(offGrid || value < min));
    }
  }

  // Noolte käsitleja: direction 1 = rohkem lisakärpeid, -1 = vähem
  function stepCuts(direction) {
    var f = field();
    if (f === null) return;
    var current = valueOf(f);
    var next = nextValue(current, direction, stepOf(f), toNumber(f.min, 0));
    if (next === current) return; // nt ▼ nulli juures
    f.value = String(next);
    // Sama sündmus, mille brauser annab, kui kasutaja väärtuse väljal ise muudab; käivitab välja onchange-käsitleja
    f.dispatchEvent(new Event("change", { bubbles: true }));
    syncCutStepper(); // juhuks, kui väljal pole onchange-käsitlejat (wageCalc() ei jooksnud)
  }

  // "?" nupu käsitleja: täpsem selgitus lahti / kinni
  function toggleCutsHelp() {
    var button = document.getElementById("fc-cuts-help-btn");
    var panel = document.getElementById("fc-cuts-help");
    if (button === null || panel === null) return;
    var open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", open ? "true" : "false");
    hide(panel, !open);
  }

  window.stepCuts = stepCuts;
  window.toggleCutsHelp = toggleCutsHelp;
  window.syncCutStepper = syncCutStepper;

  // Esimene näit: wageCalc() kutsub seda küll igal arvutusel, aga väli võib olla algväärtusega juba enne esimest arvutust
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", syncCutStepper);
  else syncCutStepper();
})();


/* ---------------------------------------------------------------------------
 * 14. VÕITJATE JA KAOTAJATE PIIR
 *     (moodul "KalkulaatorV3M (piir)" failis osad/05-piir.phtml; kutsutakse wageCalc()-ist)
 *
 *   Piir on brutopalk, mille juures leibkonna netotulu on kodanikupalgaga sama suur kui kehtiva (valitud aasta)
 *   korra järgi. Allpool piiri jääb leibkonnale kodanikupalgaga rohkem kätte, ülalpool vähem. Tulp näitab piiri iga leibkonnatüübi ja
 *   laste arvu kohta (vaikimisi 0/1–4 last).
 *
 *   Leibkonnatüübid (TYPES):
 *     both     - 2 vanemat, mõlemad töötavad (mõlemal sama brutopalk, nagu kalkulaatori leibkonnas)
 *     one      - 2 vanemat, töötab üks; mittetöötav vanem ei saa kehtivas süsteemis mingit toetust,
 *                kodanikupalga korral saab ta täiskasvanu kodanikupalga
 *     status   - üksikvanem, üksikvanema staatusega: kehtivas süsteemis lisaks üksikvanema lapse toetus
 *                (SINGLE_PARENT_BENEFIT) iga lapse kohta
 *     nostatus - üksikvanem, staatuseta; valikuga (#tc-alimony) saab kehtivas süsteemis elatisabi
 *                (MAINTENANCE_SUPPORT_MAX) iga lapse kohta
 *     guardian - üksik eestkostja: kehtivas süsteemis elatisabi mõlema vanema eest (2 x) iga lapse kohta
 *
 *   Arvutus kasutab samu reegleid mis wageCalc() ühe täiskasvanu kohta (brutopalga sisendirežiim):
 *     - töötaja töötuskindlustus ja kogumispension (märkeruudud ui2_x, pension_x),
 *     - maksuvaba tulu (taxfree_x) iga palga juures aastatulu järgi, k.a maksuküür enne 2026,
 *     - variant 1: neto = senine neto - ühtekuuluvusmaks (addedTax % kogu brutopalgast),
 *       variant 2: neto = bruto - töötuskindlustus - pension - ühtlane tulumaks (newFlatTax %),
 *     - kodanikupalk täiskasvanule (0, kui täiskasvanud pole sihtrühmas) ja lapsele (eraldi summa või põhisumma),
 *     - lapsed pole sihtrühmas: kõik senised laste toetused jäävad mõlemas süsteemis samaks,
 *     - lapsed on sihtrühmas: lapse kodanikupalk asendab lapsetoetuse, üksikvanema lapse toetuse ja elatisabi;
 *       suurperetoetus ja lapsetoetus säilivad ainult siis, kui vastav kärbe pole märgitud (isLargeFamilyBenefitKept, isChildAllowanceKept).
 *   Maksumäärad tulevad päisest (#addedTax, #newFlatTax) ehk järgivad kodanikupalga summat, sihtrühmi ja kärpeid.
 *
 *   Seos arvutusega: wageCalc() kutsub renderThresholdChart(c) pärast applyHousehold()-i. See ainult loeb c-d ja
 *   lehe välju (ühtegi arvutuse välja ei kirjutata). Ilma moodulita (#tc-chart puudub) ei tehta midagi.
 *   Mooduli valikud (leibkonnatüübid, elatisabi, laste arv, ühik) joonistavad uuesti viimase arvutuse põhjal.
 *
 *   VÕRDLUS KEHTIVAGA (märkeruut #tc-compare, 2. etapp): iga rida jaguneb kaheks tulbaks (ülemine heledam = kehtiv kord,
 *   alumine = kodanikupalgaga), summad € kuus kogu leibkonna kohta valitud palga juures (#tc-wage-mode: kalkulaatori
 *   palk, alampalk, mediaan, keskmine, oma summa #tc-own või iga rea piir ± #tc-offset). Valitud palk on töötava
 *   täiskasvanu brutopalk; kahe töötajaga peres teenivad mõlemad sama palju. Tulp (vt compareSegments):
 *     - leibkonna värv: kättesaadav netotulu = tööandjalt saadav neto + riigilt saadav raha (toetused / kodanikupalk),
 *     - hall: maksud ja maksed (tulumaks, ühtekuuluvusmaks, valitud korral töötaja töötuskindlustus ja kogumispension),
 *     - sama värv mustalt viirutatud: riigilt saadava raha osa, mis jääb brutopalga sisse (katab osa maksudest),
 *     - kodanikupalga tulbas vahe kehtivaga: roheline (rohkem) või punane (vähem), brutopalga sees viirutatud,
 *       väljaspool puhas; tume kriips = brutopalga lõpp.
 *
 *   Uue aasta lisamiseks: SINGLE_PARENT_BENEFIT ja MAINTENANCE_SUPPORT_MAX (+ CHILD_BENEFITS, vt 3. osa).
 * ------------------------------------------------------------------------- */

/*
  Üksikvanema lapse toetus, eurot kuus lapse kohta (perehüvitiste seadus; makstakse, kui lapse sünniaktis pole
  isa andmeid või vanem on tagaotsitav). 2023. aastast 80 € (varem 19,18 €). 2026. aasta lisaeelarvesse tehti
  ettepanek tõsta see 100 eurole; kui see jõustub, muuda siin vastava aasta summa.
*/
var SINGLE_PARENT_BENEFIT = {
  2020: 19.18,
  2021: 19.18,
  2022: 19.18,
  2023: 80,
  2024: 80,
  2025: 80,
  2026: 80,
  2027: 80,
};

// Elatisabi maksimummäär, eurot kuus lapse kohta (2024. aastast 200 €, varem 100 €)
var MAINTENANCE_SUPPORT_MAX = {
  2020: 100,
  2021: 100,
  2022: 100,
  2023: 100,
  2024: 200,
  2025: 200,
  2026: 200,
  2027: 200,
};

(function () {
  "use strict";

  var MAX_WAGE = 30000; // € kuus töötaja kohta; kõrgemat piiri ei otsita (tulbal "> 30 000 €")
  var SCAN_STEP = 50; // esimese märgivahetuse otsimise samm, seejärel poolitus

  // label: lai paigutus ja kirjeldused; short: kitsas paigutus
  var TYPES = [
    { id: "both", label: "2 vanemat, mõlemad töötavad", short: "2 vanemat, mõlemad tööl", adults: 2, earners: 2, minKids: 0, color: "#31869B" },
    { id: "one", label: "2 vanemat, töötab üks", short: "2 vanemat, tööl üks", adults: 2, earners: 1, minKids: 0, color: "#4F6D88" },
    { id: "status", label: "Üksikvanem, ametliku staatusega", short: "Üksikvanem, ametliku staatusega", adults: 1, earners: 1, minKids: 1, singleParent: true, color: "#E46C0A" },
    {
      id: "nostatus", label: "Kasvatab lapsi üksinda, ilma üksikvanema staatuseta", short: "Üksinda, ilma staatuseta",
      labelAlimony: "Kasvatab lapsi üksinda, ilma üksikvanema staatuseta, saab kehtivas süsteemis maksimaalset elatisabi", shortAlimony: "Üksinda, ilma staatuseta + elatisabi max.",
      adults: 1, earners: 1, minKids: 1, alimonyOption: true, color: "#8064A2",
    },
    { id: "guardian", label: "Üksik eestkostja, kes saab kehtivas süsteemis maksimaalset elatisabi (mõlema vanema eest)", short: "Üksik eestkostja (2 × elatisabi max.)", adults: 1, earners: 1, minKids: 1, alimonyTimes: 2, color: "#9C7A00" },
  ];

  var LAYOUTS = {
    wide: { name: "wide", width: 680, x0: 150, right: 112, rowH: 20, barH: 13, headH: 26, fLabel: 12.5, fHead: 13.5, fSmall: 11.5 },
    compact: { name: "compact", width: 380, x0: 66, right: 78, rowH: 22, barH: 14, headH: 26, fLabel: 12, fHead: 13, fSmall: 11 },
  };
  // Võrdlusrežiim: kaks tulpa rea kohta (cBar kõrgus, cGap vahe), vasakul ka "kehtiv" / "KdP"
  var COMPARE_LAYOUTS = {
    wide: { name: "wide", width: 680, x0: 150, right: 118, rowH: 36, cBar: 12, cGap: 3, headH: 26, fLabel: 12.5, fHead: 13.5, fSmall: 11.5, subW: 50 },
    compact: { name: "compact", width: 380, x0: 96, right: 64, rowH: 38, cBar: 13, cGap: 3, headH: 26, fLabel: 12, fHead: 13, fSmall: 11, subW: 44 },
  };
  var WAGE_MODES = { calc: "kalkulaatori palk", min: "alampalk", median: "mediaanpalk", avg: "keskmine palk", own: "oma summa", edge: "piir" };
  var TAX_COLOR = "#c5ccd6";
  var MORE = "#2e7d32";
  var OFFSET_STEP = 100; // € noolega piiri nihutamisel
  var WIDE_MIN_PX = 520;
  var ACCENT = "#1f4e79";
  var LOSE = "#b3261e";
  var CURRENT_OPACITY = 0.6; // kehtiva korra tulp on heledam

  var lastParams = null;
  var selected = null; // { type, n }: rida, mille arvutust näidatakse (#tc-explain); null = kalkulaatori leibkond
  var lastSignature = "";
  var lastLayout = "wide";
  var bound = false;
  var observer = null;

  /* ----- väikesed abifunktsioonid ----- */
  function el(id) {
    return document.getElementById(id);
  }

  function num(v) {
    v = parseFloat(v);
    return isFinite(v) ? v : NaN;
  }

  function baseNumber(key) {
    var e = el("ubi_model_base_data___" + key);
    return e === null ? NaN : num(e.innerHTML.replace(/<[^>]*>/g, "").replace(/\s/g, "").replace(",", "."));
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Täisarv tuhandete eraldajaga: 2 092
  function fmt(v) {
    return Math.round(v).toLocaleString("et-EE").replace(/[   ]/g, " ");
  }

  function eurText(v) {
    return fmt(v) + " €";
  }

  // Summa kahe komakohaga, kui see pole täisarv: 19,18 / 80
  function plainAmount(v) {
    return (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, "").replace(".", ",");
  }

  function percentText(v) {
    return isFinite(v) ? (v * 100).toFixed(2).replace(".", ",") + "%" : "–";
  }

  function scenarioValue() {
    var radios = getTaxScenarios();
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked === true) return Number(radios[i].value);
    }
    return 1;
  }

  /* ----- PARAMEETRID: loetakse arvutuse kontekstist c ja lehelt ----- */
  function readParams(c) {
    var gross = num(el("grosswage") !== null ? el("grosswage").value : NaN);
    return {
      year: Number(c.year),
      scenario: scenarioValue(),
      a: num(c.addedTax) / 100,
      f: num(c.newFlatTax) / 100,
      itr: c.itr,
      ins: (Number(c.uip2) || 0) + (Number(c.fp1) || 0),
      uiOn: Number(c.uip2) > 0,
      pensionOn: Number(c.fp1) > 0,
      taxfreeX: c.taxfreeX === true,
      tfYear: c.tfYearDefault,
      ubiNominal: Number(c.ubiPerMonth) || 0,
      ubiAdult: Number(c.ubiAdult) || 0,
      adultsTargeted: isAdultGroupTargeted(),
      childUbiOn: isChildGroupTargeted(),
      childUbiEach: Number(getChildUbiMonthly(c.ubiPerMonth)) || 0,
      childSeparate: isChildUbiSeparate(),
      largeKept: isLargeFamilyBenefitKept(),
      allowanceKept: isChildAllowanceKept(),
      hhAdults: c.hh.adults,
      hhChildren: c.hh.children,
      wage: gross / (c.nper || 1), // kalkulaatori senise korra brutopalk kuus ühe täiskasvanu kohta
      refs: [
        { key: "min", label: "alampalk", v: baseNumber("min_wage_ro") },
        { key: "median", label: "mediaan", v: baseNumber("median_gross_wage_ro") },
        { key: "avg", label: "keskmine", v: baseNumber("avg_gross_wage_ro") },
      ].filter(function (r) {
        return r.v > 0;
      }),
    };
  }

  function readSettings() {
    var show = {};
    TYPES.forEach(function (t) {
      var cb = document.querySelector('input[name="tc_type"][value="' + t.id + '"]');
      show[t.id] = cb === null ? true : cb.checked === true;
    });
    var maxKids = el("tc-maxkids");
    var unit = el("tc-unit");
    var mk = maxKids === null ? 4 : parseInt(maxKids.value, 10);
    var compare = el("tc-compare");
    var mode = el("tc-wage-mode");
    var own = el("tc-own");
    var offset = el("tc-offset");
    var isCompare = compare !== null && compare.checked === true;
    return {
      show: show,
      alimony: isAlimonyMax(),
      maxKids: mk >= 1 && mk <= 9 ? mk : 4,
      household: !isCompare && unit !== null && unit.value === "household",
      compare: isCompare,
      wageMode: mode !== null && WAGE_MODES[mode.value] ? mode.value : "calc",
      ownWage: own === null ? NaN : Math.max(0, num(own.value)),
      offset: offset === null || !isFinite(num(offset.value)) ? 0 : num(offset.value),
    };
  }

  /* ----- ARVUTUS ühe töötaja kohta (kuus) ----- */

  /*
    Maksuvaba tulu kuus brutopalga W juures, aastatulu 12 * W järgi (sama valem mis calcTaxFreeSumFromRevenue ja
    calcTaxFreeMinimum). Kalkulaatoris täidab revenueCalc() välja taxfree_sum alati sisestatud palga järgi (F1/F2 on
    lukus), seega ei saa siin kasutada selle välja väärtust: piiri otsimisel muutub palk ja koos sellega maksuvaba tulu
    (enne 2026. aastat maksuküür). Madala palga juures piirab kalkulaator maksuvaba tulu maksustatava tuluga; see ei muuda
    tulumaksu (0 mõlemal juhul), seepärast seda siin eraldi ei tehta.
  */
  function taxFree(p, W) {
    if (!p.taxfreeX) return 0;
    if (p.year >= 2026) return p.tfYear / 12;
    var annual = 12 * W;
    if (annual > 25200) return 0;
    if (annual < 14400) return p.tfYear / 12;
    return (p.tfYear - (p.tfYear * (annual - 14400)) / 10800) / 12;
  }

  // Tulumaks (vt incomeTaxOn): 0, kui palk jääb maksuvabast osast (koos töötaja kindlustusmaksetega) alla
  function incomeTax(p, W) {
    var tf = taxFree(p, W);
    if (W < tf + W * p.ins) return 0;
    return (W * (1 - p.ins) - tf) * p.itr;
  }

  function netCurrent(p, W) {
    return W * (1 - p.ins) - incomeTax(p, W);
  }

  // Tööandjalt kättesaadav neto kodanikupalga korral (ilma kodanikupalgata)
  function netUbiWork(p, W) {
    if (p.scenario === 2) return W * (1 - p.ins) - p.f * W;
    return netCurrent(p, W) - p.a * W;
  }

  // Laste raha kuus kehtivas süsteemis ja kodanikupalga korral
  function childMoney(p, t, n, s) {
    if (!(n > 0)) return { current: 0, ubi: 0, singleParent: 0, alimony: 0 };
    var b = getChildBenefits(p.year, n);
    var singleParent = t.singleParent ? n * (SINGLE_PARENT_BENEFIT[p.year] || 0) : 0;
    var times = t.alimonyTimes || (t.alimonyOption && s.alimony ? 1 : 0);
    var alimony = n * times * (MAINTENANCE_SUPPORT_MAX[p.year] || 0);
    var current = b.total + singleParent + alimony;
    var ubi = p.childUbiOn ? n * p.childUbiEach + (p.allowanceKept ? b.allowance : 0) + (p.largeKept ? b.largeFamily : 0) : current;
    return { current: current, ubi: ubi, singleParent: singleParent, alimony: alimony };
  }

  // Leibkonna neto vahe (kodanikupalgaga miinus kehtiv), kui iga töötav täiskasvanu teenib brutopalka W
  function difference(p, t, n, s, W) {
    var kids = childMoney(p, t, n, s);
    return t.earners * (netUbiWork(p, W) - netCurrent(p, W)) + t.adults * p.ubiAdult + kids.ubi - kids.current;
  }

  /*
    Leibkonna kuu summad mõlemas süsteemis, kui iga töötav täiskasvanu teenib brutopalka W (võrdlusrežiim).
    G = brutopalk kokku, T = maksud ja maksed, E = tööandjalt saadav neto, B = riigilt saadav raha (toetused / kodanikupalk), A = E + B.
    diff = ubi.A - cur.A (sama mis difference()).
  */
  function systems(p, t, n, s, W) {
    var kids = childMoney(p, t, n, s);
    var G = t.earners * W;
    var eCur = t.earners * netCurrent(p, W);
    var eUbi = t.earners * netUbiWork(p, W);
    var bUbi = t.adults * p.ubiAdult + kids.ubi;
    var cur = { G: G, T: G - eCur, E: eCur, B: kids.current, A: eCur + kids.current };
    var ubi = { G: G, T: G - eUbi, E: eUbi, B: bUbi, A: eUbi + bUbi };
    return { W: W, cur: cur, ubi: ubi, diff: ubi.A - cur.A };
  }

  // Valitud palk töötaja kohta (võrdlusrežiim); w = rea piir (kasutatakse "piir ± summa" korral)
  function compareWage(p, s, w) {
    var mode = s.wageMode;
    if (mode === "calc") return p.wage;
    if (mode === "own") return s.ownWage;
    if (mode === "edge") return w === Infinity || !isFinite(w) ? NaN : Math.max(0, w + s.offset);
    var ref = p.refs.filter(function (r) { return r.key === mode; })[0];
    return ref ? ref.v : NaN;
  }

  /*
    Tulba lõigud ({ from, to, kind, hatch }) ühe süsteemi kohta, v.a ühe vahe:
      kind "net" (kättesaadav), "tax" (katmata maksud), "more" / "less" (kodanikupalga tulbas vahe kehtivaga).
      Viirutatud on osa, mis jääb tööandjalt saadava neto (E) ja brutopalga (G) vahele ehk katab makse.
    refA = kehtiva korra kättesaadav summa (ainult kodanikupalga tulbal, muidu null).
  */
  function compareSegments(x, refA) {
    var cuts = [0, x.E, x.G, x.A];
    if (refA !== null) cuts.push(refA);
    cuts = cuts
      .filter(function (v) { return isFinite(v) && v >= 0; })
      .sort(function (a, b) { return a - b; });
    var segs = [];
    for (var i = 0; i < cuts.length - 1; i++) {
      var u = cuts[i];
      var v = cuts[i + 1];
      if (v - u < 0.005) continue;
      var kind = null;
      if (v <= x.A + 0.005) kind = refA !== null && x.A > refA && u >= refA - 0.005 ? "more" : "net";
      else if (refA !== null && x.A < refA && v <= refA + 0.005) kind = "less";
      else if (v <= x.G + 0.005) kind = "tax";
      if (kind === null) continue;
      var inside = u >= x.E - 0.005 && v <= x.G + 0.005; // brutopalga sees, tööandja neto järel
      var hatch = kind !== "tax" && inside;
      var last = segs[segs.length - 1];
      if (last && last.kind === kind && last.hatch === hatch && Math.abs(last.to - u) < 0.01) last.to = v;
      else segs.push({ from: u, to: v, kind: kind, hatch: hatch });
    }
    return segs;
  }

  /*
    Piir töötaja brutopalgana: 0 = kaotab igal palgal, Infinity = võidab ka MAX_WAGE juures.
    Vahe kahaneb palga kasvades (variant 1: -a * W; variant 2: ühtlane tulumaks ületab senise tulumaksu),
    ent igaks juhuks otsitakse esimene märgivahetus sammuga ja alles siis poolitatakse.
  */
  function threshold(p, t, n, s) {
    var d0 = difference(p, t, n, s, 0);
    if (!isFinite(d0)) return NaN;
    if (!(d0 > 0)) return 0;
    for (var W = SCAN_STEP; W <= MAX_WAGE; W += SCAN_STEP) {
      if (difference(p, t, n, s, W) <= 0) {
        var lo = W - SCAN_STEP;
        var hi = W;
        for (var i = 0; i < 40; i++) {
          var mid = (lo + hi) / 2;
          if (difference(p, t, n, s, mid) > 0) lo = mid;
          else hi = mid;
        }
        return lo;
      }
    }
    return Infinity;
  }

  /*
    Piiri lahtikirjutus ühe leibkonna kohta (#tc-explain): mis toetused lisanduvad ja kaovad (G = vahe palga 0
    juures) ning milline maksude vahe selle palga W juures ära sööb. Variant 1: maksude vahe = a * leibkonna palk,
    piir = G / a. Variant 2: maksude vahe = töötajate arv * (f * W - senine tulumaks(W)).
  */
  function breakdown(p, t, n, s) {
    var items = [];
    var kids = childMoney(p, t, n, s);
    if (t.adults * p.ubiAdult !== 0) {
      items.push({ label: (t.adults === 2 ? "2 täiskasvanu kodanikupalk (2 × " + plainAmount(p.ubiAdult) + " €)" : "täiskasvanu kodanikupalk"), v: t.adults * p.ubiAdult });
    }
    var perChild = null;
    if (n > 0 && p.childUbiOn) {
      var b = getChildBenefits(p.year, n);
      items.push({ label: "laste kodanikupalk (" + n + " × " + plainAmount(p.childUbiEach) + " €)", v: n * p.childUbiEach });
      if (!p.allowanceKept) items.push({ label: "lapsetoetus kaob", v: -b.allowance });
      if (b.largeFamily > 0 && !p.largeKept) items.push({ label: "lasterikka pere toetus kaob", v: -b.largeFamily });
      if (kids.singleParent > 0) items.push({ label: "üksikvanema lapse toetus kaob", v: -kids.singleParent });
      if (kids.alimony > 0) items.push({ label: "elatisabi kaob", v: -kids.alimony });
      // Esimese lapse näide: kui palju lapse kodanikupalk senisele lisab
      var first = p.allowanceKept ? 0 : getChildBenefits(p.year, 1).allowance;
      var sp = t.singleParent ? SINGLE_PARENT_BENEFIT[p.year] || 0 : 0;
      var al = n > 0 ? kids.alimony / n : 0;
      perChild = { ubi: p.childUbiEach, allowance: first, singleParent: sp, alimony: al, gain: p.childUbiEach - first - sp - al };
    }
    var gain = items.reduce(function (sum, it) { return sum + it.v; }, 0);
    var w = threshold(p, t, n, s);
    var taxPerEarner = isFinite(w) && w > 0 ? netCurrent(p, w) - netUbiWork(p, w) : NaN;
    return { t: t, n: n, items: items, gain: gain, perChild: perChild, w: w, taxPerEarner: taxPerEarner, tf: isFinite(w) ? taxFree(p, w) : NaN };
  }

  /* ----- MUDEL ----- */
  function typeLabel(t, s, compact) {
    if (t.alimonyOption && s.alimony) return compact ? t.shortAlimony : t.labelAlimony;
    return compact ? t.short : t.label;
  }

  // Kalkulaatori leibkonnale vastav tüüp (1 täiskasvanu ja lapsed = üksikvanem staatuseta)
  function calculatorType(p) {
    if (p.hhAdults === 2) return TYPES[0];
    if (p.hhChildren > 0) return TYPES[3];
    return { id: "single", adults: 1, earners: 1, minKids: 0 };
  }

  function buildModel(p, s) {
    var groups = [];
    TYPES.forEach(function (t) {
      if (!s.show[t.id]) return;
      var rows = [];
      for (var n = t.minKids; n <= s.maxKids; n++) {
        var w = threshold(p, t, n, s);
        var row = { n: n, perEarner: w, v: s.household && isFinite(w) ? w * t.earners : w };
        if (s.compare) {
          var W = compareWage(p, s, w);
          row.cmp = W >= 0 && isFinite(W) ? systems(p, t, n, s, W) : null;
        }
        rows.push(row);
      }
      groups.push({ t: t, rows: rows });
    });
    var mine = calculatorType(p);
    var mineWage = threshold(p, mine, p.hhChildren, s);
    var wageLine = s.household ? p.wage * p.hhAdults : p.wage;
    // Lahtikirjutatav rida: klõpsatud rida, kui see on joonisel; muidu kalkulaatori leibkond
    var pick = null;
    if (selected !== null) {
      groups.forEach(function (g) {
        if (g.t.id === selected.type && selected.n >= g.t.minKids && selected.n <= s.maxKids) pick = { t: g.t, n: selected.n };
      });
    }
    if (pick === null) pick = { t: mine, n: p.hhChildren };
    var pickCmp = null;
    if (s.compare) {
      var pw = compareWage(p, s, threshold(p, pick.t, pick.n, s));
      if (pw >= 0 && isFinite(pw)) pickCmp = systems(p, pick.t, pick.n, s, pw);
    }
    return {
      p: p, s: s, groups: groups, mine: mine, mineWage: mineWage, wageLine: wageLine,
      pickKey: pick.t.id + ":" + pick.n, explain: breakdown(p, pick.t, pick.n, s), compare: pickCmp,
    };
  }

  /* ----- JOONIS (SVG) ----- */
  function niceStep(max) {
    var raw = max / 5;
    var pow = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * pow >= raw) return steps[i] * pow;
    return 10 * pow;
  }

  // Joonise tekst on HTML-is, mitte SVG <text>-is (vt "DIAGRAMMIDE SILDID HTML-IS"); text() kogub sildid
  function text(out, x, y, s, o) {
    out.push({ x: Number(x), y: Number(y), s: String(s), o: o || {} });
  }

  function line(x1, y1, x2, y2, color, dash, width) {
    return (
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + color + '" stroke-width="' + (width || 1) + '"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : "") + "/>"
    );
  }

  function kidsLabel(n) {
    return n === 0 ? "lasteta" : n === 1 ? "1 laps" : n + " last";
  }

  function buildSvg(m, L) {
    var compact = L.name === "compact";
    var p = m.p;
    var s = m.s;
    var refs = p.refs.slice();
    if (s.household && refs.length) {
      var avg = refs.filter(function (r) { return r.key === "avg"; })[0];
      if (avg) refs.push({ key: "avg2", label: "2 × keskmine", v: 2 * avg.v });
    }
    var showWage = m.wageLine > 0 && isFinite(m.wageLine);
    var finite = [];
    m.groups.forEach(function (g) {
      g.rows.forEach(function (r) { if (isFinite(r.v)) finite.push(r.v); });
    });
    var maxV = Math.max.apply(null, finite.concat(refs.map(function (r) { return r.v; })).concat(showWage ? [m.wageLine] : [1000]));
    var step = niceStep(maxV * 1.05);
    var axisMax = Math.ceil((maxV * 1.05) / step) * step;
    var x0 = L.x0;
    var x1 = L.width - L.right;
    var sc = function (v) { return x0 + (Math.min(Math.max(v, 0), axisMax) / axisMax) * (x1 - x0); };

    var labelRows = refs.length + (showWage ? 1 : 0);
    var top = 8 + labelRows * 13 + 4;
    var y = top;
    var body = "";
    var heads = ""; // rühmade värviruudud joonistatakse viimasena (üle joonte)
    var labels = []; // kõik tekstid (HTML-kihis, vt text())
    var mineKey = m.mine.id + ":" + p.hhChildren;

    m.groups.forEach(function (g) {
      y += 6;
      heads += '<rect x="2" y="' + (y + 4) + '" width="11" height="11" rx="2" fill="' + g.t.color + '"/>';
      text(labels, 19, y + 14, typeLabel(g.t, s, compact), { size: L.fHead, bold: true, halo: true });
      y += L.headH - 6;
      g.rows.forEach(function (r) {
        var isMine = g.t.id + ":" + r.n === mineKey;
        var isPick = g.t.id + ":" + r.n === m.pickKey;
        var rowLabel = typeLabel(g.t, s, false) + ", " + kidsLabel(r.n) + ". Näita, kuidas piir tekib";
        body += '<g class="tc-row" role="button" tabindex="0" data-type="' + g.t.id + '" data-n="' + r.n + '" aria-pressed="' + (isPick ? "true" : "false") +
          '" aria-label="' + esc(rowLabel) + '">';
        body += '<rect x="0" y="' + (y - 3) + '" width="' + L.width + '" height="' + L.rowH + '" fill="' + (isMine ? "#e8f0f8" : "#fff") + '" fill-opacity="' + (isMine ? 1 : 0) + '"/>';
        if (isPick) body += '<rect x="0.75" y="' + (y - 2.25) + '" width="' + (L.width - 1.5) + '" height="' + (L.rowH - 1.5) + '" fill="none" stroke="' + ACCENT + '" stroke-width="1.5" rx="3"/>';
        text(labels, x0 - 8, y + L.barH - 2, kidsLabel(r.n), { size: L.fLabel, anchor: "end", bold: isMine });
        body += '<rect x="' + x0 + '" y="' + y + '" width="' + (x1 - x0) + '" height="' + L.barH + '" rx="2" fill="#eef1f4"/>';
        var valueText;
        var valueColor = "#1f1f1f";
        if (!isFinite(r.v) && !(r.v === Infinity)) {
          valueText = "–";
        } else if (r.v === 0) {
          valueText = compact ? "vähem kätte" : "alati vähem kätte";
          valueColor = LOSE;
        } else {
          var end = sc(r.v);
          var tip = typeLabel(g.t, s, false) + ", " + kidsLabel(r.n) + ": saab kehtiva korraga võrreldes rohkem kätte kuni " +
            (r.v === Infinity ? "üle " + eurText(MAX_WAGE) : eurText(r.v)) +
            (s.household ? " (leibkonna brutopalk)" : " (töötaja brutopalk)");
          body += '<rect x="' + x0 + '" y="' + y + '" width="' + (end - x0).toFixed(1) + '" height="' + L.barH + '" rx="2" fill="' + g.t.color +
            '"><title>' + esc(tip) + "</title></rect>";
          valueText = r.v === Infinity ? "> " + eurText(s.household ? MAX_WAGE * g.t.earners : MAX_WAGE) : eurText(r.v);
        }
        text(labels, x1 + 8, y + L.barH - 2, valueText, { size: L.fLabel, color: valueColor, bold: isMine });
        body += "</g>";
        y += L.rowH;
      });
    });
    var bottom = y + 2;

    var grid = "";
    for (var v = 0; v <= axisMax + 0.5; v += step) {
      var gx = sc(v).toFixed(1);
      grid += line(gx, top, gx, bottom, "#e3e6ea");
      text(labels, gx, bottom + 14, fmt(v), { size: L.fSmall, anchor: "middle", color: "#595959" });
    }
    var marks = "";
    var row = 0;
    refs.forEach(function (r) {
      var rx = sc(r.v).toFixed(1);
      var ly = 8 + (row + 1) * 13 - 2;
      marks += line(rx, ly + 3, rx, bottom, "#8a8a8a", "3 3");
      text(labels, rx, ly, r.label + " " + fmt(r.v), { size: L.fSmall, anchor: anchorFor(rx, L), color: "#595959", halo: true });
      row++;
    });
    if (showWage) {
      var wx = sc(m.wageLine).toFixed(1);
      var wy = 8 + (row + 1) * 13 - 2;
      marks += line(wx, wy + 3, wx, bottom, ACCENT, "", 1.5);
      text(labels, wx, wy, "kalkulaatori palk " + fmt(m.wageLine), { size: L.fSmall, anchor: anchorFor(wx, L), color: ACCENT, bold: true, halo: true });
    }
    var axisTitle = s.household ? "leibkonna brutopalk kokku, € kuus" : "brutopalk töötava täiskasvanu kohta, € kuus";
    text(labels, (x0 + x1) / 2, bottom + 31, axisTitle, { size: L.fSmall, anchor: "middle", color: "#595959" });
    var height = bottom + 40;
    var aria = "Brutopalk, millest allpool saab leibkond kodanikupalgaga kehtiva korraga võrreldes rohkem kätte, leibkonnatüübi ja laste arvu järgi";
    return (
      chartStageHtml(
        "tc",
        '<svg class="tc-svg" viewBox="0 0 ' + L.width + " " + height + '" role="group" aria-label="' + esc(aria) + '" xmlns="http://www.w3.org/2000/svg">' +
          grid + body + marks + heads + "</svg>",
        labels, L.width, height
      )
    );
  }

  /* ----- VÕRDLUSE JOONIS (märkeruut #tc-compare) ----- */

  // Viirutuse muster (värv + mustad kaldjooned) igale värvile üks kord
  function hatchId(color) {
    return "tc-hatch-" + color.replace(/[^0-9a-z]/gi, "");
  }

  function hatchDefs(colors) {
    var seen = {};
    return colors
      .filter(function (c) {
        if (seen[c]) return false;
        seen[c] = true;
        return true;
      })
      .map(function (c) {
        return (
          '<pattern id="' + hatchId(c) + '" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">' +
          '<rect width="5" height="5" fill="' + c + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="#000" stroke-width="1.5" stroke-opacity="0.75"/></pattern>'
        );
      })
      .join("");
  }

  function segmentFill(seg, color) {
    var c = seg.kind === "tax" ? TAX_COLOR : seg.kind === "more" ? MORE : seg.kind === "less" ? LOSE : color;
    return seg.hatch ? "url(#" + hatchId(c) + ")" : c;
  }

  function systemTip(name, x) {
    return name + ": brutopalk " + eurText(x.G) + ", maksud ja maksed " + eurText(x.T) + ", tööandjalt " + eurText(x.E) +
      ", riigilt" + (name === "Kehtiv" ? "" : " ja kodanikupalk") + " " + eurText(x.B) + ", kättesaadav kokku " + eurText(x.A);
  }

  // Üks tulp (kehtiv või kodanikupalgaga); tagastab SVG ja tulba lõpu x
  function compareBar(x, refA, y, h, color, sc, opacity, tip) {
    var segs = compareSegments(x, refA);
    var out = '<g' + (opacity < 1 ? ' opacity="' + opacity + '"' : "") + "><title>" + esc(tip) + "</title>";
    var end = sc(0);
    segs.forEach(function (seg) {
      var a = sc(seg.from);
      var b = sc(seg.to);
      if (b - a < 0.1) return;
      out += '<rect x="' + a.toFixed(1) + '" y="' + y + '" width="' + (b - a).toFixed(1) + '" height="' + h + '" fill="' + segmentFill(seg, color) + '"/>';
      end = Math.max(end, b);
    });
    if (x.G > 0) {
      var gx = sc(x.G).toFixed(1); // brutopalga lõpp
      out += '<rect x="' + (gx - 1) + '" y="' + (y - 1.5) + '" width="2" height="' + (h + 3) + '" fill="#1f1f1f"/>';
      end = Math.max(end, Number(gx) + 1);
    }
    return { svg: out + "</g>", end: end };
  }

  function wageCaption(m) {
    var s = m.s;
    var p = m.p;
    if (s.wageMode === "edge") {
      var o = Math.round(s.offset);
      return "Palk: iga rea piir" + (o === 0 ? "" : " " + (o > 0 ? "+ " : "− ") + eurText(Math.abs(o))) + " töötava täiskasvanu kohta";
    }
    var W = compareWage(p, s, NaN);
    var name = s.wageMode === "own" ? "brutopalk" : WAGE_MODES[s.wageMode];
    return "Palk: " + name + " " + (isFinite(W) ? eurText(W) : "–") + " töötava täiskasvanu kohta";
  }

  function buildCompareSvg(m, L) {
    var compact = L.name === "compact";
    var s = m.s;
    var p = m.p;
    var maxV = 1000;
    m.groups.forEach(function (g) {
      g.rows.forEach(function (r) {
        if (r.cmp) maxV = Math.max(maxV, r.cmp.cur.G, r.cmp.cur.A, r.cmp.ubi.A);
      });
    });
    var step = niceStep(maxV * 1.05);
    var axisMax = Math.ceil((maxV * 1.05) / step) * step;
    var x0 = L.x0;
    var x1 = L.width - L.right;
    var sc = function (v) { return x0 + (Math.min(Math.max(v, 0), axisMax) / axisMax) * (x1 - x0); };
    var labels = [];
    text(labels, 2, 15, wageCaption(m), { size: L.fSmall, bold: true, color: ACCENT });
    text(labels, L.width - 2, 31, compact ? "vahe kehtivaga" : "kodanikupalgaga võrreldes kehtivaga", { size: L.fSmall, anchor: "end", color: "#595959" });
    var top = 38;
    var y = top;
    var body = "";
    var heads = "";
    var colors = [TAX_COLOR, MORE, LOSE];
    var mineKey = m.mine.id + ":" + p.hhChildren;
    var pairH = 2 * L.cBar + L.cGap;

    m.groups.forEach(function (g) {
      colors.push(g.t.color);
      y += 6;
      heads += '<rect x="2" y="' + (y + 4) + '" width="11" height="11" rx="2" fill="' + g.t.color + '"/>';
      text(labels, 19, y + 14, typeLabel(g.t, s, compact), { size: L.fHead, bold: true, halo: true });
      y += L.headH - 6;
      g.rows.forEach(function (r) {
        var isMine = g.t.id + ":" + r.n === mineKey;
        var isPick = g.t.id + ":" + r.n === m.pickKey;
        var c = r.cmp;
        var name = typeLabel(g.t, s, false) + ", " + kidsLabel(r.n);
        var rowLabel = name + (c ? ": kodanikupalgaga " + eurSigned(c.diff) + " kuus võrreldes kehtiva korraga" : "") + ". Näita arvutust";
        body += '<g class="tc-row" role="button" tabindex="0" data-type="' + g.t.id + '" data-n="' + r.n + '" aria-pressed="' + (isPick ? "true" : "false") +
          '" aria-label="' + esc(rowLabel) + '">';
        body += '<rect x="0" y="' + (y - 4) + '" width="' + L.width + '" height="' + L.rowH + '" fill="' + (isMine ? "#e8f0f8" : "#fff") + '" fill-opacity="' + (isMine ? 1 : 0) + '"/>';
        if (isPick) body += '<rect x="0.75" y="' + (y - 3.25) + '" width="' + (L.width - 1.5) + '" height="' + (L.rowH - 1.5) + '" fill="none" stroke="' + ACCENT + '" stroke-width="1.5" rx="3"/>';
        var y2 = y + L.cBar + L.cGap;
        text(labels, x0 - L.subW - 4, y + pairH / 2 + L.fLabel * 0.35, kidsLabel(r.n), { size: L.fLabel, anchor: "end", bold: isMine });
        text(labels, x0 - 6, y + L.cBar - 2, "kehtiv", { size: L.fSmall, anchor: "end", color: "#595959" });
        text(labels, x0 - 6, y2 + L.cBar - 2, "KdP", { size: L.fSmall, anchor: "end", color: "#595959" });
        if (c === null || c === undefined) {
          var why = s.wageMode === "edge" && r.perEarner === Infinity ? "piir > " + eurText(MAX_WAGE) : "palk puudub";
          text(labels, x0 + 4, y + pairH / 2 + L.fSmall * 0.35, why, { size: L.fSmall, color: "#595959" });
        } else {
          var top1 = compareBar(c.cur, null, y, L.cBar, g.t.color, sc, CURRENT_OPACITY, systemTip("Kehtiv", c.cur));
          var top2 = compareBar(c.ubi, c.cur.A, y2, L.cBar, g.t.color, sc, 1, systemTip("Kodanikupalgaga", c.ubi) + ", vahe kehtivaga " + eurSigned(c.diff));
          body += top1.svg + top2.svg;
          var d = Math.round(c.diff);
          var dColor = d > 0 ? MORE : d < 0 ? LOSE : "#595959";
          text(labels, top1.end + 5, y + L.cBar - 2, compact ? fmt(c.cur.A) : eurText(c.cur.A), { size: L.fSmall, color: "#333", bold: isMine });
          if (!compact) text(labels, top2.end + 5, y2 + L.cBar - 2, eurText(c.ubi.A), { size: L.fSmall, color: "#333", bold: isMine });
          // vahe kehtivaga parempoolses veerus (kitsas paigutuses ilma € märgita)
          var dText = compact ? eurSigned(c.diff).replace("\u00a0€", "") : eurSigned(c.diff);
          text(labels, L.width - 2, y2 + L.cBar - 2, dText, { size: L.fSmall, anchor: "end", color: dColor, bold: true });
        }
        body += "</g>";
        y += L.rowH;
      });
    });
    var bottom = y;
    var grid = "";
    for (var v = 0; v <= axisMax + 0.5; v += step) {
      var gx = sc(v).toFixed(1);
      grid += line(gx, top, gx, bottom, "#e3e6ea");
      text(labels, gx, bottom + 14, fmt(v), { size: L.fSmall, anchor: "middle", color: "#595959" });
    }
    text(labels, (x0 + x1) / 2, bottom + 31, "€ kuus, kogu leibkond", { size: L.fSmall, anchor: "middle", color: "#595959" });
    var height = bottom + 40;
    var aria = "Leibkonna netotulu ja maksud kehtiva korra ja kodanikupalgaga, leibkonnatüübi ja laste arvu järgi. " + wageCaption(m);
    return chartStageHtml(
      "tc",
      '<svg class="tc-svg" viewBox="0 0 ' + L.width + " " + height + '" role="group" aria-label="' + esc(aria) + '" xmlns="http://www.w3.org/2000/svg">' +
        "<defs>" + hatchDefs(colors) + "</defs>" + grid + body + heads + "</svg>",
      labels, L.width, height
    );
  }

  // Sildi joondus, et see ei läheks joonise servast välja
  function anchorFor(x, L) {
    x = Number(x);
    if (x < L.x0 + 50) return "start";
    if (x > L.width - 60) return "end";
    return "middle";
  }

  /* ----- TEKSTID ----- */
  function summarySentence(m) {
    var p = m.p;
    var w = m.mineWage;
    var who = p.hhAdults === 2 ? "2 töötavat vanemat" : p.hhChildren > 0 ? "lapsi üksinda kasvatav vanem" : "üks täiskasvanu";
    var kids = p.hhChildren > 0 ? ", " + kidsLabel(p.hhChildren) : "";
    var start = "Kalkulaatori leibkond (" + who + kids + ")";
    if (!isFinite(w) && w !== Infinity) return { text: "", cls: "" };
    if (w === 0) return { text: start + " saab kodanikupalgaga igal palgal vähem kätte kui kehtiva korra järgi.", cls: "is-less" };
    if (w === Infinity) return { text: start + " saab kodanikupalgaga kehtiva korraga võrreldes rohkem kätte igal palgal kuni " + eurText(MAX_WAGE) + " töötaja kohta.", cls: "is-more" };
    var t = start + " saab kodanikupalgaga kehtiva korraga võrreldes rohkem kätte, kui töötaja brutopalk on alla " + eurText(w) + ".";
    if (!(p.wage >= 0)) return { text: t, cls: "" };
    var wins = p.wage < w;
    t += " Valitud palk " + eurText(p.wage) + (wins ? " jääb sellest allapoole: leibkonnale jääb kodanikupalgaga rohkem kätte kui kehtiva korra järgi." : " on sellest kõrgem: leibkonnale jääb kodanikupalgaga vähem kätte kui kehtiva korra järgi.");
    return { text: t, cls: wins ? "is-more" : "is-less" };
  }

  // Palga kirjeldus võrdlusrežiimi selgituses
  function wageDescription(m) {
    var s = m.s;
    var p = m.p;
    if (s.wageMode === "calc") return "sama palk mis kalkulaatoris (" + eurText(p.wage) + " töötava täiskasvanu kohta)";
    if (s.wageMode === "own") return "oma sisestatud palk " + eurText(s.ownWage) + " töötava täiskasvanu kohta";
    if (s.wageMode === "edge") {
      var o = Math.round(s.offset);
      return "iga leibkonnatüübi ja laste arvu enda piir" + (o === 0 ? "" : (o > 0 ? " pluss " : " miinus ") + eurText(Math.abs(o)));
    }
    return WAGE_MODES[s.wageMode] + " " + eurText(compareWage(p, s, NaN)) + " töötava täiskasvanu kohta";
  }

  // Selgitus võrdlusrežiimi kohta (#tc-desc): mida tulbad, värvid ja viirutus tähendavad
  function describeCompare(m) {
    var p = m.p;
    var s = m.s;
    var taxes = p.scenario === 2 ? "ühtlane tulumaks" : "tulumaks ja ühtekuuluvusmaks";
    if (p.uiOn) taxes += ", töötaja töötuskindlustusmakse";
    if (p.pensionOn) taxes += ", kogumispensioni makse";
    var parts = [];
    parts.push(
      "Võrdlus kehtiva korraga: iga leibkonnatüübi ja laste arvu kohta on kaks tulpa. Ülemine (heledam) näitab kehtivat korda " + p.year +
        ", alumine kodanikupalka. Summad on eurodes kuus kogu leibkonna kohta, palgaga: " + wageDescription(m) + ". " +
        "Kahe töötava vanemaga peres on mõlemal sama palk. Eeldame, et mittetöötav vanem kehtivas süsteemis mingit toetust ei saa. Kodanikupalga korral saab ta täiskasvanu kodanikupalga."
    );
    parts.push(
      "Tume püstkriips on leibkonna brutopalk. Hall osa on maksud ja maksed (" + taxes + "). Värviline osa on raha, mis leibkonnale kätte jääb: " +
        "tööandjalt saadav neto ja riigilt saadav raha (kehtivas korras perehüvitised, kodanikupalgaga kodanikupalk)."
    );
    parts.push(
      "Kui riigilt saadav raha ületab selle, mis tööandjalt pärast maksude kinnipidamist kätte jääb, katab see osa maksudest. " +
        "Seda osa näitab sama värvi mustade joontega viirutatud ala brutopalga kriipsuni. Kui kätte jääv summa ületab brutopalga, on brutopalgast suurem osa viirutamata."
    );
    parts.push(
      "Kodanikupalga tulbas näitab vahet kehtiva korraga võrreldes roheline või punane osa: roheline tähendab, et leibkonnale jääb kodanikupalgaga kätte rohkem kui kehtiva korra järgi, " +
        "punane, et vähem. Brutopalga sisse jääv vahe on samuti viirutatud, brutopalgast suurem osa mitte. Paremal on vahe eurodes kuus."
    );
    if (s.wageMode === "edge") {
      parts.push(
        "Valikuga „piir ± summa“ jääb nulliga iga leibkonnale kodanikupalgaga kätte sama palju kui kehtiva korra järgi. " +
          "Piirist kõrgema palga juures jääb kodanikupalgaga vähem kätte, madalama palga juures rohkem. Nooltega saab palka nihutada " + eurText(OFFSET_STEP) + " kaupa."
      );
    }
    return parts;
  }

  function describe(m) {
    var p = m.p;
    var s = m.s;
    var parts = [];
    var model = "Aasta " + p.year + ". Kodanikupalk " + plainAmount(p.ubiNominal) + " €";
    if (p.childSeparate) model += " (laps " + plainAmount(p.childUbiEach) + " €)";
    model += p.scenario === 2
      ? "; ühtlane tulumaks " + percentText(p.f) + " kogu brutotulult."
      : "; ühtekuuluvusmaks " + percentText(p.a) + " kogu brutotulult, tulumaks endisel kujul.";
    parts.push(model);
    if (s.compare) {
      parts = parts.concat(describeCompare(m));
    } else {
      parts = parts.concat(describeThreshold(m));
    }
    return parts.concat(describeCommon(m)).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
  }

  // Piiri joonise selgitus: mida tulp tähendab ja miks piir on selline
  function describeThreshold(m) {
    var p = m.p;
    var s = m.s;
    var parts = [];
    parts.push(
      "Tulp näitab brutopalka" + (s.household ? " (töötavate leibkonnaliikmete palk kokku)" : " töötava täiskasvanu kohta") +
        ", millest allpool on leibkonna netotulu kodanikupalgaga suurem kui kehtiva korra järgi. " +
        "Kahe töötava vanemaga peres on mõlemal sama palk. Eeldame, et mittetöötav vanem kehtivas süsteemis mingit toetust ei saa. Kodanikupalga korral saab ta täiskasvanu kodanikupalga."
    );
    parts.push(
      p.scenario === 2
        ? "Variandis 2 asendab ühtlane tulumaks senise tulumaksu koos maksuvaba tuluga. Kahe töötajaga pere kaotab kaks maksuvaba tuluosa, ühe töötajaga pere ühe, seepärast on kahe töötajaga pere piir (leibkonna palgana kokku) madalam."
        : "Variandis 1 jääb senine tulumaks alles. Ühe ja kahe töötajaga peres on tulumaks erinev (üks või kaks maksuvaba tuluosa), aga kummaski peres on see mõlemas süsteemis sama, seega piiri see ei mõjuta. " +
          "Ühtekuuluvusmaks on protsent kogu brutopalgast, seepärast on leibkonna palgana kokku piir ühe ja kahe töötajaga peres sama."
    );
    return parts;
  }

  // Selgitus, mis kehtib mõlemas režiimis: kehtiv kord, lapsed, sihtrühmad, eeldused
  function describeCommon(m) {
    var p = m.p;
    var s = m.s;
    var parts = [];
    var b = CHILD_BENEFITS[p.year];
    var current = "Kehtiv kord " + p.year + ": ";
    if (b) current += "lapsetoetus " + plainAmount(b.child12) + " € (3. lapsest " + plainAmount(b.child3plus) + " €), lasterikka pere toetus " +
      plainAmount(b.large3to6) + " € (7+ last " + plainAmount(b.large7plus) + " €), ";
    current += "üksikvanema lapse toetus " + plainAmount(SINGLE_PARENT_BENEFIT[p.year] || 0) + " € ja elatisabi kuni " +
      plainAmount(MAINTENANCE_SUPPORT_MAX[p.year] || 0) + " € lapse kohta (eeldame, et eestkostjal kahe vanema eest).";
    parts.push(current);
    parts.push(
      s.alimony
        ? "Staatuseta üksikvanema kehtivas korras on arvestatud maksimaalne elatisabi " + plainAmount(MAINTENANCE_SUPPORT_MAX[p.year] || 0) + " € lapse kohta (sama valik, mis kalkulaatori diagrammi ja tabeli juures)."
        : "Staatuseta üksikvanema kehtivas korras elatisabi ei arvestata (märkeruut „Staatuseta üksikvanem saab kehtivas süsteemis maksimaalset elatisabi“)."
    );
    if (!p.childUbiOn) {
      parts.push("Lapsed pole kodanikupalga sihtrühmas: laste perehüvitised jäävad mõlemas süsteemis samaks, vahe tuleb ainult täiskasvanute kodanikupalgast ja maksudest.");
    } else {
      parts.push(
        "Kodanikupalga korral asendab lapse kodanikupalk " + (p.allowanceKept ? "" : "lapsetoetuse, ") + "üksikvanema lapse toetuse ja elatisabi; " +
          (p.allowanceKept ? "lapsetoetus säilib (lapsetoetuste kärbe pole märgitud), " : "") + "lasterikka pere toetus " +
          (p.largeKept ? "säilib (lasterikka pere toetuse kärbe pole märgitud)." : "kaob (lasterikka pere toetuse kärbe on märgitud).")
      );
    }
    if (!p.adultsTargeted) parts.push("Täiskasvanud pole kodanikupalga sihtrühmas: täiskasvanu kodanikupalk on 0 €.");
    var extras = [];
    extras.push(p.uiOn ? "töötaja töötuskindlustus arvestatud" : "töötaja töötuskindlustus arvestamata");
    extras.push(p.pensionOn ? "kogumispension arvestatud" : "kogumispension arvestamata");
    extras.push(!p.taxfreeX ? "maksuvaba tulu arvestamata" : p.year >= 2026 ? "maksuvaba tulu " + plainAmount(p.tfYear / 12) + " € kuus" : "maksuvaba tulu aastatulu järgi (maksuküür)");
    parts.push("Arvutuse eeldused kalkulaatori valikute järgi: " + extras.join(", ") + ".");
    return parts;
  }

  function eurSigned(v) {
    var r = Math.round(v);
    return (r > 0 ? "+" : r < 0 ? "−" : "") + fmt(Math.abs(r)) + "\u00a0€";
  }

  function explainHtml(m) {
    var p = m.p;
    var e = m.explain;
    var name = e.t.label ? typeLabel(e.t, m.s, false) : "1 täiskasvanu";
    var h = '<h3 class="tc-explain-title">Kuidas piir tekib: ' + esc(name) + ", " + esc(kidsLabel(e.n)) + "</h3>";
    h += '<p class="tc-explain-hint">Klõpsa diagrammi real, et näha selle leibkonna arvutust.</p>';
    if (!e.items.length) {
      h += "<p>Kodanikupalgaga ei lisandu sellele leibkonnale riigilt raha, seega jääb neile mistahes palga juures kehtiva korraga võrreldes vähem kätte.</p>";
      return h;
    }
    h += '<table class="tc-explain-table"><caption>Riigilt võrreldes kehtiva korraga, € kuus</caption><tbody>';
    e.items.forEach(function (it) {
      h += "<tr><td>" + esc(it.label) + '</td><td class="' + (it.v < 0 ? "is-less" : "is-more") + '">' + esc(eurSigned(it.v)) + "</td></tr>";
    });
    h += '<tr class="tc-explain-sum"><td>Riigilt kokku</td><td class="' + (e.gain < 0 ? "is-less" : "is-more") + '">' + esc(eurSigned(e.gain)) + "</td></tr>";
    h += "</tbody></table>";
    if (!p.childUbiOn && e.n > 0) h += "<p>Lapsed pole sihtrühmas: laste perehüvitised jäävad mõlemas süsteemis samaks ega mõjuta piiri.</p>";

    var pc = e.perChild;
    if (pc !== null) {
      var lost = pc.allowance > 0 ? [plainAmount(pc.allowance) + " € lapsetoetust"] : [];
      if (pc.singleParent > 0) lost.push(plainAmount(pc.singleParent) + " € üksikvanema lapse toetust");
      if (pc.alimony > 0) lost.push(plainAmount(pc.alimony) + " € elatisabi");
      var lostSum = pc.allowance + pc.singleParent + pc.alimony;
      var t =
        lost.length === 0
          ? "Lapsetoetus säilib kodanikupalgaga, seega lapse kodanikupalk " + plainAmount(pc.ubi) + " € lisandub senisele laste rahale tervenisti (" + eurSigned(pc.gain) + " kuus)."
          : "Esimese lapse kohta saab leibkond praegu " + lost.join(" ja ") + (lost.length > 1 ? " (kokku " + plainAmount(lostSum) + " €)" : "") +
            ". Lapse kodanikupalk " + plainAmount(pc.ubi) + " € lisab sellele " + eurSigned(pc.gain) + " kuus.";
      if (pc.gain < 0.25 * pc.ubi) {
        t += " Lapse kodanikupalk asendab peamiselt senist laste raha, seega tuleb leibkonna rahaline võit peaaegu ainult " +
          (e.t.adults === 2 ? "kahe täiskasvanu" : "täiskasvanu") + " kodanikupalgast.";
      }
      h += "<p>" + esc(t) + "</p>";
    }

    var tax;
    if (e.w === 0) {
      tax = "Riigilt ei lisandu raha, seega jääb sellele leibkonnale sõltumata palgast kehtiva korraga võrreldes vähem kätte.";
    } else if (e.w === Infinity) {
      tax = "Riigilt lisanduv raha ületab maksude vahe ka siis, kui töötaja brutopalk on " + eurText(MAX_WAGE) + ": kehtiva korraga võrreldes jääb rohkem kätte.";
    } else if (!isFinite(e.w)) {
      tax = "";
    } else if (p.scenario === 2) {
      tax = "Ühtlane tulumaks " + percentText(p.f) + " asendab senise tulumaksu" + (e.tf > 0 ? " ja maksuvaba tulu" : "") +
        ", seega on töötaja maksud kodanikupalgaga suuremad ja vahe kasvab palgaga. Töötaja brutopalga " + eurText(e.w) +
        " juures on lisamaks " + eurText(e.taxPerEarner) + (e.t.earners === 2 ? " töötaja kohta, kahe peale " + eurText(2 * e.taxPerEarner) : "") +
        ". See on sama suur kui riigilt lisanduv raha: allpool seda palka jääb leibkonnale kodanikupalgaga rohkem kätte, ülalpool vähem kui kehtiva korra järgi.";
    } else {
      var hh = e.w * e.t.earners;
      tax = "Ühtekuuluvusmaks võtab iga brutopalga euro pealt " + (p.a * 100).toFixed(2).replace(".", ",") + " senti (tulumaks jääb mõlemas süsteemis samaks). " +
        "Riigilt lisanduv raha " + eurText(e.gain) + " kulub maksuna ära leibkonna brutopalga " + fmt(e.gain) + " / " + percentText(p.a) + " = " + eurText(hh) +
        " juures" + (e.t.earners === 2 ? " (2 × " + eurText(e.w) + ")" : "") + ". Allpool seda palka jääb leibkonnale kodanikupalgaga rohkem kätte, ülalpool vähem kui kehtiva korra järgi.";
      if (pc !== null) {
        tax += " Iga laps nihutab piiri umbes " + eurSigned(pc.gain / p.a) + " võrra (" + fmt(pc.gain) + " / " + percentText(p.a) + ").";
        var large = getChildBenefits(p.year, 3).largeFamily;
        if (!p.largeKept && large > 0) {
          tax += " Kolmanda lapsega kaob lasterikka pere toetus " + plainAmount(large) + " €, mis langetab piiri umbes " + eurText(large / p.a) +
            " võrra (" + plainAmount(large) + " / " + percentText(p.a) + ").";
        }
      }
    }
    if (tax) h += "<p>" + esc(tax) + "</p>";
    return h.replace(/(\d) (€|%)/g, "$1\u00a0$2"); // summa ja ühik samale reale
  }

  // Võrdlusrežiimis valitud rea kahe süsteemi tabel (#tc-explain algusesse)
  function compareHtml(m) {
    var c = m.compare;
    if (c === null) return "";
    var e = m.explain;
    var name = e.t.label ? typeLabel(e.t, m.s, false) : "1 täiskasvanu";
    var h = '<h3 class="tc-explain-title">Võrdlus: ' + esc(name) + ", " + esc(kidsLabel(e.n)) + "</h3>";
    h += '<p class="tc-explain-hint">' + esc("Brutopalk " + eurText(c.W) + " töötava täiskasvanu kohta" + (e.t.earners === 2 ? " (mõlemal vanemal)" : "") +
      ". Summad € kuus kogu leibkonna kohta. Klõpsa diagrammi real, et näha selle leibkonna arvutust.") + "</p>";
    var dr = Math.round(c.diff);
    h += "<p>" + esc(
      dr === 0
        ? "Selle palga juures jääb leibkonnale kodanikupalgaga kätte sama palju kui kehtiva korra järgi."
        : "Selle palga juures jääb leibkonnale kodanikupalgaga kätte " + eurText(Math.abs(c.diff)) + " kuus " + (dr > 0 ? "rohkem" : "vähem") + " kui kehtiva korra järgi."
    ) + "</p>";
    function cell(v, signed) {
      var r = Math.round(v);
      var cls = !signed || r === 0 ? "" : r > 0 ? ' class="is-more"' : ' class="is-less"';
      return "<td" + cls + ">" + esc(signed ? eurSigned(v) : (r < 0 ? "−" : "") + eurText(Math.abs(v))) + "</td>";
    }
    var rows = [
      ["Brutopalk", c.cur.G, c.ubi.G, null],
      ["Maksud ja maksed", -c.cur.T, -c.ubi.T, c.cur.T - c.ubi.T],
      ["Tööandjalt kätte", c.cur.E, c.ubi.E, c.ubi.E - c.cur.E],
      ["Riigilt", c.cur.B, c.ubi.B, c.ubi.B - c.cur.B],
    ];
    h += '<table class="tc-explain-table tc-compare-table"><thead><tr><td></td><th scope="col">Kehtiv</th><th scope="col">Kodanikupalgaga</th><th scope="col">Vahe kehtivaga</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      h += "<tr><td>" + esc(r[0]) + "</td>" + cell(r[1]) + cell(r[2]) + (r[3] === null ? "<td></td>" : cell(r[3], true)) + "</tr>";
    });
    h += '<tr class="tc-explain-sum"><td>Kättesaadav kokku</td>' + cell(c.cur.A) + cell(c.ubi.A) + cell(c.diff, true) + "</tr></tbody></table>";
    var notes = [];
    [["Kehtiva korra järgi", c.cur], ["Kodanikupalgaga", c.ubi]].forEach(function (pair) {
      var x = pair[1];
      if (!(x.B > 0) || !(x.T > 0)) return;
      var covered = Math.min(x.B, x.T);
      var t = pair[0] + " katab riigilt saadav " + eurText(covered) + " maksudest (viirutatud osa)";
      t += x.A > x.G ? " ja kättesaadav summa on brutopalgast " + eurText(x.A - x.G) + " suurem." : ".";
      notes.push(t);
    });
    notes.forEach(function (t) { h += "<p>" + esc(t) + "</p>"; });
    return h.replace(/(\d) (€|%)/g, "$1\u00a0$2");
  }

  function explainBox() {
    var box = el("tc-explain");
    if (box !== null) return box;
    var chart = el("tc-chart");
    if (chart === null) return null;
    box = document.createElement("div"); // vana mooduli HTML: lisa lahtikirjutuse ala joonise järele
    box.id = "tc-explain";
    box.className = "tc-explain";
    box.setAttribute("aria-live", "polite");
    chart.parentNode.insertBefore(box, chart.nextSibling);
    return box;
  }

  /* ----- JOONISTAMINE ----- */
  function layoutFor(box) {
    var w = box.clientWidth;
    if (!(w > 0)) return LAYOUTS[lastLayout]; // peidetud vahekaardil: jäta eelmine paigutus
    lastLayout = w >= WIDE_MIN_PX ? "wide" : "compact";
    return LAYOUTS[lastLayout];
  }

  // Kirjutab sildi üle ainult siis, kui eestikeelne algtekst muutub; muidu jääks Google'i tõlge iga joonistusega ära
  function syncTypeLabels(s) {
    TYPES.forEach(function (t) {
      var span = document.querySelector('[data-tc-type-label="' + t.id + '"]');
      if (span === null) return;
      var label = typeLabel(t, s, false);
      var source = span.getAttribute("data-tc-source");
      if (source === null) source = span.textContent; // esimene kord: lehe HTML-i tekst
      if (label !== source) span.textContent = label;
      span.setAttribute("data-tc-source", label);
    });
  }

  // Võrdluse valikute nähtavus (ainult hidden/disabled, tekste ei kirjutata üle, et Google'i tõlge jääks alles)
  function syncCompareControls(s) {
    var opts = el("tc-compare-opts");
    if (opts !== null) opts.hidden = !s.compare;
    var own = el("tc-own-box");
    if (own !== null) own.hidden = !(s.compare && s.wageMode === "own");
    var off = el("tc-offset-box");
    if (off !== null) off.hidden = !(s.compare && s.wageMode === "edge");
    var unit = el("tc-unit");
    if (unit !== null) unit.disabled = s.compare;
  }

  function stepOffset(dir) {
    var input = el("tc-offset");
    if (input === null) return;
    var v = num(input.value);
    input.value = String((isFinite(v) ? v : 0) + dir * OFFSET_STEP);
    draw(false);
  }

  function draw(force) {
    var box = el("tc-chart");
    if (box === null || lastParams === null) return;
    var s = readSettings();
    syncTypeLabels(s);
    var L = layoutFor(box);
    var signature = JSON.stringify([lastParams, s, L.name, selected]);
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    var p = lastParams;
    var desc = el("tc-desc");
    var summary = el("tc-summary");
    if (!(isFinite(p.a) && isFinite(p.f) && isFinite(p.itr))) {
      box.innerHTML = '<p class="tc-empty">Maksumäärad pole veel arvutatud.</p>';
      if (desc !== null) desc.innerHTML = "";
      if (summary !== null) setHidden(summary, true);
      return;
    }
    var m = buildModel(p, s);
    box.innerHTML = !m.groups.length
      ? '<p class="tc-empty">Vali vähemalt üks leibkonnatüüp.</p>'
      : s.compare
        ? buildCompareSvg(m, COMPARE_LAYOUTS[L.name])
        : buildSvg(m, L);
    syncCompareControls(s);
    var legend = el("tc-legend");
    if (legend !== null) legend.hidden = !s.compare;
    var ex = explainBox();
    if (ex !== null) ex.innerHTML = (s.compare ? compareHtml(m) : "") + explainHtml(m);
    if (desc !== null) desc.innerHTML = describe(m);
    if (summary !== null) {
      var sent = summarySentence(m);
      summary.textContent = sent.text;
      summary.className = "tc-summary " + sent.cls + (sent.text ? "" : " d-none");
    }
  }

  function bind() {
    if (bound) return;
    var root = el("threshold-chart-module");
    if (root === null) return;
    bound = true;
    root.addEventListener("change", function (e) {
      if (e.target && e.target.id === "tc-alimony" && typeof setAlimonyMax === "function") {
        setAlimonyMax(e.target.checked === true); // ühine valik kalkulaatori märkeruuduga #alimony_x; wageCalc joonistab ka piiri
      } else if (e.target && e.target.closest && e.target.closest(".tc-controls")) draw(false);
    });
    // Summa lahtrid: joonista ka trükkimise ajal; nooled nihutavad piiri OFFSET_STEP euro kaupa
    root.addEventListener("input", function (e) {
      var id = e.target && e.target.id;
      if (id === "tc-own" || id === "tc-offset") draw(false);
    });
    root.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-tc-step]") : null;
      if (b !== null) stepOffset(Number(b.getAttribute("data-tc-step")) || 0);
    });
    var box = el("tc-chart");
    function pickRow(e) {
      var row = e.target && e.target.closest ? e.target.closest(".tc-row") : null;
      if (row === null) return false;
      selected = { type: row.getAttribute("data-type"), n: parseInt(row.getAttribute("data-n"), 10) };
      draw(false);
      var again = box.querySelector('.tc-row[data-type="' + selected.type + '"][data-n="' + selected.n + '"]');
      if (again !== null && e.type === "keydown" && again.focus) again.focus();
      return true;
    }
    if (box !== null) {
      box.addEventListener("click", pickRow);
      box.addEventListener("keydown", function (e) {
        if ((e.key === "Enter" || e.key === " ") && pickRow(e)) e.preventDefault();
      });
    }
    if (typeof ResizeObserver === "function" && box !== null) {
      observer = new ResizeObserver(function () {
        var before = lastLayout;
        var L = layoutFor(box);
        if (L.name !== before) draw(false);
      });
      observer.observe(box);
    }
  }

  // Kutsutakse wageCalc()-ist pärast applyHousehold()-i
  function renderThresholdChart(c) {
    if (el("tc-chart") === null) return;
    bind();
    try {
      lastParams = readParams(c);
    } catch (e) {
      lastParams = null; // vana HTML (nt mõni väli puudub): ära lõhu ülejäänud arvutust
      return;
    }
    draw(false);
  }

  // Vahekaardi avamisel (15. osa): joonista uuesti õige laiusega
  function refreshThresholdChart() {
    draw(false);
  }

  window.renderThresholdChart = renderThresholdChart;
  window.refreshThresholdChart = refreshThresholdChart;
  // Testimiseks ja konsoolis kontrollimiseks: piir ühe leibkonna kohta viimase arvutuse parameetritega
  window.thresholdFor = function (typeId, children, options) {
    if (lastParams === null) return NaN;
    var t = TYPES.filter(function (x) { return x.id === typeId; })[0];
    if (!t) return NaN;
    var s = readSettings();
    if (options && options.alimony !== undefined) s.alimony = options.alimony;
    return threshold(lastParams, t, children, s);
  };
  // Võrdlusrežiimi summad ja tulba lõigud palga W juures (töötaja kohta)
  window.thresholdCompareFor = function (typeId, children, W, options) {
    if (lastParams === null) return null;
    var t = TYPES.filter(function (x) { return x.id === typeId; })[0];
    if (!t) return null;
    var s = readSettings();
    if (options && options.alimony !== undefined) s.alimony = options.alimony;
    var c = systems(lastParams, t, children, s, W);
    c.segments = { cur: compareSegments(c.cur, null), ubi: compareSegments(c.ubi, c.cur.A) };
    return c;
  };
})();


/* ---------------------------------------------------------------------------
 * 15. TULEMUSE VAHEKAARDID (moodul "KalkulaatorV3-vahekaardid" failis osad/06-vahekaardid.phtml)
 *
 *   Vahekaartide moodul on positsioonis tulemuste tabeli mooduli "KalkulaatorV3M (3)" ja piiri mooduli
 *   "KalkulaatorV3M (piir)" järel. initResultTabs() tõstab mõlema mooduli sisu (kõik sõlmed alates mooduli
 *   algusmarkerist kuni lõpumarkerini, k.a markerid) oma vahekaardile. Esimesena on avatud tulemuste tabel.
 *   Kui markerit pole (nt toimetaja eemaldas kommentaarid), otsitakse mooduli põhielement data-fallback
 *   id järgi (selle lähim .result-container). Kui mooduli sisu juba on vahekaardil (nt {loadposition} paigutas
 *   mooduli sinna), ei tõsteta midagi. Leidmata mooduli vahekaart peidetakse; kui alles jääb üks, peidetakse riba.
 *   Tühjaks jäänud mooduli ümbris (Joomla mooduli stiil, nt .card koos pealkirjaga) peidetakse.
 *   Vahekaardi vahetamisel saadetakse aknale "resize" (Google Charts joonistab sektordiagrammid uuesti) ja
 *   piiri diagramm joonistatakse õige laiusega.
 * ------------------------------------------------------------------------- */
(function () {
  "use strict";

  function key(s) {
    return String(s).replace(/\s+/g, "");
  }

  // Mooduli algus- ja lõpumarker (HTML-kommentaarid) dokumendis
  function findMarkers(name) {
    var want = key(name);
    var start = null;
    var end = null;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT, null);
    var node;
    while ((node = walker.nextNode())) {
      var k = key(node.data);
      if (start === null && k === want) start = node;
      else if (start !== null && k === "Lõpp:" + want) {
        end = node;
        break;
      }
    }
    return start !== null && end !== null && start.parentNode === end.parentNode ? { start: start, end: end } : null;
  }

  function isBlank(elm) {
    for (var c = elm.firstChild; c !== null; c = c.nextSibling) {
      if (c.nodeType === 1 && !/^H[1-6]$/.test(c.nodeName) && !isBlank(c)) return false;
      if (c.nodeType === 3 && c.data.trim() !== "") return false;
    }
    return true;
  }

  // Peidab tühjaks jäänud mooduli ümbrise (kuni 3 taset), kuid mitte vahekaartide moodulit ennast
  function hideEmptyHost(host, root) {
    var hide = null;
    for (var i = 0; i < 3 && host !== null && host !== document.body; i++) {
      if (host.contains(root) || !isBlank(host)) break;
      hide = host;
      host = host.parentElement;
    }
    if (hide !== null) hide.style.display = "none";
  }

  function fillPane(pane, root) {
    var name = pane.getAttribute("data-module");
    var markers = name ? findMarkers(name) : null;
    if (markers !== null && pane.contains(markers.start)) return true; // juba vahekaardil
    var host = null;
    if (markers !== null) {
      host = markers.start.parentElement;
      var nodes = [];
      for (var n = markers.start; n !== null; n = n.nextSibling) {
        nodes.push(n);
        if (n === markers.end) break;
      }
      nodes.forEach(function (x) { pane.appendChild(x); });
    } else {
      var id = pane.getAttribute("data-fallback");
      var inner = id ? document.getElementById(id) : null;
      if (inner === null) return false;
      var block = inner.closest(".result-container") || inner;
      if (pane.contains(block)) return true;
      host = block.parentElement;
      pane.appendChild(block);
    }
    if (host !== null) hideEmptyHost(host, root);
    return true;
  }

  function initResultTabs(rootId) {
    var root = document.getElementById(rootId);
    if (root === null) return;
    var tabs = Array.prototype.slice.call(root.querySelectorAll("[data-result-tab]"));
    var available = [];
    tabs.forEach(function (tab) {
      var pane = document.getElementById(tab.getAttribute("aria-controls"));
      var ok = pane !== null && fillPane(pane, root);
      if (ok) available.push(tab);
      else {
        tab.hidden = true;
        if (pane !== null) pane.hidden = true;
      }
    });
    var nav = root.querySelector(".result-tabs-nav");
    if (nav !== null && available.length < 2) nav.hidden = true;
    if (available.length === 0) return;

    function select(tab, focus) {
      available.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        t.classList.toggle("active", on);
        var pane = document.getElementById(t.getAttribute("aria-controls"));
        if (pane !== null) pane.hidden = !on;
      });
      if (focus) tab.focus();
      try {
        window.dispatchEvent(new Event("resize"));
      } catch (e) {
        /* vana brauser: diagrammid joonistuvad järgmisel akna muutusel */
      }
      if (typeof window.refreshThresholdChart === "function") window.refreshThresholdChart();
    }

    available.forEach(function (tab) {
      tab.addEventListener("click", function () {
        select(tab, false);
      });
      tab.addEventListener("keydown", function (event) {
        var i = available.indexOf(tab);
        var next = -1;
        if (event.key === "ArrowRight") next = (i + 1) % available.length;
        else if (event.key === "ArrowLeft") next = (i - 1 + available.length) % available.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = available.length - 1;
        if (next === -1) return;
        event.preventDefault();
        select(available[next], true);
      });
    });
    // Algseis: esimene saadaolev vahekaart (tulemuste tabel); "resize" pole siin vajalik
    available.forEach(function (t, i) {
      var on = i === 0;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      t.classList.toggle("active", on);
      var pane = document.getElementById(t.getAttribute("aria-controls"));
      if (pane !== null) pane.hidden = !on;
    });
  }

  window.initResultTabs = initResultTabs;
})();
