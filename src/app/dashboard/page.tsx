'use client'
// src/app/dashboard/page.tsx
// Painel da operação: agenda, dinheiro (faturado / a receber) e funil de propostas — tudo com dados reais.

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { codigoOS, codigoOrcamento, formatarData, formatarMoeda, hojeISO, totalVisita } from '@/lib/format'
import AppHeader from '@/components/AppHeader'
import { modeloPorId } from '@/lib/laudo'

// ─── Tipos ───
interface VisitaAgenda {
  id: string
  status: string
  data_agendada: string
  tecnico_nome?: string
  clientes?: { nome: string; endereco?: string } | null
}

interface VisitaConcluida {
  id: string
  finalizado_em?: string | null
  valor_servico?: number | null
  valor_material?: number | null
  pagamento_status?: string | null
  clientes?: { nome: string } | null
}

interface Renovacao {
  id: string
  cliente_id: string
  tipo?: string | null
  proxima: string
  dias: number
  clientes?: { nome: string } | null
}

interface OrcamentoResumo {
  id: string
  titulo: string
  status: string
  created_at: string
  dados_financeiros?: { totaisCalculados?: { totalGeral?: number } } | null
  clientes?: { nome: string } | null
}

const STATUS_VISITA: Record<string, { label: string; cor: string }> = {
  agendada: { label: 'Agendada', cor: 'bg-blue-50 text-blue-700 border-blue-200' },
  em_andamento: { label: 'Em andamento', cor: 'bg-purple-50 text-purple-700 border-purple-200' },
  pausada: { label: 'Pausada', cor: 'bg-amber-50 text-amber-700 border-amber-200' },
  concluida: { label: 'Concluída', cor: 'bg-green-50 text-green-700 border-green-200' },
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const valorOrc = (o: OrcamentoResumo) => o.dados_financeiros?.totaisCalculados?.totalGeral || 0

function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

// ─── Componentes locais ───
function MetricCard({ label, valor, sub, destaque, carregando, href }: {
  label: string; valor: string; sub: string; destaque?: boolean; carregando?: boolean; href?: string
}) {
  const conteudo = (
    <div className={`rounded-xl p-5 h-full transition ${destaque ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200'} ${href ? 'hover:shadow-md' : ''} ${carregando ? 'animate-pulse' : ''}`}>
      <p className={`text-xs font-medium uppercase tracking-wide mb-1 ${destaque ? 'text-gray-400' : 'text-gray-500'}`}>{label}</p>
      <p className={`text-2xl font-semibold tabular-nums ${destaque ? 'text-white' : 'text-gray-900'}`}>{carregando ? '…' : valor}</p>
      <p className="text-xs mt-1 text-gray-400">{carregando ? 'Calculando…' : sub}</p>
    </div>
  )
  return href ? <Link href={href}>{conteudo}</Link> : conteudo
}

function GraficoFaturamento({ dados }: { dados: { mes: string; valor: number }[] }) {
  const [ativo, setAtivo] = useState<number | null>(null)
  const max = Math.max(...dados.map(d => d.valor), 1)
  const ultimo = dados.length - 1

  return (
    <div>
      <div className="relative h-40 flex items-end gap-3 border-b border-gray-200" role="img" aria-label="Faturamento mensal dos últimos 6 meses">
        {dados.map((d, i) => {
          const altura = d.valor > 0 ? Math.max((d.valor / max) * 100, 2) : 0
          return (
            <div
              key={d.mes}
              className="relative flex-1 h-full flex flex-col justify-end items-center cursor-default"
              onMouseEnter={() => setAtivo(i)}
              onMouseLeave={() => setAtivo(null)}
            >
              {/* Rótulo direto só no mês atual; os outros aparecem no hover */}
              {(ativo === i || (ativo === null && i === ultimo)) && (
                <span className="absolute text-[11px] font-semibold text-gray-900 tabular-nums whitespace-nowrap bg-white px-1" style={{ bottom: `calc(${altura}% + 4px)` }}>
                  {formatarMoeda(d.valor)}
                </span>
              )}
              <div
                className="w-full max-w-10 rounded-t transition-opacity"
                style={{ height: `${altura}%`, backgroundColor: '#2563eb', opacity: ativo === null || ativo === i ? 1 : 0.45 }}
              />
            </div>
          )
        })}
      </div>
      <div className="flex gap-3 mt-2">
        {dados.map(d => <span key={d.mes} className="flex-1 text-center text-[11px] text-gray-500">{d.mes}</span>)}
      </div>
      {/* Versão em tabela para leitores de tela */}
      <table className="sr-only">
        <caption>Faturamento mensal</caption>
        <tbody>{dados.map(d => <tr key={d.mes}><th>{d.mes}</th><td>{formatarMoeda(d.valor)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

// ─── Página ───
export default function DashboardPage() {
  const [carregando, setCarregando] = useState(true)
  const [agenda, setAgenda] = useState<VisitaAgenda[]>([])
  const [concluidas, setConcluidas] = useState<VisitaConcluida[]>([])
  const [orcamentos, setOrcamentos] = useState<OrcamentoResumo[]>([])
  const [orcamentosComOS, setOrcamentosComOS] = useState<Set<string>>(new Set())
  const [clientes, setClientes] = useState({ total: 0, novosMes: 0 })
  const [cobrancaAtiva, setCobrancaAtiva] = useState(true)
  const [renovacoes, setRenovacoes] = useState<Renovacao[]>([])

  useEffect(() => {
    async function carregar() {
      try {
        const hoje = hojeISO()
        const agora = new Date()
        const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString()
        const inicioJanela = new Date(agora.getFullYear(), agora.getMonth() - 5, 1).toISOString()

        // Visitas de hoje + qualquer atendimento ainda aberto (em andamento/pausado)
        const reqAgenda = supabase
          .from('visitas')
          .select('id, status, data_agendada, tecnico_nome, clientes(nome, endereco)')
          .or(`data_agendada.eq.${hoje},status.in.(em_andamento,pausada)`)
          .order('data_agendada')

        // Colunas explícitas: evita baixar as fotos (base64) de dados_vistoria
        const colunasConcluidas = 'id, finalizado_em, valor_servico, valor_material, pagamento_status, clientes(nome)'
        const reqConcluidas = supabase.from('visitas').select(colunasConcluidas).eq('status', 'concluida')

        const reqOrcamentos = supabase
          .from('orcamentos')
          .select('id, titulo, status, created_at, dados_financeiros, clientes(nome)')
          .order('created_at', { ascending: false })

        const reqOS = supabase.from('visitas').select('orcamento_id').not('orcamento_id', 'is', null)
        const reqClientes = supabase.from('clientes').select('*', { count: 'exact', head: true })
        const reqClientesNovos = supabase.from('clientes').select('*', { count: 'exact', head: true }).gte('created_at', inicioMes)

        // Laudos com próxima inspeção definida (lida direto do JSON, sem as fotos)
        const reqRenov = supabase
          .from('visitas')
          .select('id, cliente_id, finalizado_em, tipo:dados_vistoria->laudo->>tipo, proxima:dados_vistoria->laudo->>proximaInspecao, clientes(nome)')
          .eq('status', 'concluida')
          .not('dados_vistoria->laudo->>proximaInspecao', 'is', null)
          .order('finalizado_em', { ascending: false, nullsFirst: false })

        const [rAgenda, rConcluidas, rOrc, rOS, rCli, rCliNovos, rRenov] = await Promise.all([
          reqAgenda, reqConcluidas, reqOrcamentos, reqOS, reqClientes, reqClientesNovos, reqRenov,
        ])

        // Só o laudo mais recente de cada cliente+tipo vale; avisa 60 dias antes (ou se já venceu)
        const vistos = new Set<string>()
        const proximas: Renovacao[] = []
        for (const r of (rRenov.data as unknown as Omit<Renovacao, 'dias'>[]) || []) {
          const chave = r.cliente_id + '|' + (r.tipo || 'outro')
          if (vistos.has(chave) || !r.proxima) continue
          vistos.add(chave)
          const dias = Math.ceil((new Date(r.proxima + 'T12:00:00').getTime() - agora.getTime()) / 86_400_000)
          if (dias <= 60) proximas.push({ ...r, dias })
        }
        setRenovacoes(proximas.sort((a, b) => a.dias - b.dias))

        setAgenda((rAgenda.data as unknown as VisitaAgenda[]) || [])
        setOrcamentos((rOrc.data as unknown as OrcamentoResumo[]) || [])
        setOrcamentosComOS(new Set((rOS.data || []).map((v: { orcamento_id: string }) => String(v.orcamento_id))))
        setClientes({ total: rCli.count || 0, novosMes: rCliNovos.count || 0 })

        if (rConcluidas.error) {
          // Migration ainda não aplicada (sem colunas de cobrança): mostra só a contagem de laudos
          setCobrancaAtiva(false)
          const { data } = await supabase.from('visitas').select('id, finalizado_em, clientes(nome)').eq('status', 'concluida').gte('finalizado_em', inicioJanela)
          setConcluidas((data as unknown as VisitaConcluida[]) || [])
        } else {
          setConcluidas((rConcluidas.data as unknown as VisitaConcluida[]) || [])
        }
      } catch (error) {
        console.error('Erro ao carregar painel', error)
        toast.error('Erro ao sincronizar dados.')
      } finally {
        setCarregando(false)
      }
    }
    carregar()
  }, [])

  // ─── Cálculos ───
  const agora = new Date()
  const noMes = (iso?: string | null, deslocamento = 0) => {
    if (!iso) return false
    const d = new Date(iso)
    const ref = new Date(agora.getFullYear(), agora.getMonth() - deslocamento, 1)
    return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth()
  }

  const laudosMes = concluidas.filter(v => noMes(v.finalizado_em)).length
  const laudosMesAnterior = concluidas.filter(v => noMes(v.finalizado_em, 1)).length
  const faturadoMes = concluidas.filter(v => noMes(v.finalizado_em)).reduce((s, v) => s + totalVisita(v), 0)
  const aReceber = concluidas.filter(v => v.pagamento_status === 'pendente' && totalVisita(v) > 0)
  const totalAReceber = aReceber.reduce((s, v) => s + totalVisita(v), 0)

  const aguardandoResposta = orcamentos.filter(o => o.status === 'enviado' || o.status === 'analise')
  const aprovadosSemOS = orcamentos.filter(o => o.status === 'aprovado' && !orcamentosComOS.has(String(o.id)))

  const grafico = Array.from({ length: 6 }, (_, i) => {
    const desloc = 5 - i
    const ref = new Date(agora.getFullYear(), agora.getMonth() - desloc, 1)
    return {
      mes: MESES[ref.getMonth()],
      valor: concluidas.filter(v => noMes(v.finalizado_em, desloc)).reduce((s, v) => s + totalVisita(v), 0),
    }
  })

  const variacaoLaudos = laudosMes - laudosMesAnterior

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      <AppHeader acao={<Link href="/visitas/nova" className="bg-gray-900 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-gray-800 transition font-medium">+ Nova visita</Link>} />

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{saudacao()}! 👋</h1>
          <p className="text-sm text-gray-500">Resumo da operação em tempo real.</p>
        </div>

        {!carregando && !cobrancaAtiva && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm">
            O financeiro ainda não está ativo: rode a migration <code className="bg-amber-100 px-1 rounded">supabase/migrations/20261207000000_fluxo_completo.sql</code> no Supabase.
          </div>
        )}

        {/* ── Métricas ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricCard
            label="Laudos este mês" valor={String(laudosMes)} destaque carregando={carregando} href="/laudos"
            sub={variacaoLaudos === 0 ? 'Igual ao mês passado' : `${variacaoLaudos > 0 ? '+' : ''}${variacaoLaudos} vs. mês passado`}
          />
          <MetricCard label="Faturado (mês)" valor={formatarMoeda(faturadoMes)} sub="Atendimentos concluídos" carregando={carregando} />
          <MetricCard label="A receber" valor={formatarMoeda(totalAReceber)} sub={`${aReceber.length} atendimento(s) pendente(s)`} carregando={carregando} />
          <MetricCard
            label="Clientes" valor={String(clientes.total)} carregando={carregando} href="/clientes"
            sub={clientes.novosMes > 0 ? `+${clientes.novosMes} novo(s) este mês` : 'Nenhum novo este mês'}
          />
        </div>

        {/* ── Agenda ── */}
        <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
            <p className="text-sm font-medium text-gray-900 flex items-center gap-2">
              Agenda de hoje
              <span className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full font-semibold">{agenda.length}</span>
            </p>
            <Link href="/visitas" className="text-xs text-gray-400 hover:text-gray-700">Ver agenda completa →</Link>
          </div>
          <div className="divide-y divide-gray-100">
            {carregando ? (
              <div className="p-6 text-center text-sm text-gray-400 animate-pulse">Sincronizando agenda…</div>
            ) : agenda.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-gray-600">Nenhuma visita para hoje.</p>
                <Link href="/visitas/nova" className="text-xs text-blue-600 hover:underline mt-1 inline-block">Agendar um atendimento</Link>
              </div>
            ) : (
              agenda.map(v => {
                const st = STATUS_VISITA[v.status] || STATUS_VISITA.agendada
                const atrasada = v.data_agendada < hojeISO()
                return (
                  <Link key={v.id} href={`/visitas/${v.id}`} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-gray-50 transition">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{v.clientes?.nome || 'Cliente desconhecido'}</p>
                      <p className="text-xs text-gray-400 truncate mt-0.5">
                        {codigoOS(v.id)} · {v.clientes?.endereco || 'Sem endereço'}
                        {atrasada && <span className="text-amber-600 font-medium"> · aberta desde {formatarData(v.data_agendada)}</span>}
                      </p>
                    </div>
                    <span className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium border ${st.cor}`}>{st.label}</span>
                  </Link>
                )
              })
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* ── Faturamento ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-sm font-medium text-gray-900">Faturamento mensal</p>
            <p className="text-xs text-gray-400 mb-6">Valores dos atendimentos concluídos (mão de obra + materiais)</p>
            {carregando ? <div className="h-40 bg-gray-50 rounded animate-pulse" /> : <GraficoFaturamento dados={grafico} />}
          </section>

          {/* ── A receber ── */}
          <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-sm font-medium text-gray-900">A receber</p>
              <p className="text-xs text-gray-400">Atendimentos com valor lançado e pagamento pendente</p>
            </div>
            <div className="divide-y divide-gray-100">
              {aReceber.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-400">{carregando ? '…' : 'Nada pendente. 🎉'}</p>
              ) : (
                aReceber.slice(0, 5).map(v => (
                  <Link key={v.id} href={`/laudos/${v.id}`} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-gray-50 transition">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{v.clientes?.nome}</p>
                      <p className="text-xs text-gray-400">{codigoOS(v.id)} · concluído em {formatarData(v.finalizado_em)}</p>
                    </div>
                    <span className="text-sm font-semibold text-gray-900 tabular-nums shrink-0">{formatarMoeda(totalVisita(v))}</span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>

        {/* ── Renovações de laudos ── */}
        {renovacoes.length > 0 && (
          <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
              <p className="text-sm font-medium text-gray-900">Renovações de laudos</p>
              <Link href="/laudos" className="text-xs text-gray-400 hover:text-gray-700">Central de laudos →</Link>
            </div>
            <div className="divide-y divide-gray-100">
              {renovacoes.map(r => (
                <div key={r.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <Link href={`/clientes/${r.cliente_id}`} className="min-w-0 hover:underline">
                    <p className="text-sm font-medium text-gray-900 truncate">{r.clientes?.nome} · {modeloPorId(r.tipo)?.label || 'Laudo'}</p>
                    <p className={`text-xs font-medium ${r.dias < 0 ? 'text-red-700' : 'text-amber-700'}`}>
                      {r.dias < 0 ? `Venceu há ${-r.dias} dia(s)` : `Vence em ${r.dias} dia(s)`} · {formatarData(r.proxima)}
                    </p>
                  </Link>
                  <Link href={`/orcamentos/novo?cliente=${r.cliente_id}`} className="text-xs font-semibold text-gray-700 border border-gray-300 hover:border-gray-500 px-3 py-1.5 rounded-lg transition shrink-0 text-center">
                    Orçar renovação
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Funil comercial ── */}
        <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
            <p className="text-sm font-medium text-gray-900">Propostas que pedem ação</p>
            <Link href="/orcamentos" className="text-xs text-gray-400 hover:text-gray-700">Ver funil →</Link>
          </div>
          <div className="divide-y divide-gray-100">
            {aprovadosSemOS.length === 0 && aguardandoResposta.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-400">{carregando ? '…' : 'Nenhuma proposta pendente.'}</p>
            ) : (
              <>
                {aprovadosSemOS.map(o => (
                  <Link key={o.id} href={`/orcamentos/${o.id}`} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-gray-50 transition">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{o.clientes?.nome} · {o.titulo}</p>
                      <p className="text-xs text-green-700 font-medium">✅ Aprovada — gerar ordem de serviço</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums shrink-0">{formatarMoeda(valorOrc(o))}</span>
                  </Link>
                ))}
                {aguardandoResposta.slice(0, 5).map(o => (
                  <Link key={o.id} href={`/orcamentos/${o.id}`} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-gray-50 transition">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{o.clientes?.nome} · {o.titulo}</p>
                      <p className="text-xs text-gray-400">
                        {codigoOrcamento(o.id)} · {o.status === 'analise' ? '👁 Cliente visualizou' : 'Enviada'} em {formatarData(o.created_at)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums shrink-0">{formatarMoeda(valorOrc(o))}</span>
                  </Link>
                ))}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
