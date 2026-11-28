import { CaretLeftIcon, CaretRightIcon, CheckIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAvisos } from '../../components/Avisos'
import { Esqueleto, Vazio } from '../../components/Estados'
import { supabase } from '../../lib/supabase'
import type { Aluno, Pagamento } from '../../lib/types'
import { hojeISO, lerValor, mensagemErro, mesISO, moeda, nomeMes, ok, somarMes, useCarregar } from '../../lib/util'

// Confere os repasses da escola mês a mês. Marcar como pago lança a entrada nas Finanças.
export default function Pagamentos() {
  const avisar = useAvisos()
  const [mes, setMes] = useState(mesISO())
  const mesRef = `${mes}-01`
  const [aberto, setAberto] = useState<string | null>(null)

  const { dados, erro, recarregar } = useCarregar(async () => {
    const [al, pg] = await Promise.all([
      supabase.from('alunos').select('*').eq('arquivado', false).order('nome'),
      supabase.from('pagamentos').select('*').eq('mes_ref', mesRef),
    ])
    return { alunos: ok(al) as Aluno[], pagamentos: ok(pg) as Pagamento[] }
  }, [mesRef])

  const linhas = useMemo(() => {
    if (!dados) return []
    return dados.alunos
      .map((a) => ({ aluno: a, pg: dados.pagamentos.find((p) => p.aluno_id === a.id) ?? null }))
      .filter((l) => l.aluno.ativo || l.pg)
  }, [dados])
  const recebido = linhas.filter((l) => l.pg?.status === 'pago').reduce((s, l) => s + Number(l.pg!.valor ?? 0), 0)
  const pendentes = linhas.filter((l) => !l.pg || l.pg.status === 'pendente')
  const aReceber = pendentes.reduce((s, l) => s + Number(l.aluno.valor_mensal ?? 0), 0)

  async function marcar(aluno: Aluno, pg: Pagamento | null, status: Pagamento['status'], valor: number | null, data: string | null) {
    const linha = { aluno_id: aluno.id, mes_ref: mesRef, status, valor, data_repasse: status === 'pago' ? data : null }
    try {
      ok(await supabase.from('pagamentos').upsert(linha, { onConflict: 'aluno_id,mes_ref' }))
      setAberto(null)
      const antes = pg ? { status: pg.status, valor: pg.valor, data_repasse: pg.data_repasse } : { status: 'pendente' as const, valor: null, data_repasse: null }
      avisar(status === 'pago' ? `${aluno.nome}: pago. Entrada lançada nas Finanças.` : status === 'isento' ? `${aluno.nome}: isento neste mês` : `${aluno.nome}: voltou para pendente`, {
        desfazer: async () => {
          await supabase.from('pagamentos').update(antes).eq('aluno_id', aluno.id).eq('mes_ref', mesRef)
          void recarregar()
        },
      })
      void recarregar()
    } catch (e) {
      avisar(mensagemErro(e), { erro: true })
    }
  }

  return (
    <section>
      <header className="cabecalho">
        <div className="titulos">
          <h1>Pagamentos</h1>
          <p className="sutil pequeno">Repasses da escola</p>
        </div>
        <div className="seletor-mes" role="group" aria-label="Mês">
          <button className="icone-btn" aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))}>
            <CaretLeftIcon size={20} />
          </button>
          <span>{nomeMes(mes)}</span>
          <button className="icone-btn" aria-label="Próximo mês" onClick={() => setMes(somarMes(mes, 1))}>
            <CaretRightIcon size={20} />
          </button>
        </div>
      </header>

      {erro && <p className="erro">{erro}</p>}
      {!dados && !erro && <Esqueleto linhas={4} />}
      {dados && (
        <>
          <div className="cartao numeros" style={{ marginBottom: '1rem' }}>
            <div>
              <span className="rotulo-num">Recebido</span>
              <span className="num ok-texto">{moeda(recebido)}</span>
            </div>
            <div>
              <span className="rotulo-num">A receber</span>
              <span className="num">{moeda(aReceber)}</span>
            </div>
            <div>
              <span className="rotulo-num">Pendentes</span>
              <span className={`num ${pendentes.length ? 'atrasada' : ''}`}>{pendentes.length}</span>
            </div>
          </div>
          <div className="cartao">
            {linhas.length === 0 ? (
              <Vazio
                acao={
                  <Link to="/alunos/aluno/novo" className="botao pequeno">
                    Cadastrar aluno
                  </Link>
                }
              >
                Nenhum aluno ativo neste mês.
              </Vazio>
            ) : (
              <ul className="lista">
                {linhas.map(({ aluno, pg }) => {
                  const status = pg?.status ?? 'pendente'
                  return (
                    <li key={aluno.id}>
                      <div className="linha">
                        <button className="corpo botao-linha" aria-expanded={aberto === aluno.id} onClick={() => setAberto(aberto === aluno.id ? null : aluno.id)}>
                          <span className="titulo">{aluno.nome}</span>
                          <span className="sub">
                            {status === 'pago' && pg?.data_repasse
                              ? `Repasse em ${new Date(pg.data_repasse + 'T12:00').toLocaleDateString('pt-BR')}`
                              : aluno.valor_mensal != null
                                ? `${moeda(Number(aluno.valor_mensal))} por mês`
                                : 'Valor não informado'}
                          </span>
                        </button>
                        {status === 'pago' && <span className="valor ok-texto">{moeda(Number(pg?.valor ?? 0))}</span>}
                        {status === 'pendente' ? (
                          <button className="pequeno" onClick={() => setAberto(aluno.id)}>
                            <CheckIcon size={16} /> Pago
                          </button>
                        ) : (
                          <span className={`selo ${status === 'pago' ? 'concluido' : 'neutro'}`}>{status === 'pago' ? 'Pago' : 'Isento'}</span>
                        )}
                      </div>
                      {aberto === aluno.id && <EditorPagamento aluno={aluno} pg={pg} onMarcar={marcar} />}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function EditorPagamento({
  aluno,
  pg,
  onMarcar,
}: {
  aluno: Aluno
  pg: Pagamento | null
  onMarcar: (a: Aluno, pg: Pagamento | null, s: Pagamento['status'], v: number | null, d: string | null) => Promise<void>
}) {
  const [valor, setValor] = useState(String(pg?.valor ?? aluno.valor_mensal ?? '').replace('.', ','))
  const [data, setData] = useState(pg?.data_repasse ?? hojeISO())
  const [erro, setErro] = useState<string | null>(null)
  return (
    <div className="editor-aula" style={{ paddingLeft: '0.15rem' }}>
      <div className="duas sempre-duas">
        <label>
          Valor recebido
          <div className="campo-moeda">
            <span aria-hidden>R$</span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>
        </label>
        <label>
          Data do repasse
          <input type="date" max={hojeISO()} value={data} onChange={(e) => setData(e.target.value)} />
        </label>
      </div>
      {erro && <p className="erro pequeno">{erro}</p>}
      <div className="acoes">
        <button
          className="primario pequeno"
          onClick={() => {
            const v = lerValor(valor)
            if (!v) return setErro('Informe o valor recebido.')
            void onMarcar(aluno, pg, 'pago', v, data || hojeISO())
          }}
        >
          Confirmar pagamento
        </button>
        <button className="pequeno" onClick={() => void onMarcar(aluno, pg, 'isento', null, null)}>
          Isento neste mês
        </button>
        {pg && pg.status !== 'pendente' && (
          <button className="pequeno" onClick={() => void onMarcar(aluno, pg, 'pendente', pg.valor, null)}>
            Voltar para pendente
          </button>
        )}
      </div>
    </div>
  )
}
