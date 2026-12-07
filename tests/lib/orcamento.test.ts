import { describe, expect, it } from 'vitest'
import { EMPRESA_PADRAO } from '@/lib/empresa'
import {
  calcularTotais, formularioDoBanco, formularioVazio, novoMaterial, novoServico,
  payloadDoFormulario, precoVendaMaterial, type OrcamentoForm,
} from '@/lib/orcamento'

/** Orçamento de exemplo, calculado à mão:
 *  mão de obra 4h × 150 = 600 | serviços 2 × 100 = 200 | altura 30% de 800 = 240
 *  materiais 10 × custo 5 com margem 20% = 60 (custo 50) | logística 50 + 30 = 80
 *  base = 1180 | desconto 10% = 118 | TOTAL = 1062 */
function orcamentoExemplo(): OrcamentoForm {
  return {
    ...formularioVazio(EMPRESA_PADRAO),
    clienteId: 'cliente-1',
    titulo: '  Adequação do quadro geral  ',
    horasEstimadas: 4,
    servicos: [novoServico({ descricao: 'Ponto de tomada', quantidade: 2, preco: 100 }), novoServico({ descricao: '   ' })],
    materiais: [novoMaterial({ descricao: 'Disjuntor 20 A', quantidade: 10, custo: 5 }), novoMaterial({ descricao: '' })],
    margemMateriais: 20,
    custosOp: { deslocamento: 50, alimentacao: 30, hospedagem: '' },
    adicionais: { altura: true, insalubridade: false, urgencia: false },
    desconto: { tipo: 'porcentagem', valor: 10 },
  }
}

describe('calcularTotais', () => {
  it('bate com o cálculo feito à mão', () => {
    const t = calcularTotais(orcamentoExemplo())
    expect(t).toMatchObject({
      subtotalMaoDeObra: 600,
      totalServicos: 200,
      totalAcrescimos: 240,
      custoMateriais: 50,
      totalMateriais: 60,
      lucroMateriais: 10,
      totalCustosOp: 80,
      baseCalculo: 1180,
      valorDescontado: 118,
      totalGeral: 1062,
    })
  })

  it('soma os adicionais de risco (altura + insalubridade + urgência = 100%)', () => {
    const f = { ...orcamentoExemplo(), adicionais: { altura: true, insalubridade: true, urgencia: true } }
    expect(calcularTotais(f).totalAcrescimos).toBe(800)
  })

  it('desconto em reais nunca deixa o total negativo', () => {
    const f: OrcamentoForm = { ...orcamentoExemplo(), desconto: { tipo: 'valor', valor: 99999 } }
    const t = calcularTotais(f)
    expect(t.valorDescontado).toBe(t.baseCalculo)
    expect(t.totalGeral).toBe(0)
  })

  it('formulário vazio dá zero (campos em branco não viram NaN)', () => {
    expect(calcularTotais(formularioVazio(EMPRESA_PADRAO)).totalGeral).toBe(0)
  })
})

describe('precoVendaMaterial', () => {
  it('aplica a margem e arredonda em centavos', () => {
    expect(precoVendaMaterial(3.33, 15)).toBe(3.83)
    expect(precoVendaMaterial(10, '')).toBe(10)
  })
})

describe('payloadDoFormulario', () => {
  it('descarta linhas vazias e grava o preço de VENDA em orcamento_itens', () => {
    const f = orcamentoExemplo()
    const { orcamento, itens } = payloadDoFormulario(f, calcularTotais(f))

    expect(orcamento.titulo).toBe('Adequação do quadro geral')
    expect(orcamento.dados_financeiros.servicos).toHaveLength(1)
    expect(orcamento.dados_financeiros.materiais).toEqual([{ descricao: 'Disjuntor 20 A', quantidade: 10, unidade: 'un', custo: 5 }])
    expect(itens).toEqual([{ descricao: 'Disjuntor 20 A', quantidade: 10, unidade: 'un', preco_unitario: 6, categoria: 'material' }])
    expect(orcamento.dados_financeiros.totaisCalculados.totalGeral).toBe(1062)
  })
})

describe('formularioDoBanco', () => {
  it('ida e volta pelo banco preserva o total', () => {
    const f = orcamentoExemplo()
    const { orcamento, itens } = payloadDoFormulario(f, calcularTotais(f))
    const reaberto = formularioDoBanco(orcamento, itens, EMPRESA_PADRAO)
    expect(calcularTotais(reaberto).totalGeral).toBe(1062)
    expect(reaberto.margemMateriais).toBe(20)
  })

  it('abre orçamentos do formato antigo (sem custo salvo) sem alterar o preço', () => {
    const antigo = { titulo: 'Orçamento antigo', cliente_id: 'c1', dados_financeiros: { valorHora: 100, horasEstimadas: 2 } }
    const itens = [{ descricao: 'Cabo 2,5 mm²', quantidade: 100, unidade: 'm', preco_unitario: 3 }]
    const f = formularioDoBanco(antigo, itens, EMPRESA_PADRAO)

    expect(f.materiais[0].custo).toBe(3)
    expect(f.margemMateriais).toBe('')
    expect(calcularTotais(f).totalGeral).toBe(200 + 300)
  })
})
