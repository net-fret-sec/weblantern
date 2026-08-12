# Changelog

Ce fichier documente les changements notables de WebLantern. Le format est
inspiré de Keep a Changelog.

Le projet n’a pas encore fait l’objet d’une publication officielle ni d’un tag
de version. Tout le travail actuel appartient donc à la préversion
`Unreleased`, dont la cible de publication est `0.1.0`.

## Unreleased — cible 0.1.0

### Ajouté

- Licence publique MPL 2.0, politique de confidentialité bilingue, accueil
  GitHub Pages et contenus de fiche Chrome Web Store et Firefox Add-ons.
- Locales de manifeste française et anglaise, avec français comme locale par
  défaut et versions minimales Chrome/Edge 116 et Firefox 142.
- Instructions de reconstruction du code source Firefox avec Node 22 et pnpm
  10.33.2.
- Validateurs bloquants des manifestes, permissions, archives marketplace,
  sommes SHA-256 et reconstruction reproductible du build Firefox.
- Cinq captures marketplace françaises en 1280 × 800 issues du playground et
  de l’archive candidate.
- Base d’extension WXT, Vue 3 et TypeScript avec builds Chrome/Edge Manifest V3
  et Firefox Manifest V2.
- Interface principale disponible dans un side panel, une barre latérale ou un
  popup selon les capacités du navigateur.
- Vue Inspection organisée en validations, expérimentations et simulations,
  avec badges d’intention pour chaque module.
- Parcours du focus avec marqueurs numérotés, historique exportable, analyse
  asynchrone de la visibilité du focus et détection des cibles hors viewport.
- Signaux détaillés du parcours focus : retour clavier, boucle clavier
  possible, interaction au pointeur et changement programmatique.
- Inspecteur de contrastes au clic avec ratio WCAG, capture de zone, palette
  simplifiée, niveau de confiance, source du verdict et export JSON.
- Carte de page pour les titres, landmarks, régions, formulaires, dialogues,
  iframes et zones masquées.
- Métadonnées sémantiques dans la carte de page : rôle, source native ou
  explicite, source du nom et présence d’un nom explicite.
- Détection et signalement des sauts de niveaux dans la hiérarchie des titres.
- Surlignage dans la page des éléments survolés ou ciblés depuis la carte.
- Explorateur de noms accessibles présentant le rôle, le nom, la description
  et leurs sources candidates.
- Ajout au Journal depuis la carte de page et ajout ou retrait depuis
  l’explorateur de noms accessibles.
- Expérimentations typographiques : taille, largeur de ligne, interlignage,
  espacements, polices alternatives, suppression de la justification et
  détection des débordements.
- Simulations visuelles : niveaux de gris, contraste réduit, flou, tunnel de
  vision, flou périphérique, éblouissement, corps flottants, protanopie,
  deutéranopie et tritanopie.
- Journal local avec cible, sélecteur, extrait, référence WCAG, impact, notes,
  capture visible, instantané DOM, persistance et export JSON.
- Configuration locale persistante avec import et export JSON.
- Interface bilingue français/anglais avec vue de configuration de la langue.
- Raccourci clavier pour ouvrir ou basculer le panneau :
  `Alt+Shift+A`, ou `Command+Shift+A` sous macOS.
- Catalogue de 62 observations en français canadien, exemple de session
  d’audit et schémas JSON associés.
- Playground multi-pages couvrant structure, formulaires, composants, contenu
  et typographie.
- Icônes, manifeste et identité visuelle WebLantern.

### Modifié

- Réduction des permissions Chrome/Edge à `storage`, `sidePanel` et
  `<all_urls>`, et des permissions Firefox à `storage` et `<all_urls>`.
- Exclusion du playground, de `dev-playground.html` et de `wxt.svg` des
  archives marketplace, avec conservation du playground dans le ZIP source.
- Stabilisation du nom public WebLantern dans le manifeste, les interfaces,
  l’internationalisation, la documentation et les exports.
- Refonte du parcours focus pour distinguer la source des événements, améliorer
  les marqueurs, contraindre les pastilles au viewport et analyser le focus en
  deux temps.
- Distinction entre un retour clavier et une boucle clavier possible, avec
  maintien de `keyboardTrapLikely` comme indicateur dérivé pour la
  compatibilité des interfaces et exports.
- Défilement automatique de l’historique focus vers la dernière entrée.
- Mitigation du transfert de focus sous Chrome : préparation d’une cible dans
  la page, bouton final stable dans l’Inspection et sortie naturelle au
  prochain `Tab`.
- Refonte du contraste selon une approche « rendu d’abord » : les pixels
  capturés décident du ratio lorsqu’ils sont fiables, tandis que les styles DOM
  expliquent le résultat ou servent de fallback.
- Amélioration de la segmentation des pixels et de l’analyse du texte direct
  afin de réduire le bruit des contenus imbriqués.
- Enrichissement de la carte de page avec des badges, des avertissements de
  hiérarchie et une interaction directe avec la page inspectée.
- Augmentation de la largeur minimale du side panel et de la taille de base des
  interfaces pour améliorer la lisibilité.
- Stabilisation du pied de l’Inspection afin de garder l’action de transfert de
  focus visible et focusable.
- Remplacement des libellés publics « Visualisation » par « Simulation », sans
  modifier l’identifiant interne `visual-sim`.
- Renommage de la vue publique « Audit » vers « Journal » en français et
  « Log » en anglais.
- Remplacement des actions d’ajout au Journal par une icône de drapeau.
- Utilisation de polices locales pour les expérimentations typographiques afin
  de respecter la déclaration d’absence de transmission de données.
- Consolidation de la documentation autour d’un README, d’un design, d’un
  changelog et d’un backlog canoniques.

### Corrigé

- Suppression de l’ancienne capture racine qui présentait un état périmé du
  produit et un site tiers.
- Suppression de chemins de code inutilisés ou incompatibles signalés par le
  validateur Firefox.
- Correction d’une régression où la mitigation Chrome pouvait bloquer la
  navigation au clavier dans le panneau.
- Suppression du double traitement de certains événements `focusin`.
- Correction de la couleur de surlignage par défaut de l’inspecteur de
  contrastes.
- Amélioration de la détection des indicateurs de focus portés par la surface
  du contrôle.
- Correction du positionnement des marqueurs focus aux limites du viewport.
- Ajustements du fallback popup/barre latérale et de l’action navigateur sous
  Firefox.
- Déclaration Firefox
  `data_collection_permissions.required: ["none"]`.

### Tests et documentation

- Validation manuelle de la candidate sous Chrome, Edge et Firefox stables,
  avec les six outils, le Journal, les captures, la persistance et les deux
  langues de l’interface.
- Ajout d’une matrice de validation datée, de notes aux réviseurs, d’une
  justification bilingue des permissions et d’une checklist de publication.
- Ajout de tests pour le calcul de contraste, l’analyse du contraste rendu, les
  simulations visuelles complexes et les noms accessibles.
- Ajout de tests du parcours focus pour les parcours linéaires, retours,
  boucles, `Shift+Tab`, interactions au pointeur et changements
  programmatiques.
- Ajout de tests pour la carte de page, les sauts de niveaux, la typographie,
  le protocole de messages, la persistance du Journal et ses interactions avec
  les outils.
- Documentation de la vision produit, de l’architecture, des limites des
  heuristiques, des données d’audit et de la validation manuelle.
- Ajout d’une checklist de validation multi-navigateurs et d’une explication de
  la limite du transfert de focus depuis le Side Panel de Chrome.
- Dernière validation automatisée documentée le 12 août 2026 :
  compilation réussie, 66 tests réussis, builds et archives Chrome/Firefox
  générés et `git diff --check` réussi.
