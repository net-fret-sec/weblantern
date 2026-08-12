# WebLantern

Extension de navigateur qui assiste l’évaluation humaine de l’accessibilité des
sites et applications web.

WebLantern rend certains signaux plus visibles, accélère des vérifications
répétitives et conserve des preuves exportables. Il ne remplace pas le jugement
d’une personne évaluatrice et ne produit pas de certification automatique.

## État actuel

- Version de développement : `0.1.0`, première publication à venir.
- État du code documenté : candidate `0.1.0` du 12 août 2026.
- Stack : WXT, Vue 3, TypeScript, Bootstrap, Bootstrap Icons, vue-i18n et
  Vitest.
- Navigateurs cibles :
  - Chrome et Edge : Manifest V3 avec Side Panel API;
  - Firefox 142+ : Manifest V2 avec barre latérale et popup de repli.

Dernière validation automatisée : 12 août 2026.

- `pnpm compile`;
- `pnpm test` — 66 tests réussis dans 11 fichiers;
- `pnpm build`;
- `pnpm build:firefox`;
- `pnpm zip`;
- `pnpm zip:firefox`;
- `pnpm lint:firefox` avec les avertissements traités comme des erreurs;
- validation des manifestes, des permissions et du contenu des archives;
- reconstruction reproductible de l’archive Firefox depuis le ZIP source;
- `git diff --check`.

La candidate a aussi été chargée et parcourue sous Chrome Stable
`151.0.7922.137`, Edge Stable `151.0.4129.78` et Firefox Stable `153.0.4`.
Les six outils, le Journal, les captures, la persistance et les langues
française et anglaise ont été exercés. Les exports du parcours focus, du
contraste, de la typographie, de la configuration et du Journal ont été
ouverts et parsés comme JSON valide dans les trois navigateurs. Le manifeste
Firefox vérifié déclare `data_collection_permissions.required: ["none"]`.

## Organisation du produit

La vue Inspection regroupe les outils selon leur intention :

- **Validations** : signaux factuels à examiner pendant l’évaluation, comme le
  parcours du focus, les contrastes, la carte de page et les noms accessibles.
- **Expérimentations** : ajustements temporaires servant à explorer une piste
  de remédiation, comme les tests typographiques.
- **Simulations** : approximations pédagogiques qui soutiennent la discussion
  sans prétendre représenter une expérience clinique ou une validation
  normative.

Le **Journal** complète l’Inspection en conservant localement les constats,
leurs cibles et leurs preuves.

## Fonctionnalités disponibles

- **Parcours du focus** : suivi des déplacements, marqueurs visuels, source
  clavier/pointeur/programmatique, retour clavier, boucle possible, cible hors
  viewport et analyse asynchrone du contraste perceptible de l’indicateur.
- **Inspecteur de contrastes** : analyse au clic fondée en priorité sur les
  pixels rendus, ratio WCAG, fallback DOM, confiance, palette simplifiée,
  capture de zone et export JSON.
- **Carte de page** : titres et hiérarchie, détection des sauts de niveaux,
  landmarks, régions, formulaires, dialogues, iframes et zones masquées. Les
  éléments peuvent être surlignés dans la page et ajoutés au Journal.
- **Explorateur de noms accessibles** : rôle, nom, description et sources
  candidates de l’élément inspecté, avec ajout ou retrait du Journal.
- **Typographie** : taille, interlignage, espacements, largeur de ligne, polices
  alternatives, suppression de la justification et détection des
  débordements.
- **Simulations visuelles** : niveaux de gris, contraste réduit, flou, tunnel
  de vision, flou périphérique, éblouissement, corps flottants, protanopie,
  deutéranopie et tritanopie.
- **Journal** : constats locaux avec cible, sélecteur, extrait, notes,
  référence WCAG optionnelle, impact, capture visible et export JSON.
- **Configuration** : préférences locales, interface français/anglais et
  import/export JSON.

## Documentation

Quatre fichiers servent de sources canoniques, chacun avec une responsabilité
distincte :

- [README.md](README.md) présente le produit et permet de reprendre rapidement
  le développement.
- [docs/design.md](docs/design.md) décrit la vision, le fonctionnement,
  l’architecture, les limites et les principes durables.
- [changelog.md](changelog.md) conserve l’historique fonctionnel du projet.
- [backlog.md](backlog.md) contient uniquement le travail restant et les
  priorités P0 à P3.

Les autres références documentaires sont :

- [docs/observation-catalog.fr-CA.json](docs/observation-catalog.fr-CA.json) :
  catalogue de 62 observations en français canadien;
- [docs/audit-session.example.json](docs/audit-session.example.json) : exemple
  de session d’audit;
- [docs/schemas/](docs/schemas) : schémas JSON du catalogue et des sessions.

## Architecture

- `entrypoints/background.ts` : capture d’onglet visible, ouverture du panneau
  ou de la barre latérale et relais de messages.
- `entrypoints/content.ts` : registre des outils dans la page, traitement des
  commandes et sélection d’éléments.
- `entrypoints/popup/` et `entrypoints/sidepanel/` : interfaces Vue chargées
  par le navigateur.
- `tools/` : modules activables dans la page.
- `core/` : logique de domaine réutilisable pour le contraste, le focus, la
  structure DOM et les noms accessibles.
- `shared/` : types, protocole de messages, capture et internationalisation.
- `ui/` : panneaux, composants, résultats et état applicatif.
- `public/dev-playground.html` et `public/playground/` : banc d’essai local
  multi-pages.

## Développement

Installer les dépendances :

```bash
pnpm install
```

Lancer l’extension en développement :

```bash
pnpm dev
pnpm dev:firefox
```

Compiler, tester et construire :

```bash
pnpm compile
pnpm test
pnpm build
pnpm build:firefox
```

Générer les archives :

```bash
pnpm zip
pnpm zip:firefox
```

Valider une candidate complète depuis un arbre Git propre :

```bash
pnpm release:check
```

## Validation manuelle de la préversion

Utiliser `public/dev-playground.html` comme point d’entrée vers les scénarios
de structure, formulaires, composants, contenu et typographie. Sous Chrome,
Edge et Firefox, vérifier :

- l’ouverture du panneau ou de la barre latérale avec le nom WebLantern;
- l’activation, la configuration, la désactivation et le nettoyage visuel de
  chaque outil;
- le parcours au clavier, le bouton final de sortie du panneau et le retour
  vers la page;
- la détection des sauts de niveaux et le surlignage depuis la carte de page;
- l’ajout au Journal depuis la carte de page et l’explorateur de noms
  accessibles;
- la création, la suppression et la persistance des constats;
- les captures et les exports JSON du contraste, de la typographie, du parcours
  focus, de la configuration et du Journal;
- l’absence d’erreur visible dans les consoles pendant les scénarios
  principaux.

### Parcours focus et Chrome

Le Side Panel de Chrome isole davantage le focus clavier entre l’interface de
l’extension et le contenu web. La mitigation actuelle prépare une cible dans
la page, conserve le panneau visible pour ne pas perdre le Journal, place le
focus sur un bouton final stable dans l’Inspection, puis laisse le prochain
`Tab` quitter naturellement le panneau. `Ctrl+F6` demeure un raccourci
possible sous Chrome.

Cette approche évite de capturer `Tab`, car une interception fragile pourrait
créer une trappe clavier dans l’extension elle-même.
