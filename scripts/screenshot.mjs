#!/usr/bin/env node
// Capture l'intérieur de la démo de chaque projet (recettes : scripts/captures.mjs) et renseigne
// `thumbnail` et `capture` (version et date de l'app au moment de la capture).
//   node scripts/screenshot.mjs                 # projets sans miniature
//   node scripts/screenshot.mjs --perimees      # + ceux qui ont beaucoup changé depuis leur capture
//   node scripts/screenshot.mjs --all           # tous
//   node scripts/screenshot.mjs slug1 slug2     # ceux-là, image remplacée d'office
//   … --liste                                   # affiche seulement ce qui serait capturé (sans Playwright)
// Nécessite Playwright (npm i --no-save playwright && npx playwright install chromium).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { RECETTES, aides, generique } from './captures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data/projects.json');
const db = JSON.parse(readFileSync(file, 'utf8'));
const args = process.argv.slice(2);
const only = args.filter(a => !a.startsWith('--'));
const today = new Date().toISOString().slice(0, 10);
const jours = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

// « Beaucoup de mises à jour » : version mineure ou majeure différente, ou 5 correctifs ;
// sans numéro de version, 14 jours de modifications. Jamais plus d'une capture tous les 3 jours.
const PAUSE = 3, CORRECTIFS = 5, JOURS_SANS_VERSION = 14, MAX_PAR_PASSAGE = 8;
function perimee(p) {
  const c = p.capture;
  if (!c) return true;
  if (jours(c.date, today) < PAUSE) return false;
  if (p.version && c.version) {
    const [a, b] = [p.version, c.version].map(v => v.split('.').map(Number));
    return a[0] !== b[0] || a[1] !== b[1] || Math.abs(a[2] - b[2]) >= CORRECTIFS;
  }
  return !!p.updated && jours(c.date, p.updated) >= JOURS_SANS_VERSION;
}

let todo = db.projects.filter(p => {
  if (!(p.links?.demo && p.type)) return false;
  if (RECETTES[p.slug]?.manuelle) return false;
  if (only.length) return only.includes(p.slug);
  if (args.includes('--all') || !p.thumbnail) return true;
  return args.includes('--perimees') && p.visible !== false && perimee(p);
});
for (const p of db.projects) if (only.includes(p.slug) && RECETTES[p.slug]?.manuelle) console.warn(`${p.slug} : derrière un mot de passe, capture à faire à la main.`);
if (args.includes('--perimees')) todo = todo.slice(0, MAX_PAR_PASSAGE);
if (!todo.length) { console.log('Rien à capturer.'); process.exit(0); }
if (args.includes('--liste')) { console.log(`À capturer : ${todo.map(p => p.slug).join(', ')}`); process.exit(0); }

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const outil = await browser.newPage();

// Compare deux images réduites à 64 × 40 : écart moyen et contraste de la nouvelle (0 à 1).
const mesurer = (neuve, ancienne) => outil.evaluate(async srcs => {
  const [a, b] = await Promise.all(srcs.map(async s => {
    if (!s) return null;
    const img = new Image(); img.src = `data:image/jpeg;base64,${s}`; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 40 });
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 40);
    return [...x.getImageData(0, 0, 64, 40).data].filter((_, i) => i % 4 < 3).map(v => v / 255);
  }));
  const moy = a.reduce((s, v) => s + v, 0) / a.length;
  return {
    contraste: Math.sqrt(a.reduce((s, v) => s + (v - moy) ** 2, 0) / a.length),
    ecart: b ? a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length : 1,
  };
}, [neuve.toString('base64'), ancienne?.toString('base64')]);

async function capturer(p) {
  const r = RECETTES[p.slug] || {};
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: r.cadre ? 1280 / r.cadre.width : 1 });
  try {
    const res = await page.goto(r.url || p.links.demo, { waitUntil: 'load', timeout: 45000 });
    if (res && res.status() >= 400) throw new Error(`la démo répond ${res.status()}`);
    // Attendre la fin du chargement : sinon on capture l'écran de chargement des jeux.
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(5000);
    try { await (r.etapes || generique)(page, aides(page)); } catch (e) {
      // L'app a changé : garder l'ancienne image plutôt que montrer un écran au hasard.
      if (p.thumbnail) throw new Error(`recette à revoir (${e.message.split('\n')[0]})`);
    }
    if (p.thumbnail && await page.locator('input[type=password]').first().isVisible().catch(() => false)) throw new Error('écran de connexion');
    const neuve = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 90000, ...(r.cadre && { clip: r.cadre }) });
    const rel = `assets/projects/${p.slug}/thumb.jpg`;
    const ancienne = p.thumbnail && existsSync(join(root, p.thumbnail)) ? readFileSync(join(root, p.thumbnail)) : null;
    const { contraste, ecart } = await mesurer(neuve, ancienne);
    if (contraste < 0.01) throw new Error('image vide');
    p.capture = { ...(p.version && { version: p.version }), date: today };
    if (ancienne && !only.length && ecart < 0.03) { console.log('IDEM ', p.slug); return; }
    mkdirSync(join(root, 'assets/projects', p.slug), { recursive: true });
    writeFileSync(join(root, rel), neuve);
    p.thumbnail = rel;
    console.log('OK   ', p.slug, `écart ${(ecart * 100).toFixed(0)} %`);
  } catch (e) {
    console.warn('ECHEC', p.slug, '-', e.message.split('\n')[0]);
  } finally { await page.close(); }
}

const attente = [...todo];
await Promise.all([1, 2].map(async () => { while (attente.length) await capturer(attente.shift()); }));
await browser.close();
writeFileSync(file, JSON.stringify(db, null, 2) + '\n');
