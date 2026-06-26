# WebLantern

Extension de navigateur pour assister l'evaluation humaine de l'accessibilite de sites et applications web.

WebLantern est en phase de reprise et de stabilisation. Le nom public retenu est `WebLantern`; le nom historique du depot reste seulement un detail technique local. Ce README est la porte d'entree unique du depot. Les decisions produit et les details methodologiques vivent dans [docs/design.md](docs/design.md), le suivi de travail dans [backlog.md](backlog.md), et l'historique dans [changelog.md](changelog.md).

## Etat actuel

- Version projet: `0.1.0`
- Stack: WXT, Vue 3, TypeScript, Bootstrap, Bootstrap Icons, vue-i18n, Vitest
- Navigateurs cibles:
  - Chrome / Edge: Manifest V3 avec Side Panel API
  - Firefox: build MV2 avec sidebar/popup fallback
- Validation recente:
  - `pnpm compile`
  - `pnpm test`
  - `pnpm build`
  - `pnpm build:firefox`
  - `git diff --check`

Note Firefox: le manifeste declare `data_collection_permissions.required: ["none"]`.
Ce point doit etre reverifie dans l'archive Firefox avant soumission.

## Intention produit

WebLantern n'est pas pense comme un outil qui remplace le jugement d'une personne evaluatrice. Il rend certains signaux plus visibles, accelere des tests repetitifs, soutient l'experimentation et garde des preuves exportables.

La vue Inspection est organisee par intention:

- **Validations**: signaux factuels a verifier pendant l'evaluation, par exemple parcours focus, contrastes, carte de page et noms accessibles.
- **Remediations / experimentations**: ajustements temporaires pour explorer des pistes de correction, par exemple les tests typographiques.
- **Simulations**: approximations pedagogiques pour soutenir la discussion, sans pretendre produire une validation normative.

## Fonctionnalites disponibles

- Parcours du focus: suivi des deplacements de focus, marqueurs visuels, analyse asynchrone du contraste perceptible du focus, element hors viewport, retour clavier, boucle clavier possible, focus par pointeur, focus programmatique et source de l'evenement.
- Inspecteur de contrastes: inspection au clic avec moteur rendu d'abord, ratio WCAG, fallback DOM, capture de zone, palette rendue et export JSON.
- Carte de page: titres, landmarks, regions, dialogues, iframes, zones masquees et formulaires.
- Explorateur de noms accessibles: role, nom, description et sources candidates pour l'element inspecte.
- Typographie: taille, interlignage, espacements, largeur de ligne, police alternative, suppression de justification et detection de debordements.
- Simulations visuelles: niveaux de gris, contraste reduit, flou, tunnel de vision, flou peripherique, eblouissement, corps flottants, protanopie, deuteranopie et tritanopie.
- Journal: constats locaux avec cible, selecteur, notes, reference WCAG optionnelle, impact, capture visible et export JSON.

## Documentation de reference

- [docs/design.md](docs/design.md): design officiel, vision produit, architecture, limites, modele documentaire, MVP stable et feuille de route.
- [docs/observation-catalog.fr-CA.json](docs/observation-catalog.fr-CA.json): catalogue d'observations francais canadien.
- [docs/audit-session.example.json](docs/audit-session.example.json): exemple de session d'audit.
- [docs/schemas/](docs/schemas): schemas JSON du catalogue et des sessions.
- [backlog.md](backlog.md): priorites, bugs, idees et suivi de stabilisation.
- [changelog.md](changelog.md): changements notables.

## Architecture

- `entrypoints/`: points d'entree WXT de l'extension.
  - `background.ts`: capture d'onglet visible, side panel/sidebar, relais de messages.
  - `content.ts`: registre les outils dans la page et traite les commandes de l'UI.
  - `popup/` et `sidepanel/`: interfaces Vue chargees par le navigateur.
- `tools/`: modules activables dans la page (`focus-path`, `contrast-inspector`, `page-outline`, `accessible-name-explorer`, `typography`, `visual-sim`).
- `core/`: logique reutilisable proche du domaine, notamment couleur/contraste, contraste rendu, focus, DOM et noms accessibles.
- `shared/`: types communs, protocole de messages runtime et i18n.
- `ui/`: composants Vue, panneau principal, resultats, options, Journal et etat de configuration.
- `public/dev-playground.html`: page de test locale pour valider les comportements des outils.

## Developpement

Installer les dependances:

```bash
pnpm install
```

Lancer en developpement Chromium:

```bash
pnpm dev
```

Lancer en developpement Firefox avec un profil dedie:

```bash
pnpm dev:firefox
```

Compiler, tester et construire:

```bash
pnpm compile
pnpm test
pnpm build
pnpm build:firefox
```

Generer les archives:

```bash
pnpm zip
pnpm zip:firefox
```

## Validation manuelle MVP

Sur `public/dev-playground.html`, valider sous Chrome/Edge puis Firefox:

- l'ouverture du panneau ou du fallback popup/sidebar avec le nom `WebLantern`;
- l'activation, la desactivation et le nettoyage visuel des modules d'inspection;
- le parcours focus au clavier, dont le bouton final de sortie du panneau et la recommandation `Ctrl+F6` sous Chrome;
- l'ajout au Journal depuis la carte de page et l'explorateur de noms accessibles;
- la section `Formulaires` dans la carte de page;
- les exports JSON de contraste, typographie, parcours focus, configuration et Journal;
- l'absence d'erreur visible dans la console pendant les scenarios principaux.

### Parcours focus et Chrome

Chrome, avec son Side Panel, isole davantage le focus clavier entre l'UI de l'extension et le contenu web. La mitigation actuelle prepare une cible dans la page, garde le panneau visible pour conserver le journal d'observation, place le focus sur un bouton final stable dans la vue Inspection, puis laisse le prochain `Tab` quitter naturellement le panneau. `Ctrl+F6` est mentionne comme raccourci Chrome possible.

Cette approche evite de capturer `Tab`, car une interception fragile peut creer une trappe clavier dans l'extension.
