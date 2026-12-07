import { redirect } from 'next/navigation'

// A raiz do sistema leva direto ao painel (o proxy manda para /login se não houver sessão).
export default function Home() {
  redirect('/dashboard')
}
