import { ArchiveIcon, PlusIcon } from '@phosphor-icons/react'
import { useMemo, useState, type FormEvent } from 'react'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { RAMOS, TIPOS_ITEM, type ItemProgressao, type Ramo, type TipoItem } from '../../lib/types'
import { mensagemErro, ok, useCarregar, vazioParaNull } from '../../lib/util'

export default function Catalogo() {
  const avisar = useAvisos()
  const { dados, erro, recarregar } = useCarregar(
    async () => ok(await supabase.from('progressao_itens').select('*').eq('arquivado', false).order('tipo').order('ramo').order('ordem').order('nome')) as ItemProgressao[],
    [],
  )
  const [tipo, setTipo] = useState<TipoItem>('especialidade')
  const [nome, setNome] = useState('')
  const [ramo, setRamo] = useState<Ramo | ''>('')
  const [requisitos, setRequisitos] = useState('')
  const [erroForm, setErroForm] = useState<string | null>(null)

  const grupos = useMemo(() => {
    const m = new Map<string, ItemProgressao[]>()
    for (const i of dados ?? []) {
      const k = i.tipo === 'etapa' ? `Etapas, ${i.ramo ? RAMOS[i.ramo] : 'todos os ramos'}` : `${TIPOS_ITEM[i.tipo]}s`
      m.set(k, [...(m.get(k) ?? []), i])
    }
    return [...m.entries()]
  }, [dados])

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    setErroForm(null)
    if (!nome.trim()) return setErroForm('Informe o nome.')
    if (tipo === 'etapa' && !ramo) return setErroForm('Etapas pertencem a um ramo.')
    try {
      const ordem = tipo === 'etapa' ? Math.max(0, ...(dados ?? []).filter((i) => i.tipo === 'etapa' && i.ramo === ramo).map((i) => i.ordem)) + 1 : 0
      ok(await supabase.from('progressao_itens').insert({ tipo, nome: nome.trim(), ramo: ramo || null, ordem, requisitos: vazioParaNull(requisitos) }))
      setNome('')
      setRequisitos('')
      avisar(`${TIPOS_ITEM[tipo]} adicionada ao catálogo`)
      void recarregar()
    } catch (err) {
      setErroForm(mensagemErro(err))
    }
  }

  async function arquivar(i: ItemProgressao) {
    const r = await supabase.from('progressao_itens').update({ arquivado: true }).eq('id', i.id)
    if (r.error) return avisar(r.error.message, { erro: true })
    avisar(`${i.nome} saiu do catálogo. Conquistas já registradas continuam.`, {
      desfazer: async () => {
        await supabase.from('progressao_itens').update({ arquivado: false }).eq('id', i.id)
        void recarregar()
      },
    })
    void recarregar()
  }

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <h1>Catálogo de progressão</h1>
          <p className="sutil pequeno">Etapas, especialidades e insígnias</p>
        </div>
      </header>
      <div className="detalhe-grade">
        <div className="pilha">
          {erro && <p className="erro">{erro}</p>}
          {!dados && !erro && <Esqueleto linhas={4} />}
          {dados && grupos.length === 0 && (
            <div className="cartao">
              <Vazio>Catálogo vazio.</Vazio>
            </div>
          )}
          {grupos.map(([g, itens]) => (
            <div key={g} className="cartao">
              <h2 style={{ marginBottom: '0.25rem' }}>{g}</h2>
              <ul className="lista">
                {itens.map((i) => (
                  <li key={i.id} className="linha">
                    <div className="corpo">
                      <span className="titulo">{i.nome}</span>
                      {(i.ramo && i.tipo !== 'etapa') || i.requisitos ? (
                        <span className="sub">{[i.tipo !== 'etapa' && i.ramo ? RAMOS[i.ramo] : null, i.requisitos].filter(Boolean).join(', ')}</span>
                      ) : null}
                    </div>
                    <button className="icone-btn" aria-label={`Arquivar ${i.nome}`} title="Tirar do catálogo" onClick={() => void arquivar(i)}>
                      <ArchiveIcon size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <form className="cartao formulario" onSubmit={adicionar} noValidate>
          <h2>Adicionar ao catálogo</h2>
          <p className="sutil pequeno">As etapas iniciais vieram do Programa Educativo da UEB; confira com o app oficial e ajuste o que for preciso.</p>
          <div className="chips" role="group" aria-label="Tipo">
            {(Object.keys(TIPOS_ITEM) as TipoItem[]).map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={tipo === t} onClick={() => setTipo(t)}>
                {TIPOS_ITEM[t]}
              </button>
            ))}
          </div>
          <label>
            Nome
            <input maxLength={120} placeholder={tipo === 'especialidade' ? 'Ex.: Primeiros socorros' : 'Nome'} value={nome} onChange={(e) => setNome(e.target.value)} />
          </label>
          <label>
            Ramo {tipo !== 'etapa' && '(opcional)'}
            <select value={ramo} onChange={(e) => setRamo(e.target.value as Ramo | '')}>
              <option value="">{tipo === 'etapa' ? 'Escolha o ramo' : 'Todos os ramos'}</option>
              {(Object.keys(RAMOS) as Ramo[]).map((r) => (
                <option key={r} value={r}>
                  {RAMOS[r]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Requisitos (opcional)
            <textarea rows={3} maxLength={20000} value={requisitos} onChange={(e) => setRequisitos(e.target.value)} />
          </label>
          {erroForm && (
            <p className="erro" role="alert">
              {erroForm}
            </p>
          )}
          <div>
            <button className="primario">
              <PlusIcon size={18} weight="bold" /> Adicionar
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
