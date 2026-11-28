// Desbloqueio com Face ID / Touch ID / Windows Hello (WebAuthn, autenticador
// do próprio aparelho). É uma trava local da tela: impede que alguém com o
// celular já desbloqueado abra o Jarvis. Não substitui o login com senha + 2FA,
// que continua obrigatório a cada 30 dias e em qualquer aparelho novo.

const CHAVE = 'jarvis:bloqueio-credencial'

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const aleatorio = (n = 32) => crypto.getRandomValues(new Uint8Array(n))

export async function suportado(): Promise<boolean> {
  try {
    return Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export function ativo(): boolean {
  try {
    return Boolean(localStorage.getItem(CHAVE))
  } catch {
    return false
  }
}

export async function ativar(email: string): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Jarvis', id: location.hostname },
      user: { id: aleatorio(16), name: email, displayName: 'Pedro (Jarvis)' },
      challenge: aleatorio(),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('Cadastro cancelado.')
  localStorage.setItem(CHAVE, b64(cred.rawId))
}

export async function verificar(): Promise<boolean> {
  const id = localStorage.getItem(CHAVE)
  if (!id) return true
  try {
    const r = await navigator.credentials.get({
      publicKey: {
        challenge: aleatorio(),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: deB64(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return Boolean(r)
  } catch {
    return false
  }
}

export function desativar() {
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* ignora */
  }
}
