# Gladius Arcis : Custodes Civitatis

Neuvième jeu de la [salle de jeux](https://salle-de-jeux-louis.vercel.app). Simili de *Thy Sword* : un jeu d'action et de plateformes à l'épée, au bouclier et à l'arc, pour défendre la Citadelle (Arx) et la Cité (Civitas) contre les pillards, les mercenaires, les usurpateurs et les sophistes. Un ou deux joueurs, au clavier ou à la manette.

En ligne : <https://gladius-arcis-custodes-civitatis.vercel.app>

*Thy Sword* n'est ici qu'une inspiration de genre : aucun nom, aucun personnage, aucune image ni aucun son n'en est repris. Tout le jeu (décors, personnages, effets, musique) est dessiné et synthétisé par le code.

## Ce que contient le jeu

- **Trois ordres jouables** : le Custos (équilibré, glaive court, bouclier d'ordonnance, arc moyen), le Sagittarius (agile, double saut léger, tir rapide, dague de parade), le Miles Gravis (robuste, épée longue, garde renforcée, arbalète lourde).
- **Campagne de la Citadelle** : huit étapes, un choix entre deux salles aux étapes 3 et 5, trois boss (le Capitaine des Pillards, le Grand Sophiste, l'Usurpateur). Progression gardée dans le navigateur.
- **Carte de la campagne** (v1.1.0) : avant chaque étape, une carte dessinée montre la route de huit étapes, les étapes franchies, l'étape en cours et, aux étapes 3 et 5, les deux salles possibles avec leur icône et leur nom ; on choisit au clavier, à la manette ou en touchant la salle. L'itinéraire déjà suivi est relu de la sauvegarde ; la carte se consulte aussi depuis le titre (« Carte de la campagne »).
- **Se baisser** (v1.1.0) : le corps passe de 44 à 28 pixels. Les flèches « hautes » et les coups portés en hauteur passent au-dessus ; les ennemis répondent par des balayages bas (annoncés par une bande rouge au sol, à éviter par un saut ou une esquive) et les flèches visent bas. Les orbes et les ondes des boss ne se baissent pas. Bouclier levé en position basse, la garde est plus solide.
- **Lice d'Honneur** : duel à deux en trois manches, ou survie par vagues, seul ou à deux, avec score.
- **Armurier de la Guilde** : les deniers améliorent le glaive, l'arc et la garde, achètent des rations, des reliques et des bénédictions.
- **Combat** : enchaînement de trois coups, fente chargée qui brise la garde, parade active puis riposte critique, arc à trajectoire parabolique avec carquois limité (les flèches plantées se ramassent), saut variable, esquive brève et invulnérable, traversée des plateformes fines par en dessous, ponts de bois qui cèdent, herses et braseros.
- **Rendu** : plans de décor en parallaxe, torches et lueurs, ombres, étincelles de parade, arrêt sur image au coup, léger tremblement (atténué si le système demande moins d'animations). Tout est dessiné en Canvas 2D, rien n'est chargé hors du code.

## Commandes

| Action | Joueur 1 | Joueur 2 | Manette |
|---|---|---|---|
| Déplacement | ZQSD ou WASD (flèches en solo) | Flèches | Stick gauche ou croix |
| Se baisser | S (flèche bas en solo) | Flèche bas | Stick ou croix vers le bas |
| Descendre d'une plateforme fine | S + Espace | Flèche bas + Entrée | Bas + A |
| Saut | Espace | Entrée ou M | A |
| Coup (maintenir : fente) | C | J ou pavé 1 | Y |
| Parade | V | I ou pavé 2 | Gâchette gauche |
| Tir | E ou G | K ou Ctrl droit | X ou gâchette droite |
| Esquive | Maj gauche ou R | L ou pavé 0 | B ou bumpers |
| Ration | X | U ou pavé 3 | Back |
| Pause | Échap | Échap | Start |

Sur téléphone ou tablette, une croix glissante et cinq boutons apparaissent à l'écran (le bouton BAS pour se baisser). Deux manettes : la première est le joueur 1, la seconde le joueur 2, et n'importe laquelle pilote les menus. Le bouton rond de pause en haut à gauche et Start (n'importe quelle manette) ouvrent le menu Pause ; au lancement, une courte signature s'affiche une seule fois (toucher ou bouton pour la passer). Le menu Pause est commun à tous les jeux de la salle (volumes, trois niveaux de difficulté, plein écran, retour à la salle).

## Organisation du code

```
index.html, css/style.css       page et styles (CSS simple, sans bibliothèque)
js/socle.js                     menu Pause commun aux jeux de la salle
js/intro.js                     signature de lancement (commun, une fois par ouverture du jeu)
js/tactile.js                   croix et boutons à l'écran (commun, version à cinq boutons)
js/donnees.js                   ordres, ennemis, niveaux, campagne, améliorations
js/sauvegarde.js                sauvegarde locale (clé gladius_arcis_save_v1)
js/audio.js                     sons et musique synthétisés
js/entrees.js                   clavier et manettes
js/moteur.js                    physique, combat, projectiles, pièges, flux de partie
js/ennemis.js                   vagues, intelligence des ennemis et des boss
js/rendu.js                     décors, sprites dessinés par le code, lumières, interface en jeu
js/campagne.js, js/interface.js menus, Armurier, bilans
js/carte.js                     carte de la campagne (dessin, choix de la salle)
js/jeu.js, js/extras.js         boucle à 60 Hz fixes, branchements, version, service worker
sw.js, manifest.webmanifest     application installable et jouable hors ligne
outils/                         contrôles automatiques et prises de vue (voir plus bas)
```

## Contrôles automatiques

Ils tournent dans un Chromium invisible et sans son (Playwright) :

```
bash outils/syntaxe.sh        node --check de chaque script
node outils/acces.mjs         toute plateforme, tout coffre et la sortie de chaque niveau sont atteignables
node outils/boss.mjs          aucun ennemi ne finit dans la pierre
node outils/bot.mjs custos normal AB   un robot termine la campagne (ordre, difficulté, itinéraire ; ajouter « accroupi » pour qu'il se baisse sous les flèches hautes)
bash outils/bots_tous.sh      six robots, résultat dans /tmp/gladius-bots.txt
node outils/accroupi.mjs      se baisser : corps, touches, flèches et coups hauts ou bas, IA, garde basse, plafond, échelles, bosses
node outils/carte.mjs         carte : affichage entre les étapes, choix aux étapes 3 et 5 (clavier, clic, manettes), reprise, téléphone
node outils/manettes.mjs      intro unique, deux manettes (menus, joueurs 1 et 2), Start et bouton de pause jamais recouvert
node outils/controle.mjs      manette simulée, partie à deux, coût d'une image
node outils/audio_test.mjs    tous les sons et les deux musiques s'exécutent sans erreur
node outils/captures.mjs dossier   images de présentation et bandeau de partage
```

## Lancer en local

```
python3 -m http.server 8080
```

puis ouvrir <http://localhost:8080>. Aucune compilation.

## Licence

MIT, voir [LICENSE](LICENSE).
