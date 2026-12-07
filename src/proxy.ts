// src/proxy.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_URL, SUPABASE_KEY, supabaseConfigurado } from '@/lib/supabase/env'

export async function proxy(request: NextRequest) {
  // Sem as chaves do Supabase nada funciona: explica em vez de estourar um erro 500 genérico
  if (!supabaseConfigurado) {
    return new NextResponse(
      `<!doctype html><meta charset="utf-8"><title>LaudoTech — configuração pendente</title>
      <div style="font-family:system-ui;max-width:520px;margin:15vh auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
        <h2 style="margin:0 0 8px">Falta configurar o Supabase</h2>
        <p style="color:#4b5563">Preencha <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>
        no arquivo <code>.env.local</code> (Supabase → Project Settings → API) e recarregue esta página.</p>
      </div>`,
      { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
    )
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANTE: não use getSession() aqui, sempre getUser()
  const { data: { user } } = await supabase.auth.getUser()

  // /proposta/[id] e /l/[id] (laudo) são links enviados ao cliente final — abrem sem login
  const caminho = request.nextUrl.pathname
  const isPublicRoute =
    caminho.startsWith('/login') ||
    caminho.startsWith('/auth') ||
    caminho.startsWith('/proposta') ||
    caminho.startsWith('/l/')

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Já logado e abriu o login? Vai direto pro painel
  if (user && request.nextUrl.pathname.startsWith('/login')) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  // Ignora assets estáticos (ex.: o logo precisa carregar na proposta pública sem login)
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}