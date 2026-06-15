# Backlog

Suivi simple de la reprise et de la stabilisation du projet. Les items peuvent etre deplaces entre sections au fil du travail, sans formalisme lourd.

## A faire

- Corriger la couleur par defaut invalide dans l'inspecteur de contrastes (`##5c5c5c`).
- Stabiliser le naming produit entre `A11y Buddy`, `Accessibility Buddy` et le nom historique du depot.
- Nettoyer les titres, le manifeste et le fallback popup avant packaging.
- Traiter l'avertissement Firefox `data_collection_permissions`.
- Valider manuellement Chrome/Edge sur `public/dev-playground.html`.
- Valider manuellement Firefox sur `public/dev-playground.html`.
- Documenter les scenarios MVP d'evaluation assistee.
- Ajouter des tests cibles pour le parcours du focus.
- Ajouter des tests cibles pour la typographie.
- Ajouter des tests cibles pour le protocole de messages runtime.
- Ajouter des tests cibles pour les flux UI critiques.
- L'interface utilise du texte un peu trop petit par défaut, ce qui n'est pas bon pour la crédibilité si on travaille en accessibilité. Il est important de définir un look qui se veut super lisible et simple à comprendre, tout en visant la simplicité et le dépouillement.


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

## Idees / plus tard

- Enrichir le README avec captures d'ecran.
- Rediger un guide utilisateur court pour les audits.
- Ajouter une checklist de validation manuelle par navigateur.
- Preparer une documentation de publication marketplace.
- Clarifier les limites methodologiques des simulations visuelles et de l'inspection automatique.

## Bugs

### Général


### Parcours focus

- Détection du focus invisible ne tient pas compte d'un indicateur qui est tout le contrôle (ou la grosse majorité de sa surface), seulement la différence de bordure, ce qui n'est pas exact.
- La position de la pastille pour le focus doit tenir compte de la limite du viewport/espace disponible sur les bordures et les coins. ![crop pastilles focus](image.png)
- Détection des boucles de parcours clavier du focus: warning (pas erreur automatiquement) dès le premier retour sur un composant précédent dans l'ordre. Peut être légitime mais à tagger malgré tout.

### Contrastes

- x

### Visualisation

- le titre n'est pas représentatif. Ce n'est pas de la visualisation mais de la simulation
- Options des simulations?
  - Contraste, luminosité, gamma
- Éblouissement animé (lent)
- Pour les options de flou périphérique et de vision tunnel, utiliser un composant de range plutôt qu'un slider seul. Les deux marqueurs déterminent le début et la fin de la transition de l'effet radial. On conserve un slider pour l'opacité dans le cas de la vision tunel et un pour l'intensité pour le flou périphérique.
