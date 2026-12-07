import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const getDefaultConfig = vi.fn((c: unknown) => c)
vi.mock('@rainbow-me/rainbowkit', () => ({ getDefaultConfig }))

beforeEach(() => {
  vi.resetModules()
  getDefaultConfig.mockClear()
})
afterEach(() => vi.unstubAllEnvs())

describe('wagmi projectId', () => {
  it('usa NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID cuando existe, sin avisar', async () => {
    vi.stubEnv('NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID', 'abc123')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await import('./wagmi')
    expect(getDefaultConfig.mock.calls[0][0]).toMatchObject({ projectId: 'abc123' })
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('sin la variable usa el placeholder de desarrollo, avisa UNA vez y no lanza', async () => {
    vi.stubEnv('NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID', '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const m = await import('./wagmi')
    expect(getDefaultConfig.mock.calls[0][0]).toMatchObject({
      projectId: m.DEV_PLACEHOLDER_WALLETCONNECT_PROJECT_ID,
    })
    m.resolveWalletConnectProjectId()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toMatch(/WalletConnect/)
    warn.mockRestore()
  })
})
