---
name: essai-jeu
description: Essaie Starfall dans un vrai navigateur et produit les captures d'une PR. Build local sans API, Chrome piloté par Playwright sur une sauvegarde préparée (mission, vaisseau, équipement), captures bureau et mobile relues une à une, publiées sur la branche `captures`, tableau Markdown pour la description de la PR. À utiliser pour tout changement de rendu, d'interface ou de gameplay, et avant d'ouvrir ou de compléter une PR de gameplay.
argument-hint: "[ce qu'il faut montrer]"
---

# Essai dans le navigateur et captures de PR

Règle du projet (`CLAUDE.md`) : une PR qui touche au gameplay ou au rendu montre des captures des ajouts dans sa
description. Ce skill les produit avec le kit `scripts/essai/kit.ts` (Playwright, `playwright-core` en dépendance de
dev, Chrome de la machine).

## 1. Construire et servir

1. Build sans API joignable, pour ne rien écrire dans la production (sauvegardes en ligne, statistiques) :
   `VITE_STARFALL_API=http://127.0.0.1:9/api vp build`.
2. Choisir un port libre (`ss -ltn | grep -c ":<port> "` doit donner 0 ; d'autres sessions tournent en parallèle),
   puis lancer en tâche de fond `vp preview --port <port> --strictPort --host 127.0.0.1`. L'arrêter à la fin par
   l'identifiant de sa tâche, jamais par `pkill -f`.

## 2. Écrire le scénario

Un fichier `.ts` hors du dépôt (`$CLAUDE_JOB_DIR/tmp/` ou `/tmp/`), qui importe le kit par son chemin absolu.
Modèle : `scripts/essai/exemple.ts` (écrans de la cité, combat dans la nébuleuse, Varek, mobile).

| Fonction du kit | Effet |
|---|---|
| `progressAt("3.2", { ship, ships, gear, credits, insignes, home… })` | sauvegarde d'un pilote arrivé à la mission, au niveau minimal, destinations déjà découvertes connues |
| `launch()`, `finish(browser)` | ouvre Chrome ; ferme et sort en erreur si la page a levé une erreur JavaScript |
| `open(browser, progress, { device: "bureau" \| "mobile" })` | écran titre sur cette sauvegarde (ferme la page précédente : une seule page WebGL à la fois) |
| `continueGame`, `undock`, `tab(s, "Chantier naval")` | titre → station du port d'attache ; décollage ; onglet de la cité |
| `teleport(s, x, y)`, `hold(s, ms)` | déplace et arrête le vaisseau ; laisse tourner le jeu vaisseau immobile, le temps que la caméra se pose |
| `invulnerable(s)`, `spawn(s, "frigate", dx, dy, { lv, elite, aggro })` | coque à 1 000 000 ; ennemi près du vaisseau (via `window.starfall.spawn`) |
| `shot(s, "nom", full?)` | `<ESSAI_OUT>/nom.png` ; `full` pour un écran qui défile (station), jamais en vol |

Coordonnées des repères : `src/data/quest.ts` (`LUMEN`, `FORGE`, `BEACONS`, `KAPPA`, `RELAY`, `HIVE`, `VIGILANT`).
Pour le reste, `page.evaluate` sur `window.starfall.state` (état complet de la partie).

## 3. Lancer et relire

1. `ESSAI_URL=http://127.0.0.1:<port>/ ESSAI_OUT=<dossier> node <scénario>.ts`. Code de sortie 1 : erreur
   JavaScript dans la page, à corriger avant de continuer.
2. Ouvrir **chaque** capture avec Read. Refaire la prise si :
   - le sujet est hors cadre ou sous un panneau du HUD. Le panneau Navigation occupe le bas de l'écran au centre sur
     bureau et en bas à droite sur mobile : placer le sujet dans la moitié haute ;
   - la caméra n'est pas posée : `hold` d'au moins 2,5 s après un `teleport`, 5 s pour un boss ;
   - le sujet attendu n'y est pas. Un chasseur furtif occulté est presque invisible, c'est voulu : attendre son
     attaque ou le dire dans la légende.
3. Un défaut vu sur une capture est un vrai défaut du jeu : le corriger ou le signaler, ne pas recadrer pour le
   cacher.

## 4. Publier

1. Worktree de la branche orpheline `captures` :
   `git worktree add ~/code/.worktrees/starfall/captures captures`, s'il n'existe pas, sinon `git -C … pull`.
2. Copier les captures dans `<branche-de-travail>/`, noms en kebab-case qui disent ce qu'on voit
   (`chantier-naval.png`, `mobile-nebuleuse.png`).
3. Commiter (`docs: captures de <branche>`) et pousser `captures`. Jamais sur `main`.
4. Lien d'une image : `https://raw.githubusercontent.com/adrien-chinour/starfall/captures/<branche>/<nom>.png`.

## 5. Décrire dans la PR

Une section `## Captures` entre « Ce qui change en jeu » et « Technique » (modèle `.github/pull_request_template.md`).
Bureau en tableau à deux colonnes, légendes en gras ; mobile en `<img src="…" width="260" alt="…">` côte à côte.
Dire en une phrase que la coque affiche 1 000 000 quand le vaisseau a été rendu invulnérable.

PR déjà ouverte : `gh pr edit` échoue sur ce dépôt (Projects classic) ; écrire le corps dans un fichier et lancer
`gh api -X PATCH repos/adrien-chinour/starfall/pulls/<n> -F body=@<fichier>`.

## Pièges

- Chrome logiciel (SwiftShader) : lent, scénarios courts, une page à la fois.
- Après un long `teleport`, le décor proche apparaît en une ou deux secondes.
