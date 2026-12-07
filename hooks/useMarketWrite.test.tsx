import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = {
  account: { address: '0x00000000000000000000000000000000000000b1', isConnected: true, chainId: 84532 } as any,
  simulate: vi.fn(),
  write: vi.fn(),
  wait: vi.fn(),
  invalidate: vi.fn(),
}

vi.mock('wagmi', () => ({
  useAccount: () => m.account,
  useConfig: () => ({}),
  useWriteContract: () => ({ writeContractAsync: m.write }),
}))
vi.mock('wagmi/actions', () => ({
  simulateContract: (...a: unknown[]) => m.simulate(...a),
  waitForTransactionReceipt: (...a: unknown[]) => m.wait(...a),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: m.invalidate }),
}))
vi.mock('@/lib/config', async () => ({
  CHAIN: { id: 84532 },
  MARKET_ADDRESS: '0x00000000000000000000000000000000000000d1',
  DISPUTE_ADDRESS: '0x00000000000000000000000000000000000000d2',
}))

import { useMarketWrite } from './useMarketWrite'

beforeEach(() => {
  m.account = { address: '0x00000000000000000000000000000000000000b1', isConnected: true, chainId: 84532 }
  m.simulate = vi.fn().mockResolvedValue({ request: { r: 1 } })
  m.write = vi.fn().mockResolvedValue('0xabc')
  m.wait = vi.fn().mockResolvedValue({ status: 'success' })
  m.invalidate = vi.fn().mockResolvedValue(undefined)
})

describe('useMarketWrite', () => {
  it('éxito: simula, envía, espera recibo e invalida', async () => {
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.openOrder(1n, 5n) })
    expect(r).toEqual({ ok: true, hash: '0xabc' })
    expect(m.simulate).toHaveBeenCalled()
    expect(m.write).toHaveBeenCalledWith({ r: 1 })
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['ads'] })
  })

  it('red equivocada o desconectado nunca llega a escribir', async () => {
    m.account = { ...m.account, chainId: 1 }
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.openOrder(1n, 5n) })
    expect(r).toEqual({ ok: false, error: 'Cambia a Base Sepolia' })
    expect(result.current.wrongNetwork).toBe(true)
    m.account = { address: undefined, isConnected: false, chainId: undefined }
    const h2 = renderHook(() => useMarketWrite())
    await act(async () => { r = await h2.result.current.openOrder(1n, 5n) })
    expect(r.error).toBe('Conecta tu wallet')
    expect(m.simulate).not.toHaveBeenCalled()
    expect(m.write).not.toHaveBeenCalled()
  })

  it('dos llamadas simultáneas envían una sola vez', async () => {
    let release!: (v: unknown) => void
    m.simulate = vi.fn().mockReturnValue(new Promise(res => { release = res }))
    const { result } = renderHook(() => useMarketWrite())
    let p1: Promise<any>, r2: any
    await act(async () => {
      p1 = result.current.openOrder(1n, 5n)
      r2 = await result.current.openOrder(1n, 5n)
    })
    expect(r2.ok).toBe(false)
    await act(async () => { release({ request: {} }); await p1 })
    expect(m.write).toHaveBeenCalledTimes(1)
  })

  it('revert en la simulación: mensaje mapeado, sin envío, invalida ads', async () => {
    m.simulate = vi.fn().mockRejectedValue({ shortMessage: 'reverted with the following reason: max fills reached' })
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.openOrder(1n, 5n) })
    expect(r).toEqual({ ok: false, error: 'El anuncio ya alcanzó el máximo de compras' })
    expect(m.write).not.toHaveBeenCalled()
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['ads'] })
  })

  it('recibo revertido se reporta como error e invalida', async () => {
    m.wait = vi.fn().mockResolvedValue({ status: 'reverted' })
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.release(1n) })
    expect(r.ok).toBe(false)
    expect(r.error).toBe('La transacción fue revertida en la red')
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['ads'] })
  })

  it('fallo al esperar el recibo = confirmación pendiente, no fallo', async () => {
    m.wait = vi.fn().mockRejectedValue(new Error('timeout'))
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.markPaid(1n) })
    expect(r).toMatchObject({ ok: false, unconfirmed: true, error: 'Transacción enviada, confirmación pendiente', hash: '0xabc' })
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['ads'] })
  })

  it('vote escribe al módulo de disputas e invalida las consultas de disputa', async () => {
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.vote(3n, '0x00000000000000000000000000000000000000a1') })
    expect(r.ok).toBe(true)
    expect(m.simulate.mock.calls[0][1]).toMatchObject({
      address: '0x00000000000000000000000000000000000000d2',
      functionName: 'vote',
      args: [3n, '0x00000000000000000000000000000000000000a1'],
    })
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['disputes'] })
    expect(m.invalidate).toHaveBeenCalledWith({ queryKey: ['dispute'] })
  })

  it('resolveStaleDispute escribe al mercado', async () => {
    const { result } = renderHook(() => useMarketWrite())
    await act(async () => { await result.current.resolveStaleDispute(3n) })
    expect(m.simulate.mock.calls[0][1]).toMatchObject({
      address: '0x00000000000000000000000000000000000000d1',
      functionName: 'resolveStaleDispute',
      args: [3n],
    })
  })

  it('vote en red equivocada no escribe', async () => {
    m.account = { ...m.account, chainId: 1 }
    const { result } = renderHook(() => useMarketWrite())
    let r: any
    await act(async () => { r = await result.current.vote(3n, '0x00000000000000000000000000000000000000a1') })
    expect(r).toEqual({ ok: false, error: 'Cambia a Base Sepolia' })
    expect(m.write).not.toHaveBeenCalled()
  })
})
