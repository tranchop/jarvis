import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AvisosProvider } from './components/Avisos'
import Layout from './components/Layout'
import AlunoDetalhe from './pages/alunos/AlunoDetalhe'
import Alunos from './pages/alunos/Alunos'
import Pagamentos from './pages/alunos/Pagamentos'
import Semana from './pages/alunos/Semana'
import TarefasAlunos from './pages/alunos/TarefasAlunos'
import Catalogo from './pages/escotismo/Catalogo'
import JovemDetalhe from './pages/escotismo/JovemDetalhe'
import Jovens from './pages/escotismo/Jovens'
import TarefasEscotismo from './pages/escotismo/TarefasEscotismo'
import { AuthProvider, useAuth } from './lib/auth'
import { configurado } from './lib/supabase'
import Conta from './pages/Conta'
import Desbloqueio from './pages/Desbloqueio'
import DoisFatores from './pages/DoisFatores'
import Inicio from './pages/Inicio'
import Login from './pages/Login'
import ExperimentoDetalhe from './pages/mestrado/ExperimentoDetalhe'
import Experimentos from './pages/mestrado/Experimentos'
import Painel from './pages/mestrado/Painel'
import ProtocoloDetalhe from './pages/mestrado/ProtocoloDetalhe'
import Protocolos from './pages/mestrado/Protocolos'
import Tarefas from './pages/mestrado/Tarefas'
import Casa from './pages/pessoal/Casa'
import Financas from './pages/pessoal/Financas'
import Resumo from './pages/pessoal/Resumo'
import Saude from './pages/pessoal/Saude'
import Treinos from './pages/pessoal/Treinos'

function Portao() {
  const { nivel, bloqueado } = useAuth()
  if (nivel === 'carregando')
    return (
      <main className="tela-auth" aria-busy="true">
        <img src="/jarvis/icon.svg" alt="Jarvis" width={48} height={48} />
      </main>
    )
  if (nivel === 'deslogado') return <Login />
  if (nivel === 'precisa_2fa') return <DoisFatores />
  if (bloqueado) return <Desbloqueio />
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="mestrado" element={<Painel />} />
          <Route path="mestrado/experimentos" element={<Experimentos />} />
          <Route path="mestrado/experimentos/:id" element={<ExperimentoDetalhe />} />
          <Route path="mestrado/protocolos" element={<Protocolos />} />
          <Route path="mestrado/protocolos/:id" element={<ProtocoloDetalhe />} />
          <Route path="mestrado/tarefas" element={<Tarefas />} />
          <Route path="alunos" element={<Semana />} />
          <Route path="alunos/lista" element={<Alunos />} />
          <Route path="alunos/aluno/:id" element={<AlunoDetalhe />} />
          <Route path="alunos/pagamentos" element={<Pagamentos />} />
          <Route path="alunos/tarefas" element={<TarefasAlunos />} />
          <Route path="escotismo" element={<Jovens />} />
          <Route path="escotismo/jovem/:id" element={<JovemDetalhe />} />
          <Route path="escotismo/catalogo" element={<Catalogo />} />
          <Route path="escotismo/tarefas" element={<TarefasEscotismo />} />
          <Route path="pessoal" element={<Resumo />} />
          <Route path="pessoal/financas" element={<Financas />} />
          <Route path="pessoal/saude" element={<Saude />} />
          <Route path="pessoal/treinos" element={<Treinos />} />
          <Route path="pessoal/casa" element={<Casa />} />
          <Route path="conta" element={<Conta />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}

export default function App() {
  if (!configurado)
    return (
      <main className="tela-auth">
        <div className="cartao auth">
          <h1>Jarvis</h1>
          <p className="erro">Configuração do Supabase ausente.</p>
        </div>
      </main>
    )
  return (
    <AuthProvider>
      <AvisosProvider>
        <Portao />
      </AvisosProvider>
    </AuthProvider>
  )
}
