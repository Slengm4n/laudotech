'use client'
// src/app/laudos/page.tsx
// Central de laudos: arquivo de todos os laudos emitidos, com busca por número/cliente/tipo,
// filtros, renovações (próxima inspeção) e visão agrupada por cliente.

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { formatarData, formatarMoeda, totalVisita } from '@/lib/format'
import { MODELOS_LAUDO, modeloPorId, numeroLaudo } from '@/lib/laudo'
import AppHeader from '@/components/AppHeader'

interface LaudoLinha {
  id: string
  cliente_id: string
  tecnico_nome?: string
  finalizado_em?: string | null
  data_agendada?: string
  laudo_numero?: number | null
  laudo_ano?: number | null
  valor_servico?: number | null
  valor_material?: number | null
  pagamento_status?: 'pendente' | 'pago' | 'isento' | null
  tipo?: string | null
  proxima?: string | null
  clientes?: { nome: string } | null
}

// Campos do JSON lidos direto pelo PostgREST (evita baixar as fotos de dados_vistoria)
const CAMPOS_JSON = 'tipo:dados_vistoria->laudo->>tipo, proxima:dados_vistoria->laudo->>proximaInspecao'
const CAMPOS = `id, cliente_id, tecnico_nome, finalizado_em, data_agendada, laudo_numero, laudo_ano, valor_servico, valor_material, pagamento_status, ${CAMPOS_JSON}, clientes(nome)`
const CAMPOS_SEM_MIGRATION = `id, cliente_id, tecnico_nome, finalizado_em, data_agendada, ${CAMPOS_JSON}, clientes(nome)`

const PAGAMENTO_BADGE: Record<string, string> = {
  pago: 'bg-green-50 text-green-700 border-green-200',
  pendente: 'bg-amber-50 text-amber-700 border-amber-200',
  isento: 'bg-gray-100 text-gray-600 border-gray-200',
}

export default function CentralLaudosPage() {
  const [laudos, setLaudos] = useState<LaudoLinha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState('')
  const [ano, setAno] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'receber' | 'renovar'>('todos')
  const [agrupar, setAgrupar] = useState(false)
  const [agora] = useState(() => Date.now())

  useEffect(() => {
    async function carregar() {
      const buscar = (campos: string) =>
        supabase.from('visitas').select(campos).eq('status', 'concluida').order('finalizado_em', { ascending: false, nullsFirst: false })
      let { data, error } = await buscar(CAMPOS)
      // Migration ainda não rodou (colunas de número/pagamento não existem): tenta sem elas
      if (error) ({ data, error } = await buscar(CAMPOS_SEM_MIGRATION))
      if (error) toast.error('Erro ao carregar os laudos.')
      setLaudos((data as unknown as LaudoLinha[]) || [])
      setCarregando(false)
    }
    carregar()
  }, [])

  const diasAte = (iso?: string | null) => (iso ? Math.ceil((new Date(iso + 'T12:00:00').getTime() - agora) / 86_400_000) : null)
  const anoDe = (l: LaudoLinha) => l.laudo_ano || (l.finalizado_em ? new Date(l.finalizado_em).getFullYear() : null)

  const anos = useMemo(() => [...new Set(laudos.map(anoDe).filter(Boolean))].sort((a, b) => Number(b) - Number(a)), [laudos])

  const termo = busca.trim().toLowerCase()
  const filtrados = laudos.filter(l => {
    if (tipo && (l.tipo || 'outro') !== tipo) return false
    if (ano && String(anoDe(l)) !== ano) return false
    if (filtro === 'receber' && !(l.pagamento_status === 'pendente' && totalVisita(l) > 0)) return false
    if (filtro === 'renovar') { const d = diasAte(l.proxima); if (d === null || d > 60) return false }
    if (!termo) return true
    return [l.clientes?.nome, numeroLaudo(l), modeloPorId(l.tipo)?.label, l.tecnico_nome]
      .some(t => (t || '').toLowerCase().includes(termo))
  })

  const anoAtual = new Date(agora).getFullYear()
  const emitidosAno = laudos.filter(l => anoDe(l) === anoAtual).length
  const paraRenovar = laudos.filter(l => { const d = diasAte(l.proxima); return d !== null && d <= 60 }).length
  const aReceber = laudos.filter(l => l.pagamento_status === 'pendente').reduce((s, l) => s + totalVisita(l), 0)

  const grupos = agrupar
    ? Object.entries(filtrados.reduce<Record<string, LaudoLinha[]>>((acc, l) => {
        ;(acc[l.clientes?.nome || 'Cliente sem nome'] ||= []).push(l)
        return acc
      }, {})).sort(([a], [b]) => a.localeCompare(b))
    : [['', filtrados] as [string, LaudoLinha[]]]

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <AppHeader />

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Central de Laudos</h1>
          <p className="text-sm text-gray-500">Todos os laudos emitidos. Toda vistoria finalizada gera um laudo numerado.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Emitidos em {anoAtual}</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{emitidosAno}</p>
          </div>
          <button onClick={() => setFiltro(f => f === 'renovar' ? 'todos' : 'renovar')} className={`text-left rounded-xl p-5 border transition ${filtro === 'renovar' ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Renovação em até 60 dias</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{paraRenovar}</p>
            <p className="text-xs text-gray-400 mt-1">Oportunidade de nova visita</p>
          </button>
          <button onClick={() => setFiltro(f => f === 'receber' ? 'todos' : 'receber')} className={`text-left rounded-xl p-5 border transition ${filtro === 'receber' ? 'bg-amber-50 border-amber-300' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">A receber</p>
            <p className="text-2xl font-black text-gray-900 tabular-nums">{formatarMoeda(aReceber)}</p>
          </button>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por cliente, número (012/2026), tipo ou técnico"
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:border-gray-900 shadow-sm" />
          </div>
          <select value={tipo} onChange={e => setTipo(e.target.value)} className="bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gray-900 shadow-sm">
            <option value="">Todos os tipos</option>
            {MODELOS_LAUDO.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={ano} onChange={e => setAno(e.target.value)} className="bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-gray-900 shadow-sm">
            <option value="">Todos os anos</option>
            {anos.map(a => <option key={String(a)} value={String(a)}>{a}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg px-3 py-2.5 cursor-pointer shadow-sm whitespace-nowrap">
            <input type="checkbox" checked={agrupar} onChange={e => setAgrupar(e.target.checked)} className="accent-gray-900" /> Por cliente
          </label>
        </div>

        {carregando ? (
          <div className="text-center py-10 text-gray-500 text-sm">Carregando laudos...</div>
        ) : filtrados.length === 0 ? (
          <div className="text-center py-16 bg-white border border-gray-200 rounded-xl">
            <span className="text-4xl block mb-3">📁</span>
            <p className="text-gray-900 font-medium">{laudos.length === 0 ? 'Nenhum laudo emitido ainda.' : 'Nada encontrado com esses filtros.'}</p>
            {laudos.length === 0 && <p className="text-sm text-gray-500 mt-1">Finalize uma vistoria para o laudo aparecer aqui.</p>}
          </div>
        ) : (
          <div className="space-y-6">
            {grupos.map(([nomeGrupo, itens]) => (
              <div key={nomeGrupo || 'todos'}>
                {nomeGrupo && (
                  <div className="flex items-center justify-between mb-2 px-1">
                    <Link href={`/clientes/${itens[0].cliente_id}`} className="font-bold text-gray-900 hover:underline">🏢 {nomeGrupo}</Link>
                    <span className="text-xs text-gray-500">{itens.length} laudo(s)</span>
                  </div>
                )}
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm divide-y divide-gray-100">
                  {itens.map(l => {
                    const total = totalVisita(l)
                    const dias = diasAte(l.proxima)
                    return (
                      <Link key={l.id} href={`/laudos/${l.id}`} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50 transition">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="text-xs font-black font-mono text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{numeroLaudo(l)}</span>
                            <span className="text-xs font-semibold text-gray-500">{modeloPorId(l.tipo)?.label || 'Tipo não definido'}</span>
                            {total > 0 && l.pagamento_status && (
                              <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border ${PAGAMENTO_BADGE[l.pagamento_status]}`}>{l.pagamento_status === 'pendente' ? 'a receber' : l.pagamento_status}</span>
                            )}
                            {dias !== null && dias < 0 && <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-red-50 text-red-700">Inspeção vencida</span>}
                            {dias !== null && dias >= 0 && dias <= 60 && <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700">Renovar em {dias}d</span>}
                          </div>
                          {!nomeGrupo && <p className="text-sm font-semibold text-gray-900 truncate">{l.clientes?.nome || 'Cliente sem nome'}</p>}
                          <p className="text-xs text-gray-500">
                            {formatarData(l.finalizado_em || l.data_agendada)} · {l.tecnico_nome || '—'}
                            {l.proxima && ` · próxima inspeção ${formatarData(l.proxima)}`}
                          </p>
                        </div>
                        {total > 0 && <span className="text-sm font-bold text-gray-900 tabular-nums shrink-0">{formatarMoeda(total)}</span>}
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
