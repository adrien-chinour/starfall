# Starfall — statistiques de jeu

Décision du 2026-12-25 : le jeu enregistre des événements anonymes pour étudier la progression, la difficulté et
les appareils des joueurs. Ni compte, ni e-mail, ni adresse IP stockée. Le joueur coupe l'envoi depuis l'écran titre
(« Statistiques : actives / coupées ») ; une fois coupé, rien n'est enregistré ni envoyé, et la file en attente est
vidée.

## Fonctionnement

- **Identifiants** : un identifiant d'appareil tiré au hasard et gardé par le navigateur (`starfall.device`), un
  identifiant de session par chargement de page, l'identifiant de la sauvegarde en ligne quand l'appareil en a une
  (il relie les appareils d'un même joueur) et la version du jeu (`src/data/version.ts`).
- **Client** : `src/telemetry/telemetry.ts` met les événements en file et les envoie par lots de 150 au plus, toutes
  les 30 s, quand la page est masquée et à sa fermeture. Le corps part en `text/plain` (requête simple, sans
  pré-vérification CORS) vers la même API que la sauvegarde en ligne. Sans réseau, les événements attendent (600 au
  plus, les plus anciens partent d'abord). `src/telemetry/tracker.ts` tire les événements du jeu de ceux de la
  simulation ; la simulation n'en sait rien.
- **Serveur** : `POST /api/events` (`server/events.ts`) vérifie le lot (identifiants, 200 événements, 24 clés de
  24 caractères, textes coupés à 160), écarte un événement mal formé sans refuser le reste, et limite à 120 lots par
  adresse et par 10 min. Les événements vont dans une base à part, `EVENTS_PATH` (`/data/events.db` en production),
  copiée chaque jour avec la base des sauvegardes (`backups/events-AAAA-MM-JJ.db`, 14 gardées) et purgée au-delà de
  365 jours.

## Vigie

Les mêmes événements partent aussi vers Vigie (`code/vigie`), l'outil d'observabilité commun aux projets, où ils se
lisent. La base ci-dessus reste une seconde copie, le temps que Vigie ait ses propres sauvegardes. `src/telemetry/vigie.ts` fait le lien :

- même identifiant d'appareil et de sauvegarde, même réglage : statistiques coupées, rien ne part ;
- `session_start` y ajoute la famille du navigateur et du système (`browser`, `os`) et le nom du site d'où
  vient le joueur (`referrer`, sans la page ni ses paramètres), et Vigie reçoit les temps de
  chargement de la page (Web Vitals) ; `perf` devient la mesure `fps` ;
- les erreurs y ont leur pile d'appels, traduite vers nos sources.

Le navigateur envoie à `POST /api/vigie`, que notre serveur relaie avec la clé : Vigie ne voit pas l'adresse du joueur.
Le serveur y ajoute la durée des appels de sauvegarde et ses erreurs. Variables d'exécution : `VIGIE_URL` et `VIGIE_KEY` ;
sans elles, le relais jette ce qu'il reçoit. Au démarrage, le serveur donne à Vigie les source maps du build, que
`vite.config.ts` range dans `dist-maps/` : elles ne sont jamais servies. Le SDK est le paquet npm
`@adrien-chinour/vigie`.

## Catalogue des événements

Chaque événement porte son heure (client, en ms) et son type ; les données sont plates.

| Type | Quand | Données |
|---|---|---|
| `session_start` | chargement de la page | `touch`, `w`, `h`, `dpr`, `lang`, `standalone` (lancé depuis l'icône installée : plein écran ou fenêtre d'application), `save`, `level`, `quest`, `bloom`, `muted` |
| `app_installed` | jeu installé sur l'appareil (bouton « Installer le jeu » ou menu du navigateur) | `level` |
| `perf` | toutes les 2 min de vol, page visible | `fps` (images par seconde, d'après l'image médiane), `p95` (ms, les images lentes), `work` (ms de calcul et de rendu par image, médiane), `dpr` (résolution de rendu), `bloom`, `calls` (appels de dessin), `tris` (milliers de triangles), `w`, `h` |
| `quality_down` | la résolution de rendu baisse, le jeu tournant sous 40 i/s | `dpr` (nouvelle résolution), `fps` |
| `session_end` | fermeture de la page | `secs` (durée de la page), `play` (secondes de vol) |
| `heartbeat` | chaque minute de vol | `screen`, `x`, `y`, `zone`, `level`, `credits`, `play`, `ship` (vaisseau piloté), `ash` (dans un nuage de cendre), `k_<type>` (ennemis détruits depuis le précédent, `k_elite`), `boosts` (boosts lancés depuis le précédent, absent si aucun) |
| `new_game`, `continue` | écran titre | `had` ; `level`, `quest` |
| `mission_start` | une mission devient jouable | `id`, `level`, `resumed` (déjà en cours à l'ouverture) |
| `mission_done` | mission accomplie | `id`, `level`, `secs` (vol depuis son début), `deaths`, `whole` (commencée dans la session) |
| `chapter_done` | dernier objectif d'un chapitre | `chapter`, `level`, `play` |
| `level_up`, `promotion` | gain de niveau, de grade | `level`, `play` ; `grade`, `level` |
| `death` | vaisseau détruit | `x`, `y`, `zone`, `level`, `by` (type d'ennemi ou `inconnu`), `boss` (un boss était là), `mission` |
| `towed` | remorquage au port | `home`, `level` |
| `dock`, `undock` | amarrage, décollage | `station`, `level` ; `station`, `hull` (% de coque) |
| `repair`, `emergency_repair`, `sell` | services de la station | `cost`, `level` ; `level` ; `credits`, `what` (`scrap`, `parts`, `ore`), `station` |
| `mine` | rocher miné | `ore` (`ferrite`, `cendrite`, `iridium`, `abyssite`), `n` (unités), `level` |
| `craft_start`, `craft_done` | commande passée à l'Atelier ; livrée | `kind` (`item`, `gear`), `id` (consommable ou emplacement), `n`, `level` |
| `item_use` | consommable utilisé en vol | `id` (`nanites`, `cell`, `overcharge`, `emp`), `zone` (nom), `level` |
| `plan` | plan de Mk V trouvé | `slot` (`weapon`, `shield`, `engine`, `armor`), `from` (`rover`, `relic`, `named`), `level` |
| `jump`, `jump_cancel`, `discover` | saut quantique, découverte (ou relais rallumé) | `dest`, `x`, `y` ; `reason` ; `dest`, `level` |
| `boss_spawn`, `boss_kill` | boss apparu, abattu | `name`, `level`, `foe` ; `name`, `secs` (durée du combat), `level` |
| `salvage`, `unlock` | épave vidée, déblocage (`beam` : rayon installé, `forge` : Forge localisée) | `scrap`, `parts`, `blackbox` ; `what` |
| `beacon` | balise du réseau Lumen rallumée | `index` (0 à 2), `level`, `play` |
| `line_relay` | relais de la ligne tenu 25 s (mission 4.5) | `index` (0 à 2), `level`, `play` |
| `rift_probe` | faille sondée 8 s (mission 5.3) | `index` (0 à 2), `level`, `play` |
| `fragment` | fragment de ce qui est tombé récupéré (mission 5.6) | `index` (0 à 2), `level`, `play` |
| `mirror_step` | étape du Miroir franchie : journal copié (6.4), vague repoussée (6.5), sentinelle rallumée (6.6) | `step` (`log`, `wave`, `sentinel`), `index` (0 à 2), `level`, `play` |
| `ship_buy`, `ship_switch` | chantier naval de Lumen | `ship`, `level`, `credits`, `insignes` (prix payé) ; `ship`, `level` |
| `shop_buy` | achat de minerai à la Boutique d'une station | `ore`, `n`, `credits`, `station`, `level` |
| `gear_buy` | équipementier de Lumen | `slot`, `mk` (niveau atteint), `credits`, `level` |
| `drone_collect`, `drone_upgrade` | drone de récolte déchargé, amélioré | `hours`, `value` (crédits de valeur), `mk`, `full` (soute pleine), `level` ; `mk` (niveau atteint), `credits`, `level` |
| `map_open`, `settings`, `stats_on` | interface | — ; `muted`, `bloom` ; — |
| `guide` | onglet du guide ouvert (à l'ouverture et à chaque changement d'onglet) | `tab` (`about`, `content`, `faq`, `versions`), `from` (écran d'où il s'ouvre, `guide` pour un changement d'onglet) |
| `cloud_on`, `cloud_link`, `cloud_claim`, `cloud_resolve` | sauvegarde en ligne | `level` ; — ; `ok` ; `keep` |
| `gamepad`, `error` | manette branchée, erreur JavaScript (5 par session) | `id` ; `msg`, `src` |
| `contract_accept` | contrat accepté au tableau d'une station | `kind` (`bounty`, `named`, `salvage`, `delivery`, `survey`), `station`, `zone` (0 à 4), `level` |
| `contract_done` | contrat rempli | `kind`, `credits`, `insignes`, `level`, `done` (contrats remplis au total) |
| `contract_abandon`, `contract_reroll` | contrat abandonné ; nouvelles offres payées | `kind`, `level` ; `credits`, `level` |
| `incident` | incident en vol déclenché | `kind` (`distress`, `cache`, `ambush`), `zone`, `level` |
| `incident_end` | incident terminé | `kind`, `ok` (réussi), `credits`, `level` |
| `daily_done` | journalière remplie | `kind` (`hunt`, `elite`, `named`, `salvage`, `incident`, `contract`, `travel`, `scrap`, `explore`, `mine`, `craft`), `index` (0 à 2), `level` |
| `daily_all` | les trois journalières du jour remplies | `streak` (jours d'affilée), `insignes` (bonus), `level` |
| `rover_spawn`, `rover_kill` | boss errant apparu ; abattu | `name`, `zone` (0 à 4), `level` ; et `insignes` |
| `probe` | sonde lancée | `zone` (nom), `level` |
| `site_done` | site caché décodé | `kind` (`relic`, `stash`, `archive`), `zone` (0 à 4), `level`, `ambush` (embuscade au décodage) |
| `weekly_wreck` | épave de la semaine fouillée (Cimetière de la Flotte) | `name` (croiseur), `level` |
| `quarry_raid` | pillards attirés par le laser aux Carrières | `level` |
| `fief_taken` | poste des Fiefs pris | `post` (`ecluse`, `grandclou`, `scorie`, `briselame`), `held` (postes tenus, 0 à 4), `level` |
| `fief_assault` | la Rouille menace un poste tenu | `post`, `held`, `level` |
| `fief_saved`, `fief_lost` | assaut repoussé ; poste perdu | `post`, `level` ; et `held` |
| `tribute` | tribut des fiefs encaissé | `credits`, `held`, `level` |
| `storm_relic` | relique de l'Orage décodée | `index` (emplacement, 0 à 5), `level` |
| `named_kill` | élite nommé abattu | `name`, `credits`, `insigne` (un insigne tombé), `level` |

Le serveur envoie aussi à Vigie, à son démarrage puis toutes les heures, quatre comptes de la sauvegarde en ligne
(`server/measures.ts`) : `cloud_saves` (parties gardées), `cloud_saves_day` (écrites en 24 h), `cloud_devices` (appareils
reliés) et `cloud_shared` (parties sur plusieurs appareils). Des totaux, sans identifiant.

Un nouvel événement, ou une donnée changée, se reporte dans ce tableau dans la même PR.

## Lire les statistiques

**Tableau de bord** : Vigie, projet `starfall` (pages Aperçu, Combat, Joueurs, Progression, Contenu, Technique et
Sauvegardes). Il remplace la page `/admin` du jeu, retirée le 2026-12-29.

**En ligne de commande** : `node server/stats.ts <events.db> --days 30` affiche : appareils, sessions et temps de vol, appareils tactiles,
souris et manettes, missions terminées (joueurs, durée et morts médianes), morts par zone et par cause, boss
(apparitions, victoires, durée médiane), niveau atteint par appareil, versions, images par seconde, sauvegarde en
ligne et erreurs ; `--json` donne
le même rapport en JSON. En production, depuis le terminal du conteneur dans Coolify :
`node server/stats.ts /data/events.db --days 7`.

Pour aller plus loin, la table `events` (`received_at`, `t`, `device`, `session`, `save`, `version`, `type`, `data`
en JSON) se lit avec `sqlite3` et `json_extract`, par exemple les morts du Champ de débris par cause :

```sql
SELECT json_extract(data, '$.by') AS cause, COUNT(*) FROM events
WHERE type = 'death' AND json_extract(data, '$.zone') = 'Champ de débris' GROUP BY cause ORDER BY 2 DESC;
```
