'use client'
// src/app/proposta/[id]/page.tsx
// Página PÚBLICA (sem login) que o cliente recebe por link para ver e aprovar a proposta.
// Os dados vêm das funções `proposta_publica` / `responder_proposta` do banco
// (security definer), que expõem só esta proposta — nunca as tabelas inteiras.

import { useState, useEffect, use } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { mesclarEmpresa, type Empresa } from '@/lib/empresa'
import { codigoOrcamento, formatarData, formatarMoeda } from '@/lib/format'
import { condicoesPadrao, type Condicoes, type Totais } from '@/lib/orcamento'

interface Proposta {
  orcamento: {
    id: string
    titulo: string
    escopo?: string
    status: string
    created_at: string
    respondido_em?: string
    totais?: Partial<Totais> | null
    horasEstimadas?: number | null
    servicos?: { descricao: string; quantidade: number; unidade: string; preco: number }[]
    condicoes?: Partial<Condicoes> | null
    assinatura?: { nome: string; data: string } | null
  }
  cliente: { nome?: string }
  itens: { descricao: string; quantidade: number; unidade: string; preco_unitario: number }[]
  empresa: Empresa
}

const AGUARDANDO = ['rascunho', 'enviado', 'analise']

export default function PropostaPublicaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [carregando, setCarregando] = useState(true)
  const [proposta, setProposta] = useState<Proposta | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [nome, setNome] = useState('')
  const [processando, setProcessando] = useState(false)

  useEffect(() => {
    async function carregar() {
      const { data, error } = await supabase.rpc('proposta_publica', { p_id: id })
      if (error) console.error(error)
      if (data) setProposta({ ...(data as Proposta), empresa: mesclarEmpresa((data as Proposta).empresa) })
      setCarregando(false)
    }
    carregar()
  }, [id])

  async function responder(aprovar: boolean) {
    if (aprovar && nome.trim().length < 3) {
      toast.error('Digite seu nome completo para confirmar a aprovação.')
      return
    }
    if (!aprovar && !confirm('Tem certeza que deseja recusar esta proposta?')) return

    setProcessando(true)
    const { data, error } = await supabase.rpc('responder_proposta', { p_id: id, p_aprovar: aprovar, p_nome: aprovar ? nome.trim() : null })
    setProcessando(false)

    if (error || !data) {
      toast.error('Não foi possível registrar sua resposta. Esta proposta pode já ter sido respondida.')
      return
    }
    setProposta(p => p && ({
      ...p,
      orcamento: {
        ...p.orcamento,
        status: aprovar ? 'aprovado' : 'recusado',
        assinatura: aprovar ? { nome: nome.trim(), data: new Date().toISOString() } : p.orcamento.assinatura,
      },
    }))
    setConfirmando(false)
    toast.success(aprovar ? 'Proposta aprovada! Entraremos em contato.' : 'Resposta registrada.')
  }

  if (carregando) return <div className="min-h-screen flex items-center justify-center bg-gray-100 text-gray-500 font-medium">Carregando proposta...</div>
  if (!proposta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
        <div className="bg-white rounded-2xl p-8 text-center max-w-sm shadow">
          <p className="text-3xl mb-3">📄</p>
          <p className="font-semibold text-gray-900">Proposta indisponível</p>
          <p className="text-sm text-gray-500 mt-1">O link pode estar incorreto ou a proposta foi removida.</p>
        </div>
      </div>
    )
  }

  const { orcamento: orc, cliente, itens, empresa } = proposta
  const fin = orc.totais || {}
  const servicos = orc.servicos || []
  const condicoes: Condicoes = { ...condicoesPadrao(empresa), ...(orc.condicoes || {}) }
  const validade = new Date(orc.created_at)
  validade.setDate(validade.getDate() + condicoes.validadeDias)
  const expirada = AGUARDANDO.includes(orc.status) && validade < new Date()
  const podeResponder = AGUARDANDO.includes(orc.status) && !expirada
  const contato = [empresa.telefone, empresa.email].filter(Boolean).join(' · ')

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4 sm:py-12 text-gray-900">
      <div className="max-w-3xl mx-auto bg-white shadow-2xl rounded-2xl overflow-hidden border border-gray-200">

        {/* CABEÇALHO */}
        <div className="bg-white px-6 pt-8 pb-6 text-center border-b border-gray-200">
          <Image src="/logo_eng_slengman.svg" alt={empresa.nome_empresa} width={240} height={60} className="mx-auto object-contain" priority />
          <p className="text-gray-500 text-sm font-medium mt-3">Proposta comercial</p>
          <div className="mt-3 inline-block bg-gray-100 rounded-lg px-4 py-1.5 text-xs text-gray-600 font-medium">
            {codigoOrcamento(orc.id)} · Emitida em {formatarData(orc.created_at)} · Válida até {formatarData(validade.toISOString())}
          </div>
        </div>

        {/* STATUS */}
        {orc.status === 'aprovado' && (
          <div className="bg-green-50 border-b border-green-200 p-5 text-center">
            <span className="text-3xl block mb-1">✅</span>
            <h2 className="font-bold text-green-800">Proposta aprovada</h2>
            {orc.assinatura && (
              <p className="text-sm text-green-700 mt-1">Aceite eletrônico de <strong>{orc.assinatura.nome}</strong> em {formatarData(orc.assinatura.data)}.</p>
            )}
            <p className="text-sm text-green-600 mt-1">Nossa equipe entrará em contato para agendar a execução.</p>
          </div>
        )}
        {orc.status === 'recusado' && (
          <div className="bg-red-50 border-b border-red-200 p-5 text-center">
            <h2 className="font-bold text-red-800">Proposta recusada</h2>
            <p className="text-sm text-red-600 mt-1">Agradecemos a oportunidade. Qualquer dúvida, estamos à disposição.</p>
          </div>
        )}
        {expirada && (
          <div className="bg-amber-50 border-b border-amber-200 p-5 text-center">
            <h2 className="font-bold text-amber-800">Proposta expirada</h2>
            <p className="text-sm text-amber-700 mt-1">O prazo de validade terminou. Fale conosco para receber uma proposta atualizada.</p>
          </div>
        )}

        <div className="p-6 md:p-10 space-y-10">
          <div>
            <p className="text-gray-500 text-sm mb-1">Olá, <strong className="text-gray-900">{cliente.nome}</strong>!</p>
            <p className="text-gray-700 text-sm leading-relaxed">
              Apresentamos nossa proposta técnica e comercial referente a <strong className="text-gray-900">{orc.titulo}</strong>.
            </p>
          </div>

          <section>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-2 mb-4">Escopo do serviço</h3>
            <div className="bg-gray-50 p-5 rounded-xl border border-gray-100 text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
              {orc.escopo || 'Escopo a ser detalhado com o cliente.'}
            </div>
          </section>

          {servicos.length > 0 && (
            <section>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-2 mb-4">Serviços</h3>
              <ul className="divide-y divide-gray-100 text-sm">
                {servicos.map((sv, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2">
                    <span className="text-gray-700">{sv.descricao} <span className="text-gray-400">· {sv.quantidade} {sv.unidade}</span></span>
                    <span className="font-medium shrink-0">{formatarMoeda(sv.quantidade * sv.preco)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {itens.length > 0 && (
            <section>
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-2 mb-4">Materiais previstos</h3>
              <ul className="divide-y divide-gray-100 text-sm">
                {itens.map((item, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2">
                    <span className="text-gray-700">{item.descricao} <span className="text-gray-400">· {item.quantidade} {item.unidade}</span></span>
                    <span className="font-medium shrink-0">{formatarMoeda(item.quantidade * item.preco_unitario)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-2 mb-4">Investimento</h3>
            <div className="space-y-3 text-sm">
              {((fin.subtotalMaoDeObra || 0) + (fin.totalServicos || 0)) > 0 && (
                <div className="flex justify-between text-gray-600"><span>Mão de obra e serviços</span><span className="font-medium">{formatarMoeda((fin.subtotalMaoDeObra || 0) + (fin.totalServicos || 0))}</span></div>
              )}
              {((fin.totalAcrescimos || 0) + (fin.totalCustosOp || 0)) > 0 && (
                <div className="flex justify-between text-gray-600"><span>Adicionais e logística</span><span className="font-medium">{formatarMoeda((fin.totalAcrescimos || 0) + (fin.totalCustosOp || 0))}</span></div>
              )}
              {(fin.totalMateriais || 0) > 0 && (
                <div className="flex justify-between text-gray-600"><span>Fornecimento de materiais</span><span className="font-medium">{formatarMoeda(fin.totalMateriais)}</span></div>
              )}
              {(fin.valorDescontado || 0) > 0 && (
                <div className="flex justify-between text-green-600 font-medium pt-2"><span>Desconto</span><span>- {formatarMoeda(fin.valorDescontado)}</span></div>
              )}
            </div>
            <div className="mt-6 pt-6 border-t border-gray-200 flex justify-between items-end">
              <span className="text-xs uppercase text-gray-500 font-bold tracking-wider">Total da proposta</span>
              <span className="text-3xl font-black">{formatarMoeda(fin.totalGeral)}</span>
            </div>
          </section>

          <section className="bg-gray-50 rounded-xl p-5 border border-gray-200 text-xs text-gray-600 space-y-2">
            <p><span className="font-bold text-gray-900">Validade:</span> {condicoes.validadeDias} dias a partir da emissão.</p>
            <p><span className="font-bold text-gray-900">Pagamento:</span> {condicoes.pagamento}</p>
            <p><span className="font-bold text-gray-900">Prazo de execução:</span> {condicoes.prazoExecucao}</p>
            <p><span className="font-bold text-gray-900">Garantia:</span> {condicoes.garantia}</p>
            {condicoes.observacoes && <p className="whitespace-pre-wrap"><span className="font-bold text-gray-900">Observações:</span> {condicoes.observacoes}</p>}
          </section>
        </div>

        {/* AÇÕES DO CLIENTE */}
        {podeResponder && !confirmando && (
          <div className="bg-gray-50 p-6 border-t border-gray-200 flex flex-col-reverse sm:flex-row gap-3 justify-center">
            <button onClick={() => responder(false)} disabled={processando} className="w-full sm:w-auto px-6 py-3.5 bg-white border border-gray-300 text-gray-700 font-bold rounded-xl hover:bg-gray-100 transition">
              Recusar
            </button>
            <button onClick={() => setConfirmando(true)} disabled={processando} className="w-full sm:w-auto px-8 py-3.5 bg-green-600 text-white font-black uppercase tracking-wider rounded-xl hover:bg-green-700 transition shadow-lg shadow-green-600/30">
              Aprovar proposta
            </button>
          </div>
        )}

        {confirmando && (
          <div className="bg-green-50 p-6 md:p-10 border-t border-green-200">
            <h3 className="text-lg font-black text-green-900 mb-2">Confirmação de aceite</h3>
            <p className="text-sm text-green-700 mb-6">
              Para aprovar esta proposta de <strong>{formatarMoeda(fin.totalGeral)}</strong>, confirme seu nome completo:
            </p>
            <input
              type="text"
              value={nome}
              autoFocus
              onChange={e => setNome(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && responder(true)}
              placeholder="Seu nome completo"
              className="w-full bg-white border border-green-300 rounded-xl px-4 py-3 text-base outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/20 transition mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setConfirmando(false)} className="px-5 py-3 text-sm font-bold text-green-700 hover:bg-green-100 rounded-lg transition">Cancelar</button>
              <button onClick={() => responder(true)} disabled={processando} className="flex-1 bg-green-700 text-white font-bold rounded-xl hover:bg-green-800 transition py-3">
                {processando ? 'Registrando...' : '✍️ Confirmar aprovação'}
              </button>
            </div>
            <p className="text-[11px] text-green-700/70 mt-4 text-center">Ao confirmar, você concorda com o escopo e os valores acima. Seu nome, a data e a hora do aceite ficam registrados.</p>
          </div>
        )}

        <div className="px-6 py-4 border-t border-gray-100 text-center text-[11px] text-gray-400">
          {empresa.nome_empresa}{empresa.cnpj && ` · CNPJ ${empresa.cnpj}`}{contato && ` · ${contato}`}
        </div>
      </div>
    </div>
  )
}
