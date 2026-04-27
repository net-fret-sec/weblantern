// Déclaration minimale pour culori v4 (types JSDoc non reconnus par vue-tsc)
// Seules les fonctions utilisées dans le projet sont déclarées.

declare module 'culori' {
  export interface Color {
    mode: string
    alpha?: number
    [key: string]: unknown
  }

  export function parse(color: string): Color | undefined
  export function formatHex(color: Color): string | undefined
  export function wcagLuminance(color: Color): number
}
