---
name: deployer-prod
description: Déploie Starfall en production. Voie normale, la publication d'une release GitHub par le mainteneur (workflow deploy), que le skill prépare puis suit ; secours, le CLI Coolify. Vérifie le site (santé, version servie, système de design, API) et consigne journal et knowledge. À utiliser quand le mainteneur annonce une fusion (« c'est mergé »), une release, ou demande un déploiement.
argument-hint: "[version, ou numéro de la PR fusionnée]"
---

# Déployer Starfall en production

Production : <https://starfall.chinour.fr>, application Coolify `thjubtxkndmd68pfif9kc64m`, branche `main`, image
Docker du dépôt, volume `/data` (sauvegardes, statistiques, copies). Coolify construit la tête de `main` ; rien ne
part au push. Le déploiement part de la publication d'une release `vX.Y.Z` (workflow `.github/workflows/deploy.yml`).

## Règles

- Déployer seulement ce que le mainteneur a fusionné ou demandé ; ne jamais fusionner soi-même.
- Seul le mainteneur crée une release ou un tag : l'agent prépare la commande, le mainteneur la lance.
- Ne jamais reconfigurer l'application (branche, port, volume, santé) sans son accord explicite dans la demande.
- Un build raté laisse l'ancien conteneur en service : la production ne tombe pas, mais la correction passe par une
  branche et une PR, comme le reste.

## Étapes

1. Vérifier la fusion et la version attendue :
   `gh pr view <n> --repo adrien-chinour/starfall --json state,mergeCommit` (état `MERGED`), puis
   `git fetch origin && git show origin/main:src/data/version.ts`. Le journal des versions doit s'ouvrir sur
   cette version : `git show origin/main:CHANGELOG.md | grep -m1 '^## [0-9]'`. Sinon, ne pas déployer : le
   signaler et proposer la PR qui ajoute l'entrée.
2. Préparer la release pour le mainteneur. Le tag est `v<version>`, sa cible la tête de `main` ; les notes sont
   l'entrée du journal des versions :
   `awk -v v="## <version> " 'index($0, v) == 1 { f = 1; next } /^## / { f = 0 } f' CHANGELOG.md > notes.md`, puis
   `gh release create v<version> --target main --title "<version> · <titre de l'entrée>" --notes-file notes.md`.
   Une release créée par un workflow (`github.token`) ne déclenche rien : elle se publie à la main.
3. Suivre le workflow `deploy` : `gh run list --repo adrien-chinour/starfall --workflow deploy --limit 1`, puis
   `gh run watch <run> --repo adrien-chinour/starfall --exit-status`, en tâche de fond (le build prend quelques
   minutes). Le job `validate` refuse un tag qui n'est pas la version du jeu ou un commit qui n'est pas la tête de
   `main` ; le job `production` lance Coolify, attend la version sur le site et fait les vérifications de l'étape 5.
4. En cas d'échec : `gh run view <run> --repo adrien-chinour/starfall --log-failed`. Un `401` ou `403` de Coolify
   vient du jeton (`COOLIFY_TOKEN`, environnement `production`) ou de la liste d'IP autorisées de l'API Coolify. Un
   build raté : `coolify app deployments list thjubtxkndmd68pfif9kc64m --format json`, puis
   `coolify app deployments logs thjubtxkndmd68pfif9kc64m <déploiement> -n 0`. Reproduire le build réel : extraire
   `git archive origin/main` dans un dossier vide, puis `docker build <dossier>`. Une archive passée sur l'entrée
   standard (`git archive origin/main | docker build -`) n'applique pas `.dockerignore` : l'échec ne se reproduit
   pas (0.9.0). Le job `Docker image` de la CI fait ce build sur chaque PR.
   Secours, si Actions ou le jeton manquent et que le mainteneur le demande :
   `coolify deploy uuid thjubtxkndmd68pfif9kc64m`, puis suivre `coolify app deployments list` jusqu'au statut
   `finished` ou `failed`.
5. Vérifier le site (le workflow le fait ; le refaire après un déploiement de secours) :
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
