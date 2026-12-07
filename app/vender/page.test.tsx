import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/components/market/CreateAdForm', () => ({ CreateAdForm: () => <div>form</div> }))

import VenderPage from './page'

describe('/vender', () => {
  it('explica que los datos de pago guardados son obligatorios', () => {
    render(<VenderPage />)
    expect(screen.getByText(/necesitas haber iniciado sesión y guardado tus datos de pago/i)).toBeInTheDocument()
  })
})
