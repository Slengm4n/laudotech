'use server'
// src/app/actions/ia.ts
// Funções de IA (Gemini) chamadas pelas telas. Rodam só no servidor:
// a GEMINI_API_KEY nunca vai para o navegador.

import { GoogleGenerativeAI } from '@google/generative-ai'
import { createClient } from '@/lib/supabase/server'

type Resultado = { ok: true; texto: string } | { ok: false; erro: string }

const MODELO = 'gemini-2.5-flash'

const PERSONA =
  'Você é um engenheiro perito e redator técnico especialista em laudos de instalações elétricas, ' +
  'manutenção predial/industrial e segurança do trabalho no Brasil. Escreve em português formal, ' +
  'objetivo e impessoal, citando normas técnicas brasileiras (NBR 5410, NR-10, NR-12, NR-35 etc.) ' +
  'somente quando forem claramente pertinentes. Nunca invente medições, valores ou fatos que não foram informados.'

async function gerar(prompt: string, json = false): Promise<Resultado> {
  // Server Functions são endpoints públicos: só usuários logados podem gastar a cota da IA
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, erro: 'Sessão expirada. Faça login novamente.' }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return { ok: false, erro: 'IA não configurada (falta GEMINI_API_KEY no servidor).' }

  try {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: MODELO,
      systemInstruction: PERSONA,
      ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
    })
    const result = await model.generateContent(prompt)
    const texto = result.response.text().trim()
    if (!texto) return { ok: false, erro: 'A IA não retornou texto. Tente novamente.' }
    return { ok: true, texto }
  } catch (error) {
    console.error('Erro na API do Gemini:', error)
    return { ok: false, erro: 'Falha ao consultar a IA. Tente novamente em instantes.' }
  }
}

// ─── 1. Parecer técnico da vistoria ─────────────────────────────────
export interface ItemParaParecer {
  titulo: string
  status: 'ok' | 'alerta' | 'falha' | null
  obs?: string
}

const STATUS_TEXTO = { ok: 'CONFORME', alerta: 'ATENÇÃO', falha: 'NÃO CONFORME / FALHA' } as const

export async function gerarParecerVistoria(dados: {
  cliente?: string
  itens: ItemParaParecer[]
  anotacoes?: string
  tipoLaudo?: string
}): Promise<Resultado> {
  if (dados.itens.length === 0 && !dados.anotacoes?.trim()) {
    return { ok: false, erro: 'Registre ao menos um item de inspeção ou uma anotação antes de gerar o parecer.' }
  }

  const listaItens = dados.itens
    .map((i, n) => `${n + 1}. ${i.titulo} — ${i.status ? STATUS_TEXTO[i.status] : 'NÃO AVALIADO'}${i.obs?.trim() ? ` (obs.: ${i.obs.trim()})` : ''}`)
    .join('\n')

  return gerar(`Redija a seção "Conclusão e Parecer Técnico" de um laudo de vistoria.

Tipo de documento: ${dados.tipoLaudo || 'Laudo técnico de vistoria'}
Cliente: ${dados.cliente || 'não informado'}

Itens inspecionados em campo:
${listaItens || '(nenhum item registrado)'}

Anotações livres do técnico:
${dados.anotacoes?.trim() || '(nenhuma)'}

Estrutura obrigatória (texto corrido, sem markdown, sem títulos com #):
1. Um parágrafo de condição geral do local.
2. "Não conformidades:" — liste as falhas, cada uma com o risco associado. Omita se não houver.
3. "Pontos de atenção:" — liste os alertas. Omita se não houver.
4. "Recomendações:" — ações corretivas em ordem de prioridade (imediata, curto prazo, preventiva).
Use no máximo 300 palavras. Use "•" para itens de lista.`)
}

// ─── 2. Escopo técnico do orçamento ─────────────────────────────────
export async function gerarEscopoOrcamento(dados: { titulo: string; notas?: string; materiais?: string[] }): Promise<Resultado> {
  if (!dados.titulo.trim()) return { ok: false, erro: 'Informe o título do serviço primeiro.' }

  return gerar(`Redija o "Escopo do Serviço" de uma proposta comercial técnica.

Serviço: ${dados.titulo}
Anotações do engenheiro: ${dados.notas?.trim() || '(nenhuma)'}
Materiais previstos: ${dados.materiais?.filter(Boolean).join(', ') || '(não listados)'}

Formato (texto puro, sem markdown):
- Uma frase de objetivo.
- "Atividades:" com 4 a 8 itens iniciados por "•", em ordem de execução.
- "Não incluso:" com 2 a 4 itens iniciados por "•" (ex.: obras civis, itens fora do escopo).
Máximo 180 palavras. Não mencione preços.`)
}

// ─── 3. Análise de precificação do orçamento ────────────────────────
export async function analisarOrcamento(dados: {
  titulo: string
  escopo?: string
  horas: number
  valorHora: number
  materiais: { descricao: string; quantidade: number; preco_unitario: number }[]
  servicos?: { descricao: string; quantidade: number; preco: number }[]
  margemMateriais?: number
  custosLogisticos: number
  adicionais: string[]
  desconto: number
  total: number
}): Promise<Resultado> {
  const materiais = dados.materiais
    .filter(m => m.descricao)
    .map(m => `- ${m.descricao}: ${m.quantidade} × R$ ${m.preco_unitario.toFixed(2)}`)
    .join('\n')
  const servicos = (dados.servicos || [])
    .filter(s => s.descricao)
    .map(s => `- ${s.descricao}: ${s.quantidade} × R$ ${s.preco.toFixed(2)}`)
    .join('\n')

  return gerar(`Analise criticamente a precificação deste orçamento de serviço técnico (Brasil, ${new Date().getFullYear()}).

Serviço: ${dados.titulo || '(sem título)'}
Escopo: ${dados.escopo?.trim() || '(não descrito)'}
Mão de obra por hora: ${dados.horas} h × R$ ${dados.valorHora.toFixed(2)}/h
Serviços por unidade:
${servicos || '(nenhum)'}
Margem aplicada sobre o custo dos materiais: ${dados.margemMateriais || 0}%
Adicionais de risco aplicados: ${dados.adicionais.join(', ') || 'nenhum'}
Materiais:
${materiais || '(nenhum)'}
Custos logísticos: R$ ${dados.custosLogisticos.toFixed(2)}
Desconto concedido: R$ ${dados.desconto.toFixed(2)}
TOTAL: R$ ${dados.total.toFixed(2)}

Responda em até 120 palavras, texto puro, com exatamente 3 linhas iniciadas por "•":
• Veredito: (Abaixo do mercado / Adequado / Acima do mercado) e por quê.
• Riscos: horas subestimadas, item esquecido ou adicional de risco (NR-10/NR-35) que deveria ter sido aplicado.
• Sugestão: um ajuste concreto.
Se faltarem dados para julgar, diga isso no veredito em vez de inventar.`)
}

// ─── 4. Lista de materiais sugerida a partir do escopo ──────────────
export interface MaterialSugerido { descricao: string; quantidade: number; unidade: string }

export async function sugerirMateriais(dados: { titulo: string; escopo?: string; jaListados?: string[] }):
  Promise<{ ok: true; materiais: MaterialSugerido[] } | { ok: false; erro: string }> {
  if (!dados.titulo.trim() && !dados.escopo?.trim()) {
    return { ok: false, erro: 'Preencha o título ou o escopo para a IA saber o que será feito.' }
  }

  const r = await gerar(`Liste os materiais necessários para executar este serviço técnico no Brasil.

Serviço: ${dados.titulo || '(sem título)'}
Escopo: ${dados.escopo?.trim() || '(não descrito)'}
Já listados (NÃO repita): ${dados.jaListados?.filter(Boolean).join('; ') || 'nenhum'}

Regras:
- Use nomes comerciais usados em lojas de material elétrico/construção (ex.: "Cabo flexível 2,5 mm² 750 V", "Disjuntor DIN bipolar 32 A").
- Quantidades realistas e conservadoras para o escopo. Se não houver como estimar, use 1.
- unidade: uma de un, m, m², kg, cx, rl, pç, cj.
- Inclua consumíveis relevantes (fita isolante, abraçadeiras, buchas) só se fizer sentido.
- Máximo 20 itens. NÃO informe preços.

Responda SOMENTE com JSON no formato: {"materiais":[{"descricao":"...","quantidade":1,"unidade":"un"}]}`, true)

  if (!r.ok) return r
  try {
    const bruto = JSON.parse(r.texto) as { materiais?: MaterialSugerido[] }
    const materiais = (bruto.materiais || [])
      .filter(m => m && typeof m.descricao === 'string' && m.descricao.trim())
      .slice(0, 20)
      .map(m => ({ descricao: m.descricao.trim(), quantidade: Number(m.quantidade) > 0 ? Number(m.quantidade) : 1, unidade: String(m.unidade || 'un') }))
    if (materiais.length === 0) return { ok: false, erro: 'A IA não sugeriu materiais. Detalhe mais o escopo.' }
    return { ok: true, materiais }
  } catch {
    return { ok: false, erro: 'A IA respondeu em formato inesperado. Tente novamente.' }
  }
}
