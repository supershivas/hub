import { startUpdateCheck, loadVersion, loadChangelog, downloadJSON } from '../app-update.js?v=1.7.0';
import { renderCreate } from './creer.js?v=1.7.0';
import { renderOutils } from './outils.js?v=1.7.0';
import { renderOrganiser, typePicker } from './organiser.js?v=1.7.0';

const TYPES = { app: 'App', jeu: 'Jeu', site: 'Site' };
const view = document.getElementById('view');
let data = { site: {}, links: [], projects: [] };
let published = {};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^(https?:|mailto:)/.test(u) ? u : '#');
const visible = list => list.filter(x => x.visible !== false);
const TIERS = { primaire: 'Primaire', secondaire: 'Secondaire' };
const dateFr = iso => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const pref = (key, value) => {
  try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { /* stockage indisponible */ }
  return null;
};

/* ── Réglages d'un projet (nom, type, étoiles, visibilité) : enregistrés ici tout de suite,
   publiés sur le dépôt à la demande ── */
const REPO_API = 'https://api.github.com/repos/supershivas/hub/contents/data/projects.json';
const FIELDS = ['title', 'type', 'stars', 'visible'];
const fieldOf = (p, f) => (f === 'visible' ? p.visible !== false : p[f]);
const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
let edits = readJSON('hub-edits', null);
if (!edits) {   // ancien format : seulement des étoiles, { slug: n }
  edits = Object.fromEntries(Object.entries(readJSON('hub-stars', {})).map(([slug, stars]) => [slug, { stars }]));
}
const saveEdits = () => pref('hub-edits', JSON.stringify(edits));
const pendingSlugs = () => Object.keys(edits);

function edit(p, field, value) {
  p[field] = value;
  const e = { ...edits[p.slug], [field]: value };
  if (published[p.slug]?.[field] === value) delete e[field];
  if (Object.keys(e).length) edits[p.slug] = e; else delete edits[p.slug];
  saveEdits();
}

function applyEdits() {
  const waiting = edits;
  edits = {};
  // edit() écarte ce qui est déjà publié
  data.projects.forEach(p => FIELDS.forEach(f => { if (waiting[p.slug]?.[f] !== undefined) edit(p, f, waiting[p.slug][f]); }));
  saveEdits();
}

function starPicker(p) {
  const n = p.stars || 0;
  return `<div><h3>Importance</h3><div class="star-picker" role="radiogroup" aria-label="Importance de ${esc(p.title)}">${
    [1, 2, 3, 4, 5].map(i => `<button type="button" class="star-btn${i <= n ? ' on' : ''}" role="radio" aria-checked="${i === n}" data-star="${i}" aria-label="${i} étoile${i > 1 ? 's' : ''}"><i class="ti ti-star"></i></button>`).join('')}</div>
    ${edits[p.slug] ? '<p class="hint">Modifié dans ce navigateur, à publier depuis <a href="#/organiser">Organiser</a>.</p>' : ''}</div>`;
}

function stars(p) {
  const n = Math.max(0, Math.min(5, Number(p.stars) || 0));
  return `<span class="stars" role="img" aria-label="${n} étoile${n > 1 ? 's' : ''} sur 5">${
    [1, 2, 3, 4, 5].map(i => `<i class="ti ti-star${i <= n ? ' on' : ''}"></i>`).join('')}</span>`;
}

// Dernière mise à jour d'abord ; les projets sans date ferment la marche.
const byUpdate = (a, b) => (b.updated || '').localeCompare(a.updated || '') || a.title.localeCompare(b.title, 'fr');

async function loadTokens() {
  try {
    const t = await (await fetch('design-tokens.json')).json();
    const root = document.documentElement.style;
    root.setProperty('--accent', t.colors.accentFixed);
    root.setProperty('--accent-hover', t.colors.accentFixedHover);
    root.setProperty('--accent-fg', t.colors.accentFixedFg);
    root.setProperty('--radius-sm', t.radii.sm);
    root.setProperty('--radius-md', t.radii.md);
    root.setProperty('--radius-lg', t.radii.lg);
    root.setProperty('--font-sans', t.fonts.sans);
    root.setProperty('--font-title', t.fonts.title);
    root.setProperty('--font-mono', t.fonts.mono);
  } catch { /* repli : valeurs de css/style.css */ }
}

// Le toast est un popover : il passe dans la couche supérieure, devant les <dialog> ouvertes.
// Rouvert à chaque message pour repasser devant une modale ouverte entre-temps.
function toast(msg) {
  const el = document.getElementById('toast');
  const popover = typeof el.showPopover === 'function';
  el.textContent = msg;
  if (popover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } else el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { popover ? el.matches(':popover-open') && el.hidePopover() : (el.hidden = true); }, 4000);
}

/* ── Routage par hash : #/ (accueil, filtres en query), #/p/<slug>, #/creer, #/outils, #/liens ── */
function parseRoute() {
  const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query) };
}

function render() {
  const { parts, params } = parseRoute();
  const section = ['liens', 'creer', 'outils', 'organiser'].includes(parts[0]) ? parts[0] : parts[0] === 'p' ? 'p' : 'home';
  document.querySelectorAll('[data-nav]').forEach(a => {
    const on = a.dataset.nav === section;
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  document.getElementById('settings').open && document.getElementById('settings').close();
  if (parts[0] === 'p' && parts[1]) renderDetail(decodeURIComponent(parts[1]));
  else if (parts[0] === 'liens') renderLinks();
  else if (parts[0] === 'outils') renderOutils(view, parts[1]);
  else if (parts[0] === 'creer') renderCreate(view, parts[1], { projects: data.projects, toast });
  else if (parts[0] === 'organiser') renderOrganiser(view, {
    projects: data.projects, types: TYPES, esc, edit, thumb, publish: publishFromPage,
    editedCount: () => pendingSlugs().length, isEdited: slug => !!edits[slug],
  });
  else renderHome(params);
  if (!render.first) { window.scrollTo(0, 0); }
  render.first = false;
}
render.first = true;

function thumb(p) {
  return p.thumbnail
    ? `<img src="${esc(p.thumbnail)}" alt="" loading="lazy">`
    : `<span aria-hidden="true">${esc(p.title.trim().charAt(0).toUpperCase())}</span>`;
}

/* ── Accueil ── */
function renderHome(params) {
  const projects = visible(data.projects);
  const type = params.get('type') || '';
  const tech = params.get('tech') || '';
  const q = (params.get('q') || '').trim();
  const mode = ['cartes', 'liste'].includes(params.get('v')) ? params.get('v') : (pref('hub-vue') === 'liste' ? 'liste' : 'cartes');
  const techs = [...new Set(projects.map(p => p.tech))].sort((a, b) => a.localeCompare(b, 'fr'));
  const types = Object.keys(TYPES).filter(t => projects.some(p => p.type === t));

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const needle = norm(q);
  const shown = projects.filter(p =>
    (!type || p.type === type) && (!tech || p.tech === tech) &&
    (!needle || norm([p.title, p.summary, p.tech, ...(p.stack || []), ...(p.tags || [])].join(' ')).includes(needle))).sort(byUpdate);

  const current = { type, tech, v: mode };
  const chip = (key, value, label) =>
    `<button class="chip" type="button" data-filter="${key}" data-value="${esc(value)}" aria-pressed="${current[key] === value}">${esc(label)}</button>`;
  const viewBtn = (value, icon, label) =>
    `<button class="icon-btn view-btn" type="button" data-filter="v" data-value="${value}" aria-pressed="${mode === value}" aria-label="${label}" title="${label}"><i class="ti ti-${icon}"></i></button>`;

  view.innerHTML = `
    <div class="hero"><h1>${esc(data.site.name || 'Projets')}</h1><p>${esc(data.site.tagline || '')}</p></div>
    <div class="toolbar">
      <label class="search"><i class="ti ti-search"></i><input type="search" id="q" placeholder="Rechercher un projet" value="${esc(q)}" aria-label="Rechercher un projet"></label>
      <div class="chips" role="group" aria-label="Filtrer par type">${chip('type', '', 'Tous')}${types.map(t => chip('type', t, TYPES[t])).join('')}</div>
      <div class="chips" role="group" aria-label="Filtrer par techno">${chip('tech', '', 'Toutes technos')}${techs.map(t => chip('tech', t, t)).join('')}</div>
      <div class="toolbar-row">
        <span class="toolbar-label"><i class="ti ti-clock"></i> Dernière mise à jour d'abord</span>
        <div class="view-toggle" role="group" aria-label="Affichage"><a class="icon-btn" href="#/organiser" aria-label="Organiser les projets" title="Organiser les projets"><i class="ti ti-adjustments"></i></a>${viewBtn('cartes', 'layout-grid', 'Afficher en cartes')}${viewBtn('liste', 'list', 'Afficher en liste')}</div>
      </div>
      <div class="count" aria-live="polite">${shown.length} projet${shown.length > 1 ? 's' : ''}</div>
    </div>
    ${shown.length ? (mode === 'liste' ? `<div class="rows">${shown.map(row).join('')}</div>` : `<div class="grid">${shown.map(card).join('')}</div>`) : '<p class="empty">Aucun projet ne correspond à ces filtres.</p>'}`;

  const go = next => {
    const sp = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => v && sp.set(k, v));
    if (next.v) pref('hub-vue', next.v);
    const s = sp.toString();
    history.replaceState(null, '', '#/' + (s ? '?' + s : ''));
    renderHome(sp);
  };
  view.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () =>
    go({ type, tech, q, v: mode, [b.dataset.filter]: b.dataset.value })));
  const input = view.querySelector('#q');
  input.addEventListener('input', () => {
    const pos = input.selectionStart;
    go({ type, tech, q: input.value, v: mode });
    const again = view.querySelector('#q');
    again.focus(); again.setSelectionRange(pos, pos);
  });
}

function card(p) {
  return `<a class="card" href="#/p/${encodeURIComponent(p.slug)}">
    <div class="thumb">${thumb(p)}</div>
    <div class="card-body">
      <h2>${esc(p.title)}</h2>
      <p>${esc(p.summary)}</p>
      <div class="meta"><span class="tag type">${esc(TYPES[p.type] || p.type)}</span><span class="tag">${esc(p.tech)}</span>${p.version ? `<span class="tag">v${esc(p.version)}</span>` : ''}</div>
      ${stars(p)}
    </div></a>`;
}

function row(p) {
  return `<a class="row" href="#/p/${encodeURIComponent(p.slug)}">
    <div class="thumb">${thumb(p)}</div>
    <div class="row-main"><h2>${esc(p.title)}</h2><p>${esc(p.summary)}</p></div>
    <div class="row-side"><span class="tag type">${esc(TYPES[p.type] || p.type)}</span>${p.version ? `<span class="tag row-version">v${esc(p.version)}</span>` : ''}${stars(p)}</div>
  </a>`;
}

/* ── Fiche projet ── */
function prose(text) {
  return String(text || '').split(/\n{2,}/).map(block => {
    const lines = block.split('\n');
    if (lines.every(l => l.startsWith('- '))) return `<ul>${lines.map(l => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${esc(block)}</p>`;
  }).join('');
}

// La fiche affiche déjà le résumé : on retire la description si elle ne fait que le répéter.
function descriptionBody(p) {
  const same = (a, b) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
  const blocks = String(p.description || '').split(/\n{2,}/).filter(b => b.trim());
  if (blocks.length && same(blocks[0], p.summary || '')) blocks.shift();
  return blocks.join('\n\n');
}

function releaseInfo(p) {
  const list = items => `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const parts = [];
  if (p.version || p.updated) parts.push(`<h3>Version</h3><p>${p.version ? `<b>v${esc(p.version)}</b>` : ''}${p.version && p.updated ? ' · ' : ''}${p.updated ? `mise à jour le ${esc(dateFr(p.updated))}` : ''}</p>`);
  if ((p.lastChanges || []).length) parts.push(`<h3>Dernières modifications</h3>${list(p.lastChanges)}`);
  if ((p.roadmap || []).length) parts.push(`<h3>Roadmap</h3>${list(p.roadmap)}`);
  return parts.map(x => `<section class="release">${x}</section>`).join('');
}

// Captures de la fiche : celles du projet, sinon sa miniature (capture de la démo).
function shots(p) {
  const list = (p.screenshots || []).length ? p.screenshots : p.thumbnail ? [p.thumbnail] : [];
  if (!list.length) return '';
  const img = s => `<img src="${esc(s)}" alt="Capture de ${esc(p.title)}" loading="lazy">`;
  const demo = p.links?.demo;
  return `<div class="shots${list.length === 1 ? ' single' : ''}">${list.map(s =>
    demo ? `<a href="${esc(safeUrl(demo))}" target="_blank" rel="noopener" aria-label="Ouvrir la démo de ${esc(p.title)}">${img(s)}</a>` : img(s)).join('')}</div>`;
}

function renderDetail(slug) {
  const p = visible(data.projects).find(x => x.slug === slug);
  if (!p) { view.innerHTML = '<a class="back" href="#/"><i class="ti ti-arrow-left"></i> Projets</a><p class="empty">Projet introuvable.</p>'; return; }
  const l = p.links || {};
  const btn = (url, icon, label, primary) => url ? `<a class="btn${primary ? ' primary' : ''}" href="${esc(safeUrl(url))}" target="_blank" rel="noopener"><i class="ti ti-${icon}"></i> ${label}</a>` : '';
  const extra = (l.sources || []).map(s => btn(s.url, 'link', esc(s.label))).join('');
  const statuses = { active: 'Actif', archive: 'Archivé', prototype: 'Prototype' };
  document.title = `${p.title} — ${data.site.name || 'Hub'}`;
  view.innerHTML = `
    <article class="detail">
      <a class="back" href="#/"><i class="ti ti-arrow-left"></i> Projets</a>
      <h1>${esc(p.title)}</h1>
      <div class="meta"><span class="tag type">${esc(TYPES[p.type] || p.type)}</span><span class="tag">${esc(p.tech)}</span>
        ${p.status ? `<span class="tag">${esc(statuses[p.status] || p.status)}</span>` : ''}${p.year ? `<span class="tag">${esc(p.year)}</span>` : ''}${p.tier ? `<span class="tag">${esc(TIERS[p.tier] || p.tier)}</span>` : ''}</div>
      <p class="lead">${esc(p.summary)}</p>
      <div class="detail-grid">
        <div>
          ${shots(p)}
          <div class="prose">${prose(descriptionBody(p))}</div>
          ${releaseInfo(p)}
        </div>
        <aside class="panel">
          <div><h3>Type</h3>${typePicker(p, TYPES, esc)}</div>
          ${starPicker(p)}
          <div class="link-list">${btn(l.demo, 'player-play', 'Voir la démo', true)}${btn(l.repo, 'brand-github', 'Code source')}${btn(l.article, 'article', 'Article / post-mortem')}${extra}</div>
          <div><h3>Stack</h3><div class="meta">${(p.stack || []).map(s => `<span class="tag">${esc(s)}</span>`).join('')}</div></div>
          ${(p.tags || []).length ? `<div><h3>Tags</h3><div class="meta">${p.tags.map(s => `<span class="tag">${esc(s)}</span>`).join('')}</div></div>` : ''}
        </aside>
      </div>
    </article>`;
  view.querySelectorAll('[data-star]').forEach(b => b.addEventListener('click', () => {
    const n = Number(b.dataset.star);
    edit(p, 'stars', n);
    renderDetail(slug);
    view.querySelector(`[data-star="${n}"]`)?.focus();
  }));
  view.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => {
    edit(p, 'type', b.dataset.type);
    renderDetail(slug);
    view.querySelector(`[data-type="${b.dataset.type}"]`)?.focus();
  }));
}

/* ── Page Liens ── */
function renderLinks() {
  document.title = `Liens — ${data.site.name || 'Hub'}`;
  view.innerHTML = `<div class="hero"><h1>Liens</h1><p>Où me retrouver.</p></div>
    <div class="links">${visible(data.links).map(l => `
      <a class="link-card" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">
        <i class="ti ti-${esc(l.icon || 'link')}"></i><div><strong>${esc(l.label)}</strong><span>${esc(l.description || '')}</span></div></a>`).join('')}</div>`;
}

/* ── Réglages ── */
function refreshPublish() {
  const n = pendingSlugs().length;
  document.getElementById('publish-status').textContent = n ? `${n} projet${n > 1 ? 's' : ''} à publier` : 'Rien à publier';
  document.getElementById('publish-btn').disabled = !n;
}

const b64 = {
  decode: s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0))),
  encode: s => btoa(Array.from(new TextEncoder().encode(s), c => String.fromCharCode(c)).join('')),
};

async function publishEdits() {
  const status = document.getElementById('publish-status');
  const token = document.getElementById('gh-token').value.trim();
  if (!token) { status.textContent = 'Colle d’abord ton jeton GitHub.'; return false; }
  pref('hub-gh-token', token);
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` };
  status.textContent = 'Publication…';
  try {
    // On repart du fichier publié (et non de la copie en mémoire) pour ne pas écraser une synchro automatique.
    const res = await fetch(`${REPO_API}?ref=main`, { headers, cache: 'no-store' });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'jeton refusé' : `lecture ${res.status}`);
    const file = await res.json();
    const remote = JSON.parse(b64.decode(file.content));
    const sent = structuredClone(edits);
    remote.projects.forEach(p => Object.assign(p, sent[p.slug]));
    const put = await fetch(REPO_API, {
      method: 'PUT', headers,
      body: JSON.stringify({ message: 'Met à jour le classement des projets', content: b64.encode(JSON.stringify(remote, null, 2) + '\n'), sha: file.sha, branch: 'main' }),
    });
    if (!put.ok) throw new Error(put.status === 409 ? 'le fichier a changé, réessaie' : `écriture ${put.status}`);
    Object.entries(sent).forEach(([slug, e]) => Object.assign(published[slug] ??= {}, e));
    applyEdits();   // garde ce qui a été modifié pendant l'envoi
    status.textContent = 'Publié. Le site se met à jour dans une minute.';
    document.getElementById('publish-btn').disabled = !pendingSlugs().length;
    return true;
  } catch (e) {
    status.textContent = `Échec : ${e.message}`;
    return false;
  }
}

// Les Réglages s'ouvrent après la lecture du changelog : agir une fois la modale là.
function waitOpen(then, tries = 40) {
  if (document.getElementById('settings').open) then();
  else if (tries) setTimeout(() => waitOpen(then, tries - 1), 50);
}

// Depuis la page Organiser : le résultat en toast, ou les Réglages s'il manque le jeton.
async function publishFromPage() {
  if (!document.getElementById('gh-token').value.trim()) {
    document.getElementById('settings-btn').click();
    toast('Colle ton jeton GitHub, puis « Publier »');
    waitOpen(() => document.getElementById('gh-token').focus());
    return;
  }
  await publishEdits();
  toast(document.getElementById('publish-status').textContent);
}

async function setupSettings() {
  const dlg = document.getElementById('settings');
  document.getElementById('settings-btn').addEventListener('click', async () => {
    const [version, entries] = await Promise.all([loadVersion(), loadChangelog()]);
    document.getElementById('version').textContent = version ? `v${version}` : 'v?';
    document.getElementById('changelog').innerHTML = entries.map(e =>
      `<li><b>v${esc(e.version)}</b> <small>${esc(e.date)}</small><ul>${e.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul></li>`).join('');
    refreshPublish();
    dlg.showModal();
  });
  const tokenInput = document.getElementById('gh-token');
  tokenInput.value = pref('hub-gh-token') || '';
  document.getElementById('publish-btn').addEventListener('click', async () => {
    if (await publishEdits() && parseRoute().parts[0] === 'organiser') { dlg.close(); render(); toast('Publié. Le site se met à jour dans une minute.'); }
  });
  document.getElementById('settings-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  document.getElementById('export-btn').addEventListener('click', () => downloadJSON(data, 'projects.json'));
  document.getElementById('home-link').addEventListener('click', () => { dlg.open && dlg.close(); document.title = 'Supershivas — apps, jeux et sites'; });
}

async function init() {
  await loadTokens();
  try {
    data = await (await fetch('data/projects.json', { cache: 'no-store' })).json();
  } catch {
    view.innerHTML = '<p class="empty">Impossible de charger data/projects.json.</p>';
    return;
  }
  data.schemaVersion ??= 1;   // format de projects.json ; migrer ici les anciens formats s'il change
  if (typeof document.getElementById('toast').showPopover !== 'function') document.getElementById('toast').hidden = true;
  published = Object.fromEntries(data.projects.map(p => [p.slug, Object.fromEntries(FIELDS.map(f => [f, fieldOf(p, f)]))]));
  applyEdits();
  setupSettings();
  window.addEventListener('hashchange', () => { document.title = 'Supershivas — apps, jeux et sites'; render(); });
  render();
  startUpdateCheck({ onUpdated: v => toast(`Mis à jour en v${v}`) });
}
init();
