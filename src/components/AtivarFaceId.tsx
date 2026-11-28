import { FingerprintIcon } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import * as bloqueio from '../lib/bloqueio'
import { mensagemErro } from '../lib/util'
import { useAvisos } from './Avisos'

const CHAVE_DISPENSADO = 'jarvis:faceid-convite-dispensado'

// Cartão para ativar/desativar o desbloqueio com Face ID neste aparelho.
// modo "convite": aparece na tela inicial só se ainda não ativou nem dispensou.
export default function AtivarFaceId({ modo }: { modo: 'conta' | 'convite' }) {
  const { session, bloqueioMudou } = useAuth()
  const avisar = useAvisos()
  const [suporta, setSuporta] = useState<boolean | null>(null)
  const [ativo, setAtivo] = useState(bloqueio.ativo())
  const [dispensado, setDispensado] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_DISPENSADO) === '1'
    } catch {
      return false
    }
  })
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    void bloqueio.suportado().then(setSuporta)
  }, [])

  async function ativar() {
    setOcupado(true)
    try {
      await bloqueio.ativar(session?.user.email ?? 'pedro')
      setAtivo(true)
      bloqueioMudou()
      avisar('Desbloqueio ativado. Agora o login dura até 30 dias neste aparelho.')
    } catch (e) {
      avisar(e instanceof DOMException ? 'Cadastro cancelado.' : mensagemErro(e), { erro: true })
    } finally {
      setOcupado(false)
    }
  }

  function desativar() {
    bloqueio.desativar()
    setAtivo(false)
    avisar('Desbloqueio desativado. O app volta a sair sozinho após 2 horas sem uso.')
  }

  if (suporta === null) return null
  if (modo === 'convite' && (!suporta || ativo || dispensado)) return null

  const nome = /iPhone|iPad|Mac/.test(navigator.userAgent) ? 'Face ID ou Touch ID' : 'digital, rosto ou PIN do aparelho'

  if (modo === 'convite')
    return (
      <div className="cartao formulario" style={{ marginBottom: '1rem' }}>
        <div className="cab-mini" style={{ fontSize: '1rem', color: 'var(--texto)', fontWeight: 600 }}>
          <FingerprintIcon size={20} /> Pare de digitar senha toda hora
        </div>
        <p className="sutil">
          Ative o desbloqueio com {nome}: o Jarvis fica conectado por até 30 dias e pede só o seu rosto ou digital ao abrir.
        </p>
        <div className="acoes">
          <button className="primario" disabled={ocupado} onClick={() => void ativar()}>
            {ocupado ? 'Aguardando...' : 'Ativar'}
          </button>
          <button
            onClick={() => {
              try {
                localStorage.setItem(CHAVE_DISPENSADO, '1')
              } catch {
                /* ignora */
              }
              setDispensado(true)
            }}
          >
            Agora não
          </button>
        </div>
      </div>
    )

  return (
    <div className="cartao formulario">
      <div className="cab-mini" style={{ fontSize: '1rem', color: 'var(--texto)', fontWeight: 600 }}>
        <FingerprintIcon size={20} /> Desbloqueio neste aparelho
      </div>
      {!suporta ? (
        <p className="sutil">Este aparelho ou navegador não tem {nome} disponível. O app sai sozinho após 2 horas sem uso.</p>
      ) : ativo ? (
        <>
          <p className="sutil">
            Ativado. O app pede {nome} ao abrir e ao voltar depois de 5 minutos. Senha e código do autenticador só a cada 30 dias sem uso.
          </p>
          <div>
            <button onClick={desativar}>Desativar</button>
          </div>
        </>
      ) : (
        <>
          <p className="sutil">
            Ative para ficar conectado por até 30 dias e desbloquear com {nome}. Sem isso, o app sai após 2 horas sem uso.
          </p>
          <div>
            <button className="primario" disabled={ocupado} onClick={() => void ativar()}>
              {ocupado ? 'Aguardando...' : 'Ativar desbloqueio'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
