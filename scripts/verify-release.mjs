import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, '.output')
const artifacts = {
  chrome: resolve(output, 'weblantern-0.1.0-chrome.zip'),
  firefox: resolve(output, 'weblantern-0.1.0-firefox.zip'),
  sources: resolve(output, 'weblantern-0.1.0-sources.zip'),
}

function fail(message) {
  throw new Error(`[release] ${message}`)
}

function assert(condition, message) {
  if (!condition) fail(message)
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function sorted(values = []) {
  return [...values].sort()
}

function archiveEntries(path) {
  return execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean)
}

function archiveJson(path, entry) {
  return JSON.parse(execFileSync('unzip', ['-p', path, entry], { encoding: 'utf8' }))
}

function verifyNoDevelopmentAssets(entries, label) {
  const forbidden = entries.filter(entry =>
    entry === 'dev-playground.html' ||
    entry === 'wxt.svg' ||
    entry === 'playground/' ||
    entry.startsWith('playground/'),
  )
  assert(forbidden.length === 0, `${label} contient des fichiers de développement: ${forbidden.join(', ')}`)
}

for (const [label, path] of Object.entries(artifacts)) {
  assert(existsSync(path), `archive ${label} absente: ${path}`)
}

const chromeManifest = readJson(resolve(output, 'chrome-mv3/manifest.json'))
const firefoxManifest = readJson(resolve(output, 'firefox-mv2/manifest.json'))

assert(chromeManifest.manifest_version === 3, 'Chrome doit utiliser Manifest V3')
assert(chromeManifest.default_locale === 'fr', 'Chrome doit utiliser la locale française par défaut')
assert(chromeManifest.minimum_chrome_version === '116', 'Chrome doit exiger la version 116 ou plus')
assert(
  JSON.stringify(sorted(chromeManifest.permissions)) === JSON.stringify(['sidePanel', 'storage']),
  `permissions Chrome inattendues: ${JSON.stringify(chromeManifest.permissions)}`,
)
assert(
  JSON.stringify(chromeManifest.host_permissions) === JSON.stringify(['<all_urls>']),
  `host_permissions Chrome inattendues: ${JSON.stringify(chromeManifest.host_permissions)}`,
)

assert(firefoxManifest.manifest_version === 2, 'Firefox doit utiliser Manifest V2')
assert(firefoxManifest.default_locale === 'fr', 'Firefox doit utiliser la locale française par défaut')
assert(
  JSON.stringify(sorted(firefoxManifest.permissions)) === JSON.stringify(['<all_urls>', 'storage']),
  `permissions Firefox inattendues: ${JSON.stringify(firefoxManifest.permissions)}`,
)
assert(!('host_permissions' in firefoxManifest), 'Firefox MV2 ne doit pas conserver host_permissions')
assert(
  firefoxManifest.browser_specific_settings?.gecko?.strict_min_version === '142.0',
  'Firefox doit exiger la version 142.0 ou plus',
)
assert(
  firefoxManifest.browser_specific_settings?.gecko?.id === 'weblantern@net-fret-sec.github.io',
  'Firefox doit utiliser l’identifiant AMO stable de WebLantern',
)
assert(
  JSON.stringify(firefoxManifest.browser_specific_settings?.gecko?.data_collection_permissions?.required) ===
    JSON.stringify(['none']),
  'Firefox doit déclarer data_collection_permissions.required = ["none"]',
)
for (const permission of ['activeTab', 'scripting', 'sidePanel']) {
  assert(!firefoxManifest.permissions.includes(permission), `permission Firefox interdite: ${permission}`)
}

for (const [label, path, expectedManifest] of [
  ['Chrome', artifacts.chrome, chromeManifest],
  ['Firefox', artifacts.firefox, firefoxManifest],
]) {
  const entries = archiveEntries(path)
  assert(entries.includes('manifest.json'), `${label}: manifest.json absent de la racine`)
  verifyNoDevelopmentAssets(entries, label)
  assert(
    JSON.stringify(archiveJson(path, 'manifest.json')) === JSON.stringify(expectedManifest),
    `${label}: le manifeste archivé diffère du manifeste construit`,
  )
}

const sourceEntries = archiveEntries(artifacts.sources)
for (const required of [
  'LICENSE',
  'README.md',
  'SOURCE_CODE_REVIEW.md',
  'package.json',
  'pnpm-lock.yaml',
  'wxt.config.ts',
  'entrypoints/background.ts',
  'entrypoints/content.ts',
  'public/playground/app.js',
]) {
  assert(sourceEntries.includes(required), `archive source incomplète: ${required} absent`)
}
for (const entry of sourceEntries) {
  assert(!entry.startsWith('node_modules/'), 'archive source contient node_modules')
  assert(!entry.startsWith('.git/'), 'archive source contient .git')
  assert(!entry.startsWith('docs/release/screenshots/'), 'archive source contient les captures marketplace')
}

const checksums = Object.values(artifacts)
  .map((path) => {
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
    return `${digest}  ${basename(path)}`
  })
  .join('\n')
writeFileSync(resolve(output, 'SHA256SUMS'), `${checksums}\n`, 'utf8')

console.log('Manifestes, archives et sommes SHA-256 validés.')
