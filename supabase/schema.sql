-- GapFinder AI schema. Run once in Supabase SQL editor.
create extension if not exists vector;

create table subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, created_at timestamptz default now());

create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  filename text not null,
  kind text not null check (kind in ('syllabus','material','past_paper')),
  status text not null default 'processing' check (status in ('processing','ready','failed')),
  error text, storage_path text, created_at timestamptz default now());

create table chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  document_id uuid not null references documents on delete cascade,
  page int, content text not null, embedding vector(768));
create index on chunks using hnsw (embedding vector_cosine_ops);
create index on chunks (subject_id);

create table topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  module text, name text not null, exam_count int not null default 0, embedding vector(768));
create index on topics (subject_id);

create table quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  difficulty text, status text not null default 'open', score int, total int,
  created_at timestamptz default now(), completed_at timestamptz);
create index on quizzes (subject_id);

-- questions also hold the student's answer (selected / is_correct): one row per question per attempt
create table questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  quiz_id uuid not null references quizzes on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  topic_id uuid references topics on delete set null,
  chunk_id uuid references chunks on delete set null,
  text text not null, options jsonb not null, correct int not null, explanation text,
  source_doc text, source_page int,
  selected int, is_correct boolean);
create index on questions (quiz_id);
create index on questions (subject_id);

create table revision_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id uuid not null references subjects on delete cascade,
  days int not null, minutes int not null, active boolean not null default true,
  created_at timestamptz default now());

create table revision_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  plan_id uuid not null references revision_plans on delete cascade,
  day int not null, topic_id uuid references topics on delete set null, topic_name text,
  minutes int not null, activity text, source text, done boolean not null default false);
create index on revision_tasks (plan_id);

-- Row Level Security: every table is owner-only
do $$ declare t text; begin
  foreach t in array array['subjects','documents','chunks','topics','quizzes','questions','revision_plans','revision_tasks'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_%I on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- RETRIEVAL: vector search, scoped to the caller (RLS + explicit filter) and one subject
create or replace function match_chunks(p_subject uuid, p_embedding vector(768), p_count int default 4, p_kinds text[] default array['material'])
returns table (id uuid, content text, page int, filename text, similarity float)
language sql stable as $$
  select c.id, c.content, c.page, d.filename, 1 - (c.embedding <=> p_embedding)
  from chunks c join documents d on d.id = c.document_id
  where c.subject_id = p_subject and c.user_id = auth.uid() and d.status = 'ready' and d.kind = any(p_kinds)
  order by c.embedding <=> p_embedding limit p_count;
$$;

-- Maps every past-paper chunk to its nearest syllabus topic and counts them (exam importance)
create or replace function refresh_exam_counts(p_subject uuid) returns void language sql as $$
  update topics set exam_count = 0 where subject_id = p_subject;
  update topics t set exam_count = c.n from (
    select (select t2.id from topics t2 where t2.subject_id = p_subject and t2.embedding is not null
            order by t2.embedding <=> ch.embedding limit 1) as tid, count(*) as n
    from chunks ch join documents d on d.id = ch.document_id
    where ch.subject_id = p_subject and d.kind = 'past_paper' and ch.user_id = auth.uid()
    group by 1) c
  where t.id = c.tid;
$$;

-- Private storage bucket; each user can only touch their own folder
insert into storage.buckets (id, name, public) values ('materials', 'materials', false) on conflict do nothing;
create policy "own files" on storage.objects for all
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
