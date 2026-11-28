import { ArchiveIcon, ArrowLeftIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { DIAS_SEMANA, NIVEIS, STATUS_AULA, type Aluno, type Aula, type HorarioAluno, type Pagamento } from '../../lib/types'
import { dataRelativa, hojeISO, lerValor, mensagemErro, moeda, ok, useCarregar, vazioParaNull } from '../../lib/util'
import { linkAulaSeguro, somarDias } from './Semana'

interface Form {
  nome: string
  contato: string
  nivel: string
  valor: string
  link: string
  obs: string
  ativo: boolean
}
const VAZIO: Form = { nome: '', contato: '', nivel: '', valor: '', link: '', obs: '', ativo: true }
const paraForm = (a: Aluno): Form => ({
  nome: a.nome,
  contato: a.contato ?? '',
  nivel: a.nivel ?? '',
  valor: a.valor_mensal != null ? String(a.valor_mensal).replace('.', ',') : '',
  link: a.link_aula ?? '',
  obs: a.observacoes ?? '',
  ativo: a.ativo,
})

export default function AlunoDetalhe() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navigate = useNavigate()
  const avisar = useAvisos()
  const [form, setForm] = useState<Form>(VAZIO)
  const [erroForm, setErroForm] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const dados = useCarregar(async () => {
    if (novo || !id) return null
    const [al, hr, pg, au] = await Promise.all([
      supabase.from('alunos').select('*').eq('id', id).single(),
      supabase.from('alunos_horarios').select('*').eq('aluno_id', id).order('dia_semana').order('hora'),
      supabase.from('pagamentos').select('*').eq('aluno_id', id).order('mes_ref', { ascending: false }).limit(12),
      supabase.from('aulas').select('*').eq('aluno_id', id).eq('arquivado', false).lte('data', hojeISO()).order('data', { ascending: false }).limit(12),
    ])
    return { aluno: ok(al) as Aluno, horarios: ok(hr) as HorarioAluno[], pagamentos: ok(pg) as Pagamento[], aulas: ok(au) as Aula[] }
  }, [id])

  useEffect(() => {
    setForm(dados.dados ? paraForm(dados.dados.aluno) : VAZIO)
  }, [dados.dados])
  const base = useMemo(() => (dados.dados ? paraForm(dados.dados.aluno) : VAZIO), [dados.dados])
  const alterado = !novo && JSON.stringify(base) !== JSON.stringify(form)

  const campo = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function salvar(e?: FormEvent) {
    e?.preventDefault()
    setErroForm(null)
    if (!form.nome.trim()) return setErroForm('Informe o nome do aluno.')
    const valor = form.valor.trim() ? lerValor(form.valor) : null
    if (form.valor.trim() && valor === null) return setErroForm('Valor mensal inválido. Ex.: 320 ou 320,00.')
    if (form.link.trim() && !linkAulaSeguro(form.link.trim())) return setErroForm('O link da aula precisa começar com https://')
    const linha = {
      nome: form.nome.trim(),
      contato: vazioParaNull(form.contato),
      nivel: vazioParaNull(form.nivel),
      valor_mensal: valor,
      link_aula: vazioParaNull(form.link),
      observacoes: vazioParaNull(form.obs),
      ativo: form.ativo,
    }
    setSalvando(true)
    try {
      if (novo) {
        const r = ok(await supabase.from('alunos').insert(linha).select('id').single()) as { id: string }
        navigate(`/alunos/aluno/${r.id}`, { replace: true })
        avisar('Aluno cadastrado. Agora adicione o horário fixo.')
      } else {
        ok(await supabase.from('alunos').update(linha).eq('id', id!))
        await dados.recarregar()
        avisar('Alterações salvas')
      }
    } catch (err) {
      setErroForm(mensagemErro(err))
    } finally {
      setSalvando(false)
    }
  }

  async function arquivar(valor: boolean) {
    try {
      ok(await supabase.from('alunos').update({ arquivado: valor, ativo: !valor }).eq('id', id!))
      await dados.recarregar()
      avisar(valor ? 'Aluno arquivado. As aulas futuras deixam de ser geradas.' : 'Aluno reativado', { desfazer: () => arquivar(!valor) })
    } catch (err) {
      avisar(mensagemErro(err), { erro: true })
    }
  }

  if (dados.erro) return <p className="erro">{dados.erro}</p>
  if (!novo && !dados.dados) return <Esqueleto linhas={4} />
  const aluno = dados.dados?.aluno

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <Link to="/alunos/lista" className="voltar">
            <ArrowLeftIcon size={16} /> Alunos
          </Link>
          <h1>{novo ? 'Novo aluno' : aluno!.nome}</h1>
          {aluno && (
            <div className="meta">
              {aluno.nivel && <span className="selo neutro">{aluno.nivel}</span>}
              {aluno.arquivado ? <span className="selo neutro">Arquivado</span> : !aluno.ativo && <span className="selo neutro">Pausado</span>}
            </div>
          )}
        </div>
        {aluno && (
          <button className="icone-btn" aria-label={aluno.arquivado ? 'Reativar' : 'Arquivar'} title={aluno.arquivado ? 'Reativar' : 'Arquivar'} onClick={() => void arquivar(!aluno.arquivado)}>
            <ArchiveIcon size={22} />
          </button>
        )}
      </header>

      <div className={novo ? '' : 'detalhe-grade'} style={novo ? { maxWidth: 640 } : undefined}>
        <form className="cartao formulario" onSubmit={salvar} noValidate>
          <h2>Dados</h2>
          <label>
            Nome
            <input maxLength={120} value={form.nome} onChange={(e) => campo('nome', e.target.value)} />
          </label>
          <div className="duas">
            <label>
              Contato
              <input maxLength={200} placeholder="WhatsApp ou e-mail" value={form.contato} onChange={(e) => campo('contato', e.target.value)} />
            </label>
            <label>
              Valor do repasse por mês
              <div className="campo-moeda">
                <span aria-hidden>R$</span>
                <input inputMode="decimal" placeholder="0,00" value={form.valor} onChange={(e) => campo('valor', e.target.value)} />
              </div>
            </label>
          </div>
          <div className="grupo-campo">
            <span className="rotulo-campo">Nível</span>
            <div className="chips">
              {NIVEIS.map((n) => (
                <button key={n} type="button" className="chip" aria-pressed={form.nivel === n} onClick={() => campo('nivel', form.nivel === n ? '' : n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label>
            Link da sala (Meet, Zoom)
            <input type="url" inputMode="url" placeholder="https://meet.google.com/..." value={form.link} onChange={(e) => campo('link', e.target.value)} />
          </label>
          <label>
            Observações
            <textarea rows={3} maxLength={5000} placeholder="Objetivos, dificuldades, materiais usados" value={form.obs} onChange={(e) => campo('obs', e.target.value)} />
          </label>
          {!novo && (
            <label className="check">
              <input type="checkbox" checked={form.ativo} onChange={(e) => campo('ativo', e.target.checked)} /> Aulas em andamento (desmarque para pausar)
            </label>
          )}
          {erroForm && (
            <p className="erro" role="alert">
              {erroForm}
            </p>
          )}
          {(novo || alterado) && (
            <div>
              <button className="primario" disabled={salvando}>
                {salvando ? 'Salvando...' : novo ? 'Cadastrar aluno' : 'Salvar alterações'}
              </button>
            </div>
          )}
        </form>

        {!novo && dados.dados && (
          <div className="pilha">
            <Horarios alunoId={id!} horarios={dados.dados.horarios} onMudou={() => void dados.recarregar()} />
            <div className="cartao">
              <h2 style={{ marginBottom: '0.25rem' }}>Pagamentos</h2>
              {dados.dados.pagamentos.length === 0 ? (
                <Vazio>Nenhum mês registrado. Marque os repasses em Pagamentos.</Vazio>
              ) : (
                <ul className="lista">
                  {dados.dados.pagamentos.map((p) => (
                    <li key={p.id} className="linha">
                      <div className="corpo">
                        <span className="titulo primeira-maiuscula">{new Date(p.mes_ref + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
                        <span className="sub">{p.data_repasse ? `Repasse em ${new Date(p.data_repasse + 'T12:00').toLocaleDateString('pt-BR')}` : 'Sem data de repasse'}</span>
                      </div>
                      <span className="valor">{p.valor != null ? moeda(Number(p.valor)) : ''}</span>
                      <span className={`selo ${p.status === 'pago' ? 'concluido' : p.status === 'isento' ? 'neutro' : 'cancelado'}`}>
                        {p.status === 'pago' ? 'Pago' : p.status === 'isento' ? 'Isento' : 'Pendente'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="cartao">
              <h2 style={{ marginBottom: '0.25rem' }}>Últimas aulas</h2>
              {dados.dados.aulas.length === 0 ? (
                <Vazio>Nenhuma aula até hoje.</Vazio>
              ) : (
                <ul className="lista">
                  {dados.dados.aulas.map((a) => (
                    <li key={a.id} className="linha">
                      <div className="corpo">
                        <span className="titulo">{dataRelativa(a.data)}, {a.hora}</span>
                        {a.conteudo && <span className="sub">{a.conteudo}</span>}
                      </div>
                      <span className="sutil pequeno">{STATUS_AULA[a.status]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function Horarios({ alunoId, horarios, onMudou }: { alunoId: string; horarios: HorarioAluno[]; onMudou: () => void }) {
  const avisar = useAvisos()
  const [dia, setDia] = useState(1)
  const [hora, setHora] = useState('19:00')
  const [dur, setDur] = useState('50')

  async function adicionar() {
    if (!/^\d{2}:\d{2}$/.test(hora)) return avisar('Informe o horário.', { erro: true })
    const r = await supabase.from('alunos_horarios').insert({ aluno_id: alunoId, dia_semana: dia, hora, duracao_min: Number(dur) || 50 })
    if (r.error) return avisar(r.error.code === '23505' ? 'Esse horário já existe.' : r.error.message, { erro: true })
    sessionStorage.removeItem('jarvis:aulas-geradas')
    await supabase.rpc('alunos_gerar_aulas', { p_ate: somarDias(hojeISO(), 35) })
    avisar('Horário adicionado. As aulas das próximas semanas já foram criadas.')
    onMudou()
  }

  async function remover(h: HorarioAluno) {
    const r = await supabase.from('alunos_horarios').delete().eq('id', h.id)
    if (r.error) return avisar(r.error.message, { erro: true })
    avisar('Horário removido. As aulas já criadas continuam na semana; cancele-as se precisar.', {
      desfazer: async () => {
        await supabase.from('alunos_horarios').insert({ aluno_id: alunoId, dia_semana: h.dia_semana, hora: h.hora, duracao_min: h.duracao_min })
        onMudou()
      },
    })
    onMudou()
  }

  return (
    <div className="cartao">
      <h2 style={{ marginBottom: '0.25rem' }}>Horário fixo</h2>
      {horarios.length === 0 && <Vazio>Sem horário. Adicione o dia e a hora da aula semanal.</Vazio>}
      <ul className="lista">
        {horarios.map((h) => (
          <li key={h.id} className="linha">
            <div className="corpo">
              <span className="titulo">
                {DIAS_SEMANA[h.dia_semana]}, {h.hora}
              </span>
              <span className="sub">{h.duracao_min} min</span>
            </div>
            <button className="icone-btn" aria-label={`Remover horário de ${DIAS_SEMANA[h.dia_semana]}`} onClick={() => void remover(h)}>
              <XIcon size={18} />
            </button>
          </li>
        ))}
      </ul>
      <div className="linha-horario" style={{ marginTop: '0.75rem' }}>
        <select aria-label="Dia da semana" value={dia} onChange={(e) => setDia(Number(e.target.value))}>
          {DIAS_SEMANA.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
        <input type="time" aria-label="Horário" value={hora} onChange={(e) => setHora(e.target.value)} />
        <input inputMode="numeric" aria-label="Duração em minutos" style={{ flex: '0 1 80px' }} value={dur} onChange={(e) => setDur(e.target.value.replace(/\D/g, ''))} />
        <button className="pequeno" onClick={() => void adicionar()}>
          <PlusIcon size={16} /> Horário
        </button>
      </div>
    </div>
  )
}
