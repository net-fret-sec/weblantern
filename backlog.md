# Backlog

Suivi de reprise et de stabilisation de WebLantern. Ce fichier est le backlog canonique du depot; les decisions produit durables doivent plutot aller dans `docs/design.md`.

## En cours

- Stabiliser le parcours focus et l'ergonomie de la vue Inspection.
- Preparer la premiere publication Chrome Web Store et Firefox Add-ons.

## Perimetre v1 publication

Objectif: publier une premiere version utile, prudente et locale de
WebLantern, centree sur l'assistance a l'audit manuel. La v1 ne cherche pas a
etre un validateur automatique ni une suite d'evaluation complete.

Inclus dans la v1:

- Panneau Inspection avec les modules actuels: parcours focus, contrastes,
  carte de page, noms accessibles, typographie et simulations visuelles.
- Journal local avec selection d'element, capture visible, persistance locale
  et export JSON.
- Configuration locale avec import/export JSON.
- Builds Chrome/Edge MV3 et Firefox MV2.
- Documentation courte: intention produit, limites connues, validation
  manuelle et declaration d'absence de collecte de donnees.

Hors v1:

- OCR, detection de faux titres, analyse avancee des formulaires et raccourcis
  clavier de la page inspectee.
- Synchronisation cloud ou workflows d'equipe.
- Journal multi-preuves avance et selection depuis les constats existants.
- Refonte de navigation ou activation exclusive des modules.

## Priorite MVP

- Verifier que `pnpm compile`, `pnpm test`, `pnpm build`,
  `pnpm build:firefox`, `pnpm zip` et `pnpm zip:firefox` passent.
- Valider manuellement Chrome/Edge sur `public/dev-playground.html`.
- Valider manuellement Firefox sur `public/dev-playground.html`.
- Valider le bouton final de sortie du panneau sous Chrome et Firefox.
- Inspecter les manifestes generes Chrome et Firefox avant soumission:
  permissions, host permissions, icones, nom, description, version et
  declaration Firefox `data_collection_permissions`.
- Preparer les textes marketplace courts: resume, description, politique de
  confidentialite courte, limites et captures d'ecran.
## Decisions produit a trancher

- Determiner si les outils de validation doivent etre affiches exclusivement, par exemple avec des onglets ou un seul outil actif a la fois.
- Confirmer que les remediations, experimentations et simulations peuvent etre combinees librement comme overrides temporaires.
- Definir les raccourcis clavier essentiels, en evitant les collisions entre fonctionnalites, modules et modes, puis les presenter clairement dans l'application.
- Decider si le positionnement du panneau doit etre normalise entre Chrome/Edge et Firefox. Chrome et Firefox exposent surtout ce choix via l'UI ou la disposition du navigateur; a garder comme decision produit avant d'ajouter une logique specifique.
- Revoir la strategie de demarrage du parcours focus pour eviter un bouton final visible dans le panneau. Piste: afficher une instruction dans la page, retirer temporairement les elements focusables du panneau, ou explorer un `blur()` controle.

## Bugs et dettes

### Parcours focus

- Raffiner l'heuristique de focus visible avec des cas reels apres validation manuelle.
- Verifier sur cas reels la sensibilite de l'heuristique `keyboard-loop` pour ajuster le seuil si besoin.
- Quand le parcours focus est redemarre apres un clic, eviter que les prochaines tabulations soient automatiquement detectees comme retour ou boucle possible. Si le focus a ete replace par pointeur ou tactile, oublier l'historique de repetition precedent. Eviter aussi qu'un simple nouveau passage soit considere comme repetition apres plus de 5 evenements `Tab` ou `Shift+Tab` depuis le premier passage.
- Mieux prendre en charge les elements focuses qui deviennent masques. Piste: marquer le conteneur qui contient les elements successifs marques dans l'historique mais qui ne sont plus visibles.
- Enregistrer une image des elements ayant recu le focus, surtout pour les cibles qui peuvent disparaitre.
- Representer les cibles hors vue de maniere distincte dans le parcours focus.
- Explorer une representation en graphe du parcours focus.
- Si le mode parcours focus est actif lors de la saisie du focus par le panneau, evaluer s'il faut interrompre le parcours normal pour replacer le focus sur le toggle de l'outil.

### Simulations

- Ajouter des options de simulation comme contraste, luminosite et gamma.
- Ajouter un eblouissement anime lent.
- Pour le flou peripherique et la vision tunnel, utiliser un composant de range a deux marqueurs pour controler le debut et la fin de la transition radiale. Garder un slider d'opacite pour la vision tunnel et un slider d'intensite pour le flou peripherique.

## Plus tard

- Tester live des fontes disponibles via Google Fonts.
- Ajouter un module d'analyse des raccourcis clavier implementes dans la page inspectee.
- Ajouter de l'OCR pour detecter, dans les bonnes conditions, du texte contenu dans les images.
- Detecter l'utilisation inutile de balises imbriquees, surtout pour les elements structurants.
- Capturer systematiquement les elements traites lorsque c'est pertinent.
- Permettre de plier et de deplier la carte de page.
- Detecter les faux titres par comparaison de proprietes visuelles.
- Ajouter une mini-representation visuelle dans la carte de page.
- Rediger un guide utilisateur court pour les audits.
- Preparer une documentation de publication marketplace.
- Ajouter des captures d'ecran au README seulement quand l'interface sera assez stable.

## Vision v2

- Module complet de validation des formulaires, avec feedback et captures.
- Module texte avance, avec substitutions plus ciblees et terrain de jeu interactif.
- Journal enrichi ou chaque constat peut avoir une ou plusieurs preuves.
- Selection directe de la cible depuis les constats du Journal.

## Fait

- Base WXT/Vue/TypeScript en place.
- Panneau lateral/popup et compatibilite Firefox sidebar amorces.
- Modules initiaux disponibles: parcours du focus, contrastes, typographie et simulations visuelles.
- Carte de page et explorateur de noms accessibles integres a la vue Inspection.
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
- Signal focus detaille ajoute dans l'historique: retour clavier, boucle clavier possible, focus par pointeur et focus programmatique, avec fallback legacy `keyboardTrapLikely`.
- Nom public stabilise: `WebLantern`.
- Titres HTML, manifeste, i18n et exports renommes pour WebLantern.
- Scenarios MVP et checklist de validation manuelle ajoutes au README.
- Onglet public `Audit` renomme `Journal` / `Log`.
- Actions d'ajout au Journal remplacees par une icone de drapeau.
- Carte de page enrichie avec une section Formulaires.
- Libelles du parcours focus ajustes de visites vers passages.
- Documentation consolidee: un seul README, un seul backlog, et principes du catalogue deplaces dans le design.
- Declaration Firefox `data_collection_permissions` ajoutee avec `required: ["none"]`.
- Typographie alignee avec la declaration sans transmission de donnees: plus de chargement distant Google Fonts.
- Toggle Journal ajoute depuis l'explorateur de noms accessibles.
- Tests cibles ajoutes pour le parcours focus, la typographie, le protocole runtime et le toggle Journal.

---

# Point de chute backlog

- Carte de la page - Ajouter métadonnées page
- Carte page -> mismatch niveau
- 