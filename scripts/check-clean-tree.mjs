import { execFileSync } from 'node:child_process'

const status = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()

if (status) {
  throw new Error(`L’arbre Git doit être propre pour valider la candidate:\n${status}`)
}

console.log('Arbre Git propre.')
