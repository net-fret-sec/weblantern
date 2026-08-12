# Matrice de validation manuelle — 0.1.0

Date : 12 août 2026.

Archives installées ou chargées après extraction :

- Chrome Stable `151.0.7922.137`;
- Microsoft Edge Stable `151.0.4129.78`;
- Firefox Stable `153.0.4` (distribution officielle Mozilla).

| Scénario                                                      | Chrome | Edge | Firefox |
| ------------------------------------------------------------- | ------ | ---- | ------- |
| Version du navigateur consignée                               | ✓      | ✓    | ✓       |
| Archive finale chargée                                        | ✓      | ✓    | ✓       |
| Guide et navigation de toutes les pages du playground         | ✓      | ✓    | ✓       |
| Parcours focus, `Tab`, `Shift+Tab` et retour à la page        | ✓      | ✓    | ✓       |
| Contraste rendu                                               | ✓      | ✓    | ✓       |
| Carte de page, sauts de niveaux et surlignage                 | ✓      | ✓    | ✓       |
| Noms accessibles et interaction avec le Journal              | ✓      | ✓    | ✓       |
| Typographie et débordements                                   | ✓      | ✓    | ✓       |
| Simulations et nettoyage                                      | ✓      | ✓    | ✓       |
| Journal : création, capture, suppression et persistance       | ✓      | ✓    | ✓       |
| Journal : export téléchargé et JSON ouvert                    | ✓      | ✓    | ✓       |
| Configuration : français et anglais                           | ✓      | ✓    | ✓       |
| Exports des outils et de la configuration                     | ✓      | ✓    | ✓       |
| Aucune erreur console WebLantern bloquante                    | ✓      | ✓    | ✓       |

## Résultats et anomalies

- Aucun défaut bloquant de WebLantern n’a été observé.
- Les messages de composants en ligne de Microsoft Edge et les messages de
  service Google de Chrome observés dans les journaux du navigateur ne
  proviennent pas de l’extension.
- À la largeur minimale des panneaux latéraux, certains contenus peuvent
  demander un défilement horizontal. Les fonctions demeurent utilisables; la
  cohérence des largeurs entre navigateurs reste suivie en P2.
- Le transfert de focus depuis le Side Panel Chrome conserve la limite décrite
  dans le README.
- Les exports focus, contraste, typographie et configuration ont été ouverts
  et parsés comme JSON valide dans les trois navigateurs. L’export du Journal
  a également été téléchargé et ouvert.
