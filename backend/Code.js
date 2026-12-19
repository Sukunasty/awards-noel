// AWARDS DU DÎNER DE NOËL — Backend (Google Apps Script)
// Les jurés n'ont jamais accès au Sheet : l'app leur renvoie uniquement leurs propres notes.
// Le classement n'est renvoyé qu'avec le CODE_MC (onglet « Paramètres »).
// La page Révélation (…/#ecran) ne reçoit que l'étape que le maître de cérémonie vient de déclencher.

var ONGLETS = { PARAM: 'Paramètres', JURES: 'Jurés', CONVIVES: 'Convives', JEUX: 'Jeux', NOTES: 'Notes' };

var CONVIVES_INITIAUX = ['ALAN', 'ALIDA', 'ANGE KOBE', 'ANGELA', 'ANNE GRACE', 'ARNAUD', 'BRIGITTE', 'DAOUDA', 'DAVIS',
  'DJENEBOU', 'ERIC KOFFI', 'HERMENCE', 'ILLMANE', 'JEAN MARTIAL', 'JEAN ROLAND', 'JEAN-MARC', 'JEFFROY', 'JOEL KADJO',
  'JOSIANE', 'JOSY-ANN', 'JUDICAEL', 'KAFUI', 'KARAM', 'KONE ZIE', 'LAMINE', 'LAURA', 'LAURINE', 'LORENE', 'MANSARAH',
  'MARILYNE', 'MODESTE', 'MURIELLE', 'OUMAR KONE', 'OUMOU', 'OUSMANE', 'REGINALD', 'URSULA'];
var JURES_INITIAUX = ['JEAN-MARC', 'JOSY-ANN', 'LAURINE', 'OUMAR KONE'];
var JEUX_INITIAUX = [
  ['Awards Secret Santa', 'Passion;Centre d\'intérêt;Trait de caractère;Originalité'],
  ['Awards Tenue', 'Élégance;Créativité;Audace;Cohérence']
];
var NOTE_MIN = 1, NOTE_MAX = 5, CRITERES_MAX = 6;

/* ---------- Installation (à lancer une fois depuis l'éditeur) ---------- */

function installer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  function creer(nom, entetes, lignes) {
    var s = ss.getSheetByName(nom);
    if (!s) s = ss.insertSheet(nom);
    var v = s.getDataRange().getValues();
    var vide = v.length <= 1 && !v[0].some(function (c) { return c !== '' && c !== null; });
    if (!vide) return;
    var tout = [entetes].concat(lignes || []);
    s.getRange(1, 1, tout.length, entetes.length).setValues(tout);
    s.getRange(1, 1, 1, entetes.length).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  creer(ONGLETS.PARAM, ['Clé', 'Valeur'], [['CODE_MC', code_(6)], ['REVELATION', '{}']]);
  creer(ONGLETS.JURES, ['Nom', 'PIN'], JURES_INITIAUX.map(function (n) { return [n, code_(4)]; }));
  creer(ONGLETS.CONVIVES, ['Nom'], CONVIVES_INITIAUX.map(function (n) { return [n]; }));
  creer(ONGLETS.JEUX, ['ID', 'Nom', 'Critères (séparés par ;)', 'Ouvert (OUI/NON)', 'Ordre', 'Départage de (ID)', 'Candidats (séparés par ;)', 'Règles'],
    JEUX_INITIAUX.map(function (j, i) { return ['J' + (i + 1), j[0], j[1], 'OUI', i + 1, '', '', '']; }));
  creer(ONGLETS.NOTES, ['Horodatage', 'ID jeu', 'Jeu', 'Juré', 'Convive', 'Notes', 'Total', 'Max'], []);
  var f1 = ss.getSheetByName('Feuille 1'); if (f1 && ss.getSheets().length > 1) ss.deleteSheet(f1);
  return 'Installation terminée. Les codes sont dans les onglets Paramètres et Jurés.';
}

/* ---------- Point d'entrée web ---------- */

function doPost(e) {
  var sortie;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    sortie = traiter(req);
  } catch (err) {
    sortie = { ok: false, erreur: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(sortie)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'API Awards opérationnelle' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function traiter(req) {
  oublier_();
  var a = String(req.action || '');
  if (a === 'init') return init_();
  if (a === 'ecran') return ecran_();
  if (a === 'connexion') { var j = jure_(req); return { ok: true, jure: j, notes: notesDe_(j) }; }
  if (a === 'noter') return avecVerrou_(function () { return noter_(req); });
  if (a.indexOf('mc_') === 0) {
    verifMC_(req.code);
    if (a === 'mc_connexion') return { ok: true };
    if (a === 'mc_etat') return etatMC_();
    if (a === 'mc_regie') return avecVerrou_(function () { return regie_(req); });
    if (a === 'mc_jeu_ajouter') return avecVerrou_(function () { return jeuAjouter_(req); });
    if (a === 'mc_jeu_modifier') return avecVerrou_(function () { return jeuModifier_(req); });
    if (a === 'mc_jeu_supprimer') return avecVerrou_(function () { return jeuSupprimer_(req); });
    if (a === 'mc_departage') return avecVerrou_(function () { return departage_(req); });
    if (a === 'mc_effacer_repetition') return avecVerrou_(function () { return effacerRepetition_(); });
  }
  throw new Error('Action inconnue');
}

/* ---------- Lecture ---------- */

function onglet_(nom) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nom);
  if (!s) throw new Error('Onglet « ' + nom + ' » introuvable : lancez la fonction installer.');
  return s;
}
function lignes_(nom) {
  var v = onglet_(nom).getDataRange().getValues();
  v.shift();
  return v.filter(function (r) { return r.some(function (c) { return c !== '' && c !== null; }); });
}
function txt_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function cle_(v) { return txt_(v).toUpperCase().replace(/\s+/g, ' '); }
function oui_(v) { return /^(OUI|O|X|1|TRUE|VRAI|YES)$/i.test(txt_(v)); }
function code_(n) { var s = ''; for (var i = 0; i < n; i++) s += Math.floor(Math.random() * 10); if (s[0] === '0') s = '7' + s.slice(1); return s; }

function jures_() { return lignes_(ONGLETS.JURES).map(function (r) { return { nom: txt_(r[0]), pin: txt_(r[1]) }; }).filter(function (j) { return j.nom; }); }
function convives_() {
  var vus = {};
  return lignes_(ONGLETS.CONVIVES).map(function (r) { return txt_(r[0]); })
    .filter(function (n) { var k = cle_(n); if (!n || vus[k]) return false; vus[k] = 1; return true; });
}
function jeux_() {
  return lignes_(ONGLETS.JEUX).map(function (r, i) {
    return {
      id: txt_(r[0]), nom: txt_(r[1]),
      criteres: txt_(r[2]).split(';').map(txt_).filter(String),
      ouvert: oui_(r[3]), ordre: Number(r[4]) || (i + 1), ligne: i + 2,
      parent: txt_(r[5]), candidats: txt_(r[6]).split(';').map(txt_).filter(String), regles: txt_(r[7])
    };
  }).filter(function (j) { return j.id && j.nom; }).sort(function (a, b) { return a.ordre - b.ordre; });
}
function notes_() {
  return lignes_(ONGLETS.NOTES).map(function (r, i) {
    return {
      ligne: i + 2, jeu: txt_(r[1]), jure: txt_(r[3]), convive: txt_(r[4]),
      notes: txt_(r[5]).split(';').map(Number), total: Number(r[6]), max: Number(r[7])
    };
  });
}
function sansLigne_(j) { return { id: j.id, nom: j.nom, criteres: j.criteres, ouvert: j.ouvert, parent: j.parent, candidats: j.candidats, regles: j.regles }; }

/* ---------- Jurés ---------- */

function init_() {
  var jures = jures_().map(function (j) { return j.nom; });
  var estJure = {}; jures.forEach(function (n) { estJure[cle_(n)] = 1; });
  return {
    ok: true,
    jures: jures,
    convives: convives_().map(function (n) { return { nom: n, jure: !!estJure[cle_(n)] }; }),
    jeux: jeux_().filter(function (j) { return j.ouvert; }).map(sansLigne_)
  };
}

function jure_(req) {
  var j = jures_().filter(function (x) { return cle_(x.nom) === cle_(req.jure); })[0];
  if (!j || !j.pin || txt_(req.pin) !== j.pin) throw new Error('Prénom ou code PIN incorrect.');
  return j.nom;
}

function notesDe_(jure) {
  return notes_().filter(function (n) { return cle_(n.jure) === cle_(jure); })
    .map(function (n) { return { jeu: n.jeu, convive: n.convive, notes: n.notes }; });
}

function noter_(req) {
  var jure = jure_(req);
  var jeu = jeux_().filter(function (j) { return j.id === txt_(req.jeu); })[0];
  if (!jeu) throw new Error('Ce jeu n\'existe plus.');
  if (!jeu.ouvert) throw new Error('Les votes de « ' + jeu.nom + ' » sont clos.');
  var convive = convives_().filter(function (c) { return cle_(c) === cle_(req.convive); })[0];
  if (!convive) throw new Error('Convive inconnu.');
  if (cle_(convive) === cle_(jure)) throw new Error('Un juré ne peut pas se noter lui-même.');
  if (jeu.candidats.length && !jeu.candidats.some(function (c) { return cle_(c) === cle_(convive); }))
    throw new Error(convive + ' ne participe pas à ce départage.');
  var n = req.notes;
  if (!Array.isArray(n) || n.length !== jeu.criteres.length) throw new Error('Il faut une note par critère.');
  n = n.map(Number);
  if (n.some(function (x) { return !(x >= NOTE_MIN && x <= NOTE_MAX && Math.round(x) === x); }))
    throw new Error('Chaque note doit être comprise entre ' + NOTE_MIN + ' et ' + NOTE_MAX + '.');
  var total = n.reduce(function (a, b) { return a + b; }, 0);
  var ligne = [new Date(), jeu.id, jeu.nom, jure, convive, n.join(';'), total, NOTE_MAX * n.length];
  var exist = notes_().filter(function (x) { return x.jeu === jeu.id && cle_(x.jure) === cle_(jure) && cle_(x.convive) === cle_(convive); })[0];
  var s = onglet_(ONGLETS.NOTES);
  if (exist) s.getRange(exist.ligne, 1, 1, ligne.length).setValues([ligne]);
  else s.appendRow(ligne);
  return { ok: true, notes: notesDe_(jure) };
}

/* ---------- Maître de cérémonie ---------- */

function verifMC_(code) {
  var p = lignes_(ONGLETS.PARAM).filter(function (r) { return cle_(r[0]) === 'CODE_MC'; })[0];
  if (!p || !txt_(p[1]) || txt_(code) !== txt_(p[1])) throw new Error('Code maître de cérémonie incorrect.');
}

function resultatsJeu_(jeu, notes, jures) {
  var estJure = {}; jures.forEach(function (j) { estJure[cle_(j.nom)] = 1; });
  var parConvive = {};
  notes.filter(function (n) { return n.jeu === jeu.id; }).forEach(function (n) {
    var k = cle_(n.convive);
    (parConvive[k] = parConvive[k] || { convive: n.convive, liste: [] }).liste.push(n);
  });
  var lignes = Object.keys(parConvive).map(function (k) {
    var l = parConvive[k].liste, nb = l.length, nc = jeu.criteres.length;
    var moy = l.reduce(function (a, n) { return a + n.total; }, 0) / nb;
    var parCritere = [];
    for (var c = 0; c < nc; c++) parCritere.push(l.reduce(function (a, n) { return a + (n.notes[c] || 0); }, 0) / nb);
    return {
      convive: parConvive[k].convive, moyenne: Math.round(moy * 100) / 100, max: NOTE_MAX * nc,
      parCritere: parCritere.map(function (x) { return Math.round(x * 100) / 100; }),
      nb: nb, attendu: jures.length - (estJure[k] ? 1 : 0),
      jures: l.map(function (n) { return n.jure; })
    };
  }).sort(function (a, b) { return b.moyenne - a.moyenne || a.convive.localeCompare(b.convive); });
  var rang = 0, prec = null;
  lignes.forEach(function (r, i) { if (r.moyenne !== prec) { rang = i + 1; prec = r.moyenne; } r.rang = rang; });
  return lignes;
}

var GLOBAL = 'GLOBAL';
var NOM_GLOBAL = 'La grande révélation';

function memeEnsemble_(a, b) {
  if (a.length !== b.length) return false;
  var k = a.map(cle_).sort().join('|');
  return k === b.map(cle_).sort().join('|');
}

// Classement global de la soirée : cumul des scores ramenés sur 20 dans chaque jeu (hors jeux de départage).
function resultatsGlobal_(ctx) {
  var acc = {};
  ctx.jeux.filter(function (j) { return !j.parent; }).forEach(function (jeu) {
    resultatsJeu_(jeu, ctx.notes, ctx.jures).forEach(function (r) {
      var k = cle_(r.convive), a = acc[k] = acc[k] || { convive: r.convive, total: 0, jeux: 0 };
      a.total += r.moyenne / r.max * 20; a.jeux++;
    });
  });
  return Object.keys(acc).map(function (k) {
    var a = acc[k];
    return { convive: a.convive, moyenne: Math.round(a.total * 100) / 100, max: 0, unite: 'pts', nbJeux: a.jeux, parCritere: [], nb: 0, attendu: 0, jures: [] };
  }).sort(function (a, b) { return b.moyenne - a.moyenne || a.convive.localeCompare(b.convive); });
}

// Applique les jeux de départage : un groupe d'ex æquo est trié par le classement du jeu de départage
// dont les candidats sont exactement ce groupe (le plus récent s'il y en a plusieurs).
function classer_(id, base, ctx) {
  var groupes = [];
  base.forEach(function (r) { var g = groupes[groupes.length - 1]; if (g && g[0].moyenne === r.moyenne) g.push(r); else groupes.push([r]); });
  var final = [];
  groupes.forEach(function (g) {
    if (g.length < 2) { final.push(g); return; }
    var noms = g.map(function (r) { return r.convive; });
    var tbs = ctx.jeux.filter(function (j) { return j.parent === id && memeEnsemble_(j.candidats, noms); });
    var tb = tbs[tbs.length - 1];
    var sous = tb ? classer_(tb.id, resultatsJeu_(tb, ctx.notes, ctx.jures), ctx) : [];
    if (!tb || !sous.length) { g.forEach(function (r) { r.egaliteAvec = noms.length; }); final.push(g); return; }
    var vus = {}, rangsSous = {};
    sous.forEach(function (r) { rangsSous[r.rang] = rangsSous[r.rang] || []; rangsSous[r.rang].push(cle_(r.convive)); });
    Object.keys(rangsSous).map(Number).sort(function (a, b) { return a - b; }).forEach(function (rg) {
      var sg = g.filter(function (r) { return rangsSous[rg].indexOf(cle_(r.convive)) >= 0; });
      sg.forEach(function (r) { vus[cle_(r.convive)] = 1; r.departage = tb.nom; var x = sous.filter(function (y) { return cle_(y.convive) === cle_(r.convive); })[0]; r.scoreDepartage = x.moyenne; r.maxDepartage = x.max; });
      if (sg.length > 1) sg.forEach(function (r) { r.egaliteAvec = sg.length; });
      final.push(sg);
    });
    var reste = g.filter(function (r) { return !vus[cle_(r.convive)]; });
    if (reste.length) { reste.forEach(function (r) { r.departage = tb.nom + ' (non noté)'; }); final.push(reste); }
  });
  var lignes = [], pos = 1;
  final.forEach(function (g) { g.forEach(function (r) { r.rang = pos; lignes.push(r); }); pos += g.length; });
  return lignes;
}

// Égalités qui bloquent la révélation : ex æquo qui touchent le podium (rangs 1 à 3).
function egalites_(lignes) {
  var e = [], vus = {};
  lignes.forEach(function (r) {
    if (r.rang > 3 || vus[r.rang]) return;
    var g = lignes.filter(function (x) { return x.rang === r.rang; });
    if (g.length > 1) { vus[r.rang] = 1; e.push({ rang: r.rang, noms: g.map(function (x) { return x.convive; }), score: r.moyenne }); }
  });
  return e;
}

var CTX_ = null;
function contexte_() { if (!CTX_) CTX_ = { jures: jures_(), jeux: jeux_(), notes: notes_() }; return CTX_; }
function oublier_() { CTX_ = null; }

function classementJeu_(id, ctx) {
  if (id === GLOBAL) return classer_(GLOBAL, resultatsGlobal_(ctx), ctx);
  var jeu = ctx.jeux.filter(function (j) { return j.id === id; })[0];
  return jeu ? classer_(jeu.id, resultatsJeu_(jeu, ctx.notes, ctx.jures), ctx) : [];
}

function etatMC_() {
  var ctx = contexte_(), convives = convives_();
  var estJure = {}; ctx.jures.forEach(function (j) { estJure[cle_(j.nom)] = 1; });
  var resultats = {}, egalites = {};
  ctx.jeux.concat([{ id: GLOBAL }]).forEach(function (jeu) {
    resultats[jeu.id] = classementJeu_(jeu.id, ctx);
    egalites[jeu.id] = egalites_(resultats[jeu.id]);
  });
  return {
    ok: true,
    jures: ctx.jures,
    convives: convives.map(function (n) { return { nom: n, jure: !!estJure[cle_(n)] }; }),
    jeux: ctx.jeux.map(sansLigne_),
    resultats: resultats,
    egalites: egalites,
    regie: etatRegie_()
  };
}

function departage_(req) {
  var ctx = contexte_();
  var parent = txt_(req.parent);
  var parentNom = parent === GLOBAL ? NOM_GLOBAL : (ctx.jeux.filter(function (j) { return j.id === parent; })[0] || {}).nom;
  if (!parentNom) throw new Error('Jeu introuvable.');
  var eg = egalites_(classementJeu_(parent, ctx)).filter(function (e) { return e.rang === Number(req.rang); })[0];
  if (!eg) throw new Error('Cette égalité est déjà réglée.');
  var crit = (req.criteres || []).map(txt_).filter(String);
  return jeuAjouter_({ nom: txt_(req.nom) || ('Départage — ' + parentNom), criteres: crit.length ? crit : ['Performance'], regles: req.regles, parent: parent, candidats: eg.noms });
}

/* ---------- Révélation synchronisée ---------- */

function param_(cle) {
  var r = lignes_(ONGLETS.PARAM).filter(function (r) { return cle_(r[0]) === cle; })[0];
  return r ? txt_(r[1]) : '';
}
function setParam_(cle, val) {
  var s = onglet_(ONGLETS.PARAM), v = s.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (cle_(v[i][0]) === cle) { s.getRange(i + 1, 2, 1, 1).setValues([[val]]); return; }
  s.appendRow([cle, val]);
}
function lireRegie_() {
  try {
    var o = JSON.parse(param_('REVELATION') || '{}');
    return { jeu: o.jeu || '', etape: typeof o.etape === 'number' ? o.etape : -1, v: o.v || 0, etapes: o.etapes || [], info: o.info || {}, faits: o.faits || [] };
  } catch (e) { return { jeu: '', etape: -1, v: 0, etapes: [], info: {}, faits: [] }; }
}

// Étapes : intro, puis pour chaque place (3e → 1re) un suspense et la révélation, puis le podium.
function etapes_(jeu, R) {
  var rangs = [];
  R.forEach(function (r) { if (r.rang <= 3 && rangs.indexOf(r.rang) < 0) rangs.push(r.rang); });
  var place = function (rg) {
    var g = R.filter(function (r) { return r.rang === rg; });
    return { rang: rg, exaequo: g.length > 1, noms: g.map(function (r) { return r.convive; }), score: g[0].moyenne, max: g[0].max, unite: g[0].unite || '', departage: g[0].departage || '' };
  };
  var e = [{ t: 'intro' }];
  rangs.slice().sort(function (a, b) { return b - a; }).forEach(function (rg) {
    var p = place(rg);
    e.push({ t: 'suspense', rang: rg, exaequo: p.exaequo });
    e.push({ t: 'place', rang: rg, exaequo: p.exaequo, noms: p.noms, score: p.score, max: p.max, unite: p.unite, departage: p.departage });
  });
  if (rangs.length) e.push({ t: 'podium', places: rangs.slice().sort(function (a, b) { return a - b; }).map(place) });
  return e;
}

function jeuRegie_(id, ctx) {
  if (id === GLOBAL) return { id: GLOBAL, nom: NOM_GLOBAL, criteres: [], global: true };
  return ctx.jeux.filter(function (j) { return j.id === id; })[0] || null;
}

function etatRegie_() {
  var st = lireRegie_();
  return { jeu: st.jeu, etape: st.etape, v: st.v, etapes: st.etapes, info: st.info, faits: st.faits };
}

// Page publique : ne renvoie QUE l'étape en cours (une seule lecture du Sheet).
function ecran_() {
  var st = lireRegie_();
  if (!st.jeu || st.etape < 0 || !st.etapes.length) return { ok: true, v: st.v, ecran: { t: 'attente' } };
  var e = JSON.parse(JSON.stringify(st.etapes[Math.min(st.etape, st.etapes.length - 1)]));
  e.jeu = st.info.nom || ''; e.criteres = st.info.criteres || []; e.regles = st.info.regles || ''; e.global = !!st.info.global;
  return { ok: true, v: st.v, ecran: e };
}

function regie_(req) {
  var st = lireRegie_(), op = txt_(req.op);
  if (op === 'lancer') {
    var ctx = contexte_(), jeu = jeuRegie_(txt_(req.jeu), ctx);
    if (!jeu) throw new Error('Jeu introuvable.');
    if (!classementJeu_(jeu.id, ctx).length) throw new Error('Aucune note pour « ' + jeu.nom + ' » : les jurés n\'ont encore rien noté. Les votes restent ouverts.');
    if (!jeu.global) {
      // Fin des votes : ce jeu et ses éventuels départages ouverts
      var s = onglet_(ONGLETS.JEUX);
      ctx.jeux.forEach(function (j) { if ((j.id === jeu.id || j.parent === jeu.id) && j.ouvert) s.getRange(j.ligne, 4, 1, 1).setValues([['NON']]); });
      oublier_(); ctx = contexte_();
    }
    var cl = classementJeu_(jeu.id, ctx);
    if (!cl.length) throw new Error('Aucune note pour « ' + jeu.nom + ' » : les jurés n\'ont encore rien noté.');
    if (egalites_(cl).length) return etatMC_(); // l'égalité s'affiche côté maître de cérémonie
    st.jeu = jeu.id; st.etape = 0; st.etapes = etapes_(jeu, cl);
    st.info = { nom: jeu.nom, criteres: jeu.criteres, regles: jeu.regles || '', global: !!jeu.global };
  } else if (op === 'aller') {
    st.etape = Math.max(-1, Math.min(st.etapes.length - 1, Number(req.etape)));
  } else if (op === 'attente') {
    st.etape = -1;
  } else if (op === 'finir') {
    if (st.jeu && st.faits.indexOf(st.jeu) < 0) st.faits.push(st.jeu);
    st.etape = -1;
  } else throw new Error('Commande inconnue');
  st.v = (st.v || 0) + 1;
  setParam_('REVELATION', JSON.stringify(st));
  if (op === 'lancer' || op === 'finir') return etatMC_();
  return { ok: true, regie: etatRegie_() };
}

// Après une répétition : efface les notes et les départages, rouvre les jeux, remet la révélation à zéro.
function effacerRepetition_() {
  var sn = onglet_(ONGLETS.NOTES), n = sn.getDataRange().getValues().length;
  if (n > 1) sn.getRange(2, 1, n - 1, 8).setValues(Array.apply(null, Array(n - 1)).map(function () { return ['', '', '', '', '', '', '', '']; }));
  var sj = onglet_(ONGLETS.JEUX);
  var jeux = jeux_().slice().sort(function (a, b) { return b.ligne - a.ligne; });
  jeux.forEach(function (j) { if (j.parent) sj.deleteRow(j.ligne); });
  jeux_().forEach(function (j) { sj.getRange(j.ligne, 4, 1, 1).setValues([['OUI']]); });
  setParam_('REVELATION', '{}');
  oublier_();
  return etatMC_();
}

function criteresPropres_(c) {
  var l = (Array.isArray(c) ? c : []).map(txt_).filter(String).map(function (x) { return x.replace(/;/g, ','); });
  if (!l.length) throw new Error('Ajoutez au moins un critère.');
  if (l.length > CRITERES_MAX) throw new Error('Maximum ' + CRITERES_MAX + ' critères.');
  return l;
}

function jeuAjouter_(req) {
  var nom = txt_(req.nom); if (!nom) throw new Error('Donnez un nom au jeu.');
  var crit = criteresPropres_(req.criteres);
  var jeux = jeux_();
  var ordre = jeux.reduce(function (m, j) { return Math.max(m, j.ordre); }, 0) + 1;
  onglet_(ONGLETS.JEUX).appendRow(['J' + new Date().getTime().toString(36).toUpperCase(), nom, crit.join(';'), 'OUI', ordre,
    txt_(req.parent), (req.candidats || []).map(txt_).filter(String).join(';'), txt_(req.regles)]);
  oublier_();
  return etatMC_();
}

function jeuModifier_(req) {
  var jeu = jeux_().filter(function (j) { return j.id === txt_(req.id); })[0];
  if (!jeu) throw new Error('Jeu introuvable.');
  var nom = req.nom !== undefined ? txt_(req.nom) : jeu.nom;
  if (!nom) throw new Error('Donnez un nom au jeu.');
  var crit = jeu.criteres;
  if (req.criteres !== undefined) {
    var nv = criteresPropres_(req.criteres);
    var aDesNotes = notes_().some(function (n) { return n.jeu === jeu.id; });
    if (aDesNotes && nv.length !== crit.length) throw new Error('Des notes existent déjà : vous pouvez renommer les critères, pas en changer le nombre.');
    crit = nv;
  }
  var ouvert = req.ouvert !== undefined ? !!req.ouvert : jeu.ouvert;
  onglet_(ONGLETS.JEUX).getRange(jeu.ligne, 2, 1, 3).setValues([[nom, crit.join(';'), ouvert ? 'OUI' : 'NON']]);
  if (req.regles !== undefined) onglet_(ONGLETS.JEUX).getRange(jeu.ligne, 8, 1, 1).setValues([[txt_(req.regles)]]);
  oublier_();
  return etatMC_();
}

function jeuSupprimer_(req) {
  var jeu = jeux_().filter(function (j) { return j.id === txt_(req.id); })[0];
  if (!jeu) throw new Error('Jeu introuvable.');
  if (notes_().some(function (n) { return n.jeu === jeu.id; })) throw new Error('Ce jeu a déjà des notes : fermez-le plutôt que de le supprimer.');
  onglet_(ONGLETS.JEUX).deleteRow(jeu.ligne);
  oublier_();
  return etatMC_();
}

function avecVerrou_(f) {
  var v = LockService.getScriptLock();
  v.waitLock(20000);
  try { return f(); } finally { v.releaseLock(); }
}
