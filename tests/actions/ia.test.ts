// Testa as funções de IA com o Gemini e a sessão MOCKADOS: nenhuma chamada real, nenhuma cota gasta.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  usuario: { id: 'usuario-teste' } as { id: string } | null,
  generateContent: vi.fn(),
  getGenerativeModel: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: mocks.usuario } }) } }),
}))

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel(opts: unknown) {
      mocks.getGenerativeModel(opts)
      return { generateContent: mocks.generateContent }
    }
  },
}))

import { analisarOrcamento, gerarEscopoOrcamento, gerarParecerVistoria, sugerirMateriais } from '@/app/actions/ia'

const respostaGemini = (texto: string) => mocks.generateContent.mockResolvedValueOnce({ response: { text: () => texto } })
const promptEnviado = () => String(mocks.generateContent.mock.calls[0][0])

beforeEach(() => {
  mocks.usuario = { id: 'usuario-teste' }
  mocks.generateContent.mockReset()
  mocks.getGenerativeModel.mockReset()
  vi.stubEnv('GEMINI_API_KEY', 'chave-falsa')
})

describe('proteções', () => {
  it('sem login não chama a IA', async () => {
    mocks.usuario = null
    const r = await gerarEscopoOrcamento({ titulo: 'Troca de quadro' })
    expect(r).toEqual({ ok: false, erro: expect.stringContaining('Sessão expirada') })
    expect(mocks.generateContent).not.toHaveBeenCalled()
  })

  it('sem GEMINI_API_KEY avisa em vez de quebrar', async () => {
    vi.stubEnv('GEMINI_API_KEY', '')
    const r = await gerarEscopoOrcamento({ titulo: 'Troca de quadro' })
    expect(r).toEqual({ ok: false, erro: expect.stringContaining('GEMINI_API_KEY') })
  })

  it('falha da API vira mensagem amigável', async () => {
    mocks.generateContent.mockRejectedValueOnce(new Error('503 overloaded'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await gerarEscopoOrcamento({ titulo: 'Troca de quadro' })
    expect(r).toEqual({ ok: false, erro: expect.stringContaining('Falha ao consultar a IA') })
  })

  it('resposta vazia é tratada como erro', async () => {
    respostaGemini('   ')
    expect((await gerarEscopoOrcamento({ titulo: 'X' })).ok).toBe(false)
  })
})

describe('gerarParecerVistoria', () => {
  it('não gasta chamada se a vistoria está vazia', async () => {
    const r = await gerarParecerVistoria({ itens: [], anotacoes: '  ' })
    expect(r.ok).toBe(false)
    expect(mocks.generateContent).not.toHaveBeenCalled()
  })

  it('envia itens, status e tipo do laudo no prompt', async () => {
    respostaGemini('Condição geral satisfatória.')
    const r = await gerarParecerVistoria({
      cliente: 'Padaria Pão Quente',
      tipoLaudo: 'Laudo de SPDA',
      itens: [
        { titulo: 'Captores', status: 'ok' },
        { titulo: 'Aterramento', status: 'falha', obs: 'resistência 25 Ω' },
        { titulo: 'Descidas', status: null },
      ],
    })

    expect(r).toEqual({ ok: true, texto: 'Condição geral satisfatória.' })
    const p = promptEnviado()
    expect(p).toContain('Laudo de SPDA')
    expect(p).toContain('Padaria Pão Quente')
    expect(p).toContain('1. Captores — CONFORME')
    expect(p).toContain('2. Aterramento — NÃO CONFORME / FALHA (obs.: resistência 25 Ω)')
    expect(p).toContain('3. Descidas — NÃO AVALIADO')
  })
})

describe('analisarOrcamento', () => {
  it('monta o resumo financeiro no prompt', async () => {
    respostaGemini('• Veredito: Adequado')
    await analisarOrcamento({
      titulo: 'Quadro geral', horas: 4, valorHora: 150,
      materiais: [{ descricao: 'Disjuntor', quantidade: 2, preco_unitario: 35.5 }, { descricao: '', quantidade: 1, preco_unitario: 0 }],
      servicos: [{ descricao: 'Ponto de tomada', quantidade: 3, preco: 90 }],
      margemMateriais: 20, custosLogisticos: 80, adicionais: ['Trabalho em altura NR-35'], desconto: 0, total: 1062,
    })
    const p = promptEnviado()
    expect(p).toContain('4 h × R$ 150.00/h')
    expect(p).toContain('- Disjuntor: 2 × R$ 35.50')
    expect(p).toContain('- Ponto de tomada: 3 × R$ 90.00')
    expect(p).toContain('TOTAL: R$ 1062.00')
    expect(p).not.toMatch(/- : 1 ×/) // linha vazia descartada
  })
})

describe('sugerirMateriais', () => {
  it('pede JSON ao Gemini e limpa a resposta', async () => {
    respostaGemini(JSON.stringify({
      materiais: [
        { descricao: ' Cabo flexível 2,5 mm² ', quantidade: 100, unidade: 'm' },
        { descricao: 'Disjuntor DIN 20 A', quantidade: 0 },           // quantidade inválida -> 1
        { descricao: '', quantidade: 3, unidade: 'un' },               // sem descrição -> descartado
        null,
      ],
    }))
    const r = await sugerirMateriais({ titulo: 'Instalação de tomadas', jaListados: ['Fita isolante'] })

    expect(mocks.getGenerativeModel).toHaveBeenCalledWith(expect.objectContaining({ generationConfig: { responseMimeType: 'application/json' } }))
    expect(promptEnviado()).toContain('Fita isolante')
    expect(r).toEqual({
      ok: true,
      materiais: [
        { descricao: 'Cabo flexível 2,5 mm²', quantidade: 100, unidade: 'm' },
        { descricao: 'Disjuntor DIN 20 A', quantidade: 1, unidade: 'un' },
      ],
    })
  })

  it('limita a 20 itens', async () => {
    respostaGemini(JSON.stringify({ materiais: Array.from({ length: 30 }, (_, i) => ({ descricao: `Item ${i}`, quantidade: 1, unidade: 'un' })) }))
    const r = await sugerirMateriais({ titulo: 'Obra grande' })
    expect(r.ok && r.materiais).toHaveLength(20)
  })

  it('JSON quebrado não derruba a tela', async () => {
    respostaGemini('Claro! Aqui estão os materiais: ...')
    expect(await sugerirMateriais({ titulo: 'X' })).toEqual({ ok: false, erro: expect.stringContaining('formato inesperado') })
  })

  it('sem título nem escopo, nem chama a IA', async () => {
    expect((await sugerirMateriais({ titulo: ' ' })).ok).toBe(false)
    expect(mocks.generateContent).not.toHaveBeenCalled()
  })
})
