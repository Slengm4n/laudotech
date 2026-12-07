-- ════════════════════════════════════════════════════════════════════
-- LaudoTech — ZERAR DADOS DE TESTE
-- Apaga TODOS os clientes, visitas, orçamentos e itens (e tabelas antigas, se existirem).
-- MANTÉM: estrutura das tabelas, configurações da empresa e usuários de login.
-- ⚠️  NÃO TEM COMO DESFAZER.
--
-- Como usar (Supabase → SQL Editor):
--   PASSO 1: selecione só o bloco "PRÉVIA" e clique em Run → confira as contagens.
--   PASSO 2: selecione o bloco "LIMPEZA" e clique em Run.
-- ════════════════════════════════════════════════════════════════════


-- ─── PRÉVIA: quantos registros serão apagados ───────────────────────
select 'clientes' as tabela, count(*) from public.clientes
union all select 'visitas',         count(*) from public.visitas
union all select 'orcamentos',      count(*) from public.orcamentos
union all select 'orcamento_itens', count(*) from public.orcamento_itens;


-- ─── LIMPEZA ────────────────────────────────────────────────────────
do $$
declare
  t text;
  -- Ordem não importa: o CASCADE cuida das ligações entre tabelas.
  -- laudos / imagens_laudo / cobrancas são do primeiro protótipo (só limpa se existirem).
  tabelas text[] := array['orcamento_itens', 'visitas', 'orcamentos', 'clientes',
                          'imagens_laudo', 'cobrancas', 'laudos'];
begin
  foreach t in array tabelas loop
    if to_regclass('public.' || t) is not null then
      execute format('truncate table public.%I restart identity cascade', t);
      raise notice 'Limpa: %', t;
    end if;
  end loop;
end $$;
