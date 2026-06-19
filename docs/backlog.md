# Développement

## Backlog

- dans le mode "noms accessibles", un clic sur l'élément l'ajoute (toggle l'ajout) au constats de l'audit
- Prise en charge des éléments focussés qui deviennent masqués. Piste de solution: marquer le conteneur qui contient le ou les éléments successifs marqués comme historique de focus mais qui ne sont pas visibles.
- Permettre d'enregistrer une image des éléments ayant reçu le focus
- Trouver une autre manière que la section/bouton en bas du pannel "Démarrer le parcours dans la page" pour servir de dernier élément foccussé programatiquement à l'activation du suivi. Il ne faut rien afficher du genre en bas. Piste de solution: afficher un toast avec le message directement sur la page. Désactiver temporairement la possibilité de tabindex pour tous les éléments du paneau de l'extension. Si pas suffisant, forcer un blur() ou qqe chose du genre.

## Nice to have

- Inclure de l'OCR pour la détection des noms accessibles. De cette manière, il devient possible de détecter (dans les bonnes conditions) les images contennat du texte.
- Détection de l'utilisation inutile de balises imbriquées, particulièrement pour les éléments structurants: sections, titres, div -> div -> div ... sans justification apparente.
- capture d'écran de tous les éléments traités, en tout temps?
- Carte de la page - permettre de folder la structure?
- Détection des faux titres: deux niveaux de hiérarchie de titre qui possèdent les mêmes propriétés visuelles (principales)
- Dans la carte de la page: représentation visuelle mini

## Fait

- bouton "Ajouter" devient une icône de (red)flag pour l'ajout au journal
- Dans la carte de la page: formulaires
- Nomenclature: Onglet "Audit" -> "Journal"

## À venir v2

- Validation des formulaires, le gros kit avec feedback et captures.
- Module de texte avancé. Substitution plus ciblées, terrain de jeu interactif
- Journal
  - tout a une capture ou plus à l'appui
  - Possible de sélectionner le target dans les constats.
