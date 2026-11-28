-- =====================================================================
-- Jarvis · 0005 · Áreas Alunos de inglês e Escotismo
-- Mesmas regras: RLS (dono + 2FA), histórico, arquivar em vez de apagar.
-- =====================================================================

-- ---------------- Alunos de inglês ----------------
create table if not exists public.alunos (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null check (length(nome) between 1 and 120),
  contato      text check (length(contato) <= 200),
  nivel        text check (length(nivel) <= 60),
  valor_mensal numeric(10,2) check (valor_mensal is null or (valor_mensal >= 0 and valor_mensal < 100000)),
  link_aula    text check (link_aula is null or link_aula ~ '^https://'),
  observacoes  text check (length(observacoes) <= 5000),
  ativo        boolean not null default true,
  arquivado    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Horário fixo semanal (um aluno pode ter mais de um)
create table if not exists public.alunos_horarios (
  id          uuid primary key default gen_random_uuid(),
  aluno_id    uuid not null references public.alunos(id) on delete cascade,
  dia_semana  smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  hora        text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duracao_min integer not null default 50 check (duracao_min between 10 and 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (aluno_id, dia_semana, hora)
);

create table if not exists public.aulas (
  id          uuid primary key default gen_random_uuid(),
  aluno_id    uuid not null references public.alunos(id) on delete restrict,
  data        date not null,
  hora        text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duracao_min integer not null default 50 check (duracao_min between 10 and 300),
  status      text not null default 'agendada' check (status in ('agendada','dada','falta','remarcada','cancelada')),
  conteudo    text check (length(conteudo) <= 5000),
  gcal_event_id text,
  arquivado   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (aluno_id, data, hora)
);

create table if not exists public.pagamentos (
  id           uuid primary key default gen_random_uuid(),
  aluno_id     uuid not null references public.alunos(id) on delete restrict,
  mes_ref      date not null check (extract(day from mes_ref) = 1),
  valor        numeric(10,2) check (valor is null or (valor >= 0 and valor < 100000)),
  status       text not null default 'pendente' check (status in ('pendente','pago','isento')),
  data_repasse date,
  observacao   text check (length(observacao) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (aluno_id, mes_ref)
);

create index if not exists aulas_data_idx on public.aulas (data, hora) where not arquivado;
create index if not exists aulas_aluno_idx on public.aulas (aluno_id, data);
create index if not exists pagamentos_mes_idx on public.pagamentos (mes_ref);
create index if not exists horarios_aluno_idx on public.alunos_horarios (aluno_id);
create index if not exists financas_pagamento_idx on public.financas (pagamento_id);

-- Repasse pago entra sozinho nas finanças; se desmarcar, o lançamento é arquivado
create or replace function private.repasse_para_financas()
returns trigger language plpgsql set search_path = '' as $$
declare v_nome text;
begin
  if new.status = 'pago' and coalesce(new.valor, 0) > 0
     and (tg_op = 'INSERT' or old.status is distinct from 'pago' or old.valor is distinct from new.valor) then
    select nome into v_nome from public.alunos where id = new.aluno_id;
    update public.financas set arquivado = true where pagamento_id = new.id and not arquivado;
    insert into public.financas (tipo, valor, categoria, data, descricao, pagamento_id)
    values ('entrada', new.valor, 'Aulas de inglês', coalesce(new.data_repasse, current_date),
            'Repasse ' || to_char(new.mes_ref, 'MM/YYYY') || ': ' || v_nome, new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pago' and new.status <> 'pago' then
    update public.financas set arquivado = true where pagamento_id = new.id and not arquivado;
  end if;
  return new;
end;
$$;
revoke all on function private.repasse_para_financas() from public, anon, authenticated;
drop trigger if exists repasse_financas on public.pagamentos;
create trigger repasse_financas after insert or update on public.pagamentos
  for each row execute function private.repasse_para_financas();

-- Gera as aulas dos horários fixos até uma data (não duplica; respeita RLS)
create or replace function public.alunos_gerar_aulas(p_ate date)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if p_ate > current_date + 120 then
    raise exception 'Gere no máximo 120 dias à frente';
  end if;
  insert into public.aulas (aluno_id, data, hora, duracao_min)
  select h.aluno_id, d::date, h.hora, h.duracao_min
  from public.alunos_horarios h
  join public.alunos a on a.id = h.aluno_id and a.ativo and not a.arquivado
  cross join generate_series(current_date, p_ate, interval '1 day') d
  where extract(dow from d) = h.dia_semana
  on conflict (aluno_id, data, hora) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.alunos_gerar_aulas(date) from public, anon;
grant execute on function public.alunos_gerar_aulas(date) to authenticated;

-- ---------------- Escotismo ----------------
create table if not exists public.jovens (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null check (length(nome) between 1 and 120),
  ramo                text not null check (ramo in ('lobinho','escoteiro','senior','pioneiro')),
  data_nascimento     date,
  data_entrada        date,
  registro_ueb        text check (length(registro_ueb) <= 40),
  responsavel_nome    text check (length(responsavel_nome) <= 120),
  responsavel_contato text check (length(responsavel_contato) <= 200),
  observacoes         text check (length(observacoes) <= 5000),
  ativo               boolean not null default true,
  arquivado           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.progressao_itens (
  id         uuid primary key default gen_random_uuid(),
  tipo       text not null check (tipo in ('etapa','especialidade','insignia','distintivo','outro')),
  nome       text not null check (length(nome) between 1 and 120),
  ramo       text check (ramo in ('lobinho','escoteiro','senior','pioneiro')),
  ordem      integer not null default 0,
  requisitos text check (length(requisitos) <= 20000),
  arquivado  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conquistas (
  id         uuid primary key default gen_random_uuid(),
  jovem_id   uuid not null references public.jovens(id) on delete restrict,
  item_id    uuid not null references public.progressao_itens(id) on delete restrict,
  data       date not null default current_date,
  observacao text check (length(observacao) <= 2000),
  arquivado  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists conquistas_unica on public.conquistas (jovem_id, item_id) where not arquivado;
create index if not exists conquistas_jovem_idx on public.conquistas (jovem_id);
create index if not exists conquistas_item_idx on public.conquistas (item_id);
create index if not exists jovens_ramo_idx on public.jovens (ramo) where not arquivado;

-- Catálogo inicial: etapas do Programa Educativo (conferir com o app da UEB)
insert into public.progressao_itens (tipo, nome, ramo, ordem)
select * from (values
  ('etapa','Pata Tenra','lobinho',1), ('etapa','Saltador','lobinho',2), ('etapa','Rastreador','lobinho',3), ('etapa','Caçador','lobinho',4),
  ('etapa','Pista','escoteiro',1), ('etapa','Trilha','escoteiro',2), ('etapa','Rumo','escoteiro',3), ('etapa','Travessia','escoteiro',4),
  ('etapa','Escalada','senior',1), ('etapa','Conquista','senior',2), ('etapa','Azimute','senior',3)
) v(tipo, nome, ramo, ordem)
where not exists (select 1 from public.progressao_itens);

-- ---------------- Gatilhos e RLS ----------------
do $$
declare t text;
begin
  foreach t in array array['alunos','alunos_horarios','aulas','pagamentos','jovens','progressao_itens','conquistas']
  loop
    execute format('drop trigger if exists touch_%1$s on public.%1$I', t);
    execute format('create trigger touch_%1$s before update on public.%1$I for each row execute function private.touch_updated_at()', t);
    execute format('drop trigger if exists hist_%1$s on public.%1$I', t);
    execute format('create trigger hist_%1$s after update or delete on public.%1$I for each row execute function private.registrar_historico()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists dono_select on public.%I', t);
    execute format('drop policy if exists dono_insert on public.%I', t);
    execute format('drop policy if exists dono_update on public.%I', t);
    execute format('create policy dono_select on public.%I for select to authenticated using ((select private.is_owner()))', t);
    execute format('create policy dono_insert on public.%I for insert to authenticated with check ((select private.is_owner()))', t);
    execute format('create policy dono_update on public.%I for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()))', t);
  end loop;
end $$;

-- Exclusão só para horários fixos (o histórico guarda)
grant delete on public.alunos_horarios to authenticated;
drop policy if exists dono_delete on public.alunos_horarios;
create policy dono_delete on public.alunos_horarios for delete to authenticated using ((select private.is_owner()));
