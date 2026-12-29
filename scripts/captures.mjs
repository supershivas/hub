// Recettes de capture : comment entrer dans chaque app pour montrer l'intérieur plutôt que
// l'écran d'accueil. Une entrée par slug, lue par scripts/screenshot.mjs :
//   etapes(page, o)  gestes à faire une fois la page chargée (o : aides ci-dessous)
//   url              adresse à ouvrir à la place de la démo
//   cadre            { x, y, width, height } : zoom sur une zone (jeux en portrait, minuscules sur ordinateur)
//   manuelle: true   app derrière un mot de passe : la capture faite à la main n'est jamais remplacée
// Sans recette, la capture générique cherche un bouton « Jouer », « Nouvelle partie », « Exemple »…

// Clic par le DOM : les jeux en 3D rendent trop lentement sans carte graphique pour un vrai clic.
// cible : sélecteur CSS, ou « =Texte » pour un bouton visible dont le libellé commence ainsi.
export const aides = page => ({
  attendre: ms => page.waitForTimeout(ms),
  point: (x, y) => page.mouse.click(x, y),
  clic: async (cible, puis = 1500) => {
    await page.waitForFunction(trouver, cible, { timeout: 60000, polling: 500 });
    await page.evaluate(c => { window.__cible(c).click(); }, cible);
    await page.waitForTimeout(puis);
  },
});
const trouver = c => {
  window.__cible = c => c.startsWith('=')
    ? [...document.querySelectorAll('button, a, [role=button]')].filter(e => e.checkVisibility())
      .find(e => e.innerText.trim().startsWith(c.slice(1)) || e.getAttribute('aria-label') === c.slice(1))
    : document.querySelector(c);
  return !!window.__cible(c);
};

const DEBUT = /^(nouvelle partie|nouveau jeu|jouer|commencer|new game|play|start|plan d.exemple|exemple|essayer)/i;
export async function generique(page, o) {
  // Deux écrans au plus : beaucoup de jeux enchaînent « Jouer » puis « Nouvelle partie ».
  for (let i = 0; i < 2; i++) {
    const clique = await page.evaluate(src => {
      const re = new RegExp(src, 'i');
      const b = [...document.querySelectorAll('button, a[href^="#"], [role=button]')]
        .find(e => e.checkVisibility() && re.test(e.innerText.trim()));
      b?.click();
      return !!b;
    }, DEBUT.source);
    if (!clique) return;
    await o.attendre(4000);
  }
}

export const RECETTES = {
  idee: { manuelle: true },
  source: { manuelle: true },
  stockportfolio: { manuelle: true },
  'studio-crea': { manuelle: true },

  '4-cavapo': { etapes: (p, o) => o.clic('#nouvelle', 4000) },
  crazyracing: { etapes: async (p, o) => { await o.clic('#m-course'); await o.clic('#c-partir', 9000); } },
  cyclop: { etapes: async (p, o) => {
    await o.clic('#nouvelle', 2500); await o.clic('#carte-jouer', 6000); await o.clic('=Compris', 8000);
  } },
  'cyclop-td': { etapes: async (p, o) => {
    await o.clic('#lancer', 2500); await o.clic('#nouvelle', 2000); await o.clic('=Normal', 9000);
  } },
  factokid: { cadre: { x: 200, y: 90, width: 880, height: 550 }, etapes: async (p, o) => { await o.point(640, 328); await o.attendre(3000); } },
  hapax: { etapes: async (p, o) => {
    await o.clic('#nouvelle', 2500);
    // deux visiteurs au choix parmi trois, tirés au sort
    await p.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.checkVisibility()).slice(0, 2).forEach(b => b.click()));
    await o.clic('#allumer', 6000);
  } },
  k2: { cadre: { x: 320, y: 210, width: 640, height: 400 }, etapes: (p, o) => o.clic('#btn-play', 4000) },
  kingvi: { etapes: async (p, o) => {
    await p.locator('#title-new').waitFor({ timeout: 30000 });
    // le jeu peut demander un second clic de confirmation, valable peu de temps
    for (let i = 0; i < 12 && await p.locator('#title-new').isVisible(); i++) await o.clic('#title-new', 700);
    await o.attendre(4000);
    for (let i = 0; i < 5; i++) { await o.point(640, 420); await o.attendre(1500); }
    await o.attendre(6000);
  } },
  'pierre-et-les-rats': { etapes: async (p, o) => {
    await o.clic('#title-new', 13000);
    for (let i = 0; i < 4; i++) { await o.point(640, 420); await o.attendre(1500); }
    await o.attendre(6000);
  } },
  'space-crusader': { cadre: { x: 320, y: 0, width: 640, height: 400 }, etapes: async (p, o) => {
    await o.clic('#btnJouer'); await o.point(645, 385); await o.attendre(2000);
    await o.clic('#btnHeroAleatoire', 5000); await o.point(528, 228); await o.attendre(1000);
    await o.point(640, 700); await o.attendre(6000);
  } },
  'Urban-Mobility-Simulator': { etapes: async (p, o) => { await o.clic('#nouvelle', 4000); await o.clic('=Show the place', 5000); } },

  'elec-aiti': { etapes: async (p, o) => {
    for (const [nom, x, y] of [['Plafonnier', 400, 410], ['Plafonnier', 760, 430], ['Prise simple', 560, 400], ['Prise double', 830, 400], ['Va-et-vient', 600, 500]]) {
      await p.locator('button.palette__item', { hasText: nom }).first().click();
      await o.point(x, y); await o.attendre(400);
    }
  } },
  'factsheet-creator': { etapes: async (p, o) => { await o.clic('=Create a factsheet', 2000); await o.clic('=Skip', 1500); } },
  'front-14-18': { etapes: (p, o) => o.clic('=La tranchée', 40000) },
  fusain: { etapes: async (p, o) => { await o.clic('=Dessin'); await o.clic('=Nouveau projet'); await o.clic('=Créer', 3000); } },
  'gsc-tools': { url: 'https://supershivas.github.io/gsc-tools/europa/europa-3d.html', etapes: (p, o) => o.clic('#skip', 9000) },
  'les-carnets-wp': { url: 'https://lescarnets.fr/category/carnets/ameriques/cuba/', etapes: async (p, o) => {
    await p.evaluate(() => document.querySelector('[id^="croquis-"]')?.scrollIntoView({ block: 'start' }));
    await o.attendre(4000);
  } },
  'paris-1871': { etapes: async (p, o) => { await o.clic('=La barricade', 25000); } },
  'pixel-studio': { etapes: async (p, o) => {
    await o.clic('=Fichier', 500);
    const choix = p.waitForEvent('filechooser');
    await o.clic('#miImportImg', 0);
    await (await choix).setFiles(new URL('../assets/projects/cyclop-td/thumb.jpg', import.meta.url).pathname);
    await o.attendre(3000);
  } },
  roomplanner: { etapes: async (p, o) => { await o.clic('#empty-example', 2000); await o.clic('#tab-3d', 6000); } },
};
