import { render, screen, act } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { Countdown, formatRemaining } from './Countdown'

afterEach(() => vi.useRealTimers())

describe('formatRemaining', () => {
  it('formatea hh:mm:ss', () => {
    expect(formatRemaining(3661)).toBe('01:01:01')
    expect(formatRemaining(59)).toBe('00:00:59')
  })
})

describe('Countdown', () => {
  it('muestra el tiempo restante con now inyectado', () => {
    render(<Countdown target={1000 + 3725} now={1000} />)
    expect(screen.getByText('01:02:05')).toBeInTheDocument()
  })

  it('muestra Vencida en 0 y después', () => {
    const { rerender } = render(<Countdown target={1000} now={1000} />)
    expect(screen.getByText('Vencida')).toBeInTheDocument()
    rerender(<Countdown target={1000} now={5000} />)
    expect(screen.getByText('Vencida')).toBeInTheDocument()
  })

  it('avanza cada segundo y limpia el intervalo al desmontar', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(1_000_000 * 1000))
    const clear = vi.spyOn(globalThis, 'clearInterval')
    const { unmount } = render(<Countdown target={1_000_000 + 3} />)
    expect(screen.getByText('00:00:03')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('00:00:02')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByText('Vencida')).toBeInTheDocument()
    unmount()
    expect(clear).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
