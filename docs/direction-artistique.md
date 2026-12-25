# Starfall — direction artistique

Statut : **proposition à valider** (jalon 0, révisée le 2026-12-25). La planche visuelle et le prototype de vol sont
en artefact privé : <https://claude.ai/artifact/CmD9ntUVqsP9jFwfXNfHHL> ; source : `design/fondations.html`.

## Intention

Science-fiction sombre et réaliste, dans la famille des jeux de conquête spatiale par navigateur : espace presque
noir, planètes et nébuleuses peintes, coques en métal ombré, interface en panneaux métalliques biseautés à liseré
cyan. Starfall garde sa propre identité : aucun visuel, logo ni mise en page repris d'un jeu existant.

Tout est dessiné par le code (Canvas 2D), sans image : les sprites restent nets à toutes les tailles, et un nouveau
vaisseau s'ajoute comme une fonction de dessin.

## Couleurs

| Rôle | Couleur | Usage |
|---|---|---|
| Vide | `#04070d` | fond de l'espace et de la page |
| Panneau | `#152131` → `#0b121c` | dégradé des panneaux d'interface |
| Arête | `#26364b`, `#3a5372` | bordures, séparateurs |
| Texte | `#d5dfea`, secondaire `#8a9bb0` | |
| Acier canon | `#d2dbe5` → `#6f7c8c` → `#12161c` | coques du joueur, sombres et liserées de lumière |
| Braise | `#ff7832` | évents thermiques, chaleur des moteurs |
| Cyan | `#4fc3f7` | ce qui est à soi : liserés, tirs, bouclier, XP, réacteurs |
| Rouge | `#e5483b` | ennemis, tirs ennemis, coque basse |
| Or | `#e9b65a` | butin, crédits, récompenses, élites |

Rareté : commun `#a9b3bf`, peu commun `#5fd38d`, rare `#5b9dff`, épique `#b47cff`, légendaire `#e9b65a`.

## Typographie

- Titres, HUD, chiffres : **Rajdhani** (Google Fonts), lettres techniques et serrées.
- Texte courant : **Titillium Web**.

## Vaisseaux

Vue de dessus, nez vers l'avant, éclairage fixe venant du haut à gauche. Le ton est militaire et agressif : coques
sombres en acier canon, silhouettes en lame (ailes dentelées, ailerons arrière, éperon, proue en fourche), armes en
évidence qui dépassent de la proue. Chaque coque se compose avec un petit kit de primitives (`plate`, `metal`,
`grain`, `bevel`, `rim`, `lines`, `rivets`, `vent`, `heat`, `seam`, `lights`, `hazard`, `decal`, `chev`, `tally`,
`greeble`, `gun`, `rail`, `missile`, `cells`, `bell`, `visor`, `turret`, `dish`, `antenna`, `spec`, `grime`, `nav`) :

- liseré de lumière sur les arêtes éclairées (`rim`), qui détache les coques sombres du fond ;
- lignes d'énergie cyan lumineuses le long des coques (`seam`), évents thermiques rougeoyants (`heat`) ;
- armes lisibles : railguns à bobines cyan, canons lourds, missiles à pointe rouge, silos verticaux, canon spinal ;
- cockpits en visière anguleuse fumée, avec reflet et lueur d'instruments ;
- chevrons rouges et marques de victoires peints, immatriculations ;

- plaques empilées : chaque plaque projette une ombre portée sur celle du dessous, porte un dégradé métallique à
  arête centrale, un grain de métal brossé, un biseau sombre et un liseré clair ;
- rivets, lignes de panneaux (trait sombre doublé d'un reflet), grilles d'aération à lamelles ;
- détails mécaniques (« greebles ») sur l'épine dorsale, hublots éclairés en rangées, bandes de danger jaunes et
  noires, immatriculations peintes (`SF-01`, `BSN-3`…) ;
- canons à bouches et bagues, tuyères en cloche à intérieur chauffé et halo, antennes avec feu rouge, radars ;
- usure : suie près des tuyères, rayures et taches ; reflet spéculaire le long de l'arête ;
- cockpit vitré à montants et reflets, tourelles orientables, feux de navigation rouge à bâbord, vert à tribord,
  blancs à la proue ;
- bandes cyan sur les coques du joueur, rouges sur les pirates (rouille et métal sombre).

Taille en vol : la caméra est zoomée, le Moucheron mesure 54 u, soit près de 100 px sur un écran large au zoom de
base (le zoom suit la taille de l'écran, environ 55 px sur un téléphone en portrait), et jusqu'à 145 % de cette taille. Les autres coques gardent leurs proportions (Faucon 34, Bastion 52, Héron 74,
Léviathan 120 pour un Moucheron de 24). Chaque vaisseau est rendu une fois en sprite hors écran à la résolution
du zoom maximal, puis tourné à chaque frame ; la tourelle du joueur est un sprite à part, qui pivote seul.

Repères de vol : destination en cercle cyan à quatre graduations, trajet en pointillés animés, onde au clic ;
objectif de quête en losange doré avec sa distance, au-dessus de la cible ou en bord d'écran ; suivi de quête dans
un cadre du HUD (titre en gris, mission en blanc, objectif en cyan, ou « niveau N requis » en rouge) ;
ennemis hors champ en flèches rouges au bord de l'écran, plus pâles tant qu'ils sont passifs.

## Décor

- Trois plans d'étoiles en parallaxe, nébuleuses en nappes douces, planètes peintes (dégradé, bandes, terminateur,
  halo d'atmosphère) en arrière-plan lent.
- Astéroïdes ombrés à cratères, en rotation lente.
- Station : moyeu, anneau de modules en rotation, panneaux solaires, feux clignotants.

## Interface

- Panneaux : dégradé sombre, bordure fine, en-tête marqué d'un trait cyan lumineux à gauche.
- Jauges : fond très sombre, remplissage en dégradé, halo pour le bouclier.
- HUD de vol : cadres translucides avec coins cyan, minicarte circulaire ; galons du grade à gauche de la barre d'XP.
- Galons de grade : écusson sombre en pointe, chevrons d'argent (Cadet à Lieutenant), galons d'or (Capitaine à
  Capitaine de vaisseau), étoiles d'or sur fond pourpre sombre pour l'état-major, lauriers pour l'Amiral.
- Promotion : bannière centrale dorée, galons en grand, nom du grade et ce qu'il débloque.

## À valider

1. La direction réaliste et sombre, et la palette ci-dessus.
2. Le niveau de détail et les silhouettes des cinq vaisseaux.
