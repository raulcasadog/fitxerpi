#!/usr/bin/env node
/**
 * sync-horaris.js
 * ============================================================
 * Actualitza el camp "horaris" de data/biblioteques.json amb les
 * dades de l'API de dades obertes de la Diputació de Barcelona:
 * horari d'hivern i d'estiu (cada dia de la setmana), data d'inici
 * de cada temporada, observacions de l'horari, telèfon, correu,
 * adreça i enllaços web.
 *
 * Es creua per codi PI (camp "codi" al nostre JSON = "id_secundari"
 * a l'API). Les biblioteques que no surten a l'API es deixen igual.
 * Els camps que l'API torna buits no esborren el que ja teníem.
 *
 * Ús:
 *   node scripts/sync-horaris.js            → actualitza el JSON
 *   node scripts/sync-horaris.js --test cts1 → només mostra com quedaria
 *                                             una biblioteca, sense desar
 *
 * Requereix Node.js 18+ (fetch nadiu). Sense dependències extra.
 * ============================================================
 */

const fs = require('fs');
const path = require('path');

const API_URL = 'https://do.diba.cat/api/dataset/biblioteques/format/json';
const DATA_PATH = path.join(__dirname, '..', 'data', 'biblioteques.json');
const DIES = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];
const MESOS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
const MINIM_BIBLIOTEQUES = 200; // si l'API en torna menys, alguna cosa va malament: no es toca res

function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&rsquo;|&#8217;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

// "<strong>L'horari d'hivern comença el dia:</strong> <span>07 de setembre</span>" → {dia: 7, mes: 9}
function parseInici(html) {
  const t = stripHtml(html).toLowerCase();
  const m = t.match(/(\d{1,2})\s+d(?:e\s+|['’])\s*([a-zç]+)/);
  if (!m) return null;
  const mes = MESOS.indexOf(m[2]) + 1;
  if (!mes) return null;
  return { dia: parseInt(m[1], 10), mes };
}

function primer(v) {
  if (Array.isArray(v)) return (v.find(x => x && String(x).trim()) || '').toString().trim();
  return (v || '').toString().trim();
}

function temporada(el, nom) {
  const t = {};
  let algunDia = false;
  for (const d of DIES) {
    const v = stripHtml(el[`horari_${nom}_${d}`]);
    t[d] = v;
    if (v) algunDia = true;
  }
  if (!algunDia) return null;
  const inici = parseInici(el[`inici_horari_${nom}`]);
  if (inici) t.inici = inici;
  const obs = stripHtml(el[`observacions_${nom}`]);
  if (obs) t.observacions = obs;
  return t;
}

function construeixHoraris(el, anterior) {
  const prev = anterior || {};
  const h = { ...prev };
  const web = primer(el.home_page);
  const webOficial = primer(el.url_general);
  const telefon = primer(el.telefon_contacte);
  const email = primer(el.email);
  const adreca = el.grup_adreca ? primer(el.grup_adreca.adreca_completa) : '';
  if (web) h.web = web;
  if (telefon) h.telefon = telefon;
  if (email) h.email = email;
  if (adreca) h.adreca = adreca;
  if (webOficial) h.web_oficial = webOficial;
  const hivern = temporada(el, 'hivern');
  const estiu = temporada(el, 'estiu');
  if (hivern) h.hivern = hivern;
  if (estiu) h.estiu = estiu;
  h.font = 'do.diba.cat';
  h.actualitzat = new Date().toISOString().slice(0, 10);
  return h;
}

// Compara sense tenir en compte la data d'actualització
function iguals(a, b) {
  const neteja = o => JSON.stringify({ ...(o || {}), actualitzat: null });
  return neteja(a) === neteja(b);
}

async function main() {
  const args = process.argv.slice(2);
  const testIdx = args.indexOf('--test');
  const testCodi = testIdx >= 0 ? args[testIdx + 1] : null;

  console.log('Descarregant dataset de biblioteques de do.diba.cat...');
  const res = await fetch(API_URL);
  if (!res.ok) throw new Error(`Error HTTP ${res.status} en consultar l'API`);
  const json = await res.json();
  const elements = json.elements || [];
  console.log(`Rebudes ${elements.length} biblioteques de l'API.`);
  if (elements.length < MINIM_BIBLIOTEQUES) {
    throw new Error(`L'API només ha tornat ${elements.length} biblioteques (mínim ${MINIM_BIBLIOTEQUES}). No es toca res.`);
  }

  const perCodi = {};
  for (const el of elements) {
    const codi = primer(el.id_secundari);
    if (codi) perCodi[codi] = el;
  }

  const biblioteques = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));

  if (testCodi) {
    const lib = biblioteques.find(l => l.codi === testCodi);
    const el = perCodi[testCodi];
    if (!lib || !el) throw new Error(`No s'ha trobat el codi ${testCodi} (JSON: ${!!lib}, API: ${!!el})`);
    console.log('\n--- ABANS ---\n' + JSON.stringify(lib.horaris, null, 1));
    console.log('\n--- DESPRÉS ---\n' + JSON.stringify(construeixHoraris(el, lib.horaris), null, 1));
    return;
  }

  let canviades = [];
  let iguals_ = 0;
  let noTrobades = [];
  for (const lib of biblioteques) {
    if (!lib.codi) continue;
    const el = perCodi[lib.codi];
    if (!el) { noTrobades.push(lib.codi); continue; }
    const nou = construeixHoraris(el, lib.horaris);
    if (iguals(nou, lib.horaris)) { iguals_++; continue; }
    canviades.push(`${lib.codi} (${lib.nom})`);
    lib.horaris = nou;
  }

  fs.writeFileSync(DATA_PATH, JSON.stringify(biblioteques, null, 1), 'utf-8');

  console.log(`\nFet. ${canviades.length} biblioteques amb canvis d'horari o contacte, ${iguals_} sense canvis.`);
  if (canviades.length) console.log('Amb canvis:\n  ' + canviades.join('\n  '));
  if (noTrobades.length) {
    console.log(`\nSense dades a l'API (${noTrobades.length}): ${noTrobades.join(', ')}`);
  }
}

main().catch(err => {
  console.error('Error executant sync-horaris.js:', err);
  process.exit(1);
});
