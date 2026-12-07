'use client'
// src/app/orcamentos/[id]/page.tsx
// Detalhe do orçamento: ações (editar, duplicar, enviar, gerar OS), funil de status e a folha A4 da proposta.

import { useState, useEffect, use } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useEmpresa } from '@/lib/empresa'
import { codigoOS, codigoOrcamento, formatarData, formatarMoeda, hojeISO } from '@/lib/format'
import { condicoesPadrao, type Condicoes, type Totais } from '@/lib/orcamento'

interface Orcamento {
  id: string
  cliente_id: string
  titulo: string
  escopo?: string
  status: string
  created_at: string
  visualizado_em?: string | null
  respondido_em?: string | null
  dados_financeiros?: {
    horasEstimadas?: number
    valorHora?: number
    servicos?: { descricao: string; quantidade: number; unidade: string; preco: number }[]
    condicoes?: Partial<Condicoes>
    totaisCalculados?: Partial<Totais>
    assinatura_cliente?: { nome: string; data: string }
  } | null
  clientes?: { nome: string; documento?: string; endereco?: string; contato_nome?: string; telefone?: string } | null
}

interface Item { id: string; descricao: string; quantidade: number; unidade: string; preco_unitario: number }

const STATUS = [
  { id: 'rascunho', label: '📝 Rascunho', ativo: 'bg-gray-800 text-white border-gray-800', inativo: 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50' },
  { id: 'enviado', label: '📤 Enviado', ativo: 'bg-blue-600 text-white border-blue-600', inativo: 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50' },
  { id: 'analise', label: '👁 Visualizado', ativo: 'bg-amber-500 text-white border-amber-500', inativo: 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50' },
  { id: 'aprovado', label: '✅ Aprovado', ativo: 'bg-green-600 text-white border-green-600', inativo: 'bg-white text-green-700 border-green-200 hover:bg-green-50' },
  { id: 'recusado', label: '❌ Recusado', ativo: 'bg-red-600 text-white border-red-600', inativo: 'bg-white text-red-700 border-red-200 hover:bg-red-50' },
]

const th = 'border border-gray-300 px-3 py-2 font-bold text-gray-700 uppercase tracking-wider text-xs'
const td = 'border border-gray-300 px-3 py-2'
const tituloSecao = 'text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-1 mb-3'
const botao = 'bg-white border border-gray-300 text-gray-700 px-3 py-2 rounded-lg text-sm font-bold hover:bg-gray-50 transition'

export default function OrcamentoDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter()
  const { id } = use(params)
  const empresa = useEmpresa()
  const [carregando, setCarregando] = useState(true)
  const [orcamento, setOrcamento] = useState<Orcamento | null>(null)
  const [itens, setItens] = useState<Item[]>([])
  const [visitaVinculada, setVisitaVinculada] = useState<{ id: string; status: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    async function carregar() {
      const [{ data: orc, error }, { data: itensData }, { data: visita }] = await Promise.all([
        supabase.from('orcamentos').select('*, clientes(*)').eq('id', id).single(),
        supabase.from('orcamento_itens').select('*').eq('orcamento_id', id).order('created_at'),
        supabase.from('visitas').select('id, status').eq('orcamento_id', id).limit(1).maybeSingle(),
      ])
      if (error) toast.error('Erro ao carregar o orçamento.')
      setOrcamento(orc as Orcamento | null)
      setItens((itensData as Item[]) || [])
      setVisitaVinculada(visita)
      setCarregando(false)
    }
    carregar()
  }, [id])

  if (carregando) return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500 font-medium">Carregando orçamento...</div>
  if (!orcamento) return <div className="p-10 text-center text-gray-700">Orçamento não encontrado. <Link href="/orcamentos" className="underline">Voltar</Link></div>

  const orc = orcamento
  const df = orc.dados_financeiros || {}
  const fin = df.totaisCalculados || {}
  const servicos = df.servicos || []
  const condicoes: Condicoes = { ...condicoesPadrao(empresa), ...(df.condicoes || {}) }
  const assinatura = df.assinatura_cliente
  const codigo = codigoOrcamento(orc.id)
  const validade = new Date(orc.created_at)
  validade.setDate(validade.getDate() + condicoes.validadeDias)
  const expirada = ['rascunho', 'enviado', 'analise'].includes(orc.status) && validade < new Date()

  // ─── Ações ───
  async function alterarStatus(novo: string) {
    setOcupado(true)
    const { error } = await supabase.from('orcamentos').update({ status: novo }).eq('id', id)
    setOcupado(false)
    if (error) { toast.error('Erro ao atualizar status.'); return }
    setOrcamento({ ...orc, status: novo })
  }

  const linkProposta = () => `${window.location.origin}/proposta/${id}`
  const marcarEnviado = async () => { if (orc.status === 'rascunho') await alterarStatus('enviado') }

  async function copiarLink() {
    await navigator.clipboard.writeText(linkProposta())
    await marcarEnviado()
    toast.success('Link copiado! Cole na conversa com o cliente.')
  }

  async function enviarWhatsApp() {
    const tel = (orc.clientes?.telefone || '').replace(/\D/g, '')
    const saudacao = orc.clientes?.contato_nome ? `Olá, ${orc.clientes.contato_nome}!` : 'Olá!'
    const msg = `${saudacao} Segue a proposta da ${empresa.nome_empresa} para *${orc.titulo}* (${formatarMoeda(fin.totalGeral)}).\n\nVocê pode ver os detalhes e aprovar online por aqui:\n${linkProposta()}`
    window.open(`https://wa.me/${tel ? '55' + tel : ''}?text=${encodeURIComponent(msg)}`, '_blank')
    await marcarEnviado()
  }

  function copiarCotacao() {
    if (itens.length === 0) { toast.error('Não há materiais para cotar.'); return }
    const linhas = itens.map((it, i) => `${i + 1}. ${it.descricao} — ${it.quantidade} ${it.unidade}`).join('\n')
    navigator.clipboard.writeText(`*Cotação de materiais — ${empresa.nome_empresa}*\nRef.: ${orc.titulo}\n\nOlá! Gostaria de cotar os itens abaixo:\n\n${linhas}\n\nFico no aguardo dos valores e do prazo de entrega. Obrigado!`)
    toast.success('Lista copiada! É só colar no WhatsApp do fornecedor.')
  }

  async function excluir() {
    if (visitaVinculada) { toast.error('Este orçamento já tem uma OS vinculada e não pode ser excluído.'); return }
    if (!confirm(`Excluir o orçamento "${orc.titulo}"? Esta ação não pode ser desfeita.`)) return
    setOcupado(true)
    await supabase.from('orcamento_itens').delete().eq('orcamento_id', id)
    const { error } = await supabase.from('orcamentos').delete().eq('id', id)
    setOcupado(false)
    if (error) { toast.error('Não foi possível excluir.'); return }
    toast.success('Orçamento excluído.')
    router.push('/orcamentos')
  }

  async function gerarOS() {
    if (visitaVinculada) { router.push(`/visitas/${visitaVinculada.id}`); return }
    setOcupado(true)
    const listaServico = [
      ...servicos.map(s => `• ${s.descricao} (${s.quantidade} ${s.unidade})`),
      ...itens.map(i => `• Material: ${i.descricao} (${i.quantidade} ${i.unidade})`),
    ].join('\n')
    const { data, error } = await supabase.from('visitas').insert([{
      cliente_id: orc.cliente_id,
      orcamento_id: orc.id,
      status: 'agendada',
      modalidade: 'planejada',
      data_agendada: hojeISO(),
      tecnico_nome: empresa.responsavel_nome,
      tecnico_crea: empresa.responsavel_registro,
      dados_vistoria: {
        itens: [], fotosGerais: [], tempo_acumulado: 0, ultimo_play: null,
        resumo: `Serviço do orçamento ${codigo}: ${orc.titulo}\n\nEscopo:\n${orc.escopo || '-'}${listaServico ? `\n\nPrevisto:\n${listaServico}` : ''}`,
      },
    }]).select('id').single()
    setOcupado(false)
    if (error || !data) { toast.error('Erro ao criar a ordem de serviço.'); return }
    toast.success('Ordem de serviço criada! Ajuste a data na agenda se precisar.')
    router.push(`/visitas/${data.id}`)
  }

  // Numeração dinâmica das seções da folha
  let secao = 0
  const proxima = () => ++secao

  return (
    <div className="min-h-screen bg-gray-200 py-6 print:py-0 print:bg-white text-gray-900">

      {/* ── PAINEL (não sai na impressão) ── */}
      <div className="max-w-[21cm] mx-auto mb-6 px-4 md:px-0 print:hidden space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3 bg-white rounded-xl shadow-sm border border-gray-300 p-4">
          <Link href="/orcamentos" className="text-sm font-bold text-gray-600 hover:text-gray-900 transition">← Orçamentos</Link>
          <div className="flex flex-wrap gap-2">
            <Link href={`/orcamentos/${id}/editar`} className={botao}>✏️ Editar</Link>
            <Link href={`/orcamentos/novo?duplicar=${id}`} className={botao}>⧉ Duplicar</Link>
            {itens.length > 0 && <button onClick={copiarCotacao} className={botao}>📋 Cotar materiais</button>}
            <button onClick={() => window.print()} className="bg-gray-900 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-gray-800 transition">🖨️ PDF</button>
            <button onClick={excluir} disabled={ocupado} title="Excluir orçamento" className="px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-red-600 hover:bg-red-50 transition">🗑️</button>
          </div>
        </div>

        {/* Enviar ao cliente */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-300 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-black text-gray-900 text-sm uppercase tracking-widest">Enviar ao cliente</h2>
            <p className="text-xs text-gray-500 mt-1">
              O cliente abre o link, vê a proposta e aprova online. O status atualiza sozinho.
              {orc.visualizado_em && <span className="block text-blue-700 font-semibold mt-1">👁 Cliente abriu em {formatarData(orc.visualizado_em)}</span>}
              {assinatura && <span className="block text-green-700 font-semibold mt-1">✍️ Aceita por {assinatura.nome} em {formatarData(assinatura.data)}</span>}
              {expirada && <span className="block text-amber-700 font-semibold mt-1">⏰ Validade vencida em {formatarData(validade.toISOString())}. Edite ou duplique para renovar.</span>}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <a href={`/proposta/${id}`} target="_blank" className={botao}>👁 Ver</a>
            <button onClick={copiarLink} className={botao}>🔗 Link</button>
            <button onClick={enviarWhatsApp} className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-green-700 transition">WhatsApp</button>
          </div>
        </div>

        {/* Status */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-300 p-5">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-black text-gray-900 text-sm uppercase tracking-widest">Andamento</h2>
              <p className="text-xs text-gray-500 mt-1">Ajuste manualmente se o cliente respondeu por fora do link.</p>
            </div>
            {orc.status === 'aprovado' && (
              <button onClick={gerarOS} disabled={ocupado} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition disabled:opacity-60">
                {visitaVinculada ? `🛠️ Abrir ${codigoOS(visitaVinculada.id)}` : ocupado ? 'Criando OS...' : '🛠️ Gerar ordem de serviço'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {STATUS.map(s => (
              <button key={s.id} onClick={() => alterarStatus(s.id)} disabled={ocupado || orc.status === s.id}
                className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider border transition ${orc.status === s.id ? s.ativo : s.inativo}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── FOLHA A4 ── */}
      <div className="max-w-[21cm] mx-auto bg-white p-10 md:p-14 shadow-xl print:shadow-none print:p-0 print:max-w-full">
        <header className="border-b-2 border-gray-900 pb-6 mb-8 flex justify-between items-end gap-6">
          <div>
            <h1 className="text-3xl font-black tracking-tight uppercase">Proposta comercial</h1>
            <p className="text-sm font-bold text-gray-500 mt-1">Ref.: {orc.titulo}</p>
          </div>
          <div className="text-right shrink-0">
            <Image src="/logo_eng_slengman.svg" alt={empresa.nome_empresa} width={180} height={45} className="object-contain ml-auto mb-2" />
            <p className="text-xs font-medium text-gray-500 font-mono">{codigo}</p>
            <p className="text-xs text-gray-500">Emissão: {formatarData(orc.created_at)} · Válida até {formatarData(validade.toISOString())}</p>
          </div>
        </header>

        <section className="mb-8 break-inside-avoid">
          <h3 className={tituloSecao}>{proxima()}. Dados do cliente</h3>
          <div className="grid grid-cols-2 gap-y-2 gap-x-6 text-sm">
            <p><span className="text-gray-500 text-xs uppercase mr-2">Cliente:</span><strong>{orc.clientes?.nome}</strong></p>
            <p><span className="text-gray-500 text-xs uppercase mr-2">CNPJ/CPF:</span>{orc.clientes?.documento || '—'}</p>
            <p className="col-span-2"><span className="text-gray-500 text-xs uppercase mr-2">Endereço:</span>{orc.clientes?.endereco || '—'}</p>
            <p><span className="text-gray-500 text-xs uppercase mr-2">Contato:</span>{orc.clientes?.contato_nome || '—'}</p>
            <p><span className="text-gray-500 text-xs uppercase mr-2">Telefone:</span>{orc.clientes?.telefone || '—'}</p>
          </div>
        </section>

        <section className="mb-8">
          <h3 className={tituloSecao}>{proxima()}. Escopo do serviço</h3>
          <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{orc.escopo || 'Escopo a ser detalhado com o cliente.'}</div>
        </section>

        {servicos.length > 0 && (
          <section className="mb-8 break-inside-avoid">
            <h3 className={tituloSecao}>{proxima()}. Serviços</h3>
            <table className="w-full text-sm text-left border-collapse border border-gray-300">
              <thead className="bg-gray-100"><tr>
                <th className={th}>Serviço</th><th className={`${th} w-24 text-center`}>Qtd</th>
                <th className={`${th} w-28 text-right`}>Unitário</th><th className={`${th} w-32 text-right`}>Total</th>
              </tr></thead>
              <tbody>
                {servicos.map((s, i) => (
                  <tr key={i}>
                    <td className={td}>{s.descricao}</td>
                    <td className={`${td} text-center`}>{s.quantidade} {s.unidade}</td>
                    <td className={`${td} text-right`}>{formatarMoeda(s.preco)}</td>
                    <td className={`${td} text-right font-medium`}>{formatarMoeda(s.quantidade * s.preco)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {itens.length > 0 && (
          <section className="mb-8 break-inside-avoid">
            <h3 className={tituloSecao}>{proxima()}. Materiais previstos</h3>
            <table className="w-full text-sm text-left border-collapse border border-gray-300">
              <thead className="bg-gray-100"><tr>
                <th className={th}>Item</th><th className={`${th} w-24 text-center`}>Qtd</th>
                <th className={`${th} w-28 text-right`}>Unitário</th><th className={`${th} w-32 text-right`}>Total</th>
              </tr></thead>
              <tbody>
                {itens.map((it, i) => (
                  <tr key={it.id}>
                    <td className={td}>{i + 1}. {it.descricao}</td>
                    <td className={`${td} text-center`}>{it.quantidade} {it.unidade}</td>
                    <td className={`${td} text-right`}>{formatarMoeda(it.preco_unitario)}</td>
                    <td className={`${td} text-right font-medium`}>{formatarMoeda(it.quantidade * it.preco_unitario)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="mb-8 break-inside-avoid">
          <h3 className={tituloSecao}>{proxima()}. Investimento</h3>
          <table className="w-full text-sm text-left border-collapse border border-gray-300">
            <tbody>
              {(fin.subtotalMaoDeObra || 0) > 0 && (
                <tr><td className={td}>Mão de obra especializada{df.horasEstimadas ? ` (${df.horasEstimadas} h)` : ''}</td><td className={`${td} w-44 text-right`}>{formatarMoeda(fin.subtotalMaoDeObra)}</td></tr>
              )}
              {(fin.totalServicos || 0) > 0 && <tr><td className={td}>Serviços</td><td className={`${td} text-right`}>{formatarMoeda(fin.totalServicos)}</td></tr>}
              {(fin.totalAcrescimos || 0) > 0 && <tr><td className={td}>Adicionais técnicos / riscos operacionais</td><td className={`${td} text-right`}>{formatarMoeda(fin.totalAcrescimos)}</td></tr>}
              {(fin.totalMateriais || 0) > 0 && <tr><td className={td}>Fornecimento de materiais</td><td className={`${td} text-right`}>{formatarMoeda(fin.totalMateriais)}</td></tr>}
              {(fin.totalCustosOp || 0) > 0 && <tr><td className={td}>Mobilização e logística</td><td className={`${td} text-right`}>{formatarMoeda(fin.totalCustosOp)}</td></tr>}
              {(fin.valorDescontado || 0) > 0 && <tr><td className={`${td} font-bold text-green-800`}>Desconto comercial</td><td className={`${td} text-right font-bold text-green-700`}>− {formatarMoeda(fin.valorDescontado)}</td></tr>}
            </tbody>
            <tfoot className="bg-gray-900 text-white">
              <tr>
                <td className="border border-gray-900 px-3 py-3 font-black uppercase tracking-wider">Valor total</td>
                <td className="border border-gray-900 px-3 py-3 font-black text-right text-xl">{formatarMoeda(fin.totalGeral)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="mb-10 bg-gray-50 border border-gray-200 p-5 rounded-lg text-xs text-gray-700 space-y-2 break-inside-avoid print:bg-white print:border-gray-400">
          <p><strong className="text-gray-900">Validade:</strong> {condicoes.validadeDias} dias a partir da emissão.</p>
          <p><strong className="text-gray-900">Pagamento:</strong> {condicoes.pagamento}</p>
          <p><strong className="text-gray-900">Prazo de execução:</strong> {condicoes.prazoExecucao}</p>
          <p><strong className="text-gray-900">Garantia:</strong> {condicoes.garantia}</p>
          {condicoes.observacoes && <p className="whitespace-pre-wrap"><strong className="text-gray-900">Observações:</strong> {condicoes.observacoes}</p>}
        </section>

        <footer className="mt-24 flex justify-between gap-10 text-center break-inside-avoid">
          <div className="w-64 border-t border-gray-900 pt-2">
            <p className="text-sm font-bold">{empresa.responsavel_nome}</p>
            <p className="text-xs text-gray-500 uppercase mt-0.5">{empresa.nome_empresa}{empresa.responsavel_registro && ` · ${empresa.responsavel_registro}`}</p>
          </div>
          <div className="w-64 border-t border-gray-900 pt-2">
            <p className="text-sm font-bold">{assinatura?.nome || orc.clientes?.nome || 'Cliente'}</p>
            <p className="text-xs text-gray-500 uppercase mt-0.5">{assinatura ? `Aceite eletrônico em ${formatarData(assinatura.data)}` : 'De acordo / aceite da proposta'}</p>
          </div>
        </footer>
      </div>
    </div>
  )
}
