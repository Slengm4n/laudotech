// src/lib/laudo.ts
// Tipos de laudo: título oficial, objetivo, metodologia, normas e checklist-modelo.
// Os dados do laudo ficam em visitas.dados_vistoria.laudo (JSON), e o número oficial
// em visitas.laudo_numero / laudo_ano (atribuído pelo banco ao concluir).

export interface ModeloLaudo {
  id: string
  label: string             // nome curto (listas, filtros)
  titulo: string            // título no documento
  objetivo: string
  metodologia: string
  normas: string[]
  itens: string[]           // checklist-modelo
  periodicidadeMeses?: number // sugestão de próxima inspeção
}

export const MODELOS_LAUDO: ModeloLaudo[] = [
  {
    id: 'instalacoes_eletricas',
    label: 'Instalações elétricas',
    titulo: 'Laudo Técnico de Inspeção de Instalações Elétricas',
    objetivo: 'Avaliar as condições de segurança, conservação e conformidade das instalações elétricas de baixa tensão do local, identificando não conformidades e riscos aos usuários e ao patrimônio.',
    metodologia: 'Inspeção visual detalhada dos componentes acessíveis, verificação de dimensionamento e identificação de circuitos, testes funcionais de dispositivos de proteção e registro fotográfico das evidências.',
    normas: ['ABNT NBR 5410 — Instalações elétricas de baixa tensão', 'NR-10 — Segurança em instalações e serviços em eletricidade', 'ABNT NBR 14136 — Plugues e tomadas'],
    itens: [
      'Quadro de distribuição — estado geral, fechamento e identificação dos circuitos',
      'Disjuntores — dimensionamento compatível com a seção dos condutores',
      'Dispositivo DR — presença e teste de disparo',
      'DPS — presença e estado do indicador',
      'Aterramento — existência, continuidade e condutor de proteção (PE)',
      'Condutores — isolação, emendas e acomodação',
      'Tomadas — padrão NBR 14136, fixação e polaridade',
      'Iluminação — funcionamento e estado das luminárias',
      'Sinalização de segurança nos painéis',
      'Pontos de aquecimento ou sinais de sobrecarga',
    ],
    periodicidadeMeses: 12,
  },
  {
    id: 'spda',
    label: 'SPDA (para-raios)',
    titulo: 'Laudo Técnico de Inspeção de SPDA',
    objetivo: 'Verificar a integridade, a continuidade e a eficiência do Sistema de Proteção contra Descargas Atmosféricas (SPDA) da edificação.',
    metodologia: 'Inspeção visual de captores, descidas, conexões e caixas de inspeção; medição da resistência de aterramento e da continuidade elétrica; registro fotográfico.',
    normas: ['ABNT NBR 5419 — Proteção contra descargas atmosféricas'],
    itens: [
      'Captores — integridade, fixação e posicionamento',
      'Condutores de descida — continuidade, fixação e proteção mecânica',
      'Conexões e emendas — corrosão e aperto',
      'Caixas de inspeção — acesso, estado e identificação',
      'Resistência de aterramento — medição (registrar valor em Ω)',
      'Equipotencialização (BEP) — ligações das massas metálicas',
      'Distâncias de segurança em relação a outras instalações',
      'Sinalização e documentação do sistema',
    ],
    periodicidadeMeses: 12,
  },
  {
    id: 'nr10',
    label: 'NR-10 / Prontuário',
    titulo: 'Relatório de Inspeção das Instalações Elétricas — NR-10',
    objetivo: 'Avaliar o atendimento às exigências da NR-10 quanto à documentação, às medidas de controle e às condições das instalações elétricas do estabelecimento.',
    metodologia: 'Verificação documental do prontuário das instalações elétricas, inspeção de campo das medidas de proteção coletiva e individual e entrevista com os responsáveis.',
    normas: ['NR-10 — Segurança em instalações e serviços em eletricidade', 'ABNT NBR 5410', 'ABNT NBR 14039 — Instalações de média tensão (quando aplicável)'],
    itens: [
      'Diagramas unifilares atualizados',
      'Procedimentos de trabalho e instruções de segurança',
      'Treinamento NR-10 dos trabalhadores autorizados (validade)',
      'EPIs e EPCs adequados e em bom estado',
      'Bloqueio e sinalização (LOTO)',
      'Inspeção de aterramentos e SPDA',
      'Relatório técnico de inspeções anteriores e plano de ação',
      'Sinalização de áreas e painéis energizados',
    ],
    periodicidadeMeses: 12,
  },
  {
    id: 'manutencao_preventiva',
    label: 'Manutenção preventiva',
    titulo: 'Relatório Técnico de Manutenção Preventiva',
    objetivo: 'Registrar as atividades de manutenção preventiva executadas e as condições encontradas nos equipamentos e painéis elétricos.',
    metodologia: 'Execução do plano de manutenção com reaperto, limpeza, medições elétricas e testes funcionais, com registro das condições antes e depois.',
    normas: ['ABNT NBR 5410', 'NR-10', 'ABNT NBR 5462 — Confiabilidade e mantenabilidade'],
    itens: [
      'Reaperto de conexões e barramentos',
      'Limpeza interna de painéis e quadros',
      'Medição de tensão entre fases e fase-neutro',
      'Medição de corrente e balanceamento de cargas',
      'Inspeção termográfica (quando disponível)',
      'Teste de dispositivos de proteção (DR, disjuntores)',
      'Ventilação e temperatura dos ambientes elétricos',
    ],
    periodicidadeMeses: 6,
  },
  {
    id: 'inspecao_predial',
    label: 'Inspeção predial',
    titulo: 'Laudo de Inspeção Predial',
    objetivo: 'Avaliar as condições de conservação, uso e manutenção da edificação, classificando as anomalias e falhas encontradas quanto ao grau de risco.',
    metodologia: 'Vistoria visual dos sistemas construtivos acessíveis, análise de documentação disponível e classificação das irregularidades conforme o grau de risco (crítico, médio, mínimo).',
    normas: ['ABNT NBR 16747 — Inspeção predial', 'ABNT NBR 5674 — Manutenção de edificações'],
    itens: [
      'Estrutura — fissuras, trincas e deformações',
      'Impermeabilização e infiltrações',
      'Instalações hidrossanitárias',
      'Instalações elétricas',
      'Revestimentos e fachada',
      'Cobertura e telhado',
      'Sistemas de prevenção e combate a incêndio',
      'Acessibilidade e rotas de fuga',
    ],
    periodicidadeMeses: 12,
  },
  {
    id: 'outro',
    label: 'Outro / livre',
    titulo: 'Laudo Técnico de Vistoria',
    objetivo: '',
    metodologia: 'Inspeção visual no local com registro fotográfico das evidências.',
    normas: [],
    itens: [],
  },
]

export const modeloPorId = (id?: string | null) => MODELOS_LAUDO.find(m => m.id === id)

export interface LaudoMeta {
  tipo?: string
  titulo?: string
  objetivo?: string
  metodologia?: string
  normas?: string[]
  art?: string
  proximaInspecao?: string | null // YYYY-MM-DD
  incluirValores?: boolean
}

/** Mescla o que foi salvo com os padrões do tipo (campo vazio = usa o padrão). */
export function metaCompleta(meta?: LaudoMeta | null): Required<Omit<LaudoMeta, 'proximaInspecao' | 'art'>> & Pick<LaudoMeta, 'proximaInspecao' | 'art'> {
  const modelo = modeloPorId(meta?.tipo) || MODELOS_LAUDO[MODELOS_LAUDO.length - 1]
  return {
    tipo: modelo.id,
    titulo: meta?.titulo || modelo.titulo,
    objetivo: meta?.objetivo ?? modelo.objetivo,
    metodologia: meta?.metodologia ?? modelo.metodologia,
    normas: meta?.normas ?? modelo.normas,
    art: meta?.art,
    proximaInspecao: meta?.proximaInspecao ?? null,
    incluirValores: meta?.incluirValores ?? false,
  }
}

/** "Nº 012/2026", ou o código da OS enquanto o laudo não tem número. */
export function numeroLaudo(v: { id: string; laudo_numero?: number | null; laudo_ano?: number | null }) {
  if (v.laudo_numero && v.laudo_ano) return `Nº ${String(v.laudo_numero).padStart(3, '0')}/${v.laudo_ano}`
  return `OS-${String(v.id).split('-')[0].toUpperCase()}`
}

/** Data (YYYY-MM-DD) somando meses a partir de uma data ISO. */
export function somarMeses(iso: string | null | undefined, meses: number) {
  // 'YYYY-MM-DD' puro seria lido como meia-noite UTC (= dia anterior no Brasil): usa meio-dia local
  const base = !iso ? new Date() : /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T12:00:00') : new Date(iso)
  const alvo = new Date(base.getFullYear(), base.getMonth() + meses, 1)
  // 31/08 + 6 meses = 28/02 (último dia do mês), e não 03/03
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  alvo.setDate(Math.min(base.getDate(), ultimoDia))
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, '0')}-${String(alvo.getDate()).padStart(2, '0')}`
}
