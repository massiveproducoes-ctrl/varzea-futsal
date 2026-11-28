# Guia Operacional e Deploy — Varzea Futsal (v1.0)

Este guia descreve como configurar o **Supabase**, publicar o backend no **Railway**, publicar o frontend no **Cloudflare Pages** e rodar o ambiente integrado localmente.

---

## 1. Banco de Dados e Storage (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com/).
2. No **SQL Editor**, execute os arquivos exatamente nesta ordem:
   1. `src/database/migrations/001_initial_schema.sql`
   2. `src/database/migrations/002_views_and_rls.sql`
   3. `src/database/migrations/003_storage_buckets.sql`
   4. *(Opcional para ambiente de desenvolvimento/homologação)* `src/database/seeds/001_dev_seed.sql`
3. Crie uma conta de Curador/Admin em **Authentication → Users → Add user** (e-mail + senha) e atribua a role `admin` no `raw_app_meta_data` pelo SQL Editor:
   ```sql
   UPDATE auth.users
   SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   WHERE email = 'seu-admin@exemplo.com';
   ```
4. Em **Project Settings → API**, anote:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(mantenha restrita exclusivamente ao backend no Railway)*.

---

## 2. Backend API (Railway)

1. Conecte o repositório no **Railway** e defina:
   - **Root Directory:** `src/backend`
   - **Start Command:** `npm start`
   - **Healthcheck Path:** `/api/v1/health`
2. Configure as variáveis de ambiente (baseadas em `src/backend/.env.example`):
   - `NODE_ENV=production`
   - `PORTAL_NAME=Varzea Futsal`
   - `CORS_ORIGINS=https://seu-projeto.pages.dev` *(adicione seu domínio customizado separado por vírgula)*
   - `SUPABASE_URL=...`
   - `SUPABASE_ANON_KEY=...`
   - `SUPABASE_SERVICE_ROLE_KEY=...`
   - `RATE_LIMIT_WINDOW_MS=900000`
   - `RATE_LIMIT_MAX_REQUESTS=10`
3. Confirme que `GET https://sua-api.up.railway.app/api/v1/health` retorna `200 OK`.

---

## 3. Frontend Estático Mobile-First (Cloudflare Pages)

1. Conecte o repositório no **Cloudflare Pages** e defina:
   - **Build command:** *(deixe vazio — HTML5/CSS3/Vanilla JS puro sem bundler, conforme `C01`)*
   - **Build output directory:** `src/frontend`
2. O arquivo `src/frontend/_redirects` (`/* /index.html 200`) já habilita automaticamente o roteamento SPA (History API) em todas as rotas em inglês (`/tournaments`, `/matches/:id`, `/players/:slug`, `/creators/:slug`, `/venues/:slug`, `/radar`, `/submit`, `/admin/login`, `/admin`).
3. Para apontar o frontend em produção para a API do Railway, adicione no `<head>` de `src/frontend/index.html`:
   ```html
   <meta name="api-base-url" content="https://sua-api.up.railway.app/api/v1" />
   ```

---

## 4. Execução Local Integrada

Em um terminal (API Express na porta `3001`):
```bash
cd src/backend
cp .env.example .env
# Preencha SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY no .env
npm install
npm start
```

Em outro terminal (Frontend SPA estático na porta `8080`):
```bash
cd src/backend
npm run serve:frontend
```

Acesse `http://localhost:8080` (recomendado testar em DevTools no viewport mobile `375x812`).

---

## 5. Como Trocar o Nome Provisório da Marca (`Varzea Futsal`)

O nome provisório está centralizado em apenas 3 pontos:
1. Backend: variável de ambiente `PORTAL_NAME` (padrão em `src/backend/src/config/env.js` e `src/backend/src/constants/domain.js`).
2. Frontend JS: `PORTAL_NAME` e `PORTAL_SHORT_MARK` em `src/frontend/js/config.js`.
3. Frontend HTML: `<title>` e meta description em `src/frontend/index.html`.

---

## 6. Validação Automatizada

Execute toda a suíte (unitários, integração, E2E `CA01`–`CA12` e auditoria constitucional `C04`–`C12`):
```bash
cd src/backend
npm test
```


---

## 7. Checklist Pré-Deploy — Blocos 1–3 + Quick Wins

Antes de subir a release dos **Blocos 1–3 + Quick Wins** (`git push`):

### 7.1. Banco de Dados (Supabase SQL Editor)
1. Execute o arquivo consolidado único **`src/database/migrations/999_consolidated_blocks_1_2_3.sql`** (idempotente — aplica `006`, `007`, `008`, `009` e `010` sem apagar dados existentes).
2. Execute as queries comentadas `-- VERIFY` no final do arquivo para confirmar:
   - Tabelas `monitored_profiles`, `tournament_standings`, `tournament_archives` criadas.
   - Colunas `moments.social_caption`, `moments.source_url_canonical`, `moments.reactions` e `submissions.source_url_canonical` presentes.
   - Bucket público `tournament-archives` (`10 MB`, PNG/JPG/WEBP/PDF) criado com policy pública de leitura.
   - Função RPC `public.increment_moment_reaction` criada.

### 7.2. Variáveis de Ambiente no Railway (Novas / Opcionais)
Configure em **Railway → Variables** conforme os recursos que desejar ativar:
- `RADAR_CRON_ENABLED=true` — habilita o agendador seguro do Radar de Perfis.
- `RADAR_MORNING_WINDOW=07:00-10:00` — janela matinal (horário `America/Belem`) para perfis `daily` (zero chamadas fora da janela).
- `APIFY_TOKEN=` *(opcional — priorizado sobre cookies para Instagram)*.
- `INSTAGRAM_COOKIES=` *(opcional — fallback yt-dlp em formato Netscape)*.
- `YOUTUBE_API_KEY=` *(opcional — RSS público do YouTube funciona sem chave)*.
- `GEMINI_API_KEY=` ou `OPENAI_API_KEY=` *(opcional — ativa o leitor de print de tabela por Visão IA em `/admin`; sem chave a rota retorna `503` explicativo e o editor manual segue funcionando)*.

### 7.3. Smoke Checks Pós-Deploy
1. `GET /api/v1/health` → `200 OK`.
2. `GET /api/v1/tournaments/archive` → `200 OK` (lista do acervo histórico).
3. Abrir a Home no celular (`360px` / `375px`):
   - Verificar faixa de placares abrindo o resumo rápido em modal (`matchQuickModal`) sem sair da Home.
   - Abrir um lance no Mosaico Bento: testar curtida, reações rápidas (`🔥 Brabo`, `😱 Absurdo`, `👏 Respeito`), compartilhamento WhatsApp e deep-link `/?moment=<uuid>`.
   - Clicar em **"Enviar lance"** e confirmar abertura do modal mantendo o scroll da Home.
4. No `/admin`: testar aba **Torneios & Acervo** (tabela com cálculo ao vivo de `SG`, upload no acervo) e aba **Radar de Perfis**.
