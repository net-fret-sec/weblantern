# Changelog

Format leger inspire de Keep a Changelog. Ce fichier documente l'evolution du projet sans pretendre encore a une release publique stable.

## Unreleased

### Ajoute

- Structure la vue Inspection en sections: validations, remediations / experimentations et simulations.
- Ajoute des badges d'intention aux modules pour clarifier validation, experimentation et simulation.
- Ajoute l'auto-scroll du log du parcours focus vers la derniere entree.
- Declare un raccourci clavier d'action pour ouvrir ou basculer le panneau (`Alt+Shift+A`, `Command+Shift+A` sur macOS).
- Ajoute un bouton final dans la vue Inspection pour demarrer/preparer le parcours focus puis laisser le prochain `Tab` quitter naturellement le panneau.
- Ajoute un badge dans l'historique focus pour signaler les evenements declenches au pointeur.
- Ajoute des signaux focus detailles dans l'historique: `keyboard-return`, `keyboard-loop`, `pointer`, `programmatic`.
- Ajoute au README l'intention produit, la structure par intentions et la mitigation focus Chrome.

### Modifie

- Augmente la largeur minimale du side panel cote contenu.
- Stabilise le footer d'Inspection pour garder ce bouton visible et focusable comme derniere action du panneau.
- Ameliore la lisibilite du panneau en remontant la taille de base et plusieurs micro-textes.
- Renomme les libelles visibles de visualisation vers simulation, sans changer l'identifiant interne `visual-sim`.
- Ameliore le parcours focus: pastilles contraintes dans le viewport et distinction entre retour clavier et boucle clavier possible.
- Conserve `keyboardTrapLikely` comme indicateur legacy derive pour la compatibilite UI/export.

### Corrige

- Corrige une regression ou la mitigation Chrome pouvait bloquer la navigation au clavier dans le panneau.
- Corrige la couleur de surlignage par defaut de l'inspecteur de contrastes.

### Tests et documentation

- Ajoute des tests du tracker focus pour parcours lineaire, retour simple, boucle serree, Shift+Tab, focus pointeur et focus programmatique.
- Documentation de reprise en cours.
- Backlog de stabilisation ajoute a la racine.
- Suivi des changements ajoute a la racine.
- Consolide la documentation texte: un seul README, un seul backlog, et principes du catalogue deplaces dans le design officiel.

## 0.1.0 - reprise documentaire

- Base d'extension WXT, Vue 3 et TypeScript en place.
- UI principale disponible en side panel/popup avec vues accueil, inspection et configuration.
- Compatibilite Chrome/Edge MV3 avec Side Panel API amorcee.
- Compatibilite Firefox MV2 avec sidebar/popup fallback amorcee.
- Quatre outils d'inspection disponibles:
  - parcours du focus;
  - inspecteur de contrastes;
  - ajustements typographiques;
  - simulations visuelles.
- i18n francais/anglais en place.
- Persistance locale de la configuration en place.
- Import/export de configuration disponible.
- Export JSON des resultats de contraste disponible.
- Tests existants pour la logique de contraste et les simulations visuelles complexes.
- Validation connue: `pnpm compile`, `pnpm test`, `pnpm build`, `pnpm build:firefox`.
