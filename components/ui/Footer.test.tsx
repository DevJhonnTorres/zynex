import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { Footer } from './Footer'

describe('Footer', () => {
  it('enlaza a Disputas', () => {
    render(<Footer />)
    expect(screen.getByRole('link', { name: 'Disputas' })).toHaveAttribute('href', '/disputas')
  })

  it('describe correctamente cuándo termina la custodia', () => {
    render(<Footer />)
    expect(screen.getByText(/hasta que el vendedor confirma el pago o se resuelve una disputa/)).toBeInTheDocument()
    expect(screen.queryByText(/ambas partes/)).toBeNull()
  })
})
