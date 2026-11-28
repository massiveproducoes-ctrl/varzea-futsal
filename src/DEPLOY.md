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
