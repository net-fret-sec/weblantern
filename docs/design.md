# WebLantern - Document de design officiel

Etat du document: version de reprise, base de contexte pour developpeurs.
Etat du produit observe: `0.1.0`, au 2026-06-19.

## Resume

WebLantern est une extension de navigateur qui assiste l'evaluation humaine de
l'accessibilite web. Elle aide une personne evaluatrice a observer une page,
experimenter des variantes et conserver des constats, sans pretendre remplacer
son jugement ni produire une certification automatique.

La solution est construite autour de deux espaces complementaires:

- **Inspection**: outils actifs dans la page courante pour reveler des signaux
  d'accessibilite, simuler des conditions ou tester des ajustements.
- **Journal**: espace de collecte des constats, avec cible, selecteur, impact,
  notes, references WCAG et preuves exportables.

L'orientation produit est volontairement prudente: l'extension signale,
visualise et documente. La decision finale reste humaine.

## Inspiration et positionnement

Le projet s'inspire des pratiques d'audit manuel, des checklists
d'accessibilite, des outils de developpement navigateur et des ateliers de
remediation. Son apport principal n'est pas de donner un verdict binaire, mais
de rendre l'observation plus concrete.

Les principes directeurs sont:

- **Assister, pas juger a la place**: un signal est une invitation a verifier,
  pas une preuve definitive.
- **Soutenir la discussion**: les simulations et captures doivent faciliter la
  comprehension avec des equipes produit, design et developpement.
- **Relier observation et preuve**: un constat utile doit garder sa cible, son
  contexte et, si possible, une trace visuelle ou DOM.
- **Rester proche de la page reelle**: les outils s'injectent dans le DOM de la
  page inspectee pour observer les comportements tels qu'ils se manifestent.
- **Preserver la navigation clavier**: les interactions de l'extension doivent
  eviter de creer elles-memes des trappes ou des comportements fragiles.

## Bases conceptuelles

Le modele d'audit n'est pas centre uniquement sur des criteres techniques. Le
catalogue documentaire classe les observations selon cinq capacites:

- **S'orienter**
- **Percevoir**
- **Comprendre**
- **Interagir**
- **Resister aux variations**

Cette grille permet de formuler les questions comme des observations humaines:
est-ce que la personne peut trouver, comprendre, utiliser et adapter
l'interface? Les references WCAG restent presentes, mais elles ne sont pas le
seul vocabulaire du produit.

Le projet distingue aussi trois intentions d'usage:

- **Validations**: signaux factuels a verifier pendant l'audit, comme le
  parcours du focus, les contrastes, la carte de page ou les noms accessibles.
- **Remediations et experimentations**: modifications temporaires pour explorer
  des pistes de correction, par exemple les ajustements typographiques.
- **Simulations**: approximations pedagogiques pour soutenir la discussion,
  comme le flou, le contraste reduit ou certaines simulations visuelles.

## Fonctionnalites actuelles

### Panneau d'inspection

Le panneau principal est une interface Vue chargee en side panel lorsque le
navigateur le permet, avec fallback popup/sidebar selon le navigateur. Il
contient:

- une vue d'accueil;
- une vue d'inspection organisee par modules;
- une vue Journal;
- une vue de configuration;
- la persistance locale de configuration;
- l'import et l'export de configuration;
- l'interface bilingue francais/anglais.

### Parcours du focus

Le module de focus suit les deplacements de focus dans la page et ajoute des
marqueurs visuels numerotes. Il distingue les sources d'entree connues:
clavier, pointeur et changement programmatique. Il peut signaler:

- un focus visible, faible contraste, non detecte, non analyse ou inconnu;
- un element hors viewport;
- un retour clavier;
- une boucle clavier possible;
- un focus provenant du pointeur;
- un focus programmatique.

La visibilite du focus est analysee en deux temps. Le parcours enregistre
d'abord l'evenement et affiche le marqueur, puis lance une analyse visuelle
asynchrone. Cette analyse compare une capture de l'etat focus avec une capture
proxy ou les styles de focus sont neutralises. Elle mesure un contraste
perceptible entre les pixels qui changent et leur environnement proche. Cette
heuristique ne pretend pas couvrir toute la geometrie de WCAG 2.4.11.

Le module exporte aussi un historique JSON. Sur Chrome, le passage du focus
entre le side panel et la page reste contraint par le navigateur. La solution
actuelle prepare une cible dans la page et laisse le prochain `Tab` effectuer
la transition, plutot que d'intercepter la navigation clavier.

### Inspecteur de contrastes

L'inspecteur de contrastes permet de choisir un element dans la page et
d'analyser les couleurs texte/fond. Le moteur est maintenant rendu d'abord:
quand une capture fiable existe, les pixels captures decident du ratio. Les
styles DOM calcules expliquent le resultat et servent de fallback si la capture
ou la segmentation echoue.

Les resultats exposent notamment:

- ratio, niveau WCAG et source du verdict (`rendered`, `dom-fallback` ou
  `unknown`);
- couleurs de premier plan et d'arriere-plan retenues;
- confiance et notes d'analyse;
- indication grand texte;
- apercus visuels;
- palette rendue simplifiee ou adaptee.

Un mode favorise l'analyse du texte direct afin de reduire le bruit provenant
des contenus imbriques.

### Carte de page

La carte de page extrait une structure de la page courante:

- titres et hierarchie;
- landmarks et roles structurants;
- regions nommees;
- dialogues;
- iframes;
- zones masquees avec `hidden`, `aria-hidden` ou `inert`.

L'objectif est de fournir une vue rapide de l'organisation de la page et des
zones importantes a inspecter. Le module produit un instantane, pas une analyse
complete de validite semantique.

### Explorateur de noms accessibles

L'explorateur de noms accessibles inspecte l'element survole et affiche:

- role infere ou explicite;
- nom accessible observe;
- description accessible observee;
- sources candidates du nom;
- sources candidates de la description.

Les sources prises en charge incluent notamment `aria-labelledby`,
`aria-label`, les `label` de controle, `alt`, `value`, le texte visible et
`title`. L'implementation actuelle est une approximation utile pour
l'inspection, pas une reproduction complete de l'algorithme Accessible Name and
Description Computation.

### Typographie

Le module typographie applique des ajustements temporaires a la page:

- taille de texte de 100 % a 200 %;
- largeur maximale de ligne;
- interlignage;
- espacement des lettres;
- espacement des mots;
- espacement des paragraphes;
- suppression de la justification;
- polices alternatives, dont Atkinson Hyperlegible et Lexend;
- pause des ajustements;
- detection ponctuelle des debordements;
- selection d'un element pour observation.

Ce module sert surtout a explorer la robustesse de la mise en page et a
discuter des effets d'une remediation typographique.

### Simulations visuelles

Les simulations visuelles modifient temporairement la perception de la page:

- niveaux de gris;
- contraste reduit;
- flou;
- tunnel de vision suivant la souris;
- flou peripherique suivant la souris;
- eblouissement;
- corps flottants;
- protanopie;
- deuteranopie;
- tritanopie.

Ces simulations sont pedagogiques. Elles ne doivent pas etre interpretees comme
des validations medicales ou normatives.

### Journal d'audit

Le Journal conserve les constats dans le stockage local du navigateur. Un
constat peut contenir:

- resume;
- cible de page;
- selecteur;
- extrait de texte;
- reference WCAG;
- impact;
- notes;
- capture visible de la page;
- instantane DOM de l'element selectionne.

Les sessions sont exportables en JSON selon un schema documente. Le modele
prevoit deja des etats plus riches que conforme/non conforme:
`not-reviewed`, `works-as-expected`, `needs-attention`, `issue-observed`,
`not-applicable` et `blocked`.

## Architecture

Le projet est une extension WXT en TypeScript avec Vue 3 pour l'interface.
L'architecture separe les responsabilites ainsi:

- `entrypoints/background.ts`: integration navigateur, side panel/sidebar,
  capture d'onglet visible et relais de messages.
- `entrypoints/content.ts`: initialisation des outils dans la page, reception
  des commandes UI, selecteur d'elements pour le Journal.
- `entrypoints/popup/` et `entrypoints/sidepanel/`: points d'entree de
  l'interface.
- `tools/`: modules activables dans la page, chacun expose par un contrat
  commun `ToolModule`.
- `core/`: logique reutilisable du domaine, notamment contraste, focus, carte
  DOM et noms accessibles.
- `shared/`: types communs, protocole de messages, resultats, erreurs, guards
  et internationalisation.
- `ui/`: composants Vue, panneaux, options, resultats et etat applicatif.
- `docs/`: catalogue d'observations, schemas d'audit et documentation de
  conception.
- `public/dev-playground.html`: page locale de validation manuelle.

Le contrat `ToolModule` definit les operations communes: `enable`, `disable`,
`cleanup`, `configure`, `getSnapshot` et, au besoin, `exportResult`. Le panneau
envoie des commandes au content script, le content script active les outils, et
les outils renvoient des evenements vers l'UI.

## Technologies

Stack principale:

- WXT pour le packaging extension et les builds multi-navigateurs;
- Vue 3 pour l'interface;
- TypeScript pour les contrats et la logique applicative;
- Bootstrap et Bootstrap Icons pour l'interface;
- vue-i18n pour la localisation;
- Vitest et jsdom pour les tests unitaires;
- culori pour une partie des calculs couleur.

Navigateurs cibles:

- Chrome et Edge en Manifest V3 avec Side Panel API;
- Firefox avec build adapte et fallback sidebar/popup selon les APIs
  disponibles.

Commandes de reference:

```bash
pnpm compile
pnpm test
pnpm build
pnpm build:firefox
```

## Donnees et exports

Le projet manipule deux familles de donnees:

- **configuration locale**: preferences d'interface et options d'outils,
  stockees localement et exportables;
- **session d'audit**: cibles, constats, preuves, notes et metadonnees,
  stockees localement et exportables.

Le dossier `docs/schemas/` contient les schemas JSON du catalogue
d'observations et des sessions d'audit. Le catalogue `fr-CA` contient les
questions, intentions, methodes d'examen, signes a surveiller et liens avec les
outils actuels ou futurs.

### Catalogue d'observations

Le catalogue transforme la checklist d'origine en un systeme compose de deux
couches:

- un catalogue reutilisable d'observations;
- des sessions d'evaluation qui enregistrent les constats, leur portee et les
  preuves.

Les fichiers de reference sont:

- `docs/observation-catalog.fr-CA.json`: catalogue complet des questions,
  intentions, methodes d'examen et signes a surveiller;
- `docs/audit-session.example.json`: exemple de session liee au catalogue;
- `docs/schemas/observation-catalog.schema.json`: schema JSON du catalogue;
- `docs/schemas/audit-session.schema.json`: schema JSON des sessions.

Les observations sont classees selon les cinq capacites decrites plus haut:
S'orienter, Percevoir, Comprendre, Interagir et Resister aux variations. La
structure conserve aussi une trace de la categorie et de la position dans le
fichier d'origine avec `source.group` et `source.index`.

Le champ principal est une question d'observation (`question`), pas un verdict
de conformite:

- `intent` explique pourquoi le phenomene importe;
- `howToCheck` propose une demarche humaine;
- `warningSigns` decrit des indices, pas des erreurs automatiquement
  confirmees;
- `reviewType` distingue les examens manuels, assistes et mixtes;
- `toolSupport.available` pointe vers les outils deja presents dans
  WebLantern;
- `toolSupport.candidates` suggere des outils futurs;
- `references` demeure secondaire, indicative et non exhaustive.

Certaines formulations de la checklist d'origine ont ete corrigees afin de ne
pas presenter une technique particuliere comme une obligation universelle. Par
exemple, il n'y a pas de taille minimale universelle de `16px`, un SVG
significatif n'exige pas toujours exactement `role="img"` et `aria-label`, une
description complexe ne repose pas necessairement sur `aria-describedby`, un
champ obligatoire ne doit pas etre `disabled`, et le demarrage automatique est
evalue selon son impact et la possibilite de le controler.

Le catalogue contient 62 observations. Les 59 intentions du fichier source sont
toutes representees; trois observations supplementaires developpent la
robustesse typographique et la reduction du mouvement, deja implicites dans la
source et dans les outils actuels de WebLantern.

## Niveau d'avancement

Le projet est en phase de reprise, stabilisation et structuration MVP. Les
bases techniques sont en place:

- extension fonctionnelle;
- panneau lateral/popup;
- modules d'inspection pour le focus, les contrastes, la structure de page, les
  noms accessibles, la typographie et les simulations visuelles;
- Journal local;
- exports JSON;
- schemas de donnees;
- i18n francais/anglais;
- page de test locale;
- tests unitaires sur des modules centraux.

Les validations recentes mentionnees dans le README incluent:

- compilation TypeScript/Vue;
- tests Vitest;
- build Chrome/Edge;
- build Firefox;
- verification de whitespace avec `git diff --check`.

Le produit n'est pas encore pret comme publication finale marketplace. Il
reste de la stabilisation navigateur, de la finition UI et de la validation
manuelle a fermer.

## Limites connues

- Le nom public est `WebLantern`; le nom historique du depot reste seulement un
  detail technique local.
- L'explorateur de noms accessibles est une approximation heuristique.
- Les simulations visuelles sont des supports pedagogiques, pas des modeles
  cliniques.
- Chrome impose des limites au transfert de focus depuis le side panel.
- Le Journal existe, mais plusieurs interactions visees restent a integrer
  plus directement aux outils.
- Le manifeste declare l'absence de collecte de donnees pour Firefox; cette
  declaration doit etre reverifiee dans l'archive avant soumission.
- La couverture de tests doit encore s'etendre aux flux UI, a la typographie,
  aux messages runtime et aux heuristiques avancees.

## Prochaines evolutions

Priorites proches:

- Permettre, dans l'explorateur de noms accessibles, d'ajouter ou retirer un
  element du Journal par clic.
- Ameliorer la prise en charge des elements focuses qui deviennent masques.
- Enregistrer une image des elements ayant recu le focus.
- Revoir la strategie de demarrage du parcours focus pour eviter un bouton
  final visible dans le panneau.

Pistes "nice to have":

- OCR pour detecter du texte dans les images lorsque les conditions le
  permettent.
- Detection de structures inutilement imbriquees.
- Captures systematiques des elements traites.
- Carte de page pliable.
- Detection de faux titres par comparaison visuelle.
- Mini-representation visuelle dans la carte de page.

Vision v2:

- module complet de validation des formulaires, avec feedback et captures;
- module texte avance, avec substitutions plus ciblees et terrain de jeu
  interactif;
- Journal enrichi ou chaque constat peut avoir une ou plusieurs preuves;
- selection directe de la cible depuis les constats.

## Decisions produit ouvertes

- Determiner si les outils de validation doivent etre affiches ou actifs
  exclusivement, par exemple par onglets ou par activation unique.
- Confirmer que les remediations, experimentations et simulations peuvent etre
  combinees librement comme overrides temporaires.
- Definir les raccourcis clavier essentiels, leurs collisions possibles et leur
  presentation dans l'application.
- Decider si le positionnement du panneau doit etre normalise entre
  Chrome/Edge et Firefox, malgre les limites imposees par chaque navigateur.
- Revoir la strategie de demarrage du parcours focus pour eviter le bouton
  final visible dans le panneau sans creer de trappe clavier.

## Decisions de conception a proteger

Les futures contributions devraient conserver ces decisions:

- ne pas transformer les signaux en verdicts automatiques sans preuve solide;
- privilegier les formulations d'observation;
- garder les outils modulaires et activables independamment;
- maintenir un protocole de messages type et valide;
- eviter les integrations qui capturent ou detournent agressivement `Tab`;
- garder les exports JSON lisibles et stables;
- documenter les limites des heuristiques dans l'UI ou la documentation;
- tester la logique de domaine separement de l'interface quand c'est possible.

## Definition du MVP stable

Un MVP peut etre considere stable lorsque:

- les builds Chrome/Edge et Firefox sont valides;
- la page `public/dev-playground.html` passe une validation manuelle documentee;
- les modules d'inspection demarrent, se configurent et se nettoient sans fuite
  visible;
- le Journal permet de creer, supprimer, persister et exporter des constats;
- les exports JSON correspondent aux schemas;
- les libelles principaux sont coherents en francais et en anglais;
- le nom produit, le manifeste et les exigences de publication sont clarifies;
- les limitations importantes sont connues et documentees.
