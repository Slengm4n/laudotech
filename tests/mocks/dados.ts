// tests/mocks/dados.ts
// Dados fictícios usados nos testes. "Hoje" nos testes é 07/12/2026 (ver HOJE).

export const HOJE = new Date('2026-12-07T12:00:00-03:00')

export const clientes = {
  padaria: { id: 'c1a2b3c4-0000-0000-0000-000000000001', nome: 'Padaria Pão Quente', documento: '12.345.678/0001-90', telefone: '(11) 98888-7777', email: 'contato@paoquente.com.br', contato_nome: 'Maria', endereco: 'Rua das Flores, 100 - Centro, São Paulo - SP', ativo: true },
  condominio: { id: 'c1a2b3c4-0000-0000-0000-000000000002', nome: 'Condomínio Solar', documento: '98.765.432/0001-10', telefone: '(11) 97777-6666', email: null, contato_nome: 'Sr. João (síndico)', endereco: 'Av. Brasil, 2000 - Jardins, São Paulo - SP', ativo: true },
}

/** Linhas como o PostgREST devolve na Central de Laudos (tipo/proxima são aliases do JSON). */
export const laudosCentral = [
  {
    id: 'aaaa1111-0000-0000-0000-000000000001', cliente_id: clientes.padaria.id, tecnico_nome: 'Jefferson Slengman',
    finalizado_em: '2026-11-20T15:00:00Z', data_agendada: '2026-11-20', laudo_numero: 12, laudo_ano: 2026,
    valor_servico: 800, valor_material: 200, pagamento_status: 'pendente', tipo: 'spda', proxima: '2026-12-27',
    clientes: { nome: clientes.padaria.nome },
  },
  {
    id: 'bbbb2222-0000-0000-0000-000000000002', cliente_id: clientes.condominio.id, tecnico_nome: 'Jefferson Slengman',
    finalizado_em: '2026-03-10T15:00:00Z', data_agendada: '2026-03-10', laudo_numero: 3, laudo_ano: 2026,
    valor_servico: 1500, valor_material: 0, pagamento_status: 'pago', tipo: 'nr10', proxima: '2027-03-10',
    clientes: { nome: clientes.condominio.nome },
  },
  {
    id: 'cccc3333-0000-0000-0000-000000000003', cliente_id: clientes.condominio.id, tecnico_nome: 'Carlos Técnico',
    finalizado_em: '2025-10-01T15:00:00Z', data_agendada: '2025-10-01', laudo_numero: 40, laudo_ano: 2025,
    valor_servico: 600, valor_material: 0, pagamento_status: 'pago', tipo: 'instalacoes_eletricas', proxima: '2026-10-01',
    clientes: { nome: clientes.condominio.nome },
  },
]
