-- ════════════════════════════════════════════════════════════════════
-- LaudoTech — migration "fluxo completo"
-- Rode uma vez no Supabase: Dashboard → SQL Editor → cole tudo → Run.
-- É idempotente (pode rodar de novo sem quebrar nada).
-- ════════════════════════════════════════════════════════════════════

-- ─── 1. Configurações da empresa (linha única) ──────────────────────
create table if not exists public.configuracoes (
  id                      int primary key default 1 check (id = 1),
  nome_empresa            text,
  cnpj                    text,
  telefone                text,
  email                   text,
  endereco                text,
  responsavel_nome        text,
  responsavel_registro    text,
  chave_pix               text,
  condicao_pagamento      text,
  validade_proposta_dias  int     default 15,
  garantia_texto          text,
  valor_hora_padrao       numeric default 150,
  atualizado_em           timestamptz default now()
);

insert into public.configuracoes (id) values (1) on conflict (id) do nothing;

alter table public.configuracoes enable row level security;

drop policy if exists "configuracoes_autenticados" on public.configuracoes;
create policy "configuracoes_autenticados" on public.configuracoes
  for all to authenticated using (true) with check (true);


-- ─── 2. Cobrança direto na visita (OS) ──────────────────────────────
alter table public.visitas add column if not exists valor_servico    numeric default 0;
alter table public.visitas add column if not exists valor_material   numeric default 0;
alter table public.visitas add column if not exists pagamento_status text    default 'pendente';
alter table public.visitas add column if not exists pago_em          date;
alter table public.visitas add column if not exists forma_pagamento  text;

do $$ begin
  alter table public.visitas
    add constraint visitas_pagamento_status_chk
    check (pagamento_status in ('pendente', 'pago', 'isento'));
exception when duplicate_object then null; end $$;


-- ─── 3. Rastreio da proposta ────────────────────────────────────────
alter table public.orcamentos add column if not exists visualizado_em timestamptz;
alter table public.orcamentos add column if not exists respondido_em  timestamptz;


-- ─── 4. Proposta pública (link enviado ao cliente, sem login) ───────
-- As funções rodam com os privilégios do dono (security definer), então
-- o visitante anônimo enxerga SOMENTE a proposta do link — nada mais.

create or replace function public.proposta_publica(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  resultado jsonb;
begin
  select jsonb_build_object(
    'orcamento', jsonb_build_object(
      'id',             o.id,
      'titulo',         o.titulo,
      'escopo',         o.escopo,
      'status',         o.status,
      'created_at',     o.created_at,
      'respondido_em',  o.respondido_em,
      'totais',         o.dados_financeiros -> 'totaisCalculados',
      'horasEstimadas', o.dados_financeiros -> 'horasEstimadas',
      'servicos',       coalesce(o.dados_financeiros -> 'servicos', '[]'::jsonb),
      'condicoes',      o.dados_financeiros -> 'condicoes',
      'assinatura',     o.dados_financeiros -> 'assinatura_cliente'
    ),
    'cliente', jsonb_build_object('nome', c.nome),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'descricao', i.descricao, 'quantidade', i.quantidade,
        'unidade', i.unidade, 'preco_unitario', i.preco_unitario
      ) order by i.created_at)
      from orcamento_itens i where i.orcamento_id = o.id
    ), '[]'::jsonb),
    'empresa', (select to_jsonb(cfg) - 'id' - 'atualizado_em' from configuracoes cfg where cfg.id = 1)
  )
  into resultado
  from orcamentos o
  left join clientes c on c.id = o.cliente_id
  where o.id::text = p_id;

  if resultado is null then
    return null;
  end if;

  -- Recibo de leitura: só conta quando quem abre é o cliente (sem login)
  if auth.uid() is null then
    update orcamentos
       set visualizado_em = coalesce(visualizado_em, now()),
           status = case when status = 'enviado' then 'analise' else status end
     where id::text = p_id;
  end if;

  return resultado;
end;
$$;

create or replace function public.responder_proposta(p_id text, p_aprovar boolean, p_nome text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_aprovar and (p_nome is null or length(trim(p_nome)) < 3) then
    raise exception 'Informe o nome completo para aprovar.';
  end if;

  update orcamentos
     set status        = case when p_aprovar then 'aprovado' else 'recusado' end,
         respondido_em = now(),
         dados_financeiros = case
           when p_aprovar then jsonb_set(
             coalesce(dados_financeiros, '{}'::jsonb),
             '{assinatura_cliente}',
             jsonb_build_object('nome', trim(p_nome), 'data', now())
           )
           else dados_financeiros
         end
   where id::text = p_id
     and status in ('rascunho', 'enviado', 'analise');

  return found;
end;
$$;

revoke all on function public.proposta_publica(text) from public;
revoke all on function public.responder_proposta(text, boolean, text) from public;
grant execute on function public.proposta_publica(text) to anon, authenticated;
grant execute on function public.responder_proposta(text, boolean, text) to anon, authenticated;


-- ─── 5. Numeração oficial dos laudos (Nº 001/2026) ──────────────────
-- O número é atribuído pelo banco no momento em que a vistoria é concluída,
-- sequencial por ano e sem repetição (trava transacional evita corrida).
alter table public.visitas add column if not exists laudo_numero int;
alter table public.visitas add column if not exists laudo_ano    int;

create unique index if not exists visitas_laudo_numero_uk
  on public.visitas (laudo_ano, laudo_numero) where laudo_numero is not null;

create or replace function public.numerar_laudo()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'concluida' and new.laudo_numero is null then
    perform pg_advisory_xact_lock(hashtext('laudotech_laudo_numero'));
    new.laudo_ano := extract(year from coalesce(new.finalizado_em, now()))::int;
    select coalesce(max(laudo_numero), 0) + 1 into new.laudo_numero
      from public.visitas where laudo_ano = new.laudo_ano;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_numerar_laudo on public.visitas;
create trigger trg_numerar_laudo
  before insert or update of status on public.visitas
  for each row execute function public.numerar_laudo();

-- Numera vistorias que já estavam concluídas antes desta migration (em ordem cronológica)
do $$
declare
  r record;
  ano int;
begin
  for r in
    select id, coalesce(finalizado_em, now()) as fim
      from public.visitas
     where status = 'concluida' and laudo_numero is null
     order by finalizado_em nulls last
  loop
    ano := extract(year from r.fim)::int;
    update public.visitas
       set laudo_ano = ano,
           laudo_numero = (select coalesce(max(laudo_numero), 0) + 1 from public.visitas where laudo_ano = ano)
     where id = r.id;
  end loop;
end $$;


-- ─── 6. Laudo público (link enviado ao cliente, sem login) ──────────
-- Só devolve vistorias CONCLUÍDAS, e só a do link.
create or replace function public.laudo_publico(p_id text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'visita', jsonb_build_object(
      'id',               v.id,
      'status',           v.status,
      'data_agendada',    v.data_agendada,
      'iniciado_em',      v.iniciado_em,
      'finalizado_em',    v.finalizado_em,
      'tecnico_nome',     v.tecnico_nome,
      'tecnico_crea',     v.tecnico_crea,
      'laudo_numero',     v.laudo_numero,
      'laudo_ano',        v.laudo_ano,
      'valor_servico',    v.valor_servico,
      'valor_material',   v.valor_material,
      'pagamento_status', v.pagamento_status,
      'dados_vistoria',   v.dados_vistoria
    ),
    'cliente', jsonb_build_object('nome', c.nome, 'documento', c.documento, 'endereco', c.endereco),
    'empresa', (select to_jsonb(cfg) - 'id' - 'atualizado_em' from configuracoes cfg where cfg.id = 1)
  )
  from visitas v
  left join clientes c on c.id = v.cliente_id
  where v.id::text = p_id and v.status = 'concluida';
$$;

revoke all on function public.laudo_publico(text) from public;
grant execute on function public.laudo_publico(text) to anon, authenticated;
