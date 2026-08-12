---
layout: default
title: Justification des permissions — Permission rationale
permalink: /release/permissions/
---

# Justification des permissions

## Chrome et Edge

- **`storage`** : conserve localement la langue, les préférences des outils et
  les constats du Journal.
- **`sidePanel`** : affiche l’interface principale de WebLantern dans le panneau
  latéral du navigateur.
- **`<all_urls>`** : charge un content script dormant sur les pages web afin que
  la personne puisse activer les outils d’inspection sur la page courante. Les
  outils lisent le DOM et le rendu et peuvent ajouter temporairement des
  marqueurs, surlignages, styles ou simulations. Aucun résultat n’est transmis.

Les permissions `activeTab` et `scripting` ne sont pas demandées.

## Firefox

- **`storage`** : même stockage local de la configuration et du Journal.
- **`<all_urls>`** : même accès aux pages auditables et aux captures visibles.

Firefox utilise `sidebar_action` pour son interface et ne demande pas la
permission Chrome `sidePanel`. Le manifeste déclare
`data_collection_permissions.required: ["none"]`.

---

# Permission rationale

## Chrome and Edge

- **`storage`** stores language, tool preferences, and audit log findings
  locally.
- **`sidePanel`** displays WebLantern’s main interface in the browser side
  panel.
- **`<all_urls>`** loads a dormant content script on web pages so the user can
  activate inspection tools for the current page. Tools inspect DOM and
  rendered content and may temporarily add markers, highlights, styles, or
  simulations. No result is transmitted.

The `activeTab` and `scripting` permissions are not requested.

## Firefox

- **`storage`** provides the same local configuration and audit log storage.
- **`<all_urls>`** provides the same access to auditable pages and visible-tab
  captures.

Firefox uses `sidebar_action` and does not request Chrome’s `sidePanel`
permission. Its manifest declares
`data_collection_permissions.required: ["none"]`.
