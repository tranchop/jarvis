import { ArchiveIcon, ArrowLeftIcon, CheckCircleIcon, PlusIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { RAMOS, TIPOS_ITEM, type Conquista, type ItemProgressao, type Jovem, type Ramo } from '../../lib/types'
import { hojeISO, mensagemErro, ok, useCarregar, vazioParaNull } from '../../lib/util'

interface Form {
  nome: string
  ramo: Ramo
  nascimento: string
  entrada: string
  registro: string
  respNome: string
  respContato: string
  obs: string
  ativo: boolean
}
const VAZIO: Form = { nome: '', ramo: 'escoteiro', nascimento: '', entrada: '', registro: '', respNome: '', respContato: '', obs: '', ativo: true }
const paraForm = (j: Jovem): Form => ({
  nome: j.nome,
  ramo: j.ramo,
  nascimento: j.data_nascimento ?? '',
  entrada: j.data_entrada ?? '',
  registro: j.registro_ueb ?? '',
  respNome: j.responsavel_nome ?? '',
  respContato: j.responsavel_contato ?? '',
  obs: j.observacoes ?? '',
  ativo: j.ativo,
})
const fmt = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('pt-BR')

export default function JovemDetalhe() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navigate = useNavigate()
  const avisar = useAvisos()
  const [form, setForm] = useState<Form>(VAZIO)
  const [erroForm, setErroForm] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [dataConq, setDataConq] = useState(hojeISO())
  const [itemExtra, setItemExtra] = useState('')

  const dados = useCarregar(async () => {
    const it = ok(await supabase.from('progressao_itens').select('*').eq('arquivado', false).order('ordem').order('nome')) as ItemProgressao[]
    if (novo || !id) return { jovem: null, itens: it, conquistas: [] as Conquista[] }
    const [jv, cq] = await Promise.all([
      supabase.from('jovens').select('*').eq('id', id).single(),
      supabase.from('conquistas').select('*').eq('jovem_id', id).eq('arquivado', false).order('data'),
    ])
    return { jovem: ok(jv) as Jovem, itens: it, conquistas: ok(cq) as Conquista[] }
  }, [id])

  useEffect(() => {
    setForm(dados.dados?.jovem ? paraForm(dados.dados.jovem) : VAZIO)
  }, [dados.dados])
  const base = useMemo(() => (dados.dados?.jovem ? paraForm(dados.dados.jovem) : VAZIO), [dados.dados])
  const alterado = !novo && JSON.stringify(base) !== JSON.stringify(form)
  const campo = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function salvar(e?: FormEvent) {
    e?.preventDefault()
    setErroForm(null)
    if (!form.nome.trim()) return setErroForm('Informe o nome.')
    const linha = {
      nome: form.nome.trim(),
      ramo: form.ramo,
      data_nascimento: form.nascimento || null,
      data_entrada: form.entrada || null,
      registro_ueb: vazioParaNull(form.registro),
      responsavel_nome: vazioParaNull(form.respNome),
      responsavel_contato: vazioParaNull(form.respContato),
      observacoes: vazioParaNull(form.obs),
      ativo: form.ativo,
    }
    setSalvando(true)
    try {
      if (novo) {
        const r = ok(await supabase.from('jovens').insert(linha).select('id').single()) as { id: string }
        navigate(`/escotismo/jovem/${r.id}`, { replace: true })
        avisar('Jovem cadastrado. Agora registre a progressão.')
      } else {
        ok(await supabase.from('jovens').update(linha).eq('id', id!))
        await dados.recarregar()
        avisar('Alterações salvas')
      }
    } catch (err) {
      setErroForm(mensagemErro(err))
    } finally {
      setSalvando(false)
    }
  }

  async function conquistar(item: ItemProgressao) {
    try {
      ok(await supabase.from('conquistas').insert({ jovem_id: id, item_id: item.id, data: dataConq || hojeISO() }))
      await dados.recarregar()
      avisar(`${item.nome} registrado em ${fmt(dataConq || hojeISO())}`)
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  async function remover(c: Conquista, nome: string) {
    try {
      ok(await supabase.from('conquistas').update({ arquivado: true }).eq('id', c.id))
      await dados.recarregar()
      avisar(`${nome} removido`, {
        desfazer: async () => {
          await supabase.from('conquistas').update({ arquivado: false }).eq('id', c.id)
          void dados.recarregar()
        },
      })
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  async function arquivar(valor: boolean) {
    try {
      ok(await supabase.from('jovens').update({ arquivado: valor }).eq('id', id!))
      if (valor) navigate('/escotismo')
      avisar(valor ? 'Jovem arquivado' : 'Jovem reativado', {
        desfazer: async () => {
          await supabase.from('jovens').update({ arquivado: !valor }).eq('id', id!)
        },
      })
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  if (dados.erro) return <p className="erro">{dados.erro}</p>
  if (!dados.dados) return <Esqueleto linhas={4} />
  const { jovem, itens, conquistas } = dados.dados
  const doJovem = (i: ItemProgressao) => conquistas.find((c) => c.item_id === i.id)
  const etapas = jovem ? itens.filter((i) => i.tipo === 'etapa' && i.ramo === jovem.ramo) : []
  const outrasConq = conquistas.filter((c) => !etapas.some((e) => e.id === c.item_id))
  const disponiveis = jovem ? itens.filter((i) => i.tipo !== 'etapa' && (!i.ramo || i.ramo === jovem.ramo) && !doJovem(i)) : []
  const nomeItem = (itemId: string) => itens.find((i) => i.id === itemId)

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <Link to="/escotismo" className="voltar">
            <ArrowLeftIcon size={16} /> Jovens
          </Link>
          <h1>{novo ? 'Novo jovem' : jovem!.nome}</h1>
          {jovem && (
            <div className="meta">
              <span className="selo neutro">{RAMOS[jovem.ramo]}</span>
              {jovem.registro_ueb && <span>Registro {jovem.registro_ueb}</span>}
              {jovem.data_entrada && <span>Entrou em {fmt(jovem.data_entrada)}</span>}
            </div>
          )}
        </div>
        {jovem && (
          <button className="icone-btn" aria-label="Arquivar" title="Arquivar" onClick={() => void arquivar(true)}>
            <ArchiveIcon size={22} />
          </button>
        )}
      </header>

      <div className={novo ? '' : 'detalhe-grade'} style={novo ? { maxWidth: 640 } : undefined}>
        {!novo && jovem && (
          <div className="pilha">
            <div className="cartao">
              <div className="cartao-topo">
                <h2>Etapas</h2>
                <label className="icone-texto pequeno sutil" style={{ fontWeight: 400 }}>
                  Data
                  <input type="date" max={hojeISO()} style={{ width: 'auto', minHeight: 36, padding: '0.3rem 0.5rem' }} value={dataConq} onChange={(e) => setDataConq(e.target.value)} />
                </label>
              </div>
              {etapas.length === 0 ? (
                <Vazio
                  acao={
                    <Link to="/escotismo/catalogo" className="botao pequeno">
                      Abrir catálogo
                    </Link>
                  }
                >
                  Não há etapas cadastradas para o ramo {RAMOS[jovem.ramo]}. Adicione no catálogo.
                </Vazio>
              ) : (
                <div className="etapas">
                  {etapas.map((e) => {
                    const c = doJovem(e)
                    return (
                      <button
                        key={e.id}
                        className={`etapa ${c ? 'conquistada' : ''}`}
                        aria-pressed={Boolean(c)}
                        onClick={() => void (c ? remover(c, e.nome) : conquistar(e))}
                        title={c ? 'Tocar para remover' : 'Tocar para registrar com a data acima'}
                      >
                        <span className="icone-texto">
                          {c && <CheckCircleIcon size={16} weight="fill" />} {e.nome}
                        </span>
                        <span className="pequeno sutil">{c ? fmt(c.data) : 'Não conquistada'}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="cartao">
              <h2 style={{ marginBottom: '0.25rem' }}>Especialidades e insígnias</h2>
              {outrasConq.length === 0 && <Vazio>Nenhuma registrada.</Vazio>}
              <ul className="lista">
                {outrasConq.map((c) => {
                  const it = nomeItem(c.item_id)
                  return (
                    <li key={c.id} className="linha">
                      <div className="corpo">
                        <span className="titulo">{it?.nome ?? 'Item'}</span>
                        <span className="sub">
                          {it ? TIPOS_ITEM[it.tipo] : ''}, {fmt(c.data)}
                        </span>
                      </div>
                      <button className="icone-btn" aria-label={`Remover ${it?.nome}`} onClick={() => void remover(c, it?.nome ?? 'Item')}>
                        <XIcon size={18} />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="adicionar-linha">
                <select aria-label="Item do catálogo" value={itemExtra} onChange={(e) => setItemExtra(e.target.value)}>
                  <option value="">{disponiveis.length ? 'Escolher do catálogo...' : 'Catálogo sem itens disponíveis'}</option>
                  {disponiveis.map((i) => (
                    <option key={i.id} value={i.id}>
                      {TIPOS_ITEM[i.tipo]}: {i.nome}
                    </option>
                  ))}
                </select>
                <button
                  className="icone-btn"
                  style={{ border: '1px solid var(--borda)', background: 'var(--superficie-2)' }}
                  aria-label="Registrar conquista"
                  disabled={!itemExtra}
                  onClick={() => {
                    const it = itens.find((i) => i.id === itemExtra)
                    if (it) void conquistar(it).then(() => setItemExtra(''))
                  }}
                >
                  <PlusIcon size={18} />
                </button>
              </div>
              <Link to="/escotismo/catalogo" className="texto-btn pequeno" style={{ padding: 0 }}>
                Cadastrar especialidade no catálogo
              </Link>
            </div>
          </div>
        )}

        <form className="cartao formulario" onSubmit={salvar} noValidate>
          <h2>Dados</h2>
          <label>
            Nome
            <input maxLength={120} value={form.nome} onChange={(e) => campo('nome', e.target.value)} />
          </label>
          <div className="grupo-campo">
            <span className="rotulo-campo">Ramo</span>
            <div className="chips">
              {(Object.keys(RAMOS) as Ramo[]).map((r) => (
                <button key={r} type="button" className="chip" aria-pressed={form.ramo === r} onClick={() => campo('ramo', r)}>
                  {RAMOS[r]}
                </button>
              ))}
            </div>
          </div>
          <div className="duas">
            <label>
              Nascimento
              <input type="date" value={form.nascimento} onChange={(e) => campo('nascimento', e.target.value)} />
            </label>
            <label>
              Entrada no grupo
              <input type="date" value={form.entrada} onChange={(e) => campo('entrada', e.target.value)} />
            </label>
            <label>
              Registro UEB
              <input maxLength={40} value={form.registro} onChange={(e) => campo('registro', e.target.value)} />
            </label>
            <label>
              Responsável
              <input maxLength={120} value={form.respNome} onChange={(e) => campo('respNome', e.target.value)} />
            </label>
          </div>
          <label>
            Contato do responsável
            <input maxLength={200} placeholder="Telefone ou e-mail" value={form.respContato} onChange={(e) => campo('respContato', e.target.value)} />
          </label>
          <label>
            Observações
            <textarea rows={3} maxLength={5000} value={form.obs} onChange={(e) => campo('obs', e.target.value)} />
          </label>
          {!novo && (
            <label className="check">
              <input type="checkbox" checked={form.ativo} onChange={(e) => campo('ativo', e.target.checked)} /> Participando das atividades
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
                {salvando ? 'Salvando...' : novo ? 'Cadastrar jovem' : 'Salvar alterações'}
              </button>
            </div>
          )}
        </form>
      </div>
    </section>
  )
}
