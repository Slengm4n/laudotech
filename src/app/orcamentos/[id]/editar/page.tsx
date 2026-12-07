'use client'
// src/app/orcamentos/[id]/editar/page.tsx

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { carregarEmpresa } from '@/lib/empresa'
import { formularioDoBanco, type OrcamentoForm } from '@/lib/orcamento'
import FormOrcamento from '@/components/orcamento/FormOrcamento'

export default function EditarOrcamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [estado, setEstado] = useState<{ form: OrcamentoForm; status: string } | 'carregando' | 'erro'>('carregando')

  useEffect(() => {
    async function carregar() {
      const [{ empresa }, { data: orc }, { data: itens }] = await Promise.all([
        carregarEmpresa(),
        supabase.from('orcamentos').select('*').eq('id', id).single(),
        supabase.from('orcamento_itens').select('descricao, quantidade, unidade, preco_unitario').eq('orcamento_id', id).order('created_at'),
      ])
      if (!orc) { setEstado('erro'); return }
      setEstado({ form: formularioDoBanco(orc, itens || [], empresa), status: orc.status })
    }
    carregar()
  }, [id])

  if (estado === 'carregando') return <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">Carregando orçamento...</div>
  if (estado === 'erro') return <div className="p-10 text-center text-gray-700">Orçamento não encontrado. <Link href="/orcamentos" className="underline">Voltar</Link></div>
  return <FormOrcamento inicial={estado.form} orcamentoId={id} statusAtual={estado.status} />
}
