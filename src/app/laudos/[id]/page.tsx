'use client'
// src/app/laudos/[id]/page.tsx
// Laudo de uma vistoria: dados formais (tipo, objetivo, normas, ART, próxima inspeção),
// entrega ao cliente (link/WhatsApp), cobrança (modo RAT) e a folha A4 para impressão.

import { useState, useEffect, use } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useEmpresa } from '@/lib/empresa'
import { formatarData, formatarMoeda, hojeISO } from '@/lib/format'
import { MODELOS_LAUDO, metaCompleta, modeloPorId, numeroLaudo, somarMeses, type LaudoMeta } from '@/lib/laudo'
import LaudoDocumento, { type VisitaLaudo } from '@/components/laudo/LaudoDocumento'

type StatusPagamento = 'pendente' | 'pago' | 'isento'
type Visita = VisitaLaudo & { cliente_id: string; clientes?: (VisitaLaudo['clientes'] & { telefone?: string; contato_nome?: string }) | null }

const input = 'w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white transition'
const label = 'block text-xs font-semibold text-gray-600 mb-1'
const botao = 'bg-white border border-gray-300 text-gray-700 px-3 py-2 rounded-lg text-sm font-semibold hover:bg-gray-50 transition'

export default function LaudoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const empresa = useEmpresa()
  const [carregando, setCarregando] = useState(true)
  const [visita, setVisita] = useState<Visita | null>(null)

  // Dados formais do laudo (rascunho local até salvar)
  const [meta, setMeta] = useState<LaudoMeta>({})
  const [metaAlterada, setMetaAlterada] = useState(false)
  const [painelDados, setPainelDados] = useState(false)

  // Cobrança
  const [valorServico, setValorServico] = useState('')
  const [valorMaterial, setValorMaterial] = useState('')
  const [pagamento, setPagamento] = useState<StatusPagamento>('pendente')
  const [chavePix, setChavePix] = useState<string | null>(null)
  const [condicao, setCondicao] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    async function carregar() {
      const { data, error } = await supabase.from('visitas').select('*, clientes(*)').eq('id', id).single()
      if (error || !data) {
        toast.error('Erro ao carregar o laudo.')
      } else {
        const v = data as Visita
        setVisita(v)
        const m = v.dados_vistoria?.laudo || {}
        setMeta(m)
        setPainelDados(!m.tipo) // laudo ainda sem tipo: abre o painel para preencher
        setValorServico(Number(v.valor_servico) > 0 ? String(v.valor_servico) : '')
        setValorMaterial(Number(v.valor_material) > 0 ? String(v.valor_material) : '')
        setPagamento(v.pagamento_status || 'pendente')
      }
      setCarregando(false)
    }
    carregar()
  }, [id])

  if (carregando) return <div className="min-h-screen flex items-center justify-center text-gray-500">Gerando documento...</div>
  if (!visita) return <div className="p-10 text-center">Laudo não encontrado. <Link href="/laudos" className="underline">Voltar</Link></div>

  const v = visita
  const completa = metaCompleta(meta)
  const servico = parseFloat(valorServico) || 0
  const material = parseFloat(valorMaterial) || 0
  const pix = chavePix ?? empresa.chave_pix
  const cond = condicao ?? empresa.condicao_pagamento
  const concluida = v.status === 'concluida'

  const editarMeta = (parcial: Partial<LaudoMeta>) => { setMeta(m => ({ ...m, ...parcial })); setMetaAlterada(true) }

  function trocarTipo(tipo: string) {
    const modelo = modeloPorId(tipo)
    // Ao trocar o tipo, os textos voltam ao padrão do novo modelo (mantém ART e valores)
    setMeta(m => ({
      tipo, art: m.art, incluirValores: m.incluirValores,
      proximaInspecao: modelo?.periodicidadeMeses ? somarMeses(v.finalizado_em || hojeISO(), modelo.periodicidadeMeses) : m.proximaInspecao,
    }))
    setMetaAlterada(true)
  }

  async function salvarVisita(campos: Record<string, unknown>, novaMeta: LaudoMeta, msg: string) {
    setSalvando(true)
    const dados_vistoria = { ...(v.dados_vistoria || {}), laudo: novaMeta }
    const { error } = await supabase.from('visitas').update({ ...campos, dados_vistoria }).eq('id', v.id)
    setSalvando(false)
    if (error) { toast.error('Não foi possível salvar. A migration do banco já foi aplicada?'); return false }
    setVisita({ ...v, ...campos, dados_vistoria } as Visita)
    setMeta(novaMeta)
    setMetaAlterada(false)
    toast.success(msg)
    return true
  }

  const salvarDados = () => salvarVisita({}, { ...meta, tipo: completa.tipo }, 'Dados do laudo salvos.')

  async function salvarCobranca(novoStatus: StatusPagamento = pagamento, incluir = meta.incluirValores ?? false) {
    const ok = await salvarVisita({
      valor_servico: servico,
      valor_material: material,
      pagamento_status: novoStatus,
      pago_em: novoStatus === 'pago' ? (v.pago_em || hojeISO()) : null,
    }, { ...meta, incluirValores: incluir }, novoStatus === 'pago' && pagamento !== 'pago' ? 'Pagamento registrado! 💰' : 'Cobrança salva.')
    if (ok) setPagamento(novoStatus)
  }

  // ─── Entrega ao cliente ───
  const link = () => `${window.location.origin}/l/${v.id}`
  async function copiarLink() {
    if (metaAlterada) await salvarDados()
    await navigator.clipboard.writeText(link())
    toast.success('Link do laudo copiado!')
  }
  async function enviarWhatsApp() {
    if (metaAlterada) await salvarDados()
    const tel = (v.clientes?.telefone || '').replace(/\D/g, '')
    const saudacao = v.clientes?.contato_nome ? `Olá, ${v.clientes.contato_nome}!` : 'Olá!'
    const msg = `${saudacao} Segue o ${completa.titulo.toLowerCase()} ${numeroLaudo(v)} da ${empresa.nome_empresa}.\n\nVocê pode visualizar e baixar em PDF por aqui:\n${link()}`
    window.open(`https://wa.me/${tel ? '55' + tel : ''}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  return (
    <div className="min-h-screen bg-gray-200 py-6 print:py-0 print:bg-white text-gray-900">

      {/* ── PAINEL (não sai na impressão) ── */}
      <div className="max-w-[21cm] mx-auto mb-6 px-4 md:px-0 print:hidden space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <Link href="/laudos" className={botao}>← Laudos</Link>
          <div className="flex flex-wrap gap-2">
            <Link href={`/clientes/${v.cliente_id}`} className={botao}>🏢 Ficha do cliente</Link>
            <Link href={`/visitas/${v.id}`} className={botao}>Prancheta</Link>
            <button onClick={() => window.print()} className="bg-gray-900 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-800 transition">🖨️ Imprimir / PDF</button>
          </div>
        </div>

        {!concluida && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-sm">
            Esta vistoria ainda não foi finalizada. O número oficial do laudo é gerado ao finalizar, e só então ele pode ser enviado ao cliente.
          </div>
        )}

        {/* Dados do laudo */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-300">
          <button onClick={() => setPainelDados(p => !p)} className="w-full p-5 flex items-center justify-between text-left">
            <div>
              <h2 className="font-bold text-gray-900">Dados do laudo {metaAlterada && <span className="text-xs font-semibold text-amber-600 ml-2">● não salvo</span>}</h2>
              <p className="text-xs text-gray-500">{numeroLaudo(v)} · {modeloPorId(completa.tipo)?.label}{completa.art ? ` · ART ${completa.art}` : ''}{completa.proximaInspecao ? ` · próxima inspeção ${formatarData(completa.proximaInspecao)}` : ''}</p>
            </div>
            <span className={`text-gray-400 transition-transform ${painelDados ? 'rotate-180' : ''}`}>▼</span>
          </button>

          {painelDados && (
            <div className="px-5 pb-5 space-y-4 border-t border-gray-100 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>Tipo de laudo</label>
                  <select value={completa.tipo} onChange={e => trocarTipo(e.target.value)} className={input}>
                    {MODELOS_LAUDO.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Título no documento</label>
                  <input value={meta.titulo ?? ''} placeholder={modeloPorId(completa.tipo)?.titulo} onChange={e => editarMeta({ titulo: e.target.value })} className={input} />
                </div>
              </div>
              <div>
                <label className={label}>Objetivo</label>
                <textarea rows={3} value={completa.objetivo} onChange={e => editarMeta({ objetivo: e.target.value })} className={`${input} resize-y`} />
              </div>
              <div>
                <label className={label}>Metodologia</label>
                <textarea rows={2} value={completa.metodologia} onChange={e => editarMeta({ metodologia: e.target.value })} className={`${input} resize-y`} />
              </div>
              <div>
                <label className={label}>Normas de referência (uma por linha)</label>
                <textarea rows={3} value={completa.normas.join('\n')} onChange={e => editarMeta({ normas: e.target.value.split('\n') })} className={`${input} resize-y font-mono text-xs`} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={label}>Nº da ART (opcional)</label>
                  <input value={meta.art ?? ''} onChange={e => editarMeta({ art: e.target.value })} placeholder="Ex: 2620261234567" className={input} />
                </div>
                <div>
                  <label className={label}>Próxima inspeção recomendada</label>
                  <div className="flex gap-2">
                    <input type="date" value={completa.proximaInspecao ?? ''} onChange={e => editarMeta({ proximaInspecao: e.target.value || null })} className={input} />
                    {completa.proximaInspecao && <button type="button" onClick={() => editarMeta({ proximaInspecao: null })} className="text-xs text-gray-400 hover:text-red-500 px-2" title="Sem próxima inspeção">✕</button>}
                  </div>
                  <div className="flex gap-1 mt-1.5">
                    {[6, 12, 24].map(meses => (
                      <button key={meses} type="button" onClick={() => editarMeta({ proximaInspecao: somarMeses(v.finalizado_em || hojeISO(), meses) })} className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200">+{meses} meses</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button onClick={salvarDados} disabled={salvando || !metaAlterada} className="bg-gray-900 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-gray-800 transition disabled:opacity-40">
                  {salvando ? 'Salvando...' : '💾 Salvar dados do laudo'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Entrega */}
        {concluida && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-300 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-gray-900">Entregar ao cliente</h2>
              <p className="text-xs text-gray-500">O cliente abre o laudo pelo link, sem login, e pode baixar em PDF. Fica arquivado na ficha dele.</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <a href={`/l/${v.id}`} target="_blank" className={botao}>👁 Ver</a>
              <button onClick={copiarLink} className={botao}>🔗 Link</button>
              <button onClick={enviarWhatsApp} className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-green-700 transition">WhatsApp</button>
            </div>
          </div>
        )}

        {/* Cobrança */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-300 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-gray-900">Cobrança do atendimento</h2>
              <p className="text-xs text-gray-500">Com valores no documento, ele vira RAT (Relatório de Atendimento) com dados de pagamento.</p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer bg-blue-50 border border-blue-200 px-4 py-2 rounded-lg hover:bg-blue-100 transition">
              <input type="checkbox" checked={meta.incluirValores ?? false} onChange={e => { editarMeta({ incluirValores: e.target.checked }) }} className="w-4 h-4 accent-blue-600" />
              <span className="text-sm font-bold text-blue-900">Mostrar valores no documento</span>
            </label>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div><label className={label}>Mão de obra (R$)</label><input type="number" min={0} step="0.01" value={valorServico} onChange={e => setValorServico(e.target.value)} placeholder="0,00" className={input} /></div>
              <div><label className={label}>Materiais (R$)</label><input type="number" min={0} step="0.01" value={valorMaterial} onChange={e => setValorMaterial(e.target.value)} placeholder="0,00" className={input} /></div>
              <div><label className={label}>Chave PIX</label><input value={pix} onChange={e => setChavePix(e.target.value)} placeholder="Configure em ⚙️" className={input} /></div>
              <div><label className={label}>Condição</label><input value={cond} onChange={e => setCondicao(e.target.value)} className={input} /></div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm">
                Total: <strong>{formatarMoeda(servico + material)}</strong> ·{' '}
                <span className={pagamento === 'pago' ? 'text-green-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {pagamento === 'pago' ? `Pago${v.pago_em ? ' em ' + formatarData(v.pago_em) : ''}` : pagamento === 'isento' ? 'Isento' : 'A receber'}
                </span>
              </p>
              <div className="flex gap-2">
                <button onClick={() => salvarCobranca()} disabled={salvando} className={botao}>💾 Salvar</button>
                {pagamento === 'pago' ? (
                  <button onClick={() => salvarCobranca('pendente')} disabled={salvando} className="text-sm px-3 py-2 rounded-lg text-gray-600 hover:bg-gray-100 transition">Desfazer pagamento</button>
                ) : (
                  <button onClick={() => salvarCobranca('pago')} disabled={salvando || servico + material <= 0} className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-green-700 transition disabled:opacity-50">✓ Marcar como pago</button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <LaudoDocumento
        visita={v}
        empresa={empresa}
        meta={meta}
        cobranca={meta.incluirValores ? { servico, material, pago: pagamento === 'pago', pix, condicao: cond } : null}
      />
    </div>
  )
}
