import { FingerprintIcon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'

// Tela de trava: pede Face ID / digital ao abrir o app
export default function Desbloqueio() {
  const { desbloquear, sair } = useAuth()
  const [falhou, setFalhou] = useState(false)
  const [tentando, setTentando] = useState(false)
  const pediu = useRef(false)

  async function tentar() {
    setTentando(true)
    setFalhou(false)
    const ok = await desbloquear()
    setTentando(false)
    if (!ok) setFalhou(true)
  }

  // pede automaticamente uma vez ao abrir (o iOS pode exigir um toque; aí o botão resolve)
  useEffect(() => {
    if (pediu.current) return
    pediu.current = true
    void tentar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <main className="tela-auth">
      <div className="cartao auth" style={{ justifyItems: 'center', textAlign: 'center' }}>
        <img src="/jarvis/icon.svg" alt="" width={48} height={48} />
        <h1>Jarvis está travado</h1>
        <p className="sutil">Confirme que é você para continuar.</p>
        <button className="primario" style={{ width: '100%' }} disabled={tentando} onClick={() => void tentar()}>
          <FingerprintIcon size={20} /> {tentando ? 'Aguardando...' : 'Desbloquear'}
        </button>
        {falhou && (
          <p className="erro" role="alert">
            Não deu certo. Tente de novo ou entre com senha.
          </p>
        )}
        <button className="texto-btn" onClick={() => void sair()}>
          Entrar com senha
        </button>
      </div>
    </main>
  )
}
