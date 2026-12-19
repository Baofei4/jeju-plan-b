-- 제주 플랜B: 가입·로그인·내 기록 표 만들기 (Supabase SQL Editor 에서 한 번 실행)
-- 여러 번 실행해도 괜찮아요 (이미 있으면 건너뜀).
-- 표는 서버(docs/api/index.js)만 service_role 키로 읽고 씁니다.
-- RLS(행 보안)를 켜고 허용 규칙을 두지 않아서, 화면용 공개 키(anon)로는 아무것도 읽거나 쓸 수 없어요.

create table if not exists public.planb_users (
  id            text primary key,
  username      text not null unique,
  password_hash text not null,            -- PBKDF2-SHA256 해시 (원래 비밀번호는 저장하지 않아요)
  salt          text not null,
  iterations    int  not null,
  created_at    timestamptz not null default now()
);

create table if not exists public.planb_sessions (
  token_hash text primary key,            -- 로그인 토큰의 SHA-256 해시 (토큰 원본은 저장하지 않아요)
  user_id    text not null references public.planb_users(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists public.planb_records (
  id         text primary key,
  user_id    text not null references public.planb_users(id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  data       jsonb not null               -- lang, mode, origin, weather, companion, picks, plan
);
create index if not exists planb_records_user_time on public.planb_records (user_id, created_at desc);

create table if not exists public.planb_login_fails (
  username text primary key,
  count    int not null default 0,
  until    timestamptz
);

alter table public.planb_users       enable row level security;
alter table public.planb_sessions    enable row level security;
alter table public.planb_records     enable row level security;
alter table public.planb_login_fails enable row level security;

revoke all on public.planb_users, public.planb_sessions, public.planb_records, public.planb_login_fails from anon, authenticated;
grant  all on public.planb_users, public.planb_sessions, public.planb_records, public.planb_login_fails to service_role;
