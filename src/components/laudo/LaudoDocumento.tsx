// src/components/laudo/LaudoDocumento.tsx
// Folha A4 do laudo. Usada na tela interna (/laudos/[id]) e no link público do cliente (/l/[id]).

import Image from 'next/image'
import type { Empresa } from '@/lib/empresa'
import { formatarData, formatarHora, formatarMoeda } from '@/lib/format'
import { metaCompleta, numeroLaudo, type LaudoMeta } from '@/lib/laudo'

export interface ItemVistoria {
  id?: string | number
  titulo: string
  status: 'ok' | 'alerta' | 'falha' | null
  obs?: string
  fotos?: string[]
}

export interface VisitaLaudo {
  id: string
  status: string
  data_agendada?: string
  iniciado_em?: string
  finalizado_em?: string
  tecnico_nome: string
  tecnico_crea?: string
  laudo_numero?: number | null
  laudo_ano?: number | null
  valor_servico?: number | null
  valor_material?: number | null
  pagamento_status?: 'pendente' | 'pago' | 'isento' | null
  pago_em?: string | null
  dados_vistoria?: {
    itens?: ItemVistoria[]
    resumo?: string
    fotosGerais?: string[]
    tempo_acumulado?: number
    laudo?: LaudoMeta
  } | null
  clientes?: { nome: string; documento?: string; endereco?: string } | null
}

export interface Cobranca { servico: number; material: number; pago: boolean; pix: string; condicao: string }

const STATUS_ITEM = {
  ok: <span className="text-green-700 font-bold uppercase text-xs">✅ Conforme</span>,
  alerta: <span className="text-amber-700 font-bold uppercase text-xs">⚠️ Atenção</span>,
  falha: <span className="text-red-700 font-bold uppercase text-xs">❌ Não conforme</span>,
}

const duracao = (seg?: number) => {
  if (!seg) return '-'
  const h = Math.floor(seg / 3600)
  const m = Math.round((seg % 3600) / 60)
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`
}

const tituloSecao = 'text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200 pb-1 mb-3'

export default function LaudoDocumento({ visita, empresa, meta: metaEditada, cobranca }: {
  visita: VisitaLaudo
  empresa: Empresa
  meta?: LaudoMeta          // versão em edição (tela interna); senão usa a salva
  cobranca?: Cobranca | null // presente = modo RAT (com valores)
}) {
  const dv = visita.dados_vistoria || {}
  const metaBase = metaCompleta(metaEditada ?? dv.laudo)
  const meta = { ...metaBase, normas: metaBase.normas.map(s => s.trim()).filter(Boolean) }
  const itens = dv.itens || []
  const fotosGerais = dv.fotosGerais || []
  const registro = visita.tecnico_crea || empresa.responsavel_registro
  const contatoEmpresa = [empresa.cnpj && `CNPJ ${empresa.cnpj}`, empresa.telefone, empresa.email].filter(Boolean).join(' · ')
  const contagem = {
    ok: itens.filter(i => i.status === 'ok').length,
    alerta: itens.filter(i => i.status === 'alerta').length,
    falha: itens.filter(i => i.status === 'falha').length,
  }
  const numero = numeroLaudo(visita)
  const totalCobranca = cobranca ? cobranca.servico + cobranca.material : 0

  let n = 0
  const sec = () => ++n

  return (
    <div className="max-w-[21cm] mx-auto bg-white p-10 md:p-14 shadow-lg print:shadow-none print:p-0 print:max-w-full text-gray-900">
      <header className="border-b-2 border-gray-900 pb-6 mb-8">
        <div className="flex justify-between items-start gap-6 mb-6">
          <Image src="/logo_eng_slengman.svg" alt={empresa.nome_empresa} width={240} height={60} className="object-contain" priority />
          {contatoEmpresa && (
            <p className="text-[11px] text-gray-500 text-right leading-relaxed max-w-[45%]">
              {contatoEmpresa}{empresa.endereco && <><br />{empresa.endereco}</>}
            </p>
          )}
        </div>
        <div className="flex justify-between items-end gap-6">
          <div>
            <h1 className="text-2xl font-black tracking-tight uppercase leading-tight">
              {cobranca ? 'Relatório de Atendimento Técnico' : meta.titulo}
            </h1>
            <p className="text-sm text-gray-500 mt-1">{cobranca ? meta.titulo : 'Documento técnico'}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-lg font-black font-mono">{numero}</p>
            <p className="text-xs text-gray-500">Emitido em {formatarData(visita.finalizado_em || new Date().toISOString())}</p>
          </div>
        </div>
      </header>

      {/* IDENTIFICAÇÃO */}
      <section className="mb-6 break-inside-avoid">
        <h3 className={tituloSecao}>{sec()}. Identificação</h3>
        <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
          <div><span className="text-gray-500 text-xs block">Contratante</span><span className="font-semibold">{visita.clientes?.nome || '—'}</span></div>
          <div><span className="text-gray-500 text-xs block">CNPJ / CPF</span><span className="font-semibold">{visita.clientes?.documento || 'Não informado'}</span></div>
          <div className="col-span-2"><span className="text-gray-500 text-xs block">Local inspecionado</span><span className="font-semibold">{visita.clientes?.endereco || 'Não informado'}</span></div>
          <div><span className="text-gray-500 text-xs block">Responsável técnico</span><span className="font-semibold">{visita.tecnico_nome}</span></div>
          <div><span className="text-gray-500 text-xs block">CREA / Registro{meta.art ? ' · ART' : ''}</span><span className="font-semibold">{registro || 'Não informado'}{meta.art ? ` · ART ${meta.art}` : ''}</span></div>
        </div>
        <div className="grid grid-cols-4 gap-4 text-sm bg-gray-50 border border-gray-200 rounded-lg p-3 mt-4 print:bg-transparent print:border-gray-300">
          <div><span className="text-gray-500 text-xs block">Data</span><span className="font-semibold">{formatarData(visita.iniciado_em || visita.data_agendada)}</span></div>
          <div><span className="text-gray-500 text-xs block">Início</span><span className="font-semibold">{formatarHora(visita.iniciado_em)}</span></div>
          <div><span className="text-gray-500 text-xs block">Término</span><span className="font-semibold">{formatarHora(visita.finalizado_em)}</span></div>
          <div><span className="text-gray-500 text-xs block">Tempo em campo</span><span className="font-semibold">{duracao(dv.tempo_acumulado)}</span></div>
        </div>
      </section>

      {meta.objetivo && (
        <section className="mb-6 break-inside-avoid">
          <h3 className={tituloSecao}>{sec()}. Objetivo</h3>
          <p className="text-sm leading-relaxed text-justify whitespace-pre-wrap">{meta.objetivo}</p>
        </section>
      )}

      {(meta.metodologia || meta.normas.length > 0) && (
        <section className="mb-6 break-inside-avoid">
          <h3 className={tituloSecao}>{sec()}. Metodologia e referências normativas</h3>
          {meta.metodologia && <p className="text-sm leading-relaxed text-justify whitespace-pre-wrap">{meta.metodologia}</p>}
          {meta.normas.length > 0 && (
            <ul className="text-sm mt-2 space-y-0.5 list-disc pl-5">
              {meta.normas.map(nm => <li key={nm}>{nm}</li>)}
            </ul>
          )}
        </section>
      )}

      {/* INSPEÇÃO */}
      <section className="mb-6">
        <div className="flex justify-between items-end border-b border-gray-200 pb-1 mb-4">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">{sec()}. Itens inspecionados e evidências</h3>
          {itens.length > 0 && <p className="text-[11px] text-gray-500">{contagem.ok} conforme · {contagem.alerta} atenção · {contagem.falha} não conforme</p>}
        </div>
        {itens.length === 0 ? (
          <p className="text-sm text-gray-500 italic">Nenhum item registrado.</p>
        ) : (
          <div className="space-y-3">
            {itens.map((item, i) => (
              <div key={item.id ?? i} className="break-inside-avoid border border-gray-200 rounded-lg p-4 print:border-gray-300">
                <div className="flex justify-between items-start gap-4 mb-1">
                  <h4 className="font-bold text-sm">{i + 1}. {item.titulo}</h4>
                  {item.status ? STATUS_ITEM[item.status] : <span className="text-gray-400 font-bold uppercase text-xs">Não avaliado</span>}
                </div>
                {item.obs && <p className="text-sm text-gray-700 mt-1"><span className="font-semibold text-xs text-gray-500 uppercase mr-1">Obs.:</span>{item.obs}</p>}
                {item.fotos && item.fotos.length > 0 && (
                  <div className="mt-3 flex gap-2 flex-wrap">
                    {item.fotos.map((foto, j) => (
                      // eslint-disable-next-line @next/next/no-img-element -- fotos em data URL
                      <img key={j} src={foto} alt={`Foto ${j + 1} — ${item.titulo}`} className="w-36 h-28 object-cover border border-gray-300 rounded" />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {fotosGerais.length > 0 && (
        <section className="mb-6">
          <h3 className={tituloSecao}>{sec()}. Registro fotográfico geral</h3>
          <div className="grid grid-cols-3 gap-3">
            {fotosGerais.map((foto, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- fotos em data URL
              <img key={i} src={foto} alt={`Registro geral ${i + 1}`} className="w-full h-40 object-cover border border-gray-300 rounded break-inside-avoid" />
            ))}
          </div>
        </section>
      )}

      <section className="mb-8 break-inside-avoid">
        <h3 className={tituloSecao}>{sec()}. Conclusão e parecer técnico</h3>
        <div className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed text-justify">
          {dv.resumo || <span className="text-gray-400 italic">Nenhum parecer foi registrado.</span>}
        </div>
        {meta.proximaInspecao && (
          <p className="text-sm mt-4 p-3 border border-gray-300 rounded-lg">
            <strong>Próxima inspeção recomendada:</strong> até {formatarData(meta.proximaInspecao)}.
          </p>
        )}
      </section>

      {cobranca && (
        <section className="mb-10 break-inside-avoid border-2 border-gray-900 p-5 rounded-xl">
          <h3 className="text-sm font-bold uppercase tracking-widest mb-4">Acerto financeiro</h3>
          <div className="flex justify-between border-b border-gray-200 pb-2 mb-2 text-sm"><span className="text-gray-600">Mão de obra / serviço executado</span><span className="font-medium">{formatarMoeda(cobranca.servico)}</span></div>
          <div className="flex justify-between border-b border-gray-200 pb-2 mb-4 text-sm"><span className="text-gray-600">Peças, materiais e deslocamento</span><span className="font-medium">{formatarMoeda(cobranca.material)}</span></div>
          <div className="flex justify-between items-end gap-6">
            <div className="text-sm">
              <p className="text-xs text-gray-500 uppercase font-bold mb-1">Dados para pagamento</p>
              {cobranca.pix && <p><strong>PIX:</strong> {cobranca.pix}</p>}
              <p><strong>Condição:</strong> {cobranca.condicao}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 uppercase font-bold mb-1">{cobranca.pago ? 'Total pago' : 'Total a pagar'}</p>
              <p className="text-2xl font-black">{formatarMoeda(totalCobranca)}</p>
            </div>
          </div>
        </section>
      )}

      <footer className="mt-16 pt-8 break-inside-avoid">
        <div className="grid grid-cols-2 gap-16 text-center">
          <div>
            <div className="border-b border-gray-900 w-full mb-2" />
            <p className="text-sm font-bold">{visita.tecnico_nome}</p>
            <p className="text-xs text-gray-500">Responsável técnico{registro && ` · ${registro}`}</p>
          </div>
          <div>
            <div className="border-b border-gray-900 w-full mb-2" />
            <p className="text-sm font-bold">{visita.clientes?.nome || 'Contratante'}</p>
            <p className="text-xs text-gray-500">Ciente / de acordo</p>
          </div>
        </div>
        <p className="text-[10px] text-gray-400 text-center mt-10">{empresa.nome_empresa} · {meta.titulo} {numero}</p>
      </footer>
    </div>
  )
}
