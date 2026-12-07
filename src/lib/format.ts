// src/lib/format.ts
// Formatadores compartilhados (moeda, datas, códigos de documentos)

export const formatarMoeda = (valor?: number | null) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor) || 0)

/** Aceita 'YYYY-MM-DD' (sem fuso) ou ISO completo. */
export const formatarData = (iso?: string | null) => {
  if (!iso) return '-'
  const data = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T12:00:00') : new Date(iso)
  return data.toLocaleDateString('pt-BR')
}

export const formatarHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--'

const prefixo = (id: string | number) => String(id).split('-')[0].toUpperCase()

/** Código curto e legível de uma visita/OS. */
export const codigoOS = (id: string | number) => `OS-${prefixo(id)}`

/** Código curto e legível de um orçamento. */
export const codigoOrcamento = (id: string | number) => `ORC-${prefixo(id)}`

/** Data local de hoje no formato YYYY-MM-DD (evita o bug de fuso do toISOString). */
export const hojeISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Valor total cobrado numa visita (mão de obra + materiais). */
export const totalVisita = (v: { valor_servico?: number | null; valor_material?: number | null }) =>
  (Number(v.valor_servico) || 0) + (Number(v.valor_material) || 0)
