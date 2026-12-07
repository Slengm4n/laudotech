// src/lib/supabase/index.ts
// Instância única do Supabase para Client Components.
// Usa o cliente do @supabase/ssr, que lê a sessão dos cookies gravados no login —
// assim todas as consultas saem autenticadas (o cliente "puro" do supabase-js
// procurava a sessão no localStorage e acabava consultando como anônimo).
import { createBrowserClient } from '@supabase/ssr'
import { SUPABASE_URL, SUPABASE_KEY } from './env'

export const supabase = createBrowserClient(
  SUPABASE_URL,
  SUPABASE_KEY
)
