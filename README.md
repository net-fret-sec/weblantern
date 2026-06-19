# WebLantern

Extension de navigateur pour assister l'evaluation humaine de l'accessibilite de sites et applications web.

Le projet est actuellement en phase de reprise et de stabilisation. Le nom public retenu est `WebLantern`; le nom historique du depot reste seulement un detail technique local. Ce README sert d'abord de documentation de reprise pour le developpement; il ne remplace pas encore une documentation utilisateur finale ou une fiche de publication marketplace.

## Etat actuel

- Version projet: `0.1.0`
- Stack: WXT, Vue 3, TypeScript, Bootstrap, Bootstrap Icons, vue-i18n, Vitest
- Navigateurs cibles:
  - Chrome / Edge: Manifest V3 avec Side Panel API
  - Firefox: build MV2 avec sidebar/popup fallback
- Validation connue apres le commit `12ace3c reprise`:
  - `pnpm compile`
  - `pnpm test`
  - `pnpm build`
  - `pnpm build:firefox`
- Validation recente de la passe de stabilisation en cours:
  - `pnpm compile`
  - `pnpm test`
  - `pnpm build`
  - `pnpm build:firefox`
  - `git diff --check`

Note Firefox: le build signale que les nouvelles extensions Firefox doivent declarer leurs permissions de collecte de donnees depuis le 3 novembre 2025. Ce point doit etre traite avant une publication.

## Intention produit

WebLantern n'est pas pense comme un outil qui remplace le jugement d'une personne evaluatrice. L'objectif est d'assister une evaluation humaine en rendant plus visibles certains signaux, en accelerant les tests repetitifs et en donnant des supports d'experimentation.

La vue Inspection est maintenant organisee par intention:

- Validations: signaux plus factuels a verifier pendant l'evaluation, par exemple parcours focus et contrastes.
- Remediations / experimentations: ajustements temporaires pour explorer des pistes de correction, par exemple les tests typographiques.
- Simulations: approximations pedagogiques pour soutenir la discussion, sans pretendre produire une validation normative.

Certains modules peuvent appartenir a plusieurs intentions. Le parcours focus, par exemple, releve a la fois de la validation (ordre, visibilite, retours/boucles possibles) et de futures experimentations de recettes CSS.

## Outils disponibles

- Parcours du focus: suivi des deplacements de focus, marqueurs visuels, signaux de focus invisible, element hors viewport, retour clavier, boucle clavier possible, focus par pointeur, focus programmatique et source de l'evenement.
- Inspecteur de contrastes: inspection au clic, ratio WCAG, gestion de transparence, capture de zone, palette rendue, export JSON.
- Typographie: simulation de taille, interlignage, espacements, largeur de ligne, police alternative, suppression de justification et detection de debordements.
- Simulations visuelles: niveaux de gris, contraste reduit, flou, tunnel de vision, flou peripherique, eblouissement, corps flottants, protanopie, deuteranopie et tritanopie.

## Architecture

- `entrypoints/`: points d'entree WXT de l'extension.
  - `background.ts`: capture d'onglet visible, side panel/sidebar, relais de messages.
  - `content.ts`: registre les outils dans la page et traite les commandes de l'UI.
  - `popup/` et `sidepanel/`: interfaces Vue chargees par le navigateur.
- `tools/`: modules activables dans la page (`focus-path`, `contrast-inspector`, `typography`, `visual-sim`).
- `core/`: logique reutilisable proche du domaine, notamment couleur/contraste, focus et utilitaires DOM.
- `shared/`: types communs, protocole de messages runtime et i18n.
- `ui/`: composants Vue, panneau principal, resultats, options et etat de configuration.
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

Compiler les types:

```bash
pnpm compile
```

Executer les tests:

```bash
pnpm test
```

Construire l'extension:

```bash
pnpm build
pnpm build:firefox
```

Generer les archives:

```bash
pnpm zip
pnpm zip:firefox
```

## Comportement UI

Quand le navigateur expose l'API Side Panel, le clic sur l'action de l'extension ouvre le panneau lateral. Quand cette API n'est pas disponible, l'extension conserve le popup comme fallback. Sur Firefox, le projet tente aussi d'utiliser la sidebar lorsque l'API compatible est disponible.

Le panneau principal contient actuellement:

- une vue d'accueil;
- une vue d'inspection structuree par intentions avec modules activables et repliables;
- une vue Journal;
- une vue de configuration;
- la persistance locale de la configuration;
- l'import/export de configuration;
- l'i18n francais/anglais;
- l'export JSON des resultats de contraste;
- l'export JSON de la session du Journal;
- l'export JSON de l'historique du parcours focus.

## Scenarios MVP d'evaluation assistee

- Demarrer une inspection sur une page web classique et ouvrir les modules de validation utiles.
- Parcourir le focus au clavier, observer les signaux importants et exporter l'historique au besoin.
- Inspecter une structure de page, un contraste ou un nom accessible, puis ajouter l'element pertinent au Journal.
- Completer un constat avec selecteur, note, reference WCAG optionnelle, capture visible et impact.
- Exporter la session du Journal en JSON pour conserver ou partager les constats.

## Checklist de validation manuelle

Sur `public/dev-playground.html`, valider sous Chrome/Edge puis Firefox:

- l'ouverture du panneau ou du fallback popup/sidebar avec le nom `WebLantern`;
- l'activation, la desactivation et le nettoyage visuel des modules d'inspection;
- le parcours focus au clavier, dont le bouton final de sortie du panneau et la recommandation `Ctrl+F6` sous Chrome;
- l'ajout au Journal depuis la carte de page et l'explorateur de noms accessibles;
- la section `Formulaires` dans la carte de page;
- les exports JSON de contraste, typographie, parcours focus, configuration et Journal;
- l'absence d'erreur visible dans la console pendant les scenarios principaux.

### Parcours focus et Chrome

Firefox permet actuellement un comportement plus direct: quand le suivi du parcours focus est active, le focus peut etre place immediatement dans la page.

Chrome, avec son Side Panel, isole davantage le focus clavier entre l'UI de l'extension et le contenu web. Le content script peut preparer et focaliser un candidat dans le DOM de la page, mais Chrome ne garantit pas que le clavier quitte aussitot le side panel.

La mitigation actuelle sous Chrome est volontairement prudente:

- preparer la cible initiale dans la page;
- garder le panneau visible pour conserver le journal d'observation;
- placer le focus sur un bouton final stable dans la vue Inspection;
- laisser le prochain `Tab` quitter naturellement le panneau;
- mentionner `Ctrl+F6` comme raccourci Chrome possible pour passer plus vite au contenu web.

Cette approche evite de capturer `Tab`, car une interception fragile peut creer une trappe clavier dans l'extension.

## Notes de stabilisation

- La publication n'est pas finalisee.
- Le naming produit est uniformise autour de `WebLantern`.
- Les titres/manifeste/popup doivent etre relus avant packaging.
- Le build Firefox doit etre valide avec les exigences recentes de declaration de collecte de donnees.
- Les tests automatises couvrent deja des morceaux du contraste, des simulations visuelles et du parcours focus; il manque encore des tests cibles sur la typographie, les messages runtime, les flux UI critiques et les heuristiques focus plus fines.
- Une validation manuelle Chrome et Firefox sur `public/dev-playground.html` reste necessaire avant de considerer le MVP stable.
- Le signal focus detaille est desormais prioritaire dans l'UI (retour clavier, boucle clavier possible, pointeur, programmatique). `keyboardTrapLikely` reste present comme indicateur legacy derive pour compatibilite export/UI.
