# Notes aux réviseurs — WebLantern 0.1.0

## Objet unique

WebLantern assiste l’évaluation humaine de l’accessibilité de la page web
courante. Tous ses modules servent ce même objectif : révéler des signaux,
essayer des changements temporaires ou conserver des constats locaux.

## Données et réseau

- Aucun compte, paiement ou identifiant n’est requis.
- Aucun appel réseau applicatif, analytique, publicitaire ou télémétrique n’est
  effectué.
- Les bibliothèques, polices et icônes sont empaquetées dans l’extension.
- Le lien vers la politique de confidentialité ne s’ouvre qu’à la demande.
- Les captures visibles sont analysées localement et ne sont persistées que si
  la personne les joint volontairement à un constat.

## Test rapide

1. Ouvrir `http://localhost:3000/dev-playground.html` avec un serveur local.
2. Ouvrir WebLantern depuis l’icône ou `Alt+Shift+A`.
3. Dans Inspection, activer successivement les six modules.
4. Tester le parcours au clavier, sélectionner un contraste, actualiser la
   carte, survoler un élément pour son nom accessible, appliquer un preset
   typographique et une simulation.
5. Ajouter un élément au Journal, exporter la session et désactiver les outils.

Les pages `chrome://`, `edge://`, `about:` et les pages internes d’extension ne
permettent pas l’injection et sont volontairement refusées.

Compatibilité déclarée : Chrome et Edge 116 ou version ultérieure, et Firefox
142 ou version ultérieure, sur ordinateur seulement.

## Firefox

Le code est regroupé par WXT. L’archive source et les instructions
`SOURCE_CODE_REVIEW.md` permettent une reconstruction avec Node 22 et pnpm
10.33.2. Aucun secret ni paquet privé n’est requis.

## Contact

https://github.com/net-fret-sec/weblantern/issues
