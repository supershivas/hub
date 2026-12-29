@.claude/conventions.md

# Hub — portfolio

## Description

Hub central qui référence toutes les apps, jeux et sites de Supershivas, avec liens vers démos, repos et articles.
Production : https://supershivas.github.io/hub/
Catégorie : secondaire. Cible : mobile et bureau.

## Stack

Vanilla JS statique (modules ES, sans build), GitHub Pages via GitHub Actions. Aucune base : tout est dans `data/projects.json` (`schemaVersion` 1). Routage par hash (`#/`, `#/p/<slug>`, `#/creer/jeu`, `#/creer/app`, `#/outils/<outil>`, `#/liens`, `#/organiser`).

## Structure

`data/projects.json` (données), `js/app.js` (rendu), `js/creer.js` (onglet Créer : prompts de nouveau jeu et de nouvelle app), `js/outils.js` (onglet Mini-outils : un outil = une entrée du tableau `OUTILS`, valeurs gardées dans `localStorage` `hub-outil-<slug>`, salaires de J et B communs dans `hub-outil-salaires`), `js/organiser.js` (page Organiser : nom, type, étoiles, visibilité), `css/style.css`, `scripts/new-project.mjs` (ajout et validation), `docs/AJOUTER-UN-PROJET.md`, `scripts/sync-repos.mjs` + `scripts/enrich-projects.mjs` (version, date, modifications, roadmap) + `scripts/screenshot.mjs` et `scripts/captures.mjs` (ajout automatique des nouveaux dépôts, workflow `sync-repos.yml`). Un ajout de projet est un changement de contenu : pas de bump de version.

## Exceptions aux conventions

Mode sombre uniquement (défaut voulu), pas de PWA ni de Supabase (app secondaire). L'export JSON des Réglages est `projects.json`.

## Pièges connus

Nom, type, étoiles et visibilité se modifient sur la page Organiser (type et étoiles aussi sur la fiche) : enregistrés dans `localStorage` (`hub-edits`), publiés par un commit sur `main` via l'API GitHub avec un jeton fin gardé dans le navigateur (`hub-gh-token`, jamais exporté). `sync-repos` et `enrich-projects` n'écrivent jamais ces champs sur un projet existant : ne pas le changer. Un nouveau dépôt est un jeu s'il contient `.claude/conventions-jeu.md`, sinon selon son topic GitHub.

Captures : elles montrent l'intérieur de l'app, jamais l'accueil. Une recette par slug dans `scripts/captures.mjs` (clics à faire) ; sans recette, un essai générique sur « Jouer », « Nouvelle partie »… `capture` (version, date) est écrit par `screenshot.mjs`, qui refait l'image quand la version mineure change, après 5 correctifs, ou 14 jours sans numéro de version (3 jours minimum entre deux), et ne la remplace que si elle diffère. Une recette cassée garde l'ancienne image et affiche `ECHEC` dans le journal du workflow. Idée, Source, Stockportfolio et Mon petit studio créa sont derrière un mot de passe (`manuelle: true`) : captures faites en local avec des données inventées, jamais les vraies.

Les projets sont classés par `updated` (le plus récent d'abord), sans autre tri. Les champs `tier` (primaire/secondaire) et `stars` (1 à 5) se règlent à la main (affichage seulement) ; `version`, `updated`, `lastChanges`, `roadmap` sont écrits par `enrich-projects.mjs` (ne pas les éditer). Il lit la branche `main` en priorité, puis la branche par défaut : certains dépôts (Fusain, AutoCompare, Stockportfolio) ont gardé comme branche par défaut une vieille branche de travail, et le hub restait figé sur leur ancienne version. `summary` est la description visible (carte et fiche) : la remplacer quand `sync-repos` a mis « À compléter. » ou une phrase vague. `description` ne doit pas répéter `summary`. La fiche montre `screenshots`, ou à défaut `thumbnail`.

Les projets avec `visible: false` sont masqués mais restent dans le fichier. Le lien repo de `les-carnets-wp` (privé) est volontairement absent.

L'outil « Nouveau jeu » lit en direct les fichiers de game-system sur raw.githubusercontent.com (`templates/PROMPT-NOUVEAU-JEU.md`, `GENRES.md`, `INSPIRATION.md`, `MES-INSPIRATIONS.md`), et « Nouvelle app » celui de design-system (`templates/PROMPT-NOUVELLE-APP.md`) : ne pas les recopier dans le hub. Le formulaire s'appuie sur les lignes « À quoi elle sert : [ … ] » et « Avant d'écrire du code : » du modèle. Les brouillons des deux formulaires sont dans `localStorage` (`hub-creer-jeu`, `hub-creer-app`). Les choix (inspirations, apps modèles) s'ouvrent dans une modale, jamais dans un onglet. Le toast est un `popover` (rouvert à chaque message) pour passer devant les modales.

Cache de GitHub Pages (10 min) : `index.html` et `js/app.js` chargent les fichiers avec `?v=X.Y.Z`. Après chaque changement de `version.json`, lancer `node scripts/stamp-version.mjs` (le déploiement échoue sinon). Sans estampille, un navigateur a exécuté l'ancien `creer.js` contre des fichiers supprimés et le prompt d'app restait vide (v1.4.1). Un nouveau module importé depuis `app.js` est estampillé tout seul ; un import ajouté ailleurs doit être ajouté au script.
