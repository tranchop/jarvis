import { DownloadSimpleIcon, MagnifyingGlassIcon, PlusIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import { RAMOS, TIPOS_ITEM, type Conquista, type ItemProgressao, type Jovem, type Ramo } from '../../lib/types'
import { hojeISO, mensagemErro, ok, useCarregar } from '../../lib/util'

type Filtro = Ramo | 'todos'

// CSV com separador ";" (abre direto no Excel em português)
function csv(linhas: (string | null | undefined)[][]) {
  const cel = (v: string | null | undefined) => {
    const t = (v ?? '').replace(/"/g, '""')
    return /[";\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${/^[=+\-@]/.test(t) ? "'" : ''}${t}"` : t
  }
  return '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n')
}

export default function Jovens() {
  const avisar = useAvisos()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busca, setBusca] = useState('')
  const { dados, erro } = useCarregar(async () => {
    const [jv, it, cq] = await Promise.all([
      supabase.from('jovens').select('*').eq('arquivado', false).order('nome'),
      supabase.from('progressao_itens').select('*').eq('arquivado', false),
      supabase.from('conquistas').select('*').eq('arquivado', false),
    ])
    return { jovens: ok(jv) as Jovem[], itens: ok(it) as ItemProgressao[], conquistas: ok(cq) as Conquista[] }
  }, [])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return (dados?.jovens ?? []).filter((j) => (filtro === 'todos' || j.ramo === filtro) && (!b || j.nome.toLowerCase().includes(b)))
  }, [dados, filtro, busca])

  function progresso(j: Jovem) {
    if (!dados) return { feitas: 0, total: 0, ultima: null as string | null }
    const etapas = dados.itens.filter((i) => i.tipo === 'etapa' && i.ramo === j.ramo)
    const minhas = dados.conquistas.filter((c) => c.jovem_id === j.id)
    const feitas = etapas.filter((e) => minhas.some((c) => c.item_id === e.id))
    const ultima = feitas.sort((a, b) => b.ordem - a.ordem)[0]?.nome ?? null
    return { feitas: feitas.length, total: etapas.length, ultima, especialidades: minhas.length - feitas.length }
  }

  function exportar() {
    if (!dados) return
    try {
      const itens = new Map(dados.itens.map((i) => [i.id, i]))
      const linhas: (string | null)[][] = [['Jovem', 'Ramo', 'Registro UEB', 'Tipo', 'Item', 'Data', 'Observação']]
      for (const j of dados.jovens) {
        const cs = dados.conquistas.filter((c) => c.jovem_id === j.id).sort((a, b) => a.data.localeCompare(b.data))
        if (!cs.length) linhas.push([j.nome, RAMOS[j.ramo], j.registro_ueb, '', '', '', ''])
        for (const c of cs) {
          const it = itens.get(c.item_id)
          linhas.push([j.nome, RAMOS[j.ramo], j.registro_ueb, it ? TIPOS_ITEM[it.tipo] : '', it?.nome ?? '', new Date(c.data + 'T12:00').toLocaleDateString('pt-BR'), c.observacao])
        }
      }
      const url = URL.createObjectURL(new Blob([csv(linhas)], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `progressao-escoteiros-${hojeISO()}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      avisar('Planilha baixada')
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <h1>Jovens</h1>
          <p className="sutil pequeno">Grupo Escoteiro 132/SP</p>
        </div>
        <div className="acoes">
          <button className="icone-btn" aria-label="Exportar planilha" title="Exportar planilha" onClick={exportar} disabled={!dados?.jovens.length}>
            <DownloadSimpleIcon size={22} />
          </button>
          <Link to="/escotismo/jovem/novo" className="botao primario">
            <PlusIcon size={18} weight="bold" /> Novo
          </Link>
        </div>
      </header>
      <div className="filtros">
        <div className="busca">
          <MagnifyingGlassIcon size={18} />
          <input type="search" aria-label="Buscar jovem" placeholder="Buscar jovem" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="segmentos" role="group" aria-label="Ramo">
          {(['todos', 'lobinho', 'escoteiro', 'senior', 'pioneiro'] as Filtro[]).map((r) => (
            <button key={r} aria-pressed={filtro === r} onClick={() => setFiltro(r)}>
              {r === 'todos' ? 'Todos' : RAMOS[r]}
            </button>
          ))}
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {!dados && !erro && <Esqueleto linhas={3} />}
      {dados && lista.length === 0 && (
        <div className="cartao">
          <Vazio
            acao={
              !busca && (
                <Link to="/escotismo/jovem/novo" className="botao pequeno">
                  <PlusIcon size={16} /> Cadastrar jovem
                </Link>
              )
            }
          >
            {busca ? `Ninguém com "${busca}".` : 'Nenhum jovem cadastrado neste ramo. Cadastre e registre a progressão aqui, com backup seguro.'}
          </Vazio>
        </div>
      )}
      <div className="grade-cartoes">
        {lista.map((j) => {
          const p = progresso(j)
          return (
            <Link key={j.id} to={`/escotismo/jovem/${j.id}`} className="cartao cartao-link">
              <div className="topo">
                <h3>{j.nome}</h3>
                <span className="selo neutro">{RAMOS[j.ramo]}</span>
              </div>
              {p.total > 0 && (
                <span className="mini-progresso">
                  <span className="barra" aria-hidden>
                    <div style={{ transform: `scaleX(${p.feitas / p.total})` }} />
                  </span>
                  {p.ultima ? `Etapa: ${p.ultima}` : 'Nenhuma etapa'}
                </span>
              )}
              {!!p.especialidades && <span className="sutil pequeno">{p.especialidades} outras conquistas</span>}
              {!j.ativo && <span className="sutil pequeno">Inativo</span>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
