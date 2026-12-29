// Page Organiser (#/organiser) : nom, type, étoiles et visibilité de tous les projets, sur un écran.
// Les retouches passent par `edit` (app.js) : gardées dans ce navigateur, puis publiées sur le dépôt.

export function renderOrganiser(view, { projects, types, esc, edit, editedCount, isEdited, publish, thumb }) {
  document.title = 'Organiser — Supershivas';
  const rows = [...projects].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  view.innerHTML = `
    <div class="hero"><h1>Organiser</h1><p>Change le nom, le type, les étoiles ou la visibilité, puis publie. La synchronisation automatique ne revient jamais sur ces choix.</p></div>
    <div class="org-bar"><span id="org-count" aria-live="polite"></span>
      <button class="btn primary" type="button" id="org-publish"><i class="ti ti-upload"></i> Publier</button></div>
    <ul class="org-list">${rows.map(p => `<li class="org-row" data-slug="${esc(p.slug)}">
      <a class="thumb" href="#/p/${encodeURIComponent(p.slug)}" tabindex="-1" aria-hidden="true">${thumb(p)}</a>
      <input class="org-title" type="text" value="${esc(p.title)}" aria-label="Nom de ${esc(p.slug)}">
      ${typePicker(p, types, esc)}
      <div class="star-picker" role="group" aria-label="Étoiles">${[1, 2, 3, 4, 5].map(i =>
        `<button type="button" class="star-btn" data-star="${i}" aria-label="${i} étoile${i > 1 ? 's' : ''}"><i class="ti ti-star"></i></button>`).join('')}</div>
      <button class="icon-btn" type="button" data-visible></button>
    </li>`).join('')}</ul>`;

  const paint = (li, p) => {
    li.classList.toggle('edited', isEdited(p.slug));
    li.classList.toggle('masked', p.visible === false);
    li.querySelectorAll('[data-type]').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === p.type));
    li.querySelectorAll('[data-star]').forEach(b => {
      b.classList.toggle('on', Number(b.dataset.star) <= (p.stars || 0));
      b.setAttribute('aria-pressed', Number(b.dataset.star) === p.stars);
    });
    const eye = li.querySelector('[data-visible]');
    const label = p.visible === false ? 'Masqué : afficher dans le hub' : 'Visible : masquer du hub';
    eye.setAttribute('aria-label', label); eye.title = label;
    eye.innerHTML = `<i class="ti ti-${p.visible === false ? 'eye-off' : 'eye'}"></i>`;
  };
  const count = () => {
    const n = editedCount();
    view.querySelector('#org-count').textContent = n ? `${n} projet${n > 1 ? 's' : ''} à publier` : 'Tout est publié';
    view.querySelector('#org-publish').disabled = !n;
  };

  view.querySelectorAll('.org-row').forEach(li => {
    const p = projects.find(x => x.slug === li.dataset.slug);
    const change = (field, value) => { edit(p, field, value); paint(li, p); count(); };
    paint(li, p);
    li.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => change('type', b.dataset.type)));
    li.querySelectorAll('[data-star]').forEach(b => b.addEventListener('click', () => change('stars', Number(b.dataset.star))));
    li.querySelector('[data-visible]').addEventListener('click', () => change('visible', p.visible === false));
    const input = li.querySelector('.org-title');
    input.addEventListener('input', () => { if (input.value.trim()) change('title', input.value.trim()); });
    input.addEventListener('blur', () => { input.value = p.title; });
  });
  view.querySelector('#org-publish').addEventListener('click', async () => {
    await publish();
    if (!view.querySelector('.org-list')) return;   // page quittée pendant la publication
    view.querySelectorAll('.org-row').forEach(li => paint(li, projects.find(x => x.slug === li.dataset.slug)));
    count();
  });
  count();
}

export const typePicker = (p, types, esc) =>
  `<div class="segmented" role="group" aria-label="Type">${Object.entries(types).map(([k, label]) =>
    `<button type="button" data-type="${k}" aria-pressed="${p.type === k}">${esc(label)}</button>`).join('')}</div>`;
