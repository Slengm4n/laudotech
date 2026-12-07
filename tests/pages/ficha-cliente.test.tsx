// Ficha do cliente renderizada com o Supabase mockado.
import { Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import FichaClientePage from '@/app/clientes/[id]/page'
import { supabaseMock } from '../mocks/supabase'
import { HOJE, clientes } from '../mocks/dados'

const cliente = clientes.condominio
const semNbsp = (s: string | null) => (s || '').replace(/ /g, ' ')

const visitas = [
  // SPDA novo (vence em 2027) substitui o SPDA antigo (que estaria vencido)
  { id: 'v1000000-0', status: 'concluida', data_agendada: '2026-11-01', finalizado_em: '2026-11-01T14:00:00Z', tecnico_nome: 'Jefferson', laudo_numero: 20, laudo_ano: 2026, valor_servico: 1200, valor_material: 0, pagamento_status: 'pendente', tipo: 'spda', proxima: '2027-11-01' },
  { id: 'v2000000-0', status: 'concluida', data_agendada: '2025-11-01', finalizado_em: '2025-11-01T14:00:00Z', tecnico_nome: 'Jefferson', laudo_numero: 50, laudo_ano: 2025, valor_servico: 1000, valor_material: 0, pagamento_status: 'pago', tipo: 'spda', proxima: '2026-11-01' },
  { id: 'v3000000-0', status: 'concluida', data_agendada: '2026-01-15', finalizado_em: '2026-01-15T14:00:00Z', tecnico_nome: 'Carlos', laudo_numero: 2, laudo_ano: 2026, valor_servico: 700, valor_material: 100, pagamento_status: 'pago', tipo: 'nr10', proxima: '2027-01-15' },
  { id: 'v4000000-0', status: 'agendada', data_agendada: '2026-12-10', finalizado_em: null, tecnico_nome: 'Jefferson', tipo: null, proxima: null },
]

const orcamentos = [
  { id: 'o1000000-0', titulo: 'Renovação SPDA', status: 'aprovado', created_at: '2026-10-20T10:00:00Z', dados_financeiros: { totaisCalculados: { totalGeral: 1200 } } },
  { id: 'o2000000-0', titulo: 'Troca de luminárias', status: 'analise', created_at: '2026-12-01T10:00:00Z', dados_financeiros: null },
]

async function renderFicha() {
  const params = Promise.resolve({ id: cliente.id })
  await act(async () => {
    render(<Suspense fallback={<p>suspenso</p>}><FichaClientePage params={params} /></Suspense>)
  })
  await screen.findByRole('heading', { name: cliente.nome })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(HOJE)
  supabaseMock.responder('clientes', { data: [cliente], error: null })
  supabaseMock.responder('visitas', { data: visitas, error: null })
  supabaseMock.responder('orcamentos', { data: orcamentos, error: null })
})
afterEach(() => vi.useRealTimers())

describe('Ficha do cliente', () => {
  it('mostra os dados e atalhos já apontando para o cliente', async () => {
    await renderFicha()
    expect(screen.getByText(/98\.765\.432\/0001-10/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+ Visita' })).toHaveAttribute('href', `/visitas/nova?cliente=${cliente.id}`)
    expect(screen.getByRole('link', { name: '+ Orçamento' })).toHaveAttribute('href', `/orcamentos/novo?cliente=${cliente.id}`)
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/5511977776666')
  })

  it('consulta só os registros deste cliente', async () => {
    await renderFicha()
    for (const tabela of ['visitas', 'orcamentos']) {
      const c = supabaseMock.consultas.find(q => q.tabela === tabela)!
      expect(c.filtros).toContainEqual(['eq', 'cliente_id', cliente.id])
    }
  })

  it('soma laudos, faturado e a receber', async () => {
    await renderFicha()
    const numeros = semNbsp(screen.getByText('Laudos emitidos').parentElement!.parentElement!.textContent)
    expect(numeros).toContain('Laudos emitidos3')
    expect(numeros).toContain('Orçamentos2')
    expect(numeros).toContain('Faturado (pago)R$ 1.800,00')
    expect(numeros).toContain('A receberR$ 1.200,00')
  })

  it('próximas inspeções: só o laudo mais recente de cada tipo', async () => {
    await renderFicha()
    expect(screen.getByText(/Último: Nº 020\/2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Último: Nº 050\/2025/)).not.toBeInTheDocument()
    expect(screen.getByText(/Último: Nº 002\/2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Vencida/)).not.toBeInTheDocument()
  })

  it('lista laudos com link público, orçamentos e visitas em aberto', async () => {
    await renderFicha()
    expect(screen.getAllByRole('link', { name: 'Link público' })[0]).toHaveAttribute('href', '/l/v1000000-0')
    expect(screen.getByText('Renovação SPDA')).toBeInTheDocument()
    expect(screen.getByText('Em análise')).toBeInTheDocument()
    expect(screen.getByText('Visitas em aberto (1)', { exact: false })).toBeInTheDocument()
  })

  it('cliente inexistente mostra aviso', async () => {
    supabaseMock.responder('clientes', { data: [], error: { code: 'PGRST116', message: 'no rows' } })
    const params = Promise.resolve({ id: 'nao-existe' })
    await act(async () => {
      render(<Suspense fallback={null}><FichaClientePage params={params} /></Suspense>)
    })
    expect(await screen.findByText('Cliente não encontrado.')).toBeInTheDocument()
  })
})
