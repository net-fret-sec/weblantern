import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const archive = resolve(root, '.output/weblantern-0.1.0-sources.zip')
const referenceDir = resolve(root, '.output/firefox-mv2')
const temporaryRoot = mkdtempSync(resolve(tmpdir(), 'weblantern-source-review-'))

function hash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function fileMap(directory) {
  const files = new Map()
  const visit = (current) => {
    for (const entry of readdirSync(current)) {
      const path = resolve(current, entry)
      if (statSync(path).isDirectory()) visit(path)
      else files.set(relative(directory, path), hash(path))
    }
  }
  visit(directory)
  return files
}

try {
  execFileSync('unzip', ['-q', archive, '-d', temporaryRoot], { stdio: 'inherit' })
  execFileSync('pnpm', ['install', '--frozen-lockfile'], {
    cwd: temporaryRoot,
    env: { ...process.env, CI: '1' },
    stdio: 'inherit',
  })
  execFileSync('pnpm', ['build:firefox'], {
    cwd: temporaryRoot,
    env: { ...process.env, CI: '1' },
    stdio: 'inherit',
  })

  const expected = fileMap(referenceDir)
  const rebuilt = fileMap(resolve(temporaryRoot, '.output/firefox-mv2'))
  const paths = new Set([...expected.keys(), ...rebuilt.keys()])
  const differences = [...paths].filter(path => expected.get(path) !== rebuilt.get(path))

  if (differences.length > 0) {
    throw new Error(`La reconstruction Firefox diffère pour: ${differences.join(', ')}`)
  }

  console.log(`Archive source reproductible: ${expected.size} fichiers Firefox identiques.`)
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true })
}
