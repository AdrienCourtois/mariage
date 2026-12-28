/**
 * Relie la page cagnotte à cette feuille Google.
 * À coller dans la feuille : Extensions > Apps Script. Copie de référence : feuille.gs.
 *
 * Le site ne reçoit que le total par activité. Les noms et les messages restent dans la feuille.
 * @OnlyCurrentDoc
 */
var ONGLET = "Participations";
var FIXES = ["Reçu", "Date", "Nom", "Message", "Moyen", "Total", "Réf"];
// Mêmes identifiants, même ordre que les activités de src/config.js
var ACTIVITES = ["pilatus", "colonnade", "hotel-lucerne", "first", "hotel-grindelwald", "gornergrat",
  "prato-borni", "hotel-zermatt", "decotterd", "hotel-montreux", "spa", "voyage"];

function feuille() {
  var classeur = SpreadsheetApp.getActiveSpreadsheet();
  var f = classeur.getSheetByName(ONGLET);
  if (f) return f;
  f = classeur.insertSheet(ONGLET, 0);
  f.getRange(1, 1, 1, FIXES.length + ACTIVITES.length).setValues([FIXES.concat(ACTIVITES)])
    .setFontWeight("bold").setBackground("#1e2450").setFontColor("#f5f1e6");
  f.setFrozenRows(1);
  f.setColumnWidth(1, 60);
  f.setColumnWidth(3, 170);
  f.setColumnWidth(4, 420);
  f.getRange("D:D").setWrap(true);
  f.getRange("B:B").setNumberFormat("dd/mm/yyyy hh:mm");
  f.getRange(1, 6, f.getMaxRows(), 1).setNumberFormat("0 €");
  f.hideColumns(7);
  return f;
}

function totaux(f) {
  var t = {}, n = f.getLastRow() - 1;
  ACTIVITES.forEach(function (id) { t[id] = 0; });
  if (n > 0) {
    f.getRange(2, FIXES.length + 1, n, ACTIVITES.length).getValues().forEach(function (ligne) {
      ligne.forEach(function (v, i) { t[ACTIVITES[i]] += Number(v) || 0; });
    });
  }
  return t;
}

function reponse(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Un texte qui commence par = + - @ serait lu comme une formule
function texte(v, max) {
  var s = String(v || "").trim().slice(0, max);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}

function doGet() {
  return reponse({ ok: true, totaux: totaux(feuille()) });
}

function doPost(e) {
  var verrou = LockService.getScriptLock();
  try {
    var d = JSON.parse(e.postData.contents);
    var nom = texte(d.nom, 80), ref = String(d.ref || "").replace(/[^a-z0-9]/gi, "").slice(0, 40);
    var montants = ACTIVITES.map(function (id) {
      var m = Math.round(Number((d.choix || {})[id]) || 0);
      return m > 0 && m <= 20000 ? m : "";
    });
    var somme = montants.reduce(function (s, m) { return s + (m || 0); }, 0);
    if (!nom || !ref || !somme) return reponse({ ok: false, erreur: "incomplet" });

    verrou.waitLock(20000);
    var f = feuille(), n = f.getLastRow() - 1;
    // Même référence = nouvel essai après une coupure réseau : on remplace la ligne au lieu de compter deux fois
    var refs = n > 0 ? f.getRange(2, 7, n, 1).getValues().map(function (l) { return String(l[0]); }) : [];
    var deja = refs.indexOf(ref);
    var ligne = deja >= 0 ? deja + 2 : f.getLastRow() + 1;
    if (ligne > f.getMaxRows()) f.insertRowAfter(f.getMaxRows());
    f.getRange(ligne, 2, 1, FIXES.length - 1 + ACTIVITES.length).setValues([
      [new Date(), nom, texte(d.message, 1500), d.moyen === "wero" ? "Wero" : "Virement", somme, ref].concat(montants)
    ]);
    if (deja < 0) f.getRange(ligne, 1).insertCheckboxes();
    SpreadsheetApp.flush();
    return reponse({ ok: true, totaux: totaux(f) });
  } catch (err) {
    return reponse({ ok: false, erreur: "technique" });
  } finally {
    verrou.releaseLock();
  }
}
