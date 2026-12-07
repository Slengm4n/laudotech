'use client'
// src/app/clientes/[id]/page.tsx
// Ficha do cliente: dados cadastrais + todo o histórico (laudos, orçamentos, visitas, valores)
// e as próximas inspeções previstas. É o "arquivo" do cliente.

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { codigoOS, codigoOrcamento, formatarData, formatarMoeda, totalVisita } from '@/lib/format'
import { modeloPorId, numeroLaudo } from '@/lib/laudo'
import AppHeader from '@/components/AppHeader'

interface Cliente {
  id: string
  nome: string
  documento?: string | null
  telefone?: string | null
  email?: string | null
  contato_nome?: string | null
  endereco?: string | null
  ativo?: boolean | null
}

interface VisitaLinha {
  id: string
  status: string
  data_agendada?: string | null
  finalizado_em?: string | null
  tecnico_nome?: string | null
  laudo_numero?: number | null
  laudo_ano?: number | null
  valor_servico?: number | null
  valor_material?: number | null
  pagamento_status?: 'pendente' | 'pago' | 'isento' | null
  tipo?: string | null
  proxima?: string | null
}

interface OrcamentoLinha {
  id: string
  titulo?: string | null
  status: string
  created_at: string
  dados_financeiros?: { totaisCalculados?: { totalGeral?: number } } | null
}

const CAMPOS_JSON = 'tipo:dados_vistoria->laudo->>tipo, proxima:dados_vistoria->laudo->>proximaInspecao'
const CAMPOS_VISITA = `id, status, data_agendada, finalizado_em, tecnico_nome, laudo_numero, laudo_ano, valor_servico, valor_material, pagamento_status, ${CAMPOS_JSON}`
const CAMPOS_VISITA_SEM_MIGRATION = `id, status, data_agendada, finalizado_em, tecnico_nome, ${CAMPOS_JSON}`

const STATUS_ORC: Record<string, { label: string; cls: string }> = {
  rascunho: { label: 'Rascunho', cls: 'bg-gray-100 text-gray-600' },
  enviado: { label: 'Enviado', cls: 'bg-blue-50 text-blue-700' },
  analise: { label: 'Em análise', cls: 'bg-blue-50 text-blue-700' },
  aprovado: { label: 'Aprovado', cls: 'bg-green-50 text-green-700' },
  recusado: { label: 'Recusado', cls: 'bg-red-50 text-red-700' },
}

const STATUS_VISITA: Record<string, string> = {
  agendada: 'Agendada', em_andamento: 'Em andamento', pausada: 'Pausada', concluida: 'Concluída',
}

export default function FichaClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [visitas, setVisitas] = useState<VisitaLinha[]>([])
  const [orcamentos, setOrcamentos] = useState<OrcamentoLinha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [agora] = useState(() => Date.now())

  useEffect(() => {
    async function carregar() {
      const buscarVisitas = (campos: string) =>
        supabase.from('visitas').select(campos).eq('cliente_id', id).order('data_agendada', { ascending: false })

      const [c, o] = await Promise.all([
        supabase.from('clientes').select('id, nome, documento, telefone, email, contato_nome, endereco, ativo').eq('id', id).single(),
        supabase.from('orcamentos').select('id, titulo, status, created_at, dados_financeiros').eq('cliente_id', id).order('created_at', { ascending: false }),
      ])
      let v = await buscarVisitas(CAMPOS_VISITA)
      if (v.error) v = await buscarVisitas(CAMPOS_VISITA_SEM_MIGRATION)

      if (c.error || !c.data) toast.error('Cliente não encontrado.')
      setCliente((c.data as Cliente) || null)
      setVisitas((v.data as unknown as VisitaLinha[]) || [])
      setOrcamentos((o.data as OrcamentoLinha[]) || [])
      setCarregando(false)
    }
    carregar()
  }, [id])

  if (carregando) return <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">Carregando ficha...</div>
  if (!cliente) {
    return (
      <div className="min-h-screen bg-gray-50"><AppHeader />
        <div className="max-w-md mx-auto mt-20 text-center">
          <p className="font-semibold text-gray-900">Cliente não encontrado.</p>
          <Link href="/clientes" className="text-sm text-gray-600 underline">Voltar para clientes</Link>
        </div>
      </div>
    )
  }

  const laudos = visitas.filter(v => v.status === 'concluida')
  const abertas = visitas.filter(v => v.status !== 'concluida')
  const faturado = laudos.filter(v => v.pagamento_status === 'pago').reduce((s, v) => s + totalVisita(v), 0)
  const aReceber = laudos.filter(v => v.pagamento_status === 'pendente').reduce((s, v) => s + totalVisita(v), 0)
  const diasAte = (iso?: string | null) => (iso ? Math.ceil((new Date(iso + 'T12:00:00').getTime() - agora) / 86_400_000) : null)

  // Próxima inspeção: só a mais recente de cada tipo conta (um laudo novo substitui o antigo)
  const ultimaPorTipo = new Map<string, VisitaLinha>()
  for (const l of laudos) { const k = l.tipo || 'outro'; if (!ultimaPorTipo.has(k)) ultimaPorTipo.set(k, l) }
  const renovacoes = [...ultimaPorTipo.values()].filter(l => l.proxima).sort((a, b) => (a.proxima! < b.proxima! ? -1 : 1))

  const telefone = cliente.telefone?.replace(/\D/g, '')

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <AppHeader />

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <Link href="/clientes" className="text-sm text-gray-500 hover:text-gray-900">← Clientes</Link>

        {/* Cabeçalho */}
        <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-gray-900">{cliente.nome}</h1>
                {cliente.ativo === false && <span className="bg-red-50 text-red-700 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Inativo</span>}
              </div>
              <div className="mt-2 space-y-0.5 text-sm text-gray-600">
                {cliente.documento && <p>📄 {cliente.documento}</p>}
                {cliente.endereco && (
                  <p>📍 <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cliente.endereco)}`} target="_blank" rel="noreferrer" className="hover:underline">{cliente.endereco}</a></p>
                )}
                {(cliente.contato_nome || cliente.telefone) && <p>👤 {[cliente.contato_nome, cliente.telefone].filter(Boolean).join(' · ')}</p>}
                {cliente.email && <p>✉️ <a href={`mailto:${cliente.email}`} className="hover:underline">{cliente.email}</a></p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {telefone && (
                <a href={`https://wa.me/55${telefone}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-green-700 bg-green-50 border border-green-200 hover:bg-green-100 px-3 py-2 rounded-lg transition">WhatsApp</a>
              )}
              <Link href={`/clientes/${id}/editar`} className="text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:border-gray-500 px-3 py-2 rounded-lg transition">Editar</Link>
              <Link href={`/orcamentos/novo?cliente=${id}`} className="text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:border-gray-500 px-3 py-2 rounded-lg transition">+ Orçamento</Link>
              <Link href={`/visitas/nova?cliente=${id}`} className="text-sm font-bold text-white bg-gray-900 hover:bg-gray-800 px-3 py-2 rounded-lg transition">+ Visita</Link>
            </div>
          </div>
        </section>

        {/* Números */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ['Laudos emitidos', String(laudos.length)],
            ['Orçamentos', String(orcamentos.length)],
            ['Faturado (pago)', formatarMoeda(faturado)],
            ['A receber', formatarMoeda(aReceber)],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wide mb-1">{rotulo}</p>
              <p className="text-lg font-black text-gray-900 tabular-nums">{valor}</p>
            </div>
          ))}
        </section>

        {/* Próximas inspeções */}
        {renovacoes.length > 0 && (
          <section className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
            <h2 className="text-sm font-bold text-gray-900 mb-3">🔁 Próximas inspeções</h2>
            <div className="divide-y divide-gray-100">
              {renovacoes.map(l => {
                const d = diasAte(l.proxima)!
                return (
                  <div key={l.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{modeloPorId(l.tipo)?.label || 'Laudo'}</p>
                      <p className="text-xs text-gray-500">Último: {numeroLaudo(l)} · vence {formatarData(l.proxima)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${d < 0 ? 'bg-red-50 text-red-700' : d <= 60 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
                        {d < 0 ? `Vencida há ${-d}d` : `Em ${d}d`}
                      </span>
                      {d <= 60 && (
                        <Link href={`/orcamentos/novo?cliente=${id}`} className="text-xs font-semibold text-gray-700 border border-gray-300 hover:border-gray-500 px-2.5 py-1 rounded-lg transition">Orçar renovação</Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Laudos */}
        <section className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <h2 className="text-sm font-bold text-gray-900 px-5 pt-5 pb-3">📁 Laudos ({laudos.length})</h2>
          {laudos.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-gray-500">Nenhum laudo emitido para este cliente.</p>
          ) : (
            <div className="divide-y divide-gray-100 border-t border-gray-100">
              {laudos.map(l => {
                const total = totalVisita(l)
                return (
                  <div key={l.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50">
                    <Link href={`/laudos/${l.id}`} className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black font-mono text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{numeroLaudo(l)}</span>
                        <span className="text-sm font-semibold text-gray-900">{modeloPorId(l.tipo)?.label || 'Tipo não definido'}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{formatarData(l.finalizado_em || l.data_agendada)} · {l.tecnico_nome || '—'}</p>
                    </Link>
                    <div className="flex items-center gap-3 shrink-0">
                      {total > 0 && (
                        <span className="text-sm font-bold tabular-nums text-gray-900">
                          {formatarMoeda(total)}
                          {l.pagamento_status && <span className={`ml-2 text-[10px] uppercase font-bold ${l.pagamento_status === 'pago' ? 'text-green-700' : l.pagamento_status === 'pendente' ? 'text-amber-700' : 'text-gray-500'}`}>{l.pagamento_status === 'pendente' ? 'a receber' : l.pagamento_status}</span>}
                        </span>
                      )}
                      <a href={`/l/${l.id}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-gray-600 border border-gray-200 hover:border-gray-400 px-2.5 py-1 rounded-lg transition">Link público</a>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Orçamentos */}
          <section className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <h2 className="text-sm font-bold text-gray-900 px-5 pt-5 pb-3">💰 Orçamentos ({orcamentos.length})</h2>
            {orcamentos.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-gray-500">Nenhum orçamento.</p>
            ) : (
              <div className="divide-y divide-gray-100 border-t border-gray-100">
                {orcamentos.map(o => {
                  const st = STATUS_ORC[o.status] || { label: o.status, cls: 'bg-gray-100 text-gray-600' }
                  const total = o.dados_financeiros?.totaisCalculados?.totalGeral || 0
                  return (
                    <Link key={o.id} href={`/orcamentos/${o.id}`} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-gray-50">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{o.titulo || 'Sem título'}</p>
                        <p className="text-xs text-gray-500">{codigoOrcamento(o.id)} · {formatarData(o.created_at)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {total > 0 && <p className="text-sm font-bold tabular-nums text-gray-900">{formatarMoeda(total)}</p>}
                        <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${st.cls}`}>{st.label}</span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>

          {/* Visitas em aberto */}
          <section className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <h2 className="text-sm font-bold text-gray-900 px-5 pt-5 pb-3">📋 Visitas em aberto ({abertas.length})</h2>
            {abertas.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-gray-500">Nenhuma visita pendente.</p>
            ) : (
              <div className="divide-y divide-gray-100 border-t border-gray-100">
                {abertas.map(v => (
                  <Link key={v.id} href={`/visitas/${v.id}`} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-gray-50">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{codigoOS(v.id)}</p>
                      <p className="text-xs text-gray-500">{formatarData(v.data_agendada)} · {v.tecnico_nome || '—'}</p>
                    </div>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">{STATUS_VISITA[v.status] || v.status}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
