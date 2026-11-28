import { CaretLeftIcon, CaretRightIcon, LockSimpleIcon, PlusIcon, VideoCameraIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { STATUS_AULA, type Aluno, type Aula, type Pagamento, type StatusAula } from '../../lib/types'
import { hojeISO, inicioSemana, mensagemErro, ok, somarData, useCarregar, vazioParaNull } from '../../lib/util'

const somarDias = (iso: string, n: number) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}
export const mesDe = (iso: string) => `${iso.slice(0, 7)}-01`

// Gera as aulas dos horários fixos (uma vez por sessão)
export async function garantirAulas() {
  try {
    if (sessionStorage.getItem('jarvis:aulas-geradas') === hojeISO()) return
    await supabase.rpc('alunos_gerar_aulas', { p_ate: somarDias(hojeISO(), 35) })
    sessionStorage.setItem('jarvis:aulas-geradas', hojeISO())
  } catch {
    /* tenta de novo na próxima abertura */
  }
}

export function linkAulaSeguro(url: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

export default function Semana() {
  const avisar = useAvisos()
  const [segunda, setSegunda] = useState(inicioSemana())
  const [aberta, setAberta] = useState<string | null>(null)
  const domingo = somarDias(segunda, 6)

  useEffect(() => {
    void garantirAulas().then(() => void recarregar())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { dados, erro, setDados, recarregar } = useCarregar(async () => {
    const meses = [...new Set([mesDe(segunda), mesDe(domingo)])]
    const [au, al, pg] = await Promise.all([
      supabase.from('aulas').select('*').eq('arquivado', false).gte('data', segunda).lte('data', domingo).order('data').order('hora'),
      supabase.from('alunos').select('*').eq('arquivado', false),
      supabase.from('pagamentos').select('*').in('mes_ref', meses),
    ])
    return { aulas: ok(au) as Aula[], alunos: ok(al) as Aluno[], pagamentos: ok(pg) as Pagamento[] }
  }, [segunda])

  const vis = useMemo(() => {
    if (!dados) return null
    const alunos = new Map(dados.alunos.map((a) => [a.id, a]))
    const pago = (alunoId: string, data: string) =>
      dados.pagamentos.some((p) => p.aluno_id === alunoId && p.mes_ref === mesDe(data) && p.status !== 'pendente')
    const dias = new Map<string, Aula[]>()
    for (const a of dados.aulas) dias.set(a.data, [...(dias.get(a.data) ?? []), a])
    const pendentes = new Set(dados.aulas.filter((a) => a.status === 'agendada' && !pago(a.aluno_id, a.data)).map((a) => a.aluno_id))
    return {
      alunos,
      pago,
      dias: [...dias.entries()],
      total: dados.aulas.filter((a) => a.status !== 'cancelada' && a.status !== 'remarcada').length,
      dadas: dados.aulas.filter((a) => a.status === 'dada').length,
      pendentes: pendentes.size,
    }
  }, [dados])

  async function salvar(a: Aula, status: StatusAula, conteudo: string) {
    if (!dados) return
    const antes = { status: a.status, conteudo: a.conteudo }
    try {
      const nova = ok(await supabase.from('aulas').update({ status, conteudo: vazioParaNull(conteudo) }).eq('id', a.id).select('*').single()) as Aula
      setDados({ ...dados, aulas: dados.aulas.map((x) => (x.id === a.id ? nova : x)) })
      setAberta(null)
      avisar(`Aula marcada como ${STATUS_AULA[status].toLowerCase()}`, {
        desfazer: async () => {
          await supabase.from('aulas').update(antes).eq('id', a.id)
          void recarregar()
        },
      })
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  const ehEstaSemana = segunda === inicioSemana()
  const rotulo = `${new Date(segunda + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })} a ${new Date(domingo + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}`

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <h1>Aulas da semana</h1>
          <p className="sutil pequeno">Alunos de inglês</p>
        </div>
        <div className="seletor-mes" role="group" aria-label="Semana">
          <button className="icone-btn" aria-label="Semana anterior" onClick={() => setSegunda(somarDias(segunda, -7))}>
            <CaretLeftIcon size={20} />
          </button>
          <span>{ehEstaSemana ? 'Esta semana' : rotulo}</span>
          <button className="icone-btn" aria-label="Próxima semana" onClick={() => setSegunda(somarDias(segunda, 7))}>
            <CaretRightIcon size={20} />
          </button>
        </div>
      </header>

      {erro && <p className="erro">{erro}</p>}
      {!dados && !erro && <Esqueleto linhas={4} />}

      {vis && dados && (
        <>
          <div className="cartao numeros" style={{ marginBottom: '1rem' }}>
            <div>
              <span className="rotulo-num">Aulas</span>
              <span className="num">{vis.total}</span>
            </div>
            <div>
              <span className="rotulo-num">Dadas</span>
              <span className="num ok-texto">{vis.dadas}</span>
            </div>
            <Link to="/alunos/pagamentos" style={{ display: 'grid', gap: '0.15rem' }}>
              <span className="rotulo-num">Mês pendente</span>
              <span className={`num ${vis.pendentes ? 'atrasada' : ''}`}>{vis.pendentes}</span>
            </Link>
          </div>

          {vis.dias.length === 0 && (
            <div className="cartao">
              <Vazio
                acao={
                  <Link to="/alunos/lista" className="botao pequeno">
                    <PlusIcon size={16} /> Cadastrar aluno e horário
                  </Link>
                }
              >
                Nenhuma aula nesta semana. Cadastre os alunos com o horário fixo: as aulas das próximas semanas aparecem sozinhas.
              </Vazio>
            </div>
          )}

          <div className="pilha">
            {vis.dias.map(([dia, aulas]) => (
              <div key={dia} className="cartao">
                <h2 className={`primeira-maiuscula ${dia === hojeISO() ? 'ok-texto' : ''}`} style={{ marginBottom: '0.25rem' }}>
                  {dia === hojeISO() ? 'Hoje, ' : ''}
                  {new Date(dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })}
                </h2>
                <ul className="lista">
                  {aulas.map((a) => {
                    const aluno = vis.alunos.get(a.aluno_id)
                    const bloqueada = a.status === 'agendada' && !vis.pago(a.aluno_id, a.data)
                    const link = linkAulaSeguro(aluno?.link_aula ?? null)
                    return (
                      <li key={a.id}>
                        <div className="linha">
                          <span className="hora-agenda">{a.hora}</span>
                          <button className="corpo botao-linha" aria-expanded={aberta === a.id} onClick={() => setAberta(aberta === a.id ? null : a.id)}>
                            <span className="titulo">{aluno?.nome ?? 'Aluno'}</span>
                            <span className="sub">
                              {bloqueada ? (
                                <span className="atrasada icone-texto">
                                  <LockSimpleIcon size={13} weight="fill" /> Mês {new Date(a.data + 'T12:00').toLocaleDateString('pt-BR', { month: 'long' })} pendente
                                </span>
                              ) : (
                                <span>{a.duracao_min} min</span>
                              )}
                              {a.conteudo && <span>{a.conteudo}</span>}
                            </span>
                          </button>
                          {link && a.status === 'agendada' && (
                            <a className="botao icone-btn" href={link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir sala de ${aluno?.nome}`} title="Abrir sala">
                              <VideoCameraIcon size={20} />
                            </a>
                          )}
                          <span className={`selo ${a.status === 'dada' ? 'concluido' : a.status === 'falta' || a.status === 'cancelada' ? 'cancelado' : a.status === 'remarcada' ? 'neutro' : 'planejado'}`}>
                            {STATUS_AULA[a.status]}
                          </span>
                        </div>
                        {aberta === a.id && <EditorAula aula={a} bloqueada={bloqueada} onSalvar={salvar} />}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function EditorAula({ aula, bloqueada, onSalvar }: { aula: Aula; bloqueada: boolean; onSalvar: (a: Aula, s: StatusAula, c: string) => Promise<void> }) {
  const [status, setStatus] = useState<StatusAula>(aula.status === 'agendada' ? 'dada' : aula.status)
  const [conteudo, setConteudo] = useState(aula.conteudo ?? '')
  return (
    <div className="editor-aula">
      {bloqueada && (
        <p className="erro pequeno icone-texto">
          <LockSimpleIcon size={14} weight="fill" /> O mês deste aluno ainda não foi pago. Confira o repasse antes de dar a aula.
        </p>
      )}
      <div className="chips" role="group" aria-label="Como foi a aula">
        {(['dada', 'falta', 'remarcada', 'cancelada', 'agendada'] as StatusAula[]).map((s) => (
          <button key={s} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
            {STATUS_AULA[s]}
          </button>
        ))}
      </div>
      <label>
        Conteúdo da aula (opcional)
        <textarea rows={2} maxLength={5000} placeholder="Ex.: present perfect, leitura sobre Suits" value={conteudo} onChange={(e) => setConteudo(e.target.value)} />
      </label>
      <div>
        <button className="primario pequeno" onClick={() => void onSalvar(aula, status, conteudo)}>
          Salvar
        </button>
      </div>
    </div>
  )
}

export { somarDias }
export const proximoMes = (iso: string) => somarData(mesDe(iso), 'mensal')
