// tests/mocks/supabase.ts
// Supabase falso: imita o query builder encadeável (from().select().eq()...) e responde
// com o que cada teste definir por tabela. Também registra as consultas feitas, para os
// testes conferirem, por exemplo, que as fotos (dados_vistoria inteiro) não foram baixadas.

export interface Resposta { data: unknown; error: unknown; count?: number | null }

export interface Consulta {
  tabela: string
  operacao: 'select' | 'insert' | 'update' | 'delete' | 'upsert'
  colunas?: string
  payload?: unknown
  filtros: [string, ...unknown[]][]
}

type Responder = Resposta | ((c: Consulta) => Resposta)

const OK_VAZIO: Resposta = { data: [], error: null }

function criar() {
  let respostas: Record<string, Responder> = {}
  let rpcs: Record<string, Responder> = {}
  const consultas: Consulta[] = []
  const rpcChamadas: { nome: string; args: unknown }[] = []

  const resolver = (r: Responder | undefined, c: Consulta) => (typeof r === 'function' ? r(c) : r) ?? OK_VAZIO

  function builder(tabela: string) {
    const c: Consulta = { tabela, operacao: 'select', filtros: [] }
    let unico = false

    const finalizar = (): Resposta => {
      consultas.push(c)
      const r = resolver(respostas[tabela], c)
      // .single()/.maybeSingle() devolvem o objeto, não a lista
      if (unico && Array.isArray(r.data)) return { ...r, data: r.data[0] ?? null }
      return r
    }

    const b: Record<string, unknown> = {
      select(colunas = '*') { if (c.operacao === 'select') c.colunas = colunas; return b },
      insert(p: unknown) { c.operacao = 'insert'; c.payload = p; return b },
      update(p: unknown) { c.operacao = 'update'; c.payload = p; return b },
      upsert(p: unknown) { c.operacao = 'upsert'; c.payload = p; return b },
      delete() { c.operacao = 'delete'; return b },
      single() { unico = true; return b },
      maybeSingle() { unico = true; return b },
      then(ok: (r: Resposta) => unknown, erro?: (e: unknown) => unknown) {
        return Promise.resolve().then(finalizar).then(ok, erro)
      },
    }
    // Filtros/ordenação: só registram e continuam a cadeia
    for (const f of ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'not', 'or', 'like', 'ilike', 'order', 'limit', 'range', 'match']) {
      b[f] = (...args: unknown[]) => { c.filtros.push([f, ...args]); return b }
    }
    return b
  }

  const cliente = {
    from: (tabela: string) => builder(tabela),
    rpc: (nome: string, args?: unknown) => {
      rpcChamadas.push({ nome, args })
      return Promise.resolve(resolver(rpcs[nome], { tabela: nome, operacao: 'select', filtros: [] }))
    },
    auth: {
      getUser: async () => ({ data: { user: { id: 'usuario-teste' } }, error: null }),
      signOut: async () => ({ error: null }),
    },
  }

  return {
    cliente,
    consultas,
    rpcChamadas,
    /** Define a resposta de uma tabela (objeto fixo ou função que olha a consulta). */
    responder(tabela: string, r: Responder) { respostas[tabela] = r },
    responderRpc(nome: string, r: Responder) { rpcs[nome] = r },
    resetar() { respostas = {}; rpcs = {}; consultas.length = 0; rpcChamadas.length = 0 },
  }
}

export const supabaseMock = criar()

/** Erro no formato do PostgREST quando uma coluna não existe (migration não rodada). */
export const erroColunaInexistente = (coluna: string) => ({
  code: '42703', message: `column visitas.${coluna} does not exist`, details: null, hint: null,
})
