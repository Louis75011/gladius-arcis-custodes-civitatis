# Gladius Arcis : Custodes Civitatis

Neuvième jeu de la [salle de jeux](https://salle-de-jeux-louis.vercel.app). Simili de *Thy Sword* : un jeu d'action et de plateformes à l'épée, au bouclier et à l'arc, pour défendre la Citadelle (Arx) et la Cité (Civitas) contre les pillards, les mercenaires, les usurpateurs et les sophistes. Un ou deux joueurs, au clavier ou à la manette.

En ligne : <https://gladius-arcis-custodes-civitatis.vercel.app>

*Thy Sword* n'est ici qu'une inspiration de genre : aucun nom, aucun personnage, aucune image ni aucun son n'en est repris. Tout le jeu (décors, personnages, effets, musique) est dessiné et synthétisé par le code.

## Ce que contient le jeu

- **Trois ordres jouables** : le Custos (équilibré, glaive court, bouclier d'ordonnance, arc moyen), le Sagittarius (agile, double saut léger, tir rapide, dague de parade), le Miles Gravis (robuste, épée longue, garde renforcée, arbalète lourde).
- **Campagne de la Citadelle** : huit étapes, un choix entre deux salles aux étapes 3 et 5, trois boss (le Capitaine des Pillards, le Grand Sophiste, l'Usurpateur). Progression gardée dans le navigateur.
- **Lice d'Honneur** : duel à deux en trois manches, ou survie par vagues, seul ou à deux, avec score.
- **Armurier de la Guilde** : les deniers améliorent le glaive, l'arc et la garde, achètent des rations, des reliques et des bénédictions.
- **Combat** : enchaînement de trois coups, fente chargée qui brise la garde, parade active puis riposte critique, arc à trajectoire parabolique avec carquois limité (les flèches plantées se ramassent), saut variable, esquive brève et invulnérable, traversée des plateformes fines par en dessous, ponts de bois qui cèdent, herses et braseros.
- **Rendu** : plans de décor en parallaxe, torches et lueurs, ombres, étincelles de parade, arrêt sur image au coup, léger tremblement (atténué si le système demande moins d'animations). Tout est dessiné en Canvas 2D, rien n'est chargé hors du code.

## Commandes

| Action | Joueur 1 | Joueur 2 | Manette |
|---|---|---|---|
| Déplacement | ZQSD ou WASD (flèches en solo) | Flèches | Stick gauche ou croix |
| Saut | Espace | Entrée ou M | A |
| Coup (maintenir : fente) | C | J ou pavé 1 | Y |
| Parade | V | I ou pavé 2 | Gâchette gauche |
| Tir | E ou G | K ou Ctrl droit | X ou gâchette droite |
| Esquive | Maj gauche ou R | L ou pavé 0 | B ou bumpers |
| Ration | X | U ou pavé 3 | Back |
| Pause | Échap | Échap | Start |

Sur téléphone ou tablette, une croix glissante et cinq boutons apparaissent à l'écran. Le menu Pause est commun à tous les jeux de la salle (volumes, trois niveaux de difficulté, plein écran, retour à la salle).

## Organisation du code

```
index.html, css/style.css       page et styles (CSS simple, sans bibliothèque)
js/socle.js                     menu Pause commun aux jeux de la salle
js/tactile.js                   croix et boutons à l'écran (commun, version à cinq boutons)
js/donnees.js                   ordres, ennemis, niveaux, campagne, améliorations
js/sauvegarde.js                sauvegarde locale (clé gladius_arcis_save_v1)
js/audio.js                     sons et musique synthétisés
js/entrees.js                   clavier et manettes
js/moteur.js                    physique, combat, projectiles, pièges, flux de partie
js/ennemis.js                   vagues, intelligence des ennemis et des boss
js/rendu.js                     décors, sprites dessinés par le code, lumières, interface en jeu
js/campagne.js, js/interface.js menus, Armurier, bilans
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
node outils/bot.mjs custos normal AB   un robot termine la campagne (ordre, difficulté, itinéraire)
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
