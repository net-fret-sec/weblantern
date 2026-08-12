# WebLantern — Document de design officiel

État du document : référence durable pour le produit et son architecture.

État du produit observé : candidate `0.1.0` du 12 août 2026.

Le travail restant et les décisions ouvertes sont suivis dans
[backlog.md](../backlog.md). L’historique des changements se trouve dans
[changelog.md](../changelog.md).

## Résumé

WebLantern est une extension de navigateur qui assiste l’évaluation humaine de
l’accessibilité web. Elle aide une personne évaluatrice à observer une page, à
expérimenter des variantes et à conserver des constats, sans prétendre
remplacer son jugement ni produire une certification automatique.

La solution est construite autour de deux espaces complémentaires :

- **Inspection** : outils actifs dans la page courante pour révéler des
  signaux, simuler des conditions ou tester des ajustements.
- **Journal** : collecte locale des constats avec cible, sélecteur, impact,
  notes, références WCAG et preuves exportables.

L’orientation produit est volontairement prudente : l’extension signale,
visualise et documente. La décision finale reste humaine.

## Positionnement et principes

Le projet s’inspire des pratiques d’audit manuel, des outils de développement
des navigateurs et des ateliers de remédiation. Son apport principal n’est pas
de donner un verdict binaire, mais de rendre l’observation plus concrète.

Les principes directeurs sont :

- **Assister, sans juger à la place** : un signal invite à vérifier; il ne
  constitue pas automatiquement une preuve.
- **Soutenir la discussion** : les simulations, captures et expérimentations
  facilitent les échanges entre produit, design et développement.
- **Relier observation et preuve** : un constat utile conserve sa cible, son
  contexte et, lorsque possible, une trace visuelle ou DOM.
- **Rester proche de la page réelle** : les outils s’injectent dans la page
  inspectée pour observer ses comportements effectifs.
- **Préserver la navigation clavier** : l’extension évite de capturer ou de
  détourner agressivement `Tab`.
- **Rendre les limites explicites** : les heuristiques et simulations sont
  présentées comme telles dans l’interface ou la documentation.

## Modèle conceptuel

Le modèle d’audit ne repose pas uniquement sur des critères techniques. Le
catalogue documentaire classe les observations selon cinq capacités humaines :

- **S’orienter**
- **Percevoir**
- **Comprendre**
- **Interagir**
- **Résister aux variations**

Cette grille formule les questions comme des observations : est-ce que la
personne peut trouver, comprendre, utiliser et adapter l’interface? Les
références WCAG demeurent présentes, mais ne sont pas le seul vocabulaire du
produit.

L’Inspection distingue trois intentions :

- **Validations** : signaux factuels à examiner pendant l’audit, comme le
  parcours du focus, les contrastes, la carte de page ou les noms accessibles.
- **Expérimentations** : modifications temporaires servant à explorer une piste
  de remédiation, comme les ajustements typographiques.
- **Simulations** : approximations pédagogiques qui soutiennent la discussion,
  comme le flou, le contraste réduit ou certaines altérations de couleurs.

## Fonctionnalités actuelles

### Interface d’Inspection

L’interface Vue est chargée dans un Side Panel lorsque le navigateur le permet,
avec une barre latérale ou un popup de repli selon la plateforme. Elle contient :

- une vue d’accueil;
- une vue Inspection organisée par intention;
- une vue Journal;
- une vue Configuration;
- la persistance locale des préférences;
- l’import et l’export de configuration;
- une interface en français et en anglais.

Un raccourci navigateur ouvre ou bascule le panneau :
`Alt+Shift+A`, ou `Command+Shift+A` sous macOS.

### Parcours du focus

Le module suit les déplacements du focus dans la page et ajoute des marqueurs
visuels numérotés. Il distingue les sources connues : clavier, pointeur et
changement programmatique.

Chaque passage peut indiquer :

- un focus visible, de faible contraste, non détecté, non analysé ou inconnu;
- une cible hors viewport;
- un retour clavier vers un élément déjà visité;
- une boucle clavier possible;
- une interaction au pointeur;
- un changement de focus programmatique.

L’analyse visuelle s’effectue en deux temps. Le parcours enregistre d’abord
l’événement et affiche son marqueur, puis compare de manière asynchrone une
capture avec focus et une capture proxy où les styles de focus sont
neutralisés. Le contraste perceptible est estimé à partir des pixels modifiés
et de leur environnement proche.

Cette heuristique ne couvre pas toute la géométrie exigée par WCAG 2.4.11 et ne
constitue pas un verdict normatif. L’historique est exportable en JSON.

Sous Chrome, le transfert du focus entre le Side Panel et la page est limité
par le navigateur. La stratégie actuelle prépare une cible dans la page et
laisse le prochain `Tab` effectuer la transition, sans intercepter la touche.

### Inspecteur de contrastes

L’inspecteur permet de sélectionner un élément et d’analyser ses couleurs de
texte et d’arrière-plan. Le moteur suit une stratégie « rendu d’abord » :

- lorsque la capture est fiable, les pixels rendus déterminent le ratio;
- les styles DOM expliquent le résultat;
- le DOM sert de fallback lorsque la capture ou la segmentation échoue.

Les résultats exposent notamment :

- le ratio, le niveau WCAG et la source du verdict;
- les couleurs retenues pour le premier plan et l’arrière-plan;
- la confiance et les notes d’analyse;
- l’indication de grand texte;
- des aperçus visuels et une palette rendue simplifiée.

Un mode favorise l’analyse du texte direct afin de réduire le bruit provenant
des contenus imbriqués. Les résultats sont exportables en JSON.

### Carte de page

La carte produit un instantané de la structure courante :

- titres et hiérarchie;
- sauts de niveaux de titres;
- landmarks et rôles structurants;
- régions nommées;
- formulaires;
- dialogues;
- iframes;
- zones masquées avec `hidden`, `aria-hidden` ou `inert`.

Les éléments conservent un sélecteur, leur balise, leur rôle sémantique, la
source native ou explicite de ce rôle et la source candidate de leur nom.
L’interface affiche des badges pour rendre ces métadonnées visibles.

Survoler ou cibler une entrée permet de surligner l’élément correspondant dans
la page. Une entrée peut aussi être ajoutée directement au Journal.

La carte est un instantané d’inspection, pas une analyse complète de validité
sémantique. Un saut de niveau est un signal à examiner, pas automatiquement une
erreur confirmée.

### Explorateur de noms accessibles

L’explorateur inspecte l’élément survolé et affiche :

- son rôle explicite ou inféré;
- son nom accessible observé;
- sa description accessible observée;
- les sources candidates du nom;
- les sources candidates de la description.

Les sources reconnues incluent notamment `aria-labelledby`, `aria-label`,
les éléments `label`, `alt`, `value`, le texte visible et `title`.
L’élément peut être ajouté au Journal ou en être retiré depuis les résultats.

L’implémentation est une approximation utile à l’inspection; elle ne reproduit
pas intégralement l’algorithme Accessible Name and Description Computation.

### Typographie

Le module applique temporairement à la page :

- une taille de texte de 100 % à 200 %;
- une largeur maximale de ligne;
- un interlignage;
- des espacements de lettres, de mots et de paragraphes;
- la suppression de la justification;
- des polices alternatives locales, dont Atkinson Hyperlegible et Lexend;
- une pause des ajustements;
- une détection ponctuelle des débordements;
- la sélection d’un élément pour observation.

Aucune police n’est chargée depuis un service distant. Ce module sert à
explorer la robustesse de la mise en page et les effets d’une remédiation
typographique.

### Simulations visuelles

Les simulations disponibles sont :

- niveaux de gris;
- contraste réduit;
- flou;
- tunnel de vision suivant le pointeur;
- flou périphérique suivant le pointeur;
- éblouissement;
- corps flottants;
- protanopie;
- deutéranopie;
- tritanopie.

Ces simulations sont pédagogiques. Elles ne représentent pas fidèlement toutes
les expériences individuelles et ne doivent pas être interprétées comme des
modèles cliniques ou des validations normatives.

### Journal

Le Journal conserve les constats dans le stockage local du navigateur. Un
constat peut contenir :

- un résumé;
- une cible de page;
- un sélecteur;
- un extrait de texte;
- une référence WCAG;
- un impact;
- des notes;
- une capture visible de la page;
- un instantané DOM de l’élément sélectionné.

Une cible peut être choisie directement dans la page. La carte de page et
l’explorateur de noms accessibles proposent également des interactions avec le
Journal.

Les sessions sont exportables en JSON selon un schéma documenté. Le modèle
distingue les états `not-reviewed`, `works-as-expected`,
`needs-attention`, `issue-observed`, `not-applicable` et `blocked`.

## Architecture

Le projet est une extension WXT en TypeScript avec Vue 3 pour l’interface.

- `entrypoints/background.ts` : intégration navigateur, capture d’onglet
  visible, ouverture du panneau ou de la barre latérale et relais de messages.
- `entrypoints/content.ts` : initialisation des outils dans la page,
  réception des commandes, sélection d’éléments et surlignage de la carte.
- `entrypoints/popup/` et `entrypoints/sidepanel/` : points d’entrée de
  l’interface.
- `tools/` : modules activables dans la page, exposés par un contrat commun.
- `core/` : logique de domaine pour la couleur, le contraste rendu, le focus,
  la structure DOM et les noms accessibles.
- `shared/` : types communs, protocole de messages, captures et
  internationalisation.
- `ui/` : composants, panneaux, résultats et état applicatif.
- `docs/` : catalogue d’observations, schémas et design.
- `public/dev-playground.html` et `public/playground/` : banc d’essai local
  multi-pages.

Le contrat `ToolModule` fournit les opérations communes `enable`, `disable`,
`cleanup`, `configure`, `getSnapshot` et, au besoin, `exportResult`.
L’interface envoie des commandes au content script, qui orchestre les outils et
retourne leurs événements et instantanés.

## Technologies et plateformes

- WXT pour le packaging et les builds multi-navigateurs;
- Vue 3 pour l’interface;
- TypeScript pour les contrats et la logique;
- Bootstrap et Bootstrap Icons pour l’interface;
- vue-i18n pour la localisation;
- Vitest et jsdom pour les tests;
- culori pour une partie des calculs couleur.

Navigateurs cibles :

- Chrome et Edge en Manifest V3 avec Side Panel API;
- Firefox en Manifest V2 avec barre latérale et popup de repli.

Commandes de référence :

```bash
pnpm compile
pnpm test
pnpm build
pnpm build:firefox
```

## Données et exports

Le projet manipule deux familles de données :

- **configuration locale** : préférences d’interface et options des outils,
  stockées localement et exportables;
- **session d’audit** : cibles, constats, preuves, notes et métadonnées,
  stockées localement et exportables.

Le dossier `docs/schemas/` contient les schémas JSON du catalogue
d’observations et des sessions d’audit.

### Catalogue d’observations

Le catalogue sépare :

- un ensemble réutilisable de questions d’observation;
- les sessions d’évaluation qui enregistrent les constats, leur portée et leurs
  preuves.

Fichiers de référence :

- `docs/observation-catalog.fr-CA.json` : 62 observations avec intentions,
  méthodes d’examen, signes à surveiller et liens avec les outils;
- `docs/audit-session.example.json` : exemple de session;
- `docs/schemas/observation-catalog.schema.json` : schéma du catalogue;
- `docs/schemas/audit-session.schema.json` : schéma des sessions.

Le champ principal est une question d’observation, pas un verdict :

- `intent` explique l’importance du phénomène;
- `howToCheck` propose une démarche humaine;
- `warningSigns` décrit des indices;
- `reviewType` distingue les examens manuels, assistés et mixtes;
- `toolSupport` lie l’observation aux outils présents ou candidats;
- `references` demeure indicative et non exhaustive.

Les 59 intentions de la source initiale sont représentées. Trois observations
supplémentaires développent la robustesse typographique et la réduction du
mouvement.

## Niveau d’avancement

La base fonctionnelle de la préversion `0.1.0` est en place :

- extension multi-navigateurs;
- six outils d’Inspection;
- Journal local et exports JSON;
- configuration persistante;
- schémas et catalogue d’observations;
- interface français/anglais;
- playground multi-pages;
- tests unitaires de la logique centrale.

La compilation, les 66 tests, les builds, les archives Chrome/Firefox, leurs
manifestes et la reconstruction Firefox ont été validés le 12 août 2026. La
candidate a été parcourue manuellement sous Chrome, Edge et Firefox avec les
six outils, le Journal et les exports JSON. La publication reste conditionnelle
au commit de candidate et à la mise en ligne du dépôt et de GitHub Pages. Ces
tâches sont détaillées dans
[backlog.md](../backlog.md).

## Limites connues

- L’explorateur de noms accessibles est une approximation heuristique.
- L’analyse visuelle du focus ne couvre pas toute la géométrie de WCAG 2.4.11.
- Le contraste rendu dépend de la qualité de la capture et peut revenir à un
  fallback DOM ou à un état inconnu.
- La carte de page produit un instantané et ne prouve pas à elle seule la
  validité de la structure.
- Les simulations visuelles sont pédagogiques, pas cliniques.
- Chrome limite le transfert de focus depuis le Side Panel.
- Les interactions avec le Journal ne sont pas encore uniformes dans tous les
  outils.
- La couverture automatisée vise surtout la logique de domaine; les flux UI et
  multi-contextes demandent encore des tests d’intégration.
- À la largeur minimale des panneaux latéraux, certains contenus peuvent
  demander un défilement horizontal; l’harmonisation entre navigateurs reste
  une décision produit ultérieure.

## Décisions de conception à protéger

Les contributions futures doivent :

- éviter de transformer un signal en verdict automatique sans preuve solide;
- privilégier les formulations d’observation;
- garder les outils modulaires et activables indépendamment tant qu’une
  décision produit contraire n’a pas été prise;
- maintenir un protocole de messages typé et validé;
- éviter de capturer ou de détourner agressivement `Tab`;
- garder les exports JSON lisibles et stables;
- documenter les limites des heuristiques;
- tester la logique de domaine séparément de l’interface lorsque possible;
- préserver un fonctionnement local sans transmission implicite de données.

## Critères de stabilité de 0.1.0

La préversion peut être publiée lorsque :

- les builds et archives Chrome/Edge et Firefox sont valides;
- tous les scénarios du playground passent une validation manuelle documentée;
- les modules démarrent, se configurent et se nettoient sans fuite visible;
- le transfert de focus fonctionne sans trappe clavier;
- le Journal permet de créer, supprimer, persister et exporter des constats;
- les exports JSON correspondent aux formats documentés;
- les libellés principaux sont cohérents en français et en anglais;
- les manifestes, permissions et déclarations de collecte ont été inspectés;
- les limites importantes sont visibles dans la documentation de publication;
- le commit validé est identifié par le tag `0.1.0`.
