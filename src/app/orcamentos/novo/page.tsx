'use client'
// src/app/orcamentos/novo/page.tsx
// Novo orçamento. Aceita ?duplicar=<id> (copia um orçamento existente) e ?cliente=<id> (já seleciona o cliente).

import { use, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { carregarEmpresa } from '@/lib/empresa'
import { formularioDoBanco, formularioVazio, type OrcamentoForm } from '@/lib/orcamento'
import FormOrcamento from '@/components/orcamento/FormOrcamento'

export default function NovoOrcamentoPage({ searchParams }: { searchParams: Promise<{ duplicar?: string; cliente?: string }> }) {
  const { duplicar, cliente } = use(searchParams)
  const [inicial, setInicial] = useState<OrcamentoForm | null>(null)

  useEffect(() => {
    async function preparar() {
      const { empresa } = await carregarEmpresa()
      let form = formularioVazio(empresa)

      if (duplicar) {
        const [{ data: orc }, { data: itens }] = await Promise.all([
          supabase.from('orcamentos').select('*').eq('id', duplicar).single(),
          supabase.from('orcamento_itens').select('descricao, quantidade, unidade, preco_unitario').eq('orcamento_id', duplicar).order('created_at'),
        ])
        if (orc) {
          form = formularioDoBanco(orc, itens || [], empresa)
          form.titulo = `${form.titulo} (cópia)`
          form.condicoes = { ...form.condicoes, validadeDias: empresa.validade_proposta_dias }
        } else {
          toast.error('Orçamento original não encontrado. Começando do zero.')
        }
      }

      if (cliente) form.clienteId = cliente
      setInicial(form)
    }
    preparar()
  }, [duplicar, cliente])

  if (!inicial) return <div className="min-h-screen flex items-center justify-center text-gray-500 text-sm">Preparando orçamento...</div>
  return <FormOrcamento inicial={inicial} origem={duplicar ? 'duplicado' : undefined} />
}
