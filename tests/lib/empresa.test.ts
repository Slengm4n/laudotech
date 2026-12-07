import { describe, expect, it } from 'vitest'
import { carregarEmpresa, EMPRESA_PADRAO, mesclarEmpresa } from '@/lib/empresa'
import { supabaseMock } from '../mocks/supabase'

describe('mesclarEmpresa', () => {
  it('campos vazios ou nulos do banco não apagam o padrão', () => {
    const e = mesclarEmpresa({ nome_empresa: 'Minha Engenharia', cnpj: '', telefone: null as unknown as string, valor_hora_padrao: 180 })
    expect(e.nome_empresa).toBe('Minha Engenharia')
    expect(e.valor_hora_padrao).toBe(180)
    expect(e.responsavel_nome).toBe(EMPRESA_PADRAO.responsavel_nome)
    expect(e.cnpj).toBe('')
  })
})

describe('carregarEmpresa (Supabase mockado)', () => {
  it('lê a linha id=1 da tabela configuracoes', async () => {
    supabaseMock.responder('configuracoes', { data: [{ id: 1, nome_empresa: 'Slengman Eng.', chave_pix: 'pix@exemplo.com' }], error: null })
    const { empresa, tabelaExiste } = await carregarEmpresa()

    expect(tabelaExiste).toBe(true)
    expect(empresa.nome_empresa).toBe('Slengman Eng.')
    expect(empresa.chave_pix).toBe('pix@exemplo.com')
    expect(supabaseMock.consultas[0].filtros).toContainEqual(['eq', 'id', 1])
  })

  it('migration não rodada: usa o padrão e avisa que a tabela não existe', async () => {
    supabaseMock.responder('configuracoes', { data: null, error: { code: '42P01', message: 'relation "configuracoes" does not exist' } })
    const { empresa, tabelaExiste } = await carregarEmpresa()

    expect(tabelaExiste).toBe(false)
    expect(empresa).toEqual(EMPRESA_PADRAO)
  })

  it('tabela vazia: usa o padrão', async () => {
    supabaseMock.responder('configuracoes', { data: [], error: null })
    expect((await carregarEmpresa()).empresa).toEqual(EMPRESA_PADRAO)
  })
})
