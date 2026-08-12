# Backlog

Suivi canonique du travail restant pour WebLantern. Les changements déjà
réalisés sont documentés dans [changelog.md](changelog.md), tandis que les
décisions de conception durables vivent dans [docs/design.md](docs/design.md).

La priorité active est **P0 — Publication de `0.1.0`**. Cette version sera la
première publication officielle de WebLantern.

## Cible 0.1.0

La première publication doit fournir une extension utile, prudente et locale,
centrée sur l’assistance à l’audit manuel. Elle ne cherche pas à devenir un
validateur automatique ni une suite d’évaluation complète.

Inclus :

- Inspection avec parcours focus, contrastes, carte de page, noms accessibles,
  typographie et simulations visuelles;
- Journal local avec sélection d’élément, capture visible, persistance et
  export JSON;
- configuration locale avec import et export JSON;
- builds Chrome/Edge Manifest V3 et Firefox Manifest V2;
- documentation de l’intention produit, des limites, de la validation manuelle
  et de l’absence de collecte de données.

Exclu :

- OCR, détection de faux titres, analyse avancée des formulaires et des
  raccourcis clavier de la page;
- synchronisation infonuagique et flux de travail d’équipe;
- Journal multi-preuves et sélection depuis un constat existant;
- refonte majeure de la navigation ou des modes d’activation.

## P0 — Publication de 0.1.0

La P0 est terminée lorsque toutes les cases de cette section sont cochées et
que les archives validées correspondent au commit tagué.

### Validation automatisée finale

- [ ] Exécuter `pnpm compile`.
- [ ] Exécuter `pnpm test` et confirmer que les 66 tests réussissent.
- [ ] Exécuter `pnpm build` et `pnpm build:firefox`.
- [ ] Exécuter `pnpm zip` et `pnpm zip:firefox`.
- [ ] Exécuter `git diff --check` et vérifier que l’arbre de travail est
  propre.

### Validation manuelle multi-navigateurs

- [ ] Valider Chrome sur tous les scénarios de
  `public/dev-playground.html`.
- [ ] Valider Edge sur tous les scénarios du playground.
- [ ] Valider Firefox sur tous les scénarios du playground.
- [ ] Pour chaque navigateur, confirmer l’activation, la configuration, la
  désactivation et le nettoyage visuel des six outils.
- [ ] Valider le transfert de focus depuis le panneau, le bouton final, le
  prochain `Tab` et le retour vers la page.
- [ ] Valider les interactions de la carte de page et de l’explorateur de noms
  accessibles avec le Journal.
- [ ] Valider la création, la suppression, la persistance, les captures et les
  exports du Journal.
- [ ] Valider les exports JSON du contraste, de la typographie, du parcours
  focus et de la configuration.
- [ ] Confirmer l’absence d’erreur dans les consoles pendant les scénarios
  principaux.

### Archives et manifestes

- [ ] Exclure `playground/**` des archives marketplace tout en conservant le
  playground dans les builds de développement.
- [ ] Installer les archives Chrome et Firefox générées, puis répéter un test
  de fumée sur chaque archive installée.
- [ ] Inspecter les manifestes générés : version, nom, description, icônes,
  commandes, permissions, host permissions et points d’entrée.
- [ ] Confirmer dans l’archive Firefox
  `data_collection_permissions.required: ["none"]`.
- [ ] Réviser et documenter la nécessité de `activeTab`, `scripting`,
  `storage`, `sidePanel` et `<all_urls>`.

### Publication

- [ ] Rédiger le résumé et la description longue pour Chrome Web Store et
  Firefox Add-ons.
- [ ] Rédiger une politique de confidentialité courte et cohérente avec le
  fonctionnement local.
- [ ] Documenter les limites des heuristiques et des simulations dans les
  fiches marketplace.
- [ ] Préparer les captures d’écran finales à partir de l’interface validée.
- [ ] Finaliser la version `0.1.0`, créer le tag Git sur le commit validé et
  consigner la procédure de publication.

## P1 — Stabilisation

### Parcours focus

- [ ] Réinitialiser l’historique de répétition après un repositionnement du
  focus au pointeur ou au tactile.
- [ ] Éviter qu’un nouveau passage soit signalé comme répétition après plus de
  cinq événements `Tab` ou `Shift+Tab` depuis le premier passage.
- [ ] Raffiner l’heuristique de focus visible à partir de cas réels.
- [ ] Ajuster la sensibilité de `keyboard-loop` à partir des résultats de la
  validation manuelle.
- [ ] Signaler distinctement les cibles hors viewport dans l’historique.
- [ ] Mieux représenter les éléments focusés qui deviennent masqués, ainsi que
  leur conteneur d’origine.

### Qualité et outillage

- [ ] Ajouter des tests d’intégration des principaux flux entre l’interface,
  les messages runtime et les content scripts.
- [ ] Valider automatiquement les exports de sessions d’audit contre leur
  schéma JSON.
- [ ] Ajouter des scénarios automatisés pour l’activation, la désactivation et
  le nettoyage des outils.
- [ ] Configurer un remote Git ou une stratégie de sauvegarde documentée.
- [ ] Évaluer l’ajout d’une intégration continue pour la compilation, les tests
  et les builds multi-navigateurs.

## P2 — Décisions produit

- [ ] Décider si les outils de validation peuvent être actifs simultanément ou
  si l’interface doit imposer une activation exclusive.
- [ ] Confirmer que les expérimentations typographiques et les simulations
  peuvent être combinées librement.
- [ ] Définir les raccourcis clavier essentiels, leurs collisions possibles et
  leur présentation dans l’application.
- [ ] Choisir une stratégie de démarrage du parcours focus : conserver le
  bouton final ou adopter une transition différente sans intercepter `Tab`.
- [ ] Déterminer le niveau de cohérence recherché entre le Side Panel
  Chrome/Edge et la barre latérale Firefox.
- [ ] Décider du comportement lorsque le panneau reprend le focus pendant
  qu’un parcours focus est actif.

## P3 — Évolutions ultérieures

### Parcours et structure

- [ ] Capturer une image des éléments ayant reçu le focus, notamment les cibles
  susceptibles de disparaître.
- [ ] Explorer une représentation en graphe du parcours focus.
- [ ] Permettre de plier et déplier les sections de la carte de page.
- [ ] Ajouter une mini-représentation visuelle à la carte de page.
- [ ] Détecter les structures inutilement imbriquées.
- [ ] Détecter les faux titres par comparaison de propriétés visuelles.

### Inspection et simulations

- [ ] Ajouter un module d’analyse des raccourcis clavier de la page inspectée.
- [ ] Ajouter de l’OCR pour détecter du texte dans les images lorsque les
  conditions le permettent.
- [ ] Ajouter des réglages de contraste, luminosité et gamma aux simulations.
- [ ] Ajouter un éblouissement animé lent.
- [ ] Utiliser un contrôle à deux marqueurs pour le début et la fin de la
  transition du tunnel de vision et du flou périphérique.
- [ ] Tester davantage de polices locales ou système sans chargement distant.
- [ ] Capturer systématiquement les éléments traités lorsque cela apporte une
  preuve utile.
- [ ] Rédiger un guide utilisateur court pour les audits.

### Vision v2

- [ ] Construire un module complet de validation des formulaires avec feedback
  et captures.
- [ ] Construire un module texte avancé avec substitutions ciblées et terrain
  de jeu interactif.
- [ ] Permettre plusieurs preuves par constat dans le Journal.
- [ ] Permettre de sélectionner directement une cible depuis un constat
  existant.

## Jalons réalisés

- [x] Fondation WXT, Vue 3 et TypeScript avec builds Chrome/Edge et Firefox.
- [x] Six outils d’Inspection, Journal local, configuration persistante et
  exports JSON.
- [x] Nom public WebLantern, interface français/anglais et documentation
  canonique.
- [x] Parcours focus détaillé et moteur de contraste fondé en priorité sur le
  rendu.
- [x] Playground multi-pages pour la validation manuelle.
- [x] Métadonnées sémantiques, détection des sauts de niveaux et surlignage dans
  la carte de page.
- [x] Catalogue de 62 observations, exemple de session et schémas JSON.

Pour l’historique détaillé, consulter [changelog.md](changelog.md).
