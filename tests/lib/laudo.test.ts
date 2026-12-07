import { describe, expect, it, vi, afterEach } from 'vitest'
import { MODELOS_LAUDO, metaCompleta, modeloPorId, numeroLaudo, somarMeses } from '@/lib/laudo'

describe('numeroLaudo', () => {
  it('formata o número oficial com 3 dígitos', () => {
    expect(numeroLaudo({ id: 'abcd1234-x', laudo_numero: 7, laudo_ano: 2026 })).toBe('Nº 007/2026')
    expect(numeroLaudo({ id: 'abcd1234-x', laudo_numero: 1234, laudo_ano: 2026 })).toBe('Nº 1234/2026')
  })
  it('usa o código da OS enquanto o banco não numerou', () => {
    expect(numeroLaudo({ id: 'abcd1234-0000' })).toBe('OS-ABCD1234')
    expect(numeroLaudo({ id: 'abcd1234-0000', laudo_numero: 5, laudo_ano: null })).toBe('OS-ABCD1234')
  })
})

describe('metaCompleta', () => {
  it('sem nada salvo, cai no modelo "outro"', () => {
    const m = metaCompleta(undefined)
    expect(m.tipo).toBe('outro')
    expect(m.incluirValores).toBe(false)
    expect(m.proximaInspecao).toBeNull()
  })

  it('preenche os textos padrão do tipo escolhido', () => {
    const spda = modeloPorId('spda')!
    const m = metaCompleta({ tipo: 'spda' })
    expect(m.titulo).toBe(spda.titulo)
    expect(m.normas).toEqual(spda.normas)
  })

  it('respeita o que o engenheiro editou, inclusive apagar todas as normas', () => {
    const m = metaCompleta({ tipo: 'spda', titulo: 'Laudo SPDA – Bloco B', normas: [], objetivo: '' })
    expect(m.titulo).toBe('Laudo SPDA – Bloco B')
    expect(m.normas).toEqual([])
    expect(m.objetivo).toBe('')
  })
})

describe('modelos de laudo', () => {
  it('todo modelo tem id único, título e periodicidade coerente', () => {
    const ids = MODELOS_LAUDO.map(m => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const m of MODELOS_LAUDO) {
      expect(m.titulo.length).toBeGreaterThan(0)
      expect(m.periodicidadeMeses ?? 0).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('somarMeses (próxima inspeção)', () => {
  afterEach(() => vi.useRealTimers())

  it('soma meses a partir de uma data YYYY-MM-DD sem voltar um dia', () => {
    expect(somarMeses('2026-12-07', 12)).toBe('2027-12-07')
    expect(somarMeses('2026-01-01', 6)).toBe('2026-07-01')
  })

  it('aceita o finalizado_em completo (timestamp)', () => {
    expect(somarMeses('2026-11-20T15:00:00Z', 12)).toBe('2027-11-20')
  })

  it('fim de mês vai para o último dia do mês de destino', () => {
    expect(somarMeses('2026-08-31', 6)).toBe('2027-02-28')
    expect(somarMeses('2027-08-31', 6)).toBe('2028-02-29') // bissexto
  })

  it('sem data, conta a partir de hoje', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T10:00:00-03:00'))
    expect(somarMeses(null, 24)).toBe('2028-12-07')
  })
})
