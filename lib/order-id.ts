/** Solo enteros decimales sin ceros a la izquierda y dentro de uint256; si no, undefined. */
export function parseOrderId(raw: string): bigint | undefined {
  if (!/^(0|[1-9]\d{0,77})$/.test(raw)) return undefined
  const id = BigInt(raw)
  return id < 2n ** 256n ? id : undefined
}
