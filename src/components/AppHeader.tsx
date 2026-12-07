'use client'
// src/components/AppHeader.tsx
// Cabeçalho único do sistema: navegação consistente em todas as telas
// (antes cada página tinha sua própria cópia, com itens diferentes).

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'

const ITENS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/visitas', label: 'Visitas' },
  { href: '/orcamentos', label: 'Orçamentos' },
  { href: '/laudos', label: 'Laudos' },
  { href: '/clientes', label: 'Clientes' },
]

export default function AppHeader({ acao }: { acao?: React.ReactNode }) {
  const pathname = usePathname()

  async function sair() {
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  const linkClasse = (ativo: boolean) =>
    `px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition ${
      ativo ? 'bg-gray-100 text-gray-900 font-medium' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
    }`

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-20 print:hidden">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <Link href="/dashboard" className="text-base font-semibold text-gray-900 shrink-0">LaudoTech</Link>
          <nav className="hidden md:flex items-center gap-1">
            {ITENS.map(item => (
              <Link key={item.href} href={item.href} className={linkClasse(pathname.startsWith(item.href))}>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {acao}
          <Link
            href="/configuracoes"
            title="Configurações da empresa"
            className={`p-2 rounded-lg text-sm transition ${pathname.startsWith('/configuracoes') ? 'bg-gray-100 text-gray-900' : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'}`}
          >
            ⚙️
          </Link>
          <button onClick={sair} title="Sair" className="p-2 rounded-lg text-sm text-gray-400 hover:text-gray-900 hover:bg-gray-50 transition">
            ⎋
          </button>
        </div>
      </div>
      {/* Navegação no celular (o técnico usa em campo) */}
      <nav className="md:hidden flex gap-1 overflow-x-auto px-4 pb-2 -mt-1">
        {ITENS.map(item => (
          <Link key={item.href} href={item.href} className={linkClasse(pathname.startsWith(item.href))}>
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
