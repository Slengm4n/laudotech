import { describe, expect, it, vi, afterEach } from 'vitest'
import { codigoOS, codigoOrcamento, formatarData, formatarMoeda, hojeISO, totalVisita } from '@/lib/format'

// Intl usa espaço não separável entre "R$" e o número
const semNbsp = (s: string) => s.replace(/ /g, ' ')

describe('formatarMoeda', () => {
  it('formata em reais', () => {
    expect(semNbsp(formatarMoeda(1624.5))).toBe('R$ 1.624,50')
  })
  it('trata nulo e lixo como zero', () => {
    expect(semNbsp(formatarMoeda(null))).toBe('R$ 0,00')
    expect(semNbsp(formatarMoeda(undefined))).toBe('R$ 0,00')
  })
})

describe('formatarData', () => {
  it('não volta um dia em datas YYYY-MM-DD (bug de fuso)', () => {
    expect(formatarData('2026-12-07')).toBe('07/12/2026')
    expect(formatarData('2026-01-01')).toBe('01/01/2026')
  })
  it('aceita ISO completo', () => {
    expect(formatarData('2026-11-20T15:00:00Z')).toBe('20/11/2026')
  })
  it('mostra traço quando não há data', () => {
    expect(formatarData(null)).toBe('-')
  })
})

describe('códigos curtos', () => {
  it('usa o primeiro bloco do UUID', () => {
    expect(codigoOS('ab12cd34-0000-0000-0000-000000000000')).toBe('OS-AB12CD34')
    expect(codigoOrcamento('ff00aa11-1111-1111-1111-111111111111')).toBe('ORC-FF00AA11')
  })
})

describe('hojeISO', () => {
  afterEach(() => vi.useRealTimers())
  it('usa a data local, não a UTC', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T23:30:00-03:00')) // já é dia 08 em UTC
    expect(hojeISO()).toBe('2026-12-07')
  })
})

describe('totalVisita', () => {
  it('soma serviço e material, ignorando nulos', () => {
    expect(totalVisita({ valor_servico: 800, valor_material: 200 })).toBe(1000)
    expect(totalVisita({ valor_servico: null, valor_material: undefined })).toBe(0)
  })
})
