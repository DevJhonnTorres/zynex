import { keccak256, toBytes } from 'viem'

export const PAYMENT_METHODS = [
  { id: keccak256(toBytes('NEQUI')), label: 'Nequi' },
  { id: keccak256(toBytes('BANCOLOMBIA')), label: 'Bancolombia' },
  { id: keccak256(toBytes('DAVIPLATA')), label: 'Daviplata' },
] as const

export function paymentMethodLabel(id: string): string {
  const found = PAYMENT_METHODS.find(m => m.id.toLowerCase() === id.toLowerCase())
  return found ? found.label : 'Otro'
}
