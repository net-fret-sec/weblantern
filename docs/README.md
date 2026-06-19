# Modèle de checklist guidée pour WebLantern

Ce dossier transforme la checklist d’origine en un système composé de deux couches :

1. **un catalogue réutilisable d’observations**;
2. **des sessions d’évaluation** qui enregistrent les constats, leur portée et les preuves.

## Fichiers

- `design.md` : document de design officiel de la solution, incluant vision, architecture, fonctionnalites, limites et feuille de route;
- `observation-catalog.fr-CA.json` : catalogue complet des questions, intentions, méthodes d’examen et signes à surveiller;
- `audit-session.example.json` : exemple d’une session liée au catalogue;
- `schemas/observation-catalog.schema.json` : schéma JSON du catalogue;
- `schemas/audit-session.schema.json` : schéma JSON des sessions.

## Principes de classement

Les éléments sont regroupés selon cinq capacités :

- **S’orienter**;
- **Percevoir**;
- **Comprendre**;
- **Interagir**;
- **Résister aux variations**.

La structure conserve une trace de la catégorie et de la position dans le fichier d’origine grâce à `source.group` et `source.index`.

## Choix éditoriaux

Le champ principal est une question d’observation (`question`), et non un verdict de conformité.

- `intent` explique pourquoi le phénomène importe;
- `howToCheck` propose une démarche humaine;
- `warningSigns` décrit des indices, pas des erreurs automatiquement confirmées;
- `reviewType` distingue les examens manuels, assistés et mixtes;
- `toolSupport.available` pointe vers les outils déjà présents dans WebLantern;
- `toolSupport.candidates` suggère des outils futurs;
- `references` demeure secondaire, indicative et non exhaustive.

Certaines formulations de la checklist d’origine ont été corrigées afin de ne pas présenter une technique particulière comme une obligation universelle. Exemples :

- pas de taille minimale universelle de `16px`;
- un SVG significatif n’exige pas toujours exactement `role="img"` et `aria-label`;
- une description complexe ne repose pas nécessairement sur `aria-describedby`;
- un champ obligatoire ne doit pas être `disabled`;
- le démarrage automatique est évalué en fonction de son impact et de la possibilité de le contrôler.

## États proposés dans une session

`assessment` accepte :

- `not-reviewed`;
- `works-as-expected`;
- `needs-attention`;
- `issue-observed`;
- `not-applicable`;
- `blocked`.

Cette gradation évite le modèle binaire « conforme / non conforme » et laisse une place explicite à l’incertitude.

## Remarque

Le catalogue contient 62 observations. Les 59 intentions du fichier source sont toutes représentées; trois observations supplémentaires développent la robustesse typographique et la réduction du mouvement, déjà implicites dans la source et dans les outils actuels de WebLantern.
