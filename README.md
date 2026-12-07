# LaudoTech

Sistema da empresa para o ciclo completo de um atendimento técnico:

**Cliente → Orçamento → Proposta (o cliente aprova pelo link) → Visita/OS → Laudo com IA → Cobrança**

| Módulo | O que faz |
|---|---|
| **Clientes** | Cadastro PF/PJ com busca de CEP (ViaCEP), WhatsApp direto |
| **Orçamentos** | Mão de obra, materiais, adicionais de risco (NR-35 etc.), desconto. A IA redige o escopo e avalia o preço |
| **Proposta** | Link público `/proposta/[id]`: o cliente vê, aprova com aceite eletrônico ou recusa. O status atualiza sozinho |
| **Visitas (OS)** | Prancheta de campo: cronômetro, checklist OK/Atenção/Falha, fotos comprimidas, salvamento automático. A IA redige o parecer técnico |
| **Laudos** | Laudo A4 pronto para imprimir/PDF. O modo RAT inclui valores, PIX e controle de pagamento |
| **Dashboard** | Agenda do dia, faturado no mês, a receber, gráfico de 6 meses, propostas pendentes |
| **Configurações** (⚙️) | Dados da empresa, responsável técnico, PIX, validade e garantia usados nos documentos |

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha as chaves
npm run dev                  # http://localhost:3000
```

### Banco de dados (uma vez só)

No Supabase, abra **SQL Editor**, cole o conteúdo de
[`supabase/migrations/20261207000000_fluxo_completo.sql`](supabase/migrations/20261207000000_fluxo_completo.sql) e rode.
Ele cria a tabela `configuracoes`, as colunas de cobrança da visita e as funções da proposta pública.
O script é idempotente, então pode rodar de novo sem problema.

Os usuários do sistema são criados em **Authentication → Users** no Supabase.

## Stack

Next.js 16 (App Router; o antigo `middleware.ts` agora se chama `proxy.ts`) · React 19 · Tailwind 4 · Supabase (Postgres + Auth) · Google Gemini 2.5 Flash · Sonner

## Testes

```bash
npm test            # roda todos uma vez
npm run test:watch  # fica rodando enquanto você edita
```

Os testes ficam em `tests/` e usam **Vitest + Testing Library**. O Supabase e o Gemini são mockados
(`tests/mocks/supabase.ts`, `tests/mocks/dados.ts`): não precisam de banco, internet nem chave de IA.
