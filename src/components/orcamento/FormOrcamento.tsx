'use client'
// src/components/orcamento/FormOrcamento.tsx
// Formulário único de orçamento — usado para criar, editar e duplicar.

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { formatarMoeda } from '@/lib/format'
import {
  ADICIONAIS, UNIDADES, calcularTotais, novoMaterial, novoServico, payloadDoFormulario, precoVendaMaterial,
  type MaterialForm, type OrcamentoForm, type ServicoForm,
} from '@/lib/orcamento'
import { analisarOrcamento, gerarEscopoOrcamento, sugerirMateriais } from '@/app/actions/ia'

interface Cliente { id: string; nome: string; telefone?: string }
interface ItemCatalogo { descricao: string; unidade: string; valor: number }

const CHAVE_RASCUNHO = 'laudotech:rascunho-orcamento'

const input = 'w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white transition'
const inputTabela = 'w-full bg-white border border-gray-300 rounded-md px-2 py-1.5 text-sm outline-none focus:border-blue-500'
const tituloSecao = 'text-xs font-black text-gray-400 uppercase tracking-widest'
const botaoIA = 'text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-md transition disabled:opacity-60'

export default function FormOrcamento({ inicial, orcamentoId, statusAtual, origem }: {
  inicial: OrcamentoForm
  orcamentoId?: string        // presente = edição
  statusAtual?: string
  origem?: 'duplicado'
}) {
  const router = useRouter()
  const editando = Boolean(orcamentoId)
  const [form, setForm] = useState<OrcamentoForm>(inicial)
  const [salvando, setSalvando] = useState(false)

  // Clientes
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [buscaCliente, setBuscaCliente] = useState('')
  const [dropdownAberto, setDropdownAberto] = useState(false)
  const [novoCliente, setNovoCliente] = useState<{ nome: string; telefone: string } | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Catálogo (preços já usados em orçamentos anteriores)
  const [catMateriais, setCatMateriais] = useState<Map<string, ItemCatalogo>>(new Map())
  const [catServicos, setCatServicos] = useState<Map<string, ItemCatalogo>>(new Map())

  // IA
  const [iaEscopo, setIaEscopo] = useState(false)
  const [iaMateriais, setIaMateriais] = useState(false)
  const [iaAnalise, setIaAnalise] = useState(false)
  const [analise, setAnalise] = useState<string | null>(null)

  // Rascunho local (só para orçamento novo)
  // (o formulário só é montado no navegador, depois do carregamento, então o localStorage está disponível)
  const [rascunhoSalvo, setRascunhoSalvo] = useState<OrcamentoForm | null>(() => {
    if (editando || origem) return null
    try {
      const salvo = localStorage.getItem(CHAVE_RASCUNHO)
      return salvo ? JSON.parse(salvo) : null
    } catch { return null } // rascunho corrompido: ignora
  })

  const totais = useMemo(() => calcularTotais(form), [form])
  const clienteSelecionado = clientes.find(c => c.id === form.clienteId)

  // ─── Carregamentos ───
  useEffect(() => {
    supabase
      .from('clientes').select('id, nome, telefone')
      .or('ativo.is.null,ativo.eq.true').order('nome')
      .then(({ data }) => setClientes(data || []))

    // Monta o catálogo a partir dos orçamentos mais recentes (o primeiro encontrado = preço mais recente)
    supabase
      .from('orcamentos').select('dados_financeiros').order('created_at', { ascending: false }).limit(300)
      .then(async ({ data }) => {
        const mats = new Map<string, ItemCatalogo>()
        const servs = new Map<string, ItemCatalogo>()
        for (const o of data || []) {
          const df = o.dados_financeiros || {}
          for (const m of df.materiais || []) {
            const k = String(m.descricao || '').trim().toLowerCase()
            if (k && !mats.has(k)) mats.set(k, { descricao: m.descricao, unidade: m.unidade || 'un', valor: Number(m.custo) || 0 })
          }
          for (const s of df.servicos || []) {
            const k = String(s.descricao || '').trim().toLowerCase()
            if (k && !servs.has(k)) servs.set(k, { descricao: s.descricao, unidade: s.unidade || 'un', valor: Number(s.preco) || 0 })
          }
        }
        // Orçamentos do formato antigo: preço final ficava só em orcamento_itens
        const { data: itens } = await supabase
          .from('orcamento_itens').select('descricao, unidade, preco_unitario').order('created_at', { ascending: false }).limit(500)
        for (const i of itens || []) {
          const k = String(i.descricao || '').trim().toLowerCase()
          if (k && !mats.has(k)) mats.set(k, { descricao: i.descricao, unidade: i.unidade || 'un', valor: Number(i.preco_unitario) || 0 })
        }
        setCatMateriais(mats)
        setCatServicos(servs)
      })

  }, [])

  useEffect(() => {
    function fora(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDropdownAberto(false)
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [])

  // Autosave do rascunho no navegador (orçamento novo)
  useEffect(() => {
    if (editando || rascunhoSalvo) return
    const t = setTimeout(() => {
      const temConteudo = form.titulo || form.escopo || form.materiais.length || form.servicos.length
      if (temConteudo) localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(form))
    }, 800)
    return () => clearTimeout(t)
  }, [form, editando, rascunhoSalvo])

  // ─── Helpers de estado ───
  const set = <K extends keyof OrcamentoForm>(chave: K, valor: OrcamentoForm[K]) => setForm(f => ({ ...f, [chave]: valor }))

  const atualizarMaterial = (id: string, campo: keyof MaterialForm, valor: string) =>
    setForm(f => ({
      ...f,
      materiais: f.materiais.map(m => {
        if (m.id !== id) return m
        const novo = { ...m, [campo]: valor }
        // Ao escolher um material já usado antes, puxa unidade e último custo
        if (campo === 'descricao') {
          const cat = catMateriais.get(valor.trim().toLowerCase())
          if (cat && (m.custo === '' || m.custo === 0)) { novo.custo = cat.valor; novo.unidade = cat.unidade }
        }
        return novo
      }),
    }))

  const atualizarServico = (id: string, campo: keyof ServicoForm, valor: string) =>
    setForm(f => ({
      ...f,
      servicos: f.servicos.map(s => {
        if (s.id !== id) return s
        const novo = { ...s, [campo]: valor }
        if (campo === 'descricao') {
          const cat = catServicos.get(valor.trim().toLowerCase())
          if (cat && (s.preco === '' || s.preco === 0)) { novo.preco = cat.valor; novo.unidade = cat.unidade }
        }
        return novo
      }),
    }))

  const moverMaterial = (idx: number, dir: -1 | 1) =>
    setForm(f => {
      const lista = [...f.materiais]
      const alvo = idx + dir
      if (alvo < 0 || alvo >= lista.length) return f
      ;[lista[idx], lista[alvo]] = [lista[alvo], lista[idx]]
      return { ...f, materiais: lista }
    })

  // ─── Cliente ───
  const clientesFiltrados = clientes.filter(c => c.nome.toLowerCase().includes(buscaCliente.toLowerCase()))

  async function criarClienteRapido() {
    if (!novoCliente || novoCliente.nome.trim().length < 2) { toast.error('Informe o nome do cliente.'); return }
    const { data, error } = await supabase
      .from('clientes').insert([{ nome: novoCliente.nome.trim(), telefone: novoCliente.telefone.trim() || null }])
      .select('id, nome, telefone').single()
    if (error || !data) { toast.error('Não foi possível cadastrar o cliente.'); return }
    setClientes(prev => [...prev, data].sort((a, b) => a.nome.localeCompare(b.nome)))
    set('clienteId', data.id)
    setNovoCliente(null)
    toast.success('Cliente cadastrado! Complete o cadastro depois em Clientes.')
  }

  // ─── IA ───
  async function redigirEscopo() {
    if (form.escopo.trim() && !confirm('Substituir o escopo atual pelo texto da IA? (O texto atual será usado como base.)')) return
    setIaEscopo(true)
    const r = await gerarEscopoOrcamento({ titulo: form.titulo, notas: form.escopo, materiais: form.materiais.map(m => m.descricao) })
    setIaEscopo(false)
    if (!r.ok) { toast.error(r.erro); return }
    set('escopo', r.texto)
    toast.success('Escopo redigido! Revise antes de enviar.')
  }

  async function iaSugerirMateriais() {
    setIaMateriais(true)
    const r = await sugerirMateriais({ titulo: form.titulo, escopo: form.escopo, jaListados: form.materiais.map(m => m.descricao) })
    setIaMateriais(false)
    if (!r.ok) { toast.error(r.erro); return }
    let comPreco = 0
    const novos = r.materiais.map(m => {
      const cat = catMateriais.get(m.descricao.toLowerCase())
      if (cat) comPreco++
      return novoMaterial({ descricao: m.descricao, quantidade: m.quantidade, unidade: cat?.unidade || m.unidade, custo: cat ? cat.valor : '' })
    })
    set('materiais', [...form.materiais, ...novos])
    toast.success(`${novos.length} materiais sugeridos${comPreco ? ` (${comPreco} com preço do histórico)` : ''}. Confira quantidades e preencha os custos.`)
  }

  async function iaAnalisarPreco() {
    setIaAnalise(true)
    setAnalise(null)
    const r = await analisarOrcamento({
      titulo: form.titulo,
      escopo: form.escopo,
      horas: Number(form.horasEstimadas) || 0,
      valorHora: Number(form.valorHora) || 0,
      servicos: form.servicos.map(s => ({ descricao: s.descricao, quantidade: Number(s.quantidade) || 0, preco: Number(s.preco) || 0 })),
      materiais: form.materiais.map(m => ({ descricao: m.descricao, quantidade: Number(m.quantidade) || 0, preco_unitario: precoVendaMaterial(m.custo, form.margemMateriais) })),
      margemMateriais: Number(form.margemMateriais) || 0,
      custosLogisticos: totais.totalCustosOp,
      adicionais: ADICIONAIS.filter(a => form.adicionais[a.chave]).map(a => `${a.label} (+${a.percentual * 100}%)`),
      desconto: totais.valorDescontado,
      total: totais.totalGeral,
    })
    setIaAnalise(false)
    if (!r.ok) { toast.error(r.erro); return }
    setAnalise(r.texto)
  }

  // ─── Salvar ───
  async function salvar() {
    if (!form.clienteId) { toast.error('Selecione ou cadastre o cliente.'); return }
    if (!form.titulo.trim()) { toast.error('Informe o título do serviço.'); return }
    if (totais.totalGeral <= 0) { toast.error('O orçamento está zerado. Informe horas, serviços ou materiais.'); return }
    const semCusto = form.materiais.filter(m => m.descricao.trim() && !(Number(m.custo) > 0)).length
    if (semCusto && !confirm(`${semCusto} material(is) estão sem preço. Salvar mesmo assim?`)) return

    const aprovado = statusAtual === 'aprovado'
    if (aprovado && !confirm('Este orçamento já foi APROVADO pelo cliente. Ao salvar as mudanças, ele volta para RASCUNHO e o aceite anterior é descartado (será preciso enviar de novo). Continuar?')) return

    setSalvando(true)
    const { orcamento, itens } = payloadDoFormulario(form, totais)

    try {
      let id = orcamentoId
      if (editando) {
        const atualizacao: Record<string, unknown> = { ...orcamento }
        if (aprovado) atualizacao.status = 'rascunho' // o aceite valia para os valores antigos
        const { error } = await supabase.from('orcamentos').update(atualizacao).eq('id', orcamentoId)
        if (error) throw error
        const { error: errDel } = await supabase.from('orcamento_itens').delete().eq('orcamento_id', orcamentoId)
        if (errDel) throw errDel
      } else {
        const { data, error } = await supabase.from('orcamentos').insert([{ ...orcamento, status: 'rascunho' }]).select('id').single()
        if (error || !data) throw error
        id = data.id
      }

      if (itens.length > 0) {
        const { error } = await supabase.from('orcamento_itens').insert(itens.map(i => ({ ...i, orcamento_id: id })))
        if (error) throw error
      }

      if (!editando) localStorage.removeItem(CHAVE_RASCUNHO)
      toast.success(editando ? 'Orçamento atualizado!' : 'Orçamento salvo! Agora é só enviar ao cliente.')
      router.push(`/orcamentos/${id}`)
    } catch (error) {
      console.error(error)
      toast.error('Erro ao salvar o orçamento. Tente novamente.')
      setSalvando(false)
    }
  }

  // ─── Render ───
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link href={editando ? `/orcamentos/${orcamentoId}` : '/orcamentos'} className="text-gray-500 hover:text-gray-900 transition font-medium text-sm shrink-0">← Voltar</Link>
            <div className="h-4 w-px bg-gray-300" />
            <span className="text-base font-bold text-gray-900 truncate">
              {editando ? 'Editar orçamento' : origem === 'duplicado' ? 'Novo orçamento (cópia)' : 'Novo orçamento'}
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:block text-sm font-black text-gray-900 tabular-nums">{formatarMoeda(totais.totalGeral)}</span>
            <button onClick={salvar} disabled={salvando} className="bg-green-700 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-green-800 transition disabled:opacity-50 shadow-sm">
              {salvando ? 'Salvando...' : editando ? '💾 Salvar alterações' : '💾 Salvar'}
            </button>
          </div>
        </div>
      </header>

      {rascunhoSalvo && (
        <div className="max-w-6xl mx-auto px-4 pt-6">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <p className="text-blue-900">📝 Você tem um orçamento não salvo{rascunhoSalvo.titulo ? <> (<strong>{rascunhoSalvo.titulo}</strong>)</> : ''}. Quer continuar de onde parou?</p>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => { localStorage.removeItem(CHAVE_RASCUNHO); setRascunhoSalvo(null) }} className="px-3 py-1.5 rounded-lg text-blue-800 hover:bg-blue-100 font-medium">Descartar</button>
              <button onClick={() => { setForm(rascunhoSalvo); setRascunhoSalvo(null) }} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700">Recuperar</button>
            </div>
          </div>
        </div>
      )}

      {editando && statusAtual && statusAtual !== 'rascunho' && (
        <div className="max-w-6xl mx-auto px-4 pt-6">
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm">
            {statusAtual === 'aprovado'
              ? '⚠️ Este orçamento já foi aprovado. Salvar alterações descarta o aceite e volta para rascunho.'
              : 'ℹ️ Este orçamento já foi enviado. O cliente verá a versão atualizada no mesmo link.'}
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">

          {/* ── 1. IDENTIFICAÇÃO ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
            <h2 className={tituloSecao}>1. Cliente e serviço</h2>

            {novoCliente ? (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-3">
                <p className="text-sm font-semibold text-gray-900">Cadastro rápido de cliente</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input autoFocus value={novoCliente.nome} onChange={e => setNovoCliente({ ...novoCliente, nome: e.target.value })} placeholder="Nome / razão social *" className={input} />
                  <input value={novoCliente.telefone} onChange={e => setNovoCliente({ ...novoCliente, telefone: e.target.value })} placeholder="WhatsApp (opcional)" className={input} />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setNovoCliente(null)} className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900">Cancelar</button>
                  <button type="button" onClick={criarClienteRapido} className="px-4 py-1.5 text-sm font-bold bg-gray-900 text-white rounded-lg hover:bg-gray-800">Cadastrar e selecionar</button>
                </div>
              </div>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Cliente *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
                  <input
                    value={clienteSelecionado ? clienteSelecionado.nome : buscaCliente}
                    onChange={e => { setBuscaCliente(e.target.value); setDropdownAberto(true); if (form.clienteId) set('clienteId', '') }}
                    onFocus={() => setDropdownAberto(true)}
                    placeholder="Digite o nome da empresa..."
                    className={`${input} pl-10 pr-10 ${form.clienteId ? 'border-green-400 bg-green-50/50' : ''}`}
                  />
                  {form.clienteId && (
                    <button type="button" onClick={() => { set('clienteId', ''); setBuscaCliente('') }} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 font-bold">✕</button>
                  )}
                </div>
                {dropdownAberto && !form.clienteId && (
                  <ul className="absolute z-30 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
                    {clientesFiltrados.slice(0, 50).map(c => (
                      <li key={c.id}>
                        <button type="button" onClick={() => { set('clienteId', c.id); setDropdownAberto(false) }} className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 border-b border-gray-50">
                          <span className="font-semibold text-gray-900">{c.nome}</span>
                          {c.telefone && <span className="text-xs text-gray-400 ml-2">{c.telefone}</span>}
                        </button>
                      </li>
                    ))}
                    {clientesFiltrados.length === 0 && <li className="px-4 py-3 text-sm text-gray-500 text-center">Nenhum cliente encontrado.</li>}
                    <li className="bg-gray-50 border-t border-gray-200">
                      <button type="button" onClick={() => { setNovoCliente({ nome: buscaCliente, telefone: '' }); setDropdownAberto(false) }} className="w-full px-4 py-2.5 text-sm text-blue-700 font-bold hover:bg-blue-100 transition">
                        + Cadastrar {buscaCliente ? `"${buscaCliente}"` : 'novo cliente'}
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Título do serviço *</label>
              <input value={form.titulo} onChange={e => set('titulo', e.target.value)} placeholder="Ex: Reforma do quadro geral (QGBT)" className={input} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-700">Escopo técnico</label>
                <button type="button" onClick={redigirEscopo} disabled={iaEscopo} className={botaoIA}>{iaEscopo ? '🧠 Redigindo...' : '✨ Redigir com IA'}</button>
              </div>
              <textarea
                rows={Math.min(14, Math.max(3, form.escopo.split('\n').length + 1))}
                value={form.escopo}
                onChange={e => set('escopo', e.target.value)}
                placeholder="Descreva o serviço — ou anote tópicos soltos e clique em “Redigir com IA”."
                className={`${input} resize-y`}
              />
            </div>
          </section>

          {/* ── 2. MÃO DE OBRA ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
            <h2 className={tituloSecao}>2. Mão de obra</h2>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Horas estimadas</label>
                <input type="number" min={0} step="0.5" value={form.horasEstimadas} onChange={e => set('horasEstimadas', e.target.value)} placeholder="0" className={input} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Valor da hora (R$)</label>
                <input type="number" min={0} step="0.01" value={form.valorHora} onChange={e => set('valorHora', e.target.value)} className={input} />
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-semibold text-gray-900">Serviços por unidade</p>
                  <p className="text-xs text-gray-500">Para cobrar por ponto, peça ou empreitada (ex.: “Instalação de tomada” × 12).</p>
                </div>
                <button type="button" onClick={() => set('servicos', [...form.servicos, novoServico()])} className="text-xs bg-blue-50 text-blue-700 font-bold px-3 py-1.5 rounded-md hover:bg-blue-100 transition shrink-0">+ Serviço</button>
              </div>

              <datalist id="catalogo-servicos">
                {[...catServicos.values()].map(s => <option key={s.descricao} value={s.descricao}>{formatarMoeda(s.valor)}/{s.unidade}</option>)}
              </datalist>

              {form.servicos.length > 0 && (
                <div className="space-y-2">
                  {form.servicos.map(s => (
                    <div key={s.id} className="grid grid-cols-12 gap-2 items-center">
                      <input list="catalogo-servicos" value={s.descricao} onChange={e => atualizarServico(s.id, 'descricao', e.target.value)} placeholder="Descrição do serviço" className={`${inputTabela} col-span-12 sm:col-span-5`} />
                      <input type="number" min={0} value={s.quantidade} onChange={e => atualizarServico(s.id, 'quantidade', e.target.value)} className={`${inputTabela} col-span-3 sm:col-span-1`} aria-label="Quantidade" />
                      <select value={s.unidade} onChange={e => atualizarServico(s.id, 'unidade', e.target.value)} className={`${inputTabela} col-span-3 sm:col-span-2`} aria-label="Unidade">
                        {UNIDADES.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                      <input type="number" min={0} step="0.01" value={s.preco} onChange={e => atualizarServico(s.id, 'preco', e.target.value)} placeholder="R$ unit." className={`${inputTabela} col-span-3 sm:col-span-2`} aria-label="Preço unitário" />
                      <span className="col-span-2 sm:col-span-1 text-right text-xs font-bold text-gray-900 tabular-nums">{formatarMoeda((Number(s.quantidade) || 0) * (Number(s.preco) || 0))}</span>
                      <button type="button" onClick={() => set('servicos', form.servicos.filter(x => x.id !== s.id))} className="col-span-1 text-gray-300 hover:text-red-500 text-sm" aria-label="Remover serviço">✕</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* ── 3. MATERIAIS ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className={tituloSecao}>3. Materiais</h2>
              <div className="flex gap-2">
                <button type="button" onClick={iaSugerirMateriais} disabled={iaMateriais} className={botaoIA}>{iaMateriais ? '🧠 Montando lista...' : '✨ Sugerir lista com IA'}</button>
                <button type="button" onClick={() => set('materiais', [...form.materiais, novoMaterial()])} className="text-xs bg-blue-50 text-blue-700 font-bold px-3 py-1.5 rounded-md hover:bg-blue-100 transition">+ Material</button>
              </div>
            </div>

            <datalist id="catalogo-materiais">
              {[...catMateriais.values()].map(m => <option key={m.descricao} value={m.descricao}>{formatarMoeda(m.valor)}/{m.unidade}</option>)}
            </datalist>

            {form.materiais.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                Nenhum material. Adicione manualmente ou peça para a IA sugerir a partir do escopo.
                {catMateriais.size > 0 && <><br /><span className="text-xs">Ao digitar, materiais já usados aparecem com o último preço.</span></>}
              </p>
            ) : (
              <>
                <div className="hidden sm:grid grid-cols-12 gap-2 px-1 mb-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  <span className="col-span-4">Descrição</span><span className="col-span-1">Qtd</span><span className="col-span-1">Un</span>
                  <span className="col-span-2">Custo unit.</span><span className="col-span-2 text-right">Venda unit.</span><span className="col-span-1 text-right">Total</span>
                </div>
                <div className="space-y-2">
                  {form.materiais.map((m, idx) => {
                    const venda = precoVendaMaterial(m.custo, form.margemMateriais)
                    return (
                      <div key={m.id} className="grid grid-cols-12 gap-2 items-center bg-gray-50 sm:bg-transparent p-2 sm:p-0 rounded-lg">
                        <div className="col-span-12 sm:col-span-4 flex items-center gap-1">
                          <div className="flex flex-col text-[9px] text-gray-300 leading-none">
                            <button type="button" onClick={() => moverMaterial(idx, -1)} className="hover:text-gray-700" aria-label="Subir">▲</button>
                            <button type="button" onClick={() => moverMaterial(idx, 1)} className="hover:text-gray-700" aria-label="Descer">▼</button>
                          </div>
                          <input list="catalogo-materiais" value={m.descricao} onChange={e => atualizarMaterial(m.id, 'descricao', e.target.value)} placeholder="Material" className={inputTabela} />
                        </div>
                        <input type="number" min={0} value={m.quantidade} onChange={e => atualizarMaterial(m.id, 'quantidade', e.target.value)} className={`${inputTabela} col-span-3 sm:col-span-1`} aria-label="Quantidade" />
                        <select value={m.unidade} onChange={e => atualizarMaterial(m.id, 'unidade', e.target.value)} className={`${inputTabela} col-span-3 sm:col-span-1 px-1`} aria-label="Unidade">
                          {UNIDADES.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                        <input type="number" min={0} step="0.01" value={m.custo} onChange={e => atualizarMaterial(m.id, 'custo', e.target.value)} placeholder="R$" className={`${inputTabela} col-span-3 sm:col-span-2 ${m.descricao && !(Number(m.custo) > 0) ? 'border-amber-400' : ''}`} aria-label="Custo unitário" />
                        <span className="hidden sm:block col-span-2 text-right text-xs text-gray-600 tabular-nums">{formatarMoeda(venda)}</span>
                        <span className="col-span-2 sm:col-span-1 text-right text-xs font-bold text-gray-900 tabular-nums">{formatarMoeda((Number(m.quantidade) || 0) * venda)}</span>
                        <button type="button" onClick={() => set('materiais', form.materiais.filter(x => x.id !== m.id))} className="col-span-1 text-gray-300 hover:text-red-500 text-sm" aria-label="Remover material">✕</button>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            <div className="mt-5 pt-4 border-t border-gray-100 flex flex-wrap items-end gap-4">
              <div className="w-40">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Margem sobre materiais (%)</label>
                <input type="number" min={0} step="1" value={form.margemMateriais} onChange={e => set('margemMateriais', e.target.value)} placeholder="0" className={input} />
              </div>
              <p className="text-xs text-gray-500 pb-2">
                Custo {formatarMoeda(totais.custoMateriais)} → cliente paga {formatarMoeda(totais.totalMateriais)}
                {totais.lucroMateriais > 0 && <span className="text-green-700 font-semibold"> (+{formatarMoeda(totais.lucroMateriais)})</span>}
              </p>
            </div>
          </section>

          {/* ── 4. LOGÍSTICA E RISCOS ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
            <h2 className={tituloSecao}>4. Logística e riscos</h2>
            <div className="grid grid-cols-3 gap-4">
              {([['deslocamento', 'Deslocamento'], ['alimentacao', 'Alimentação'], ['hospedagem', 'Hospedagem']] as const).map(([k, label]) => (
                <div key={k}>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">{label} (R$)</label>
                  <input type="number" min={0} step="0.01" value={form.custosOp[k]} onChange={e => set('custosOp', { ...form.custosOp, [k]: e.target.value })} placeholder="0" className={input} />
                </div>
              ))}
            </div>
            <div className="pt-4 border-t border-gray-100 flex flex-wrap gap-x-6 gap-y-3">
              {ADICIONAIS.map(a => (
                <label key={a.chave} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.adicionais[a.chave]} onChange={e => set('adicionais', { ...form.adicionais, [a.chave]: e.target.checked })} className="w-4 h-4 accent-gray-900" />
                  <span className="text-sm font-medium text-gray-700">{a.label} (+{a.percentual * 100}%)</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-gray-400 -mt-2">Os adicionais incidem sobre mão de obra e serviços.</p>
          </section>

          {/* ── 5. CONDIÇÕES ── */}
          <section className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
            <h2 className={tituloSecao}>5. Desconto e condições comerciais</h2>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Desconto</label>
                <select value={form.desconto.tipo} onChange={e => set('desconto', { ...form.desconto, tipo: e.target.value as 'porcentagem' | 'valor' })} className={input}>
                  <option value="porcentagem">Porcentagem (%)</option>
                  <option value="valor">Valor fixo (R$)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Valor do desconto</label>
                <input type="number" min={0} step="0.01" value={form.desconto.valor} onChange={e => set('desconto', { ...form.desconto, valor: e.target.value })} placeholder="0" className={input} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Validade (dias)</label>
                <input type="number" min={1} value={form.condicoes.validadeDias} onChange={e => set('condicoes', { ...form.condicoes, validadeDias: Number(e.target.value) || 1 })} className={input} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Forma de pagamento</label>
                <input value={form.condicoes.pagamento} onChange={e => set('condicoes', { ...form.condicoes, pagamento: e.target.value })} placeholder="Ex: 50% na aprovação e 50% na entrega" className={input} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Prazo de execução</label>
                <input value={form.condicoes.prazoExecucao} onChange={e => set('condicoes', { ...form.condicoes, prazoExecucao: e.target.value })} placeholder="Ex: 3 dias úteis após a aprovação" className={input} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Garantia</label>
              <input value={form.condicoes.garantia} onChange={e => set('condicoes', { ...form.condicoes, garantia: e.target.value })} className={input} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Observações para o cliente</label>
              <textarea rows={2} value={form.condicoes.observacoes} onChange={e => set('condicoes', { ...form.condicoes, observacoes: e.target.value })} placeholder="Ex: Valores sujeitos a alteração caso sejam identificados danos ocultos." className={`${input} resize-y`} />
            </div>
          </section>
        </div>

        {/* ── COLUNA DIREITA: COMPOSIÇÃO ── */}
        <aside className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm lg:sticky lg:top-20">
            <h2 className={`${tituloSecao} mb-5`}>Composição do preço</h2>
            <dl className="space-y-3 text-sm">
              {[
                ['Mão de obra' + (Number(form.horasEstimadas) ? ` (${form.horasEstimadas}h)` : ''), totais.subtotalMaoDeObra],
                ['Serviços', totais.totalServicos],
                ['Adicionais de risco', totais.totalAcrescimos],
                ['Materiais', totais.totalMateriais],
                ['Logística', totais.totalCustosOp],
              ].filter(([, v]) => Number(v) > 0).map(([label, v]) => (
                <div key={String(label)} className="flex justify-between text-gray-600 pb-2 border-b border-gray-100">
                  <dt>{label}</dt><dd className="font-semibold text-gray-900 tabular-nums">{formatarMoeda(Number(v))}</dd>
                </div>
              ))}
              {totais.valorDescontado > 0 && (
                <div className="flex justify-between text-green-700 pb-2 border-b border-gray-100">
                  <dt>Desconto</dt><dd className="font-semibold tabular-nums">− {formatarMoeda(totais.valorDescontado)}</dd>
                </div>
              )}
            </dl>

            <div className="mt-6">
              <p className="text-xs uppercase text-gray-500 font-bold tracking-wider mb-1">Total da proposta</p>
              <p className="text-4xl font-black tracking-tight text-gray-900 tabular-nums">{formatarMoeda(totais.totalGeral)}</p>
            </div>

            {(totais.custoMateriais > 0 || totais.totalCustosOp > 0) && (
              <div className="mt-5 p-3 bg-gray-50 rounded-lg text-xs text-gray-600 space-y-1">
                <p className="font-bold text-gray-500 uppercase tracking-wider text-[10px] mb-1">Só você vê</p>
                <p className="flex justify-between"><span>Custo de materiais</span><span className="tabular-nums">{formatarMoeda(totais.custoMateriais)}</span></p>
                <p className="flex justify-between"><span>Custos de logística</span><span className="tabular-nums">{formatarMoeda(totais.totalCustosOp)}</span></p>
                <p className="flex justify-between font-bold text-gray-900 pt-1 border-t border-gray-200">
                  <span>Sobra para mão de obra/lucro</span>
                  <span className="tabular-nums">{formatarMoeda(totais.totalGeral - totais.custoMateriais - totais.totalCustosOp)}</span>
                </p>
              </div>
            )}

            <button type="button" onClick={iaAnalisarPreco} disabled={iaAnalise} className="w-full mt-5 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg text-sm font-bold transition disabled:opacity-60">
              {iaAnalise ? '🧠 Analisando...' : '✨ Validar preço com IA'}
            </button>
            {analise && (
              <div className="mt-4 p-4 bg-indigo-50 border border-indigo-100 rounded-lg text-sm leading-relaxed text-indigo-900 whitespace-pre-wrap">{analise}</div>
            )}
          </div>
        </aside>
      </main>
    </div>
  )
}
