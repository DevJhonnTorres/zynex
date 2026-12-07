export const ILLUSTRATIONS = {
  'hero-crypto': { width: 456, height: 414 },
  'step-publish': { width: 456, height: 456 },
  'step-negotiate': { width: 405, height: 456 },
  'step-receive': { width: 364, height: 456 },
  'empty-ads': { width: 383, height: 456 },
  'empty-orders': { width: 456, height: 390 },
} as const

export type IllustrationName = keyof typeof ILLUSTRATIONS
