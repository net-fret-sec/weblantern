# Backlog

Suivi simple de la reprise et de la stabilisation du projet. Les items peuvent etre deplaces entre sections au fil du travail, sans formalisme lourd.

## A faire

- Stabiliser le naming produit entre `A11y Buddy`, `Accessibility Buddy` et le nom historique du depot.
- Nettoyer les titres, le manifeste et le fallback popup avant packaging.
- Traiter l'avertissement Firefox `data_collection_permissions`.
- Valider manuellement Chrome/Edge sur `public/dev-playground.html`.
- Valider manuellement Firefox sur `public/dev-playground.html`.
- Documenter les scenarios MVP d'evaluation assistee.
- Completer les tests cibles pour le parcours du focus.
- Ajouter des tests cibles pour la typographie.
- Ajouter des tests cibles pour le protocole de messages runtime.
- Ajouter des tests cibles pour les flux UI critiques.

## Nice to have

- Possibilité de tester live toutes les fontes dispo via Google fonts
- Dans le parcours du focus, indiquer, représenter les cibles hors vue de manière distincte. Ex:. Si pas visible, pastille en forme de nuage
- Parcours focus, capture visuelle pour l'historique des cibles qui peut disparaitre (display:none, mais dont il faudrait préserver la trace)
- diagrame en graphe?

## En cours

- Stabilisation documentaire de reprise.

## Fait

- Base WXT/Vue/TypeScript en place.
- Panneau lateral/popup et compatibilite Firefox sidebar amorces.
- Modules initiaux disponibles: parcours du focus, contrastes, typographie et simulations visuelles.
- i18n francais/anglais en place.
- Persistance locale de la configuration en place.
- Export JSON des resultats de contraste en place.
- Validation recente: `pnpm compile`, `pnpm test`, `pnpm build`, `pnpm build:firefox`.
- Couleur par defaut invalide de l'inspecteur de contrastes corrigee.
- Taille de base du popup/sidepanel remontee a `16px` et micro-textes critiques agrandis.
- Libelles visibles ajustes de `Visualisation` vers `Simulation`.
- Pastilles du parcours focus contraintes dans le viewport.
- Retours clavier vers un element deja visite signales comme avertissement.
- Premiere amelioration de l'heuristique de focus visible pour les indicateurs portes par la surface du controle.
- Tests de regression ajoutes pour la couleur de contraste par defaut et le retour clavier du focus.
- Vue Inspection restructuree en sections par intention: validations, remediations / experimentations et simulations.
- Badges d'intention ajoutes aux modules pour distinguer validation, experimentation et simulation.
- Raccourci clavier declare pour ouvrir/basculer le panneau (`Alt+Shift+A`, `Command+Shift+A` sur macOS).
- Log du parcours du focus defile automatiquement vers la derniere entree.
- Largeur minimale du side panel augmentee a `540px` cote contenu.
- Handoff du parcours focus renforce pour Chrome avec un bouton final explicite: preparer la cible dans la page, garder le panneau visible et laisser le prochain `Tab` sortir naturellement.
- Regression de navigation clavier corrigee: la mitigation Chrome n'intercepte plus la touche `Tab` dans le panneau.
- Footer d'Inspection stabilise pour garder le bouton de sortie visible et focusable comme derniere action du panneau.
- Badge ajoute dans l'historique focus pour signaler les evenements declenches au pointeur.

## Idees / plus tard

- Enrichir le README avec captures d'ecran.
- Rediger un guide utilisateur court pour les audits.
- Ajouter une checklist de validation manuelle par navigateur.
- Preparer une documentation de publication marketplace.
- Clarifier les limites methodologiques des simulations visuelles et de l'inspection automatique.
- Approfondir la structure produit des outils sans forcer un outil a vivre dans une seule categorie:
  - Texte/polices: validations factuelles (normes, debordements, lisibilite mesurable) et experimentations de recettes typographiques.
  - Focus: validations factuelles (ordre, visibilite, pieges possibles) et experimentations de recettes CSS eprouvees pour ameliorer les indicateurs.
  - Simulations visuelles: approximations subjectives/pedagogiques, a presenter comme support de discussion.

## Bugs

### Général

Je constate que le panel de l'extension s'affiche par défaut à droite dans Chrome et à gauche dans Firefox. Est-ce que c'est possible (ou souhaitable) de normaliser?

Note: non traite dans la passe structure produit. Chrome et Firefox exposent surtout ce choix via l'UI ou la disposition du navigateur; a garder comme decision produit avant d'ajouter une logique specifique.

### Parcours focus

- La détection des retours/boucles potentielles ne fait pas son travail. On détecte les retours/répétitions de position du focus mais il est important de faire la distinction entre les boucles programmatiques: si on appuie sur tab à répétition, on est bloqué en boucle sur les mêmes deux contrôles quand on navigue dans une même direction au clavier (juste des Tab à répétition ou juste des Shift+tab à répétition.) Il faudrait que la détection tienne compte des événements dans l'ordre. Le fait d'être réactivé dans une boucle de focus n'est pas un problème, ce qu'il faut éviter c'est les boucles serrées et les impasses pour revenir en arrière ou an avant d'une zone interactive.
- Raffiner l'heuristique de focus visible avec des cas reels apres validation manuelle.
- Documenter les limites du signal de retour/boucle clavier.
- Valider manuellement le bouton final de sortie du panneau sous Chrome et Firefox.

### Contrastes

- x

### Simulation

- Options des simulations?
  - Contraste, luminosité, gamma
- Éblouissement animé (lent)
- Pour les options de flou périphérique et de vision tunnel, utiliser un composant de range plutôt qu'un slider seul. Les deux marqueurs déterminent le début et la fin de la transition de l'effet radial. On conserve un slider pour l'opacité dans le cas de la vision tunel et un pour l'intensité pour le flou périphérique.
