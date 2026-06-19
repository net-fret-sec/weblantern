# Backlog

Suivi simple de la reprise et de la stabilisation du projet. Les items peuvent etre deplaces entre sections au fil du travail, sans formalisme lourd.

## A faire

- Traiter l'avertissement Firefox `data_collection_permissions`.
- Valider manuellement Chrome/Edge sur `public/dev-playground.html`.
- Valider manuellement Firefox sur `public/dev-playground.html`.
- Completer les tests cibles pour le parcours du focus.
- Ajouter des tests cibles pour la typographie.
- Ajouter des tests cibles pour le protocole de messages runtime.
- Ajouter des tests cibles pour les flux UI critiques.
- Valider manuellement le bouton final de sortie du panneau sous Chrome et Firefox.
- Documenter les limites du handoff focus sous Chrome et la recommandation `Ctrl+F6`.
- Les tests doivent être affichés exclusivement (onglets?) Un seul outil de validation peut être affiché et actif à la fois.
- Les remediations/experimentations/simulations peuvent, elles, être combinés en tout temps. Ce sont des overrides temporaires
- Important: raccourcis clavier pour l'essentiel des fonctions. Idéalement qui évitent les collisions entre fonctionnalité/module/mode. Bien documenté et présenté dans l'application.

## Nice to have

- Possibilité de tester live toutes les fontes dispo via Google fonts
- Dans le parcours du focus, indiquer, représenter les cibles hors vue de manière distincte. Ex:. Si pas visible, pastille en forme de nuage
- Parcours focus, capture visuelle pour l'historique des cibles qui peut disparaitre (display:none, mais dont il faudrait préserver la trace)
- diagrame en graphe?
- Module qui analyse les raccourcis clavier implémentés live?

## En cours

- Stabilisation du parcours focus et de l'ergonomie du panneau Inspection.

## Fait

- Base WXT/Vue/TypeScript en place.
- Panneau lateral/popup et compatibilite Firefox sidebar amorces.
- Modules initiaux disponibles: parcours du focus, contrastes, typographie et simulations visuelles.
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
- README mis a jour avec la structure produit par intention et la mitigation focus Chrome.
- Nom public stabilise: `WebLantern`.
- Titres HTML, manifeste, i18n et exports renommes pour WebLantern.
- Scenarios MVP et checklist de validation manuelle ajoutes au README.
- Onglet public `Audit` renomme `Journal` / `Log`.
- Actions d'ajout au Journal remplacees par une icone de drapeau.
- Carte de page enrichie avec une section Formulaires.
- Libelles du parcours focus ajustes de visites vers passages.

## Idees / plus tard

- Enrichir le README avec captures d'ecran.
- Rediger un guide utilisateur court pour les audits.
- Ajouter une checklist de validation manuelle par navigateur.
- Preparer une documentation de publication marketplace.
- Clarifier les limites methodologiques des simulations visuelles et de l'inspection automatique.
- Approfondir la structure produit des outils sans forcer un outil a vivre dans une seule categorie:
  - Texte/polices: validations factuelles (normes, debordements, lisibilite mesurable) et experimentations de recettes typographiques.
  - Focus: validations factuelles (ordre, visibilite, pieges possibles) et experimentations de recettes CSS eprouvees pour ameliorer les indicateurs.
  - Simulations visuelles: approximations subjectives/pedagogiques, a presenter comme support de discussion.

## Bugs

### Général

Je constate que le panel de l'extension s'affiche par défaut à droite dans Chrome et à gauche dans Firefox. Est-ce que c'est possible (ou souhaitable) de normaliser?

Note: non traite dans la passe structure produit. Chrome et Firefox exposent surtout ce choix via l'UI ou la disposition du navigateur; a garder comme decision produit avant d'ajouter une logique specifique.

### Parcours focus

- Raffiner l'heuristique de focus visible avec des cas reels apres validation manuelle.
- Verifier sur cas reels la sensibilite de l'heuristique `keyboard-loop` (motifs courts repetes) pour ajuster le seuil si besoin.
- Si je clique et redémarre le parcours du focus (déjà actif), les prochaines navigations par tabulation son détectées comme un retour ou boucle possible. Il faudrait afiner notre détection ici. Premièrement, si le focus a été replacé avec un curseur/souris/touch, on oublie essentiellement tout ce qui a été fait avant comme répétition, plus de répétition systématique possible. Il faut également empêcher que le simple passage de plus sur un élément ne soit pas consdéré comme un retour/répétition si ça fait plus de 5 événements tab/shift+tab depuis le premier passage.
- Si le mode de parcours du focus est actif lors de la saisie du focus par le panel de l'application, Interrompre le parcours du focus normal pour placer le focus sur le toggle/switch de l'outil de parcours du focus. (pas certain de cette idée, il faut mijoter)

### Contrastes

- x

### Simulation

- Options des simulations?
  - Contraste, luminosité, gamma
- Éblouissement animé (lent)
- Pour les options de flou périphérique et de vision tunnel, utiliser un composant de range plutôt qu'un slider seul. Les deux marqueurs déterminent le début et la fin de la transition de l'effet radial. On conserve un slider pour l'opacité dans le cas de la vision tunel et un pour l'intensité pour le flou périphérique.
