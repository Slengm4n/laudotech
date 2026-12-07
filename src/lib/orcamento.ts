// src/lib/orcamento.ts
// Núcleo do orçamento: tipos, motor de cálculo e conversão de/para o banco.
// Usado pelo formulário (novo/editar/duplicar), pelo detalhe e pela proposta pública,
// para que o valor seja calculado sempre do mesmo jeito.

import type { Empresa } from './empresa'

// ─── Tipos do formulário (strings permitem campo vazio enquanto digita) ───
export type NumeroCampo = number | string

export interface MaterialForm {
  id: string
  descricao: string
  quantidade: NumeroCampo
  unidade: string
  custo: NumeroCampo // preço de custo unitário (o cliente vê custo × (1 + margem))
}

export interface ServicoForm {
  id: string
  descricao: string
  quantidade: NumeroCampo
  unidade: string
  preco: NumeroCampo // preço de venda unitário
}

export interface Condicoes {
  validadeDias: number
  pagamento: string
  prazoExecucao: string
  garantia: string
  observacoes: string
}

export interface OrcamentoForm {
  clienteId: string
  titulo: string
  escopo: string
  valorHora: NumeroCampo
  horasEstimadas: NumeroCampo
  servicos: ServicoForm[]
  materiais: MaterialForm[]
  margemMateriais: NumeroCampo // %
  custosOp: { deslocamento: NumeroCampo; alimentacao: NumeroCampo; hospedagem: NumeroCampo }
  adicionais: { altura: boolean; insalubridade: boolean; urgencia: boolean }
  desconto: { tipo: 'porcentagem' | 'valor'; valor: NumeroCampo }
  condicoes: Condicoes
}

export interface Totais {
  subtotalMaoDeObra: number   // horas × valor/hora
  totalServicos: number       // serviços por unidade
  totalAcrescimos: number     // adicionais de risco sobre (mão de obra + serviços)
  custoMateriais: number      // quanto a empresa paga
  totalMateriais: number      // quanto o cliente paga (com margem)
  lucroMateriais: number
  totalCustosOp: number
  baseCalculo: number
  valorDescontado: number
  totalGeral: number
}

export const ADICIONAIS = [
  { chave: 'altura', label: 'Trabalho em altura NR-35', percentual: 0.3 },
  { chave: 'insalubridade', label: 'Insalubridade', percentual: 0.2 },
  { chave: 'urgencia', label: 'Urgência', percentual: 0.5 },
] as const

export const UNIDADES = ['un', 'm', 'm²', 'kg', 'cx', 'rl', 'pç', 'cj', 'pt', 'vb', 'h'] as const

const n = (v: NumeroCampo | undefined | null) => Number(v) || 0
const novoId = () => crypto.randomUUID()

export const precoVendaMaterial = (custo: NumeroCampo, margem: NumeroCampo) =>
  Math.round(n(custo) * (1 + n(margem) / 100) * 100) / 100

// ─── Motor de cálculo ───
export function calcularTotais(f: OrcamentoForm): Totais {
  const subtotalMaoDeObra = n(f.valorHora) * n(f.horasEstimadas)
  const totalServicos = f.servicos.reduce((s, x) => s + n(x.quantidade) * n(x.preco), 0)

  const percentual = ADICIONAIS.reduce((s, a) => s + (f.adicionais[a.chave] ? a.percentual : 0), 0)
  const totalAcrescimos = (subtotalMaoDeObra + totalServicos) * percentual

  const custoMateriais = f.materiais.reduce((s, m) => s + n(m.quantidade) * n(m.custo), 0)
  const totalMateriais = f.materiais.reduce((s, m) => s + n(m.quantidade) * precoVendaMaterial(m.custo, f.margemMateriais), 0)

  const totalCustosOp = n(f.custosOp.deslocamento) + n(f.custosOp.alimentacao) + n(f.custosOp.hospedagem)
  const baseCalculo = subtotalMaoDeObra + totalServicos + totalAcrescimos + totalMateriais + totalCustosOp

  const valorDescontado = Math.min(
    baseCalculo,
    f.desconto.tipo === 'porcentagem' ? baseCalculo * (n(f.desconto.valor) / 100) : n(f.desconto.valor)
  )

  return {
    subtotalMaoDeObra,
    totalServicos,
    totalAcrescimos,
    custoMateriais,
    totalMateriais,
    lucroMateriais: totalMateriais - custoMateriais,
    totalCustosOp,
    baseCalculo,
    valorDescontado,
    totalGeral: Math.max(0, baseCalculo - valorDescontado),
  }
}

// ─── Valores iniciais ───
export function condicoesPadrao(empresa: Empresa): Condicoes {
  return {
    validadeDias: empresa.validade_proposta_dias,
    pagamento: empresa.condicao_pagamento,
    prazoExecucao: 'A combinar após a aprovação',
    garantia: empresa.garantia_texto,
    observacoes: '',
  }
}

export function formularioVazio(empresa: Empresa): OrcamentoForm {
  return {
    clienteId: '',
    titulo: '',
    escopo: '',
    valorHora: empresa.valor_hora_padrao,
    horasEstimadas: '',
    servicos: [],
    materiais: [],
    margemMateriais: '',
    custosOp: { deslocamento: '', alimentacao: '', hospedagem: '' },
    adicionais: { altura: false, insalubridade: false, urgencia: false },
    desconto: { tipo: 'porcentagem', valor: '' },
    condicoes: condicoesPadrao(empresa),
  }
}

export const novoMaterial = (parcial: Partial<MaterialForm> = {}): MaterialForm =>
  ({ id: novoId(), descricao: '', quantidade: 1, unidade: 'un', custo: '', ...parcial })

export const novoServico = (parcial: Partial<ServicoForm> = {}): ServicoForm =>
  ({ id: novoId(), descricao: '', quantidade: 1, unidade: 'un', preco: '', ...parcial })

// ─── Banco → formulário (edição/duplicação). Aceita orçamentos do formato antigo. ───
interface ItemBanco { descricao: string; quantidade: number; unidade: string; preco_unitario: number }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dados_financeiros é JSON livre e varia entre versões
export function formularioDoBanco(orc: any, itens: ItemBanco[], empresa: Empresa): OrcamentoForm {
  const df = orc.dados_financeiros || {}
  const base = formularioVazio(empresa)

  // Formato novo guarda o custo dos materiais; o antigo só tinha o preço final em orcamento_itens
  const materiais: MaterialForm[] = Array.isArray(df.materiais)
    ? df.materiais.map((m: Partial<MaterialForm>) => novoMaterial({ descricao: m.descricao, quantidade: m.quantidade, unidade: m.unidade, custo: m.custo }))
    : itens.map(i => novoMaterial({ descricao: i.descricao, quantidade: i.quantidade, unidade: i.unidade, custo: i.preco_unitario }))

  return {
    clienteId: orc.cliente_id || '',
    titulo: orc.titulo || '',
    escopo: orc.escopo || '',
    valorHora: df.valorHora ?? base.valorHora,
    horasEstimadas: df.horasEstimadas ?? '',
    servicos: Array.isArray(df.servicos) ? df.servicos.map((s: Partial<ServicoForm>) => novoServico(s)) : [],
    materiais,
    margemMateriais: Array.isArray(df.materiais) ? (df.margemMateriais ?? '') : '',
    custosOp: { ...base.custosOp, ...(df.custosOperacionais || {}) },
    adicionais: { ...base.adicionais, ...(df.adicionaisRisco || {}) },
    desconto: { tipo: df.desconto?.tipo || 'porcentagem', valor: df.desconto?.valor || '' },
    condicoes: { ...base.condicoes, ...(df.condicoes || {}) },
  }
}

// ─── Formulário → banco ───
export function payloadDoFormulario(f: OrcamentoForm, totais: Totais) {
  const materiaisValidos = f.materiais.filter(m => m.descricao.trim())
  const servicosValidos = f.servicos.filter(s => s.descricao.trim())

  return {
    orcamento: {
      cliente_id: f.clienteId,
      titulo: f.titulo.trim(),
      escopo: f.escopo,
      dados_financeiros: {
        valorHora: n(f.valorHora),
        horasEstimadas: n(f.horasEstimadas),
        servicos: servicosValidos.map(s => ({ descricao: s.descricao.trim(), quantidade: n(s.quantidade), unidade: s.unidade, preco: n(s.preco) })),
        materiais: materiaisValidos.map(m => ({ descricao: m.descricao.trim(), quantidade: n(m.quantidade), unidade: m.unidade, custo: n(m.custo) })),
        margemMateriais: n(f.margemMateriais),
        custosOperacionais: { deslocamento: n(f.custosOp.deslocamento), alimentacao: n(f.custosOp.alimentacao), hospedagem: n(f.custosOp.hospedagem) },
        adicionaisRisco: f.adicionais,
        desconto: { tipo: f.desconto.tipo, valor: n(f.desconto.valor) },
        condicoes: f.condicoes,
        totaisCalculados: totais,
      },
    },
    // orcamento_itens guarda o preço de VENDA (é o que o cliente vê e o que a cotação usa)
    itens: materiaisValidos.map(m => ({
      descricao: m.descricao.trim(),
      quantidade: n(m.quantidade),
      unidade: m.unidade,
      preco_unitario: precoVendaMaterial(m.custo, f.margemMateriais),
      categoria: 'material',
    })),
  }
}
