// Central de Laudos renderizada com o Supabase mockado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CentralLaudosPage from '@/app/laudos/page'
import { supabaseMock, erroColunaInexistente } from '../mocks/supabase'
import { HOJE, laudosCentral } from '../mocks/dados'

const semNbsp = (s: string | null) => (s || '').replace(/ /g, ' ')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(HOJE)
})
afterEach(() => vi.useRealTimers())

const cartao = (titulo: RegExp) => screen.getByText(titulo).closest('div, button') as HTMLElement

describe('Central de Laudos', () => {
  it('lista os laudos com número, tipo e cliente', async () => {
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)

    expect(await screen.findByText('Nº 012/2026')).toBeInTheDocument()
    expect(screen.getByText('Nº 003/2026')).toBeInTheDocument()
    expect(screen.getByText('Nº 040/2025')).toBeInTheDocument()
    expect(screen.getByText('Padaria Pão Quente')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Nº 012\/2026/ })).toHaveAttribute('href', `/laudos/${laudosCentral[0].id}`)
  })

  it('não baixa as fotos: só lê tipo e próxima inspeção do JSON', async () => {
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)
    await screen.findByText('Nº 012/2026')

    const colunas = supabaseMock.consultas[0].colunas!
    expect(colunas).toContain('dados_vistoria->laudo->>tipo')
    expect(colunas).not.toMatch(/dados_vistoria\s*(,|$)/)
    expect(colunas).not.toBe('*')
    expect(supabaseMock.consultas[0].filtros).toContainEqual(['eq', 'status', 'concluida'])
  })

  it('calcula os indicadores (emitidos no ano, renovações e a receber)', async () => {
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)
    await screen.findByText('Nº 012/2026')

    expect(within(cartao(/Emitidos em 2026/)).getByText('2')).toBeInTheDocument()
    // SPDA vence em 20 dias + instalações elétricas já vencida
    expect(within(cartao(/Renovação em até 60 dias/)).getByText('2')).toBeInTheDocument()
    expect(semNbsp(cartao(/^A receber$/).textContent)).toContain('R$ 1.000,00')
    expect(screen.getByText('Renovar em 20d')).toBeInTheDocument()
    expect(screen.getByText('Inspeção vencida')).toBeInTheDocument()
  })

  it('busca por cliente e por número', async () => {
    const user = userEvent.setup()
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)
    await screen.findByText('Nº 012/2026')

    const busca = screen.getByPlaceholderText(/Buscar por cliente/)
    await user.type(busca, 'solar')
    expect(screen.queryByText('Nº 012/2026')).not.toBeInTheDocument()
    expect(screen.getByText('Nº 003/2026')).toBeInTheDocument()
    expect(screen.getByText('Nº 040/2025')).toBeInTheDocument()

    await user.clear(busca)
    await user.type(busca, '040/2025')
    expect(screen.getAllByRole('link', { name: /Nº/ })).toHaveLength(1)
  })

  it('filtra por tipo, por ano e pelos cartões', async () => {
    const user = userEvent.setup()
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)
    await screen.findByText('Nº 012/2026')

    const [selectTipo, selectAno] = screen.getAllByRole('combobox')
    await user.selectOptions(selectAno, '2025')
    expect(screen.getAllByRole('link', { name: /Nº/ })).toHaveLength(1)
    await user.selectOptions(selectAno, '')

    await user.selectOptions(selectTipo, 'nr10')
    expect(screen.getByText('Nº 003/2026')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Nº/ })).toHaveLength(1)
    await user.selectOptions(selectTipo, '')

    await user.click(screen.getByRole('button', { name: /A receber/ }))
    expect(screen.getAllByRole('link', { name: /Nº/ })).toHaveLength(1)
    expect(screen.getByText('Nº 012/2026')).toBeInTheDocument()
  })

  it('agrupa por cliente com link para a ficha', async () => {
    const user = userEvent.setup()
    supabaseMock.responder('visitas', { data: laudosCentral, error: null })
    render(<CentralLaudosPage />)
    await screen.findByText('Nº 012/2026')

    await user.click(screen.getByLabelText(/Por cliente/))
    const grupo = screen.getByRole('link', { name: /Condomínio Solar/ })
    expect(grupo).toHaveAttribute('href', `/clientes/${laudosCentral[1].cliente_id}`)
    expect(screen.getByText('2 laudo(s)')).toBeInTheDocument()
  })

  it('migration não rodada: refaz a consulta sem as colunas novas', async () => {
    supabaseMock.responder('visitas', c =>
      c.colunas?.includes('laudo_numero')
        ? { data: null, error: erroColunaInexistente('laudo_numero') }
        : { data: laudosCentral.map(l => ({ ...l, laudo_numero: undefined, laudo_ano: undefined })), error: null }
    )
    render(<CentralLaudosPage />)

    expect(await screen.findAllByText(/^OS-/)).toHaveLength(3)
    expect(supabaseMock.consultas).toHaveLength(2)
  })

  it('mostra estado vazio quando não há laudos', async () => {
    supabaseMock.responder('visitas', { data: [], error: null })
    render(<CentralLaudosPage />)
    expect(await screen.findByText('Nenhum laudo emitido ainda.')).toBeInTheDocument()
  })
})
