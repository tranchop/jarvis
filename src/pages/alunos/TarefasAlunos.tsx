import { CATEGORIAS_ALUNOS } from '../../lib/types'
import { ListaTarefas } from '../mestrado/Tarefas'

export default function TarefasAlunos() {
  return (
    <ListaTarefas
      area="alunos"
      titulo="Tarefas"
      subtitulo="Alunos de inglês"
      categorias={CATEGORIAS_ALUNOS}
      vazio="Nada pendente. Preparar aula, separar material ou falar com a escola: anote aqui."
    />
  )
}
