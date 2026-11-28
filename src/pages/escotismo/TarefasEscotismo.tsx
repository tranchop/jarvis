import { CATEGORIAS_ESCOTISMO } from '../../lib/types'
import { ListaTarefas } from '../mestrado/Tarefas'

export default function TarefasEscotismo() {
  return (
    <ListaTarefas
      area="escotismo"
      titulo="Tarefas"
      subtitulo="Grupo Escoteiro 132/SP"
      categorias={CATEGORIAS_ESCOTISMO}
      vazio="Nada pendente. Atividades de sábado, eventos e postagens do grupo aparecem aqui."
    />
  )
}
