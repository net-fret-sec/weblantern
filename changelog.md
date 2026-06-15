# Changelog

Format leger inspire de Keep a Changelog. Ce fichier documente l'evolution du projet sans pretendre encore a une release publique stable.

## Unreleased

- Documentation de reprise en cours.
- Backlog de stabilisation ajoute a la racine.
- Suivi des changements ajoute a la racine.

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
