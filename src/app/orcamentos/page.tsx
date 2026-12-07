'use client'
// src/app/orcamentos/page.tsx
// Funil de vendas: lista, busca e filtros de orçamentos, com atalhos para abrir, editar e duplicar.

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useEmpresa } from '@/lib/empresa'
import { codigoOrcamento, formatarData, formatarMoeda } from '@/lib/format'
import AppHeader from '@/components/AppHeader'

interface OrcamentoLinha {
  id: string
  titulo: string
  status: string
  created_at: string
  visualizado_em?: string | null
  dados_financeiros?: { totaisCalculados?: { totalGeral?: number }; condicoes?: { validadeDias?: number } } | null
  clientes?: { nome: string } | null
}

const BADGE: Record<string, { label: string; cor: string }> = {
  rascunho: { label: '📝 Rascunho', cor: 'bg-gray-100 text-gray-700 border-gray-200' },
  enviado: { label: '📤 Enviado', cor: 'bg-blue-50 text-blue-700 border-blue-200' },
  analise: { label: '👁 Visualizado', cor: 'bg-amber-50 text-amber-700 border-amber-200' },
  aprovado: { label: '✅ Aprovado', cor: 'bg-green-50 text-green-700 border-green-200' },
  recusado: { label: '❌ Recusado', cor: 'bg-red-50 text-red-700 border-red-200' },
}

const EM_ABERTO = ['rascunho', 'enviado', 'analise']
const total = (o: OrcamentoLinha) => o.dados_financeiros?.totaisCalculados?.totalGeral || 0

export default function OrcamentosListPage() {
  const empresa = useEmpresa()
  const [orcamentos, setOrcamentos] = useState<OrcamentoLinha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [agora] = useState(() => Date.now()) // referência fixa para o cálculo de validade

  useEffect(() => {
    supabase
      .from('orcamentos')
      .select('id, titulo, status, created_at, visualizado_em, dados_financeiros, clientes(nome)')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          // visualizado_em só existe depois da migration — tenta sem ela
          return supabase
            .from('orcamentos').select('id, titulo, status, created_at, dados_financeiros, clientes(nome)')
            .order('created_at', { ascending: false })
            .then(r => { if (r.error) toast.error('Erro ao carregar os orçamentos.'); return r.data })
        }
        return data
      })
      .then(data => {
        setOrcamentos((data as unknown as OrcamentoLinha[]) || [])
        setCarregando(false)
      })
  }, [])

  // Dias até vencer a validade (negativo = vencida)
  const diasParaVencer = (o: OrcamentoLinha) => {
    const validade = new Date(o.created_at)
    validade.setDate(validade.getDate() + (o.dados_financeiros?.condicoes?.validadeDias ?? empresa.validade_proposta_dias))
    return Math.ceil((validade.getTime() - agora) / 86_400_000)
  }

  const termo = busca.trim().toLowerCase()
  const filtrados = orcamentos.filter(o => {
    const textoOk = !termo || (o.titulo || '').toLowerCase().includes(termo) || (o.clientes?.nome || '').toLowerCase().includes(termo) || codigoOrcamento(o.id).toLowerCase().includes(termo)
    if (!textoOk) return false
    if (filtro === 'todos') return true
    if (filtro === 'aberto') return EM_ABERTO.includes(o.status)
    if (filtro === 'vencidos') return EM_ABERTO.includes(o.status) && diasParaVencer(o) < 0
    return o.status === filtro
  })

  const aprovados = orcamentos.filter(o => o.status === 'aprovado')
  const aguardando = orcamentos.filter(o => o.status === 'enviado' || o.status === 'analise')
  const respondidos = orcamentos.filter(o => o.status === 'aprovado' || o.status === 'recusado').length
  const conversao = respondidos > 0 ? Math.round((aprovados.length / respondidos) * 100) : null

  const FILTROS = [
    { id: 'todos', label: 'Todos' },
    { id: 'aberto', label: 'Em aberto' },
    { id: 'rascunho', label: 'Rascunhos' },
    { id: 'analise', label: 'Visualizados' },
    { id: 'aprovado', label: 'Aprovados' },
    { id: 'recusado', label: 'Recusados' },
    { id: 'vencidos', label: 'Vencidos' },
  ]

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <AppHeader acao={<Link href="/orcamentos/novo" className="bg-green-600 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-green-700 transition font-bold shadow-sm">+ Novo orçamento</Link>} />

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Orçamentos</h1>
          <p className="text-sm text-gray-500">Propostas comerciais, negociação e aprovação.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Aprovado</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{formatarMoeda(aprovados.reduce((s, o) => s + total(o), 0))}</p>
            <p className="text-xs text-gray-400 mt-1">{aprovados.length} proposta(s)</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Aguardando resposta</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{formatarMoeda(aguardando.reduce((s, o) => s + total(o), 0))}</p>
            <p className="text-xs text-gray-400 mt-1">{aguardando.length} proposta(s)</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Taxa de aprovação</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{conversao === null ? '—' : `${conversao}%`}</p>
            <p className="text-xs text-gray-400 mt-1">Entre as propostas respondidas</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
            <input
              type="text"
              placeholder="Buscar por cliente, título ou código (ORC-...)"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:border-gray-900 transition shadow-sm"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTROS.map(f => (
              <button key={f.id} onClick={() => setFiltro(f.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-full border whitespace-nowrap transition ${filtro === f.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          {carregando ? (
            <div className="p-12 text-center text-gray-500 text-sm">Carregando orçamentos...</div>
          ) : filtrados.length === 0 ? (
            <div className="p-16 text-center">
              <span className="text-4xl block mb-3">💼</span>
              <p className="text-gray-900 font-medium">{orcamentos.length === 0 ? 'Nenhum orçamento ainda.' : 'Nada encontrado com esses filtros.'}</p>
              {orcamentos.length === 0 && <Link href="/orcamentos/novo" className="text-sm text-blue-600 hover:underline mt-1 inline-block">Criar o primeiro orçamento</Link>}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filtrados.map(o => {
                const badge = BADGE[o.status] || { label: o.status, cor: 'bg-gray-100 text-gray-700 border-gray-200' }
                const dias = EM_ABERTO.includes(o.status) && o.status !== 'rascunho' ? diasParaVencer(o) : null
                return (
                  <div key={o.id} className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-gray-50 transition">
                    <Link href={`/orcamentos/${o.id}`} className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="text-sm font-bold text-gray-900 truncate">{o.clientes?.nome || 'Cliente removido'}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded border uppercase font-bold tracking-wider ${badge.cor}`}>{badge.label}</span>
                        {dias !== null && dias < 0 && <span className="text-[10px] px-2 py-0.5 rounded bg-red-50 text-red-700 font-bold uppercase">Vencida</span>}
                        {dias !== null && dias >= 0 && dias <= 3 && <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold uppercase">Vence em {dias}d</span>}
                      </div>
                      <p className="text-sm text-gray-600 truncate">{o.titulo}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {codigoOrcamento(o.id)} · {formatarData(o.created_at)}
                        {o.visualizado_em && ` · cliente abriu em ${formatarData(o.visualizado_em)}`}
                      </p>
                    </Link>
                    <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                      <p className="text-lg font-black text-gray-900 tabular-nums">{formatarMoeda(total(o))}</p>
                      <div className="flex gap-1">
                        <Link href={`/orcamentos/${o.id}/editar`} title="Editar" className="px-2.5 py-1.5 rounded-lg text-sm text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition">✏️</Link>
                        <Link href={`/orcamentos/novo?duplicar=${o.id}`} title="Duplicar como novo orçamento" className="px-2.5 py-1.5 rounded-lg text-sm text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition">⧉</Link>
                        <Link href={`/orcamentos/${o.id}`} className="bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-sm font-bold hover:border-gray-400 transition">Abrir</Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
