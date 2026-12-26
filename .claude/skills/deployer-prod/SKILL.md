---
name: deployer-prod
description: Déploie Starfall en production sur Coolify après la fusion d'une PR par le mainteneur, vérifie le site (santé, version servie, API) et consigne journal et knowledge. À utiliser quand le mainteneur annonce une fusion (« c'est mergé ») ou demande un déploiement.
argument-hint: "[numéro de la PR fusionnée]"
---

# Déployer Starfall en production

Production : <https://starfall.chinour.fr>, application Coolify `thjubtxkndmd68pfif9kc64m`, branche `main`, image
Docker du dépôt, volume `/data` (sauvegardes, statistiques, copies). Pas de déploiement automatique au push.

## Règles

- Déployer seulement ce que le mainteneur a fusionné ou demandé ; ne jamais fusionner soi-même.
- Ne jamais reconfigurer l'application (branche, port, volume, santé) sans son accord explicite dans la demande.
- Un build raté laisse l'ancien conteneur en service : la production ne tombe pas, mais la correction passe par une
  branche et une PR, comme le reste.

## Étapes

1. Vérifier la fusion et la version attendue :
   `gh pr view <n> --repo adrien-chinour/starfall --json state,mergeCommit` (état `MERGED`), puis
   `git fetch origin && git show origin/main:src/data/version.ts`. Le journal des versions doit s'ouvrir sur
   cette version : `git show origin/main:CHANGELOG.md | grep -m1 '^## [0-9]'`. Sinon, ne pas déployer : le
   signaler et proposer la PR qui ajoute l'entrée.
2. Lancer : `coolify deploy uuid thjubtxkndmd68pfif9kc64m`, et noter l'identifiant du déploiement.
3. Attendre, en tâche de fond si besoin (le build prend quelques minutes) : interroger
   `coolify app deployments list thjubtxkndmd68pfif9kc64m --format json` jusqu'au statut `finished` ou `failed`
   de ce déploiement.
4. En cas d'échec, lire le journal du build :
   `coolify app deployments logs thjubtxkndmd68pfif9kc64m <déploiement> -n 0`. Reproduire le build réel avec
   `git archive origin/main | docker build -` : Coolify construit depuis git, un fichier ignoré par git manque.
5. Vérifier le site :
   - `curl -s https://starfall.chinour.fr/api/health` répond `{"ok":true}` ;
   - le bundle servi contient la version attendue : prendre son nom dans
     `curl -s https://starfall.chinour.fr/ | grep -o 'assets/index-[^"]*\.js'`, puis y chercher la chaîne de
     version et un texte propre au changement ;
   - `curl -s -o /dev/null -w "%{http_code}" -X POST https://starfall.chinour.fr/api/events -H 'content-type: text/plain' --data '{}'`
     répond `400` : l'API de statistiques répond et refuse un lot vide.
   - `curl -s https://starfall.chinour.fr/design/ | grep -c "système de design"` répond `1` : le système de design
     est servi.
6. Consigner, selon le standard des notes du workspace : une entrée de journal (portée `code/starfall`, avec
   l'identifiant du déploiement) et la fiche `knowledge/projets/starfall.md` (version en production, date). Lancer
   `scripts/check-knowledge.sh` et ne commiter que ses propres fichiers : d'autres sessions modifient le workspace
   en parallèle.
7. Dire au mainteneur ce qui est en ligne et ce qu'il peut essayer, en reprenant les lignes de l'entrée du
   journal des versions (onglet Versions du guide, ou <https://starfall.chinour.fr/#versions>).
