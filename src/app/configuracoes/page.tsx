'use client'
// src/app/configuracoes/page.tsx
// Dados da empresa que aparecem em laudos, propostas e cobranças.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { carregarEmpresa, EMPRESA_PADRAO, type Empresa } from '@/lib/empresa'
import AppHeader from '@/components/AppHeader'

type Campo = {
  chave: keyof Empresa
  label: string
  placeholder?: string
  tipo?: 'text' | 'number' | 'textarea'
  largura?: 'full'
}

const SECOES: { titulo: string; descricao: string; campos: Campo[] }[] = [
  {
    titulo: 'Empresa',
    descricao: 'Cabeçalho dos laudos e das propostas.',
    campos: [
      { chave: 'nome_empresa', label: 'Nome da empresa *', placeholder: 'Slengman Engenharia', largura: 'full' },
      { chave: 'cnpj', label: 'CNPJ', placeholder: '00.000.000/0001-00' },
      { chave: 'telefone', label: 'Telefone / WhatsApp', placeholder: '(11) 99999-9999' },
      { chave: 'email', label: 'E-mail', placeholder: 'contato@empresa.com.br' },
      { chave: 'endereco', label: 'Endereço', placeholder: 'Cidade - UF' },
    ],
  },
  {
    titulo: 'Responsável técnico',
    descricao: 'Preenchido automaticamente nas novas visitas e na assinatura dos laudos.',
    campos: [
      { chave: 'responsavel_nome', label: 'Nome *', placeholder: 'Jefferson Slengman' },
      { chave: 'responsavel_registro', label: 'CREA / Registro', placeholder: 'CREA-SP 000000000' },
    ],
  },
  {
    titulo: 'Comercial e cobrança',
    descricao: 'Valores padrão usados em orçamentos, propostas e no RAT.',
    campos: [
      { chave: 'valor_hora_padrao', label: 'Valor da hora técnica (R$)', tipo: 'number' },
      { chave: 'validade_proposta_dias', label: 'Validade da proposta (dias)', tipo: 'number' },
      { chave: 'chave_pix', label: 'Chave PIX', placeholder: 'CNPJ, e-mail ou telefone' },
      { chave: 'condicao_pagamento', label: 'Condição de pagamento padrão' },
      { chave: 'garantia_texto', label: 'Texto de garantia', tipo: 'textarea', largura: 'full' },
    ],
  },
]

export default function ConfiguracoesPage() {
  const [form, setForm] = useState<Empresa>(EMPRESA_PADRAO)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [tabelaExiste, setTabelaExiste] = useState(true)

  useEffect(() => {
    carregarEmpresa().then(({ empresa, tabelaExiste }) => {
      setForm(empresa)
      setTabelaExiste(tabelaExiste)
      setCarregando(false)
    })
  }, [])

  const atualizar = (chave: keyof Empresa, valor: string, tipo?: Campo['tipo']) =>
    setForm(prev => ({ ...prev, [chave]: tipo === 'number' ? Number(valor) : valor }))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nome_empresa.trim() || !form.responsavel_nome.trim()) {
      toast.error('Nome da empresa e do responsável são obrigatórios.')
      return
    }
    setSalvando(true)
    const { error } = await supabase
      .from('configuracoes')
      .upsert({ id: 1, ...form, atualizado_em: new Date().toISOString() })
    setSalvando(false)
    if (error) {
      toast.error('Não foi possível salvar. A migration do banco já foi aplicada?')
      return
    }
    toast.success('Configurações salvas!')
  }

  const inputClasse =
    'w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-gray-900 focus:bg-white transition'

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <AppHeader />

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Configurações</h1>
          <p className="text-sm text-gray-500">Esses dados aparecem nos documentos enviados aos clientes.</p>
        </div>

        {!tabelaExiste && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm">
            <p className="font-semibold">Banco de dados desatualizado</p>
            <p className="mt-1">
              Rode o arquivo <code className="bg-amber-100 px-1 rounded">supabase/migrations/20261207000000_fluxo_completo.sql</code> no
              SQL Editor do Supabase para poder salvar. Enquanto isso, os documentos usam os valores abaixo.
            </p>
          </div>
        )}

        {carregando ? (
          <div className="text-center text-sm text-gray-400 py-10">Carregando...</div>
        ) : (
          <form onSubmit={salvar} className="space-y-6">
            {SECOES.map(secao => (
              <section key={secao.titulo} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
                <h2 className="text-sm font-bold text-gray-900">{secao.titulo}</h2>
                <p className="text-xs text-gray-500 mb-5">{secao.descricao}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {secao.campos.map(campo => (
                    <div key={campo.chave} className={campo.largura === 'full' ? 'md:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-gray-600 mb-1.5">{campo.label}</label>
                      {campo.tipo === 'textarea' ? (
                        <textarea
                          rows={2}
                          value={String(form[campo.chave] ?? '')}
                          onChange={e => atualizar(campo.chave, e.target.value)}
                          className={`${inputClasse} resize-none`}
                        />
                      ) : (
                        <input
                          type={campo.tipo ?? 'text'}
                          min={campo.tipo === 'number' ? 0 : undefined}
                          value={String(form[campo.chave] ?? '')}
                          placeholder={campo.placeholder}
                          onChange={e => atualizar(campo.chave, e.target.value, campo.tipo)}
                          className={inputClasse}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={salvando}
                className="bg-gray-900 text-white px-6 py-2.5 rounded-lg text-sm font-bold hover:bg-gray-800 transition disabled:opacity-50 shadow-sm"
              >
                {salvando ? 'Salvando...' : 'Salvar configurações'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  )
}
