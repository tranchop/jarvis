import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import * as bloqueio from './bloqueio'
import { supabase } from './supabase'

type Nivel = 'carregando' | 'deslogado' | 'precisa_2fa' | 'ok'

interface AuthCtx {
  nivel: Nivel
  session: Session | null
  bloqueado: boolean
  desbloquear: () => Promise<boolean>
  atualizar: () => Promise<void>
  sair: () => Promise<void>
  bloqueioMudou: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

// Sem desbloqueio por Face ID neste aparelho: sai sozinho após 2 h sem uso.
// Com Face ID ativado: a sessão dura até 30 dias sem uso, e o app pede
// Face ID ao abrir ou ao voltar depois de 5 min fora.
const LIMITE_SEM_BLOQUEIO_MS = 2 * 60 * 60 * 1000
const LIMITE_COM_BLOQUEIO_MS = 30 * 24 * 60 * 60 * 1000
const BLOQUEAR_APOS_MS = 5 * 60 * 1000
const CHAVE_ATIVIDADE = 'jarvis:ultima-atividade'

function marcarAtividade() {
  try {
    localStorage.setItem(CHAVE_ATIVIDADE, String(Date.now()))
  } catch {
    /* modo privado: ignora */
  }
}

function inativoDemais(): boolean {
  try {
    const v = Number(localStorage.getItem(CHAVE_ATIVIDADE) ?? 0)
    const limite = bloqueio.ativo() ? LIMITE_COM_BLOQUEIO_MS : LIMITE_SEM_BLOQUEIO_MS
    return v > 0 && Date.now() - v > limite
  } catch {
    return false
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [nivel, setNivel] = useState<Nivel>('carregando')
  const [session, setSession] = useState<Session | null>(null)
  // ao abrir o app com sessão salva, começa travado se o Face ID estiver ativo
  const [bloqueado, setBloqueado] = useState(() => bloqueio.ativo())
  const escondidoEm = useRef<number | null>(null)

  const sair = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' })
    try {
      localStorage.removeItem(CHAVE_ATIVIDADE)
    } catch {
      /* ignora */
    }
    setSession(null)
    setBloqueado(false)
    setNivel('deslogado')
  }, [])

  const atualizar = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    const s = data.session
    if (!s) {
      setSession(null)
      setBloqueado(false)
      setNivel('deslogado')
      return
    }
    if (inativoDemais()) {
      await sair()
      return
    }
    setSession(s)
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setNivel(aal?.currentLevel === 'aal2' ? 'ok' : 'precisa_2fa')
    marcarAtividade()
  }, [sair])

  const desbloquear = useCallback(async () => {
    const okFaceId = await bloqueio.verificar()
    if (okFaceId) {
      setBloqueado(false)
      marcarAtividade()
    }
    return okFaceId
  }, [])

  const bloqueioMudou = useCallback(() => marcarAtividade(), [])

  useEffect(() => {
    void atualizar()
    const { data: sub } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') {
        setSession(null)
        setNivel('deslogado')
      } else if (evento === 'SIGNED_IN' || evento === 'MFA_CHALLENGE_VERIFIED' || evento === 'TOKEN_REFRESHED') {
        if (evento === 'MFA_CHALLENGE_VERIFIED') setBloqueado(false) // acabou de provar identidade
        // adia para fora do callback (recomendação do supabase-js)
        setTimeout(() => void atualizar(), 0)
      }
    })

    const onAtividade = () => marcarAtividade()
    const checar = () => {
      if (document.visibilityState === 'hidden') {
        escondidoEm.current = Date.now()
        return
      }
      if (inativoDemais()) return void sair()
      if (bloqueio.ativo() && escondidoEm.current && Date.now() - escondidoEm.current > BLOQUEAR_APOS_MS) setBloqueado(true)
      escondidoEm.current = null
    }
    window.addEventListener('pointerdown', onAtividade, { passive: true })
    window.addEventListener('keydown', onAtividade)
    document.addEventListener('visibilitychange', checar)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && inativoDemais()) void sair()
    }, 60_000)
    return () => {
      sub.subscription.unsubscribe()
      window.removeEventListener('pointerdown', onAtividade)
      window.removeEventListener('keydown', onAtividade)
      document.removeEventListener('visibilitychange', checar)
      window.clearInterval(timer)
    }
  }, [atualizar, sair])

  return (
    <Ctx.Provider value={{ nivel, session, bloqueado, desbloquear, atualizar, sair, bloqueioMudou }}>{children}</Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}
