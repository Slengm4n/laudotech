'use client'
// src/app/l/[id]/page.tsx
// Laudo PÚBLICO: link curto que o cliente recebe (sem login) para ver e baixar o laudo em PDF.
// Os dados vêm da função `laudo_publico` (security definer), que só expõe vistorias concluídas.

import { use, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { mesclarEmpresa, type Empresa } from '@/lib/empresa'
import { metaCompleta, numeroLaudo } from '@/lib/laudo'
import LaudoDocumento, { type VisitaLaudo } from '@/components/laudo/LaudoDocumento'

interface Resposta { visita: VisitaLaudo; cliente: VisitaLaudo['clientes']; empresa: Partial<Empresa> | null }

export default function LaudoPublicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [estado, setEstado] = useState<{ visita: VisitaLaudo; empresa: Empresa } | 'carregando' | 'indisponivel'>('carregando')

  useEffect(() => {
    supabase.rpc('laudo_publico', { p_id: id }).then(({ data, error }) => {
      if (error) console.error(error)
      const r = data as Resposta | null
      if (!r?.visita) { setEstado('indisponivel'); return }
      const visita = { ...r.visita, clientes: r.cliente }
      setEstado({ visita, empresa: mesclarEmpresa(r.empresa) })
      document.title = `${metaCompleta(visita.dados_vistoria?.laudo).titulo} ${numeroLaudo(visita)}`
    })
  }, [id])

  if (estado === 'carregando') return <div className="min-h-screen flex items-center justify-center bg-gray-100 text-gray-500">Carregando laudo...</div>
  if (estado === 'indisponivel') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
        <div className="bg-white rounded-2xl p-8 text-center max-w-sm shadow">
          <p className="text-3xl mb-3">📄</p>
          <p className="font-semibold text-gray-900">Laudo indisponível</p>
          <p className="text-sm text-gray-500 mt-1">O link pode estar incorreto ou o laudo ainda não foi finalizado.</p>
        </div>
      </div>
    )
  }

  const { visita, empresa } = estado
  const meta = visita.dados_vistoria?.laudo
  const cobranca = meta?.incluirValores
    ? {
        servico: Number(visita.valor_servico) || 0,
        material: Number(visita.valor_material) || 0,
        pago: visita.pagamento_status === 'pago',
        pix: empresa.chave_pix,
        condicao: empresa.condicao_pagamento,
      }
    : null

  return (
    <div className="min-h-screen bg-gray-200 py-6 print:py-0 print:bg-white">
      <div className="max-w-[21cm] mx-auto mb-4 px-4 md:px-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-gray-600">Documento emitido por <strong>{empresa.nome_empresa}</strong></p>
        <button onClick={() => window.print()} className="bg-gray-900 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-gray-800 transition">
          ⬇️ Baixar PDF / Imprimir
        </button>
      </div>
      <LaudoDocumento visita={visita} empresa={empresa} cobranca={cobranca} />
    </div>
  )
}
