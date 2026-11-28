import { MagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { DIAS_CURTOS, type Aluno, type HorarioAluno } from '../../lib/types'
import { moeda, ok, useCarregar } from '../../lib/util'

export default function Alunos() {
  const [arquivados, setArquivados] = useState(false)
  const [busca, setBusca] = useState('')
  const { dados, erro } = useCarregar(async () => {
    const [al, hr] = await Promise.all([
      supabase.from('alunos').select('*').eq('arquivado', arquivados).order('nome'),
      supabase.from('alunos_horarios').select('*').order('dia_semana').order('hora'),
    ])
    return { alunos: ok(al) as Aluno[], horarios: ok(hr) as HorarioAluno[] }
  }, [arquivados])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return (dados?.alunos ?? []).filter((a) => !b || a.nome.toLowerCase().includes(b))
  }, [dados, busca])

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <h1>Alunos</h1>
          <p className="sutil pequeno">Alunos de inglês</p>
        </div>
        <Link to="/alunos/aluno/novo" className="botao primario">
          <PlusIcon size={18} weight="bold" /> Novo
        </Link>
      </header>
      <div className="filtros">
        <div className="busca">
          <MagnifyingGlassIcon size={18} />
          <input type="search" aria-label="Buscar aluno" placeholder="Buscar aluno" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="segmentos" role="group" aria-label="Filtrar">
          <button aria-pressed={!arquivados} onClick={() => setArquivados(false)}>
            Atuais
          </button>
          <button aria-pressed={arquivados} onClick={() => setArquivados(true)}>
            Arquivados
          </button>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {!dados && !erro && <Esqueleto linhas={3} />}
      {dados && lista.length === 0 && (
        <div className="cartao">
          <Vazio
            acao={
              !arquivados &&
              !busca && (
                <Link to="/alunos/aluno/novo" className="botao pequeno">
                  <PlusIcon size={16} /> Cadastrar aluno
                </Link>
              )
            }
          >
            {busca ? `Nenhum aluno com "${busca}".` : arquivados ? 'Nenhum aluno arquivado.' : 'Nenhum aluno cadastrado ainda.'}
          </Vazio>
        </div>
      )}
      <div className="grade-cartoes">
        {lista.map((a) => {
          const hs = dados!.horarios.filter((h) => h.aluno_id === a.id)
          return (
            <Link key={a.id} to={`/alunos/aluno/${a.id}`} className="cartao cartao-link">
              <div className="topo">
                <h3>{a.nome}</h3>
                {a.nivel && <span className="selo neutro">{a.nivel}</span>}
              </div>
              <p className="sutil pequeno">{hs.length ? hs.map((h) => `${DIAS_CURTOS[h.dia_semana]} ${h.hora}`).join(', ') : 'Sem horário fixo'}</p>
              <p className="sutil pequeno">
                {a.valor_mensal != null ? `${moeda(Number(a.valor_mensal))} por mês` : 'Valor não informado'}
                {!a.ativo && ', pausado'}
              </p>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
