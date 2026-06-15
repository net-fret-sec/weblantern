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
