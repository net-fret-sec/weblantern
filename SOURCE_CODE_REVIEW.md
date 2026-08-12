# WebLantern — instructions de reconstruction pour Firefox

WebLantern est construit avec WXT, Vue 3 et TypeScript. Le code JavaScript de
l’archive Firefox est regroupé et minifié; cette archive source contient les
sources lisibles nécessaires à sa reconstruction.

## Environnement de référence

- Ubuntu 24.04 ou une distribution Linux équivalente;
- Node.js 22 (validation avec `v22.22.1`);
- pnpm `10.33.2` via Corepack;
- accès au registre npm officiel pour installer les dépendances verrouillées.

Aucun fichier `.env`, secret, paquet privé ou service externe n’est requis.

## Reconstruction

Depuis la racine de l’archive source extraite :

```bash
corepack enable
corepack prepare pnpm@10.33.2 --activate
pnpm install --frozen-lockfile
pnpm build:firefox
pnpm zip:firefox
```

Le build Firefox est créé dans `.output/firefox-mv2/`. L’archive installable et
l’archive source sont créées dans `.output/`.

## Vérifications complémentaires

```bash
pnpm compile
pnpm test
pnpm lint:firefox
```

Le script `pnpm verify:source` extrait lui-même l’archive source, la reconstruit
dans un répertoire temporaire et compare les SHA-256 de tous les fichiers avec
le build Firefox de référence.
