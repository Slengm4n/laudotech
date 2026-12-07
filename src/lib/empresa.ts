'use client'
// src/lib/empresa.ts
// Dados da empresa usados em laudos, propostas e PDFs.
// Ficam na tabela `configuracoes` (linha única, id = 1). Se a tabela ainda não
// existir (migration não rodada), o sistema usa os valores padrão abaixo.

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export interface Empresa {
  nome_empresa: string
  cnpj: string
  telefone: string
  email: string
  endereco: string
  responsavel_nome: string
  responsavel_registro: string
  chave_pix: string
  condicao_pagamento: string
  validade_proposta_dias: number
  garantia_texto: string
  valor_hora_padrao: number
}

export const EMPRESA_PADRAO: Empresa = {
  nome_empresa: 'Slengman Engenharia',
  cnpj: '',
  telefone: '',
  email: '',
  endereco: '',
  responsavel_nome: 'Jefferson Slengman',
  responsavel_registro: '',
  chave_pix: '',
  condicao_pagamento: 'À vista na conclusão do serviço',
  validade_proposta_dias: 15,
  garantia_texto: '90 dias sobre a mão de obra executada (não cobre mau uso ou picos de tensão).',
  valor_hora_padrao: 150,
}

/** Mescla o que veio do banco com o padrão, ignorando campos nulos/vazios. */
export function mesclarEmpresa(dados?: Partial<Empresa> | null): Empresa {
  const resultado = { ...EMPRESA_PADRAO }
  if (!dados) return resultado
  for (const chave of Object.keys(EMPRESA_PADRAO) as (keyof Empresa)[]) {
    const valor = dados[chave]
    if (valor !== null && valor !== undefined && valor !== '') {
      ;(resultado as Record<string, unknown>)[chave] = valor
    }
  }
  return resultado
}

export async function carregarEmpresa(): Promise<{ empresa: Empresa; tabelaExiste: boolean }> {
  const { data, error } = await supabase.from('configuracoes').select('*').eq('id', 1).maybeSingle()
  if (error) return { empresa: EMPRESA_PADRAO, tabelaExiste: false }
  return { empresa: mesclarEmpresa(data), tabelaExiste: true }
}

export function useEmpresa() {
  const [empresa, setEmpresa] = useState<Empresa>(EMPRESA_PADRAO)
  useEffect(() => {
    carregarEmpresa().then(r => setEmpresa(r.empresa))
  }, [])
  return empresa
}
