// src/lib/supabase/env.ts
// O painel novo do Supabase chama a chave pública de "publishable key" (sb_publishable_...);
// projetos antigos usam a "anon key". Aceitamos as duas.
// (As referências precisam ser literais para o Next embutir as variáveis NEXT_PUBLIC_ no navegador.)

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''

export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

export const supabaseConfigurado = Boolean(SUPABASE_URL && SUPABASE_KEY)
