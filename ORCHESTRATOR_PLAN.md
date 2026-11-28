# ORCHESTRATOR_PLAN — Varzea Futsal (Blocos 1, 2, 3 → Pré-deploy)

> Plano para execução autônoma no Orquestrador do Antigravity.
> **Regra global para todos os agentes:** NUNCA executar `git push`. Commits locais são permitidos só onde a tarefa disser. Não criar perfis complexos de jogadores/times. Não alterar migrations 001–007 já aplicadas.

---

## 0. Auditoria (estado real em 2026-11-28)

### Git
| Item | Estado |
|---|---|
| Branch | `master` (remoto: `origin/master`, repo `varzea-futsal`) |
| Commits locais não enviados | **3** — `db3679b` (faixa de placares compacta + barra de categorias), `58698dd` (modal de aprovação + Radar Seguro), `1b77276` (content-factory + repost kit + Fábrica Social admin) |
| Modificados, não commitados | `src/backend/.env.example`, `src/backend/src/config/env.js` (+`GEMINI_API_KEY`, `OPENAI_API_KEY`), `src/backend/src/constants/domain.js` (status `upcoming`/`archived` + tipos de acervo) |
| Não rastreados | `src/database/migrations/008_tournaments_standings_and_archives.sql`, `src/database/migrations/999_consolidated_blocks_1_2_3.sql` |
| Testes | `cd src/backend && npm test` → **87 pass / 0 fail** |

### Por bloco
| Bloco | Implementado | Pendências |
|---|---|---|
| **Home** (placares compactos, filtro de categorias, Bento, modal Instagram, curtidas, Criadores) | Sim (commitado) | Validar o hover só no desktop / mobile limpo; validar o banner de quebra; logos grandes no rodapé de Criadores |
| **1 — Radar + Modal de Aprovação** | `radarWorkerService.js` (YouTube RSS + Data API v3, Apify primeiro, fallback yt-dlp com detecção de cookie expirado, janela de Matchday com cooldown de 25 min, Daily a cada 12h), `adminRadarRoutes.js`, `adminRadarPanel.js`, `adminApprovalModal.js`, migration 006 | (a) a “varredura de ressaca” é um cooldown de 12h, **não está presa à manhã**; (b) a deduplicação existe só na aplicação, **sem índice UNIQUE no banco** para a URL original; (c) o cron roda com `setInterval` no `server.js`, sem trava contra execução concorrente |
| **2 — Fábrica Autoral** | `content-factory/` (Playwright `render-cards.js`, Remotion `VarzeaReel`, `AGENTS.md` com MCP `tcs-spy`), `repostKitService.js`, `adminSocialFactoryPanel.js`, migration 007 | `content-factory/assets/` vazio (sem fotos reais de referência); dependências do content-factory não instaladas; falta smoke test de renderização |
| **3 — Torneios + Tabelas + Visão IA + Acervo** | **Só o banco:** migration 008/999 (`tournament_standings`, `tournament_archives`, novos status, `season_year`, `champion_team`…) + constantes + variáveis de ambiente | **Nenhum** repositório, serviço, rota, validator ou tela usa standings/archives. O `TOURNAMENT_SELECT` não inclui as colunas novas. O Leitor de Print por Visão IA não existe. Não há testes |

### SQL consolidado
`999_consolidated_blocks_1_2_3.sql` = 006 + 007 + 008. É idempotente: usa `IF NOT EXISTS`, `DROP … IF EXISTS` antes de `CREATE POLICY`/`TRIGGER`/`CONSTRAINT`, e o `UPDATE` só atinge linhas com `season_year IS NULL`. Depende de `public.set_updated_at()` (criada na 001). A tarefa **W1-T2** acrescenta o índice de deduplicação e o bucket de acervo, e o script continua idempotente.

---

## Ondas e dependências

```
W1 (base) ─ T1 commit WIP ─ T2 SQL final
W2 (Bloco 3 backend) ─ T3 repo → T4 service/validators → T5 rotas públicas/admin → T6 Visão IA
W3 (Bloco 3 frontend) ─ T7 página do torneio (tabela + acervo) → T8 admin de torneios (tabela + print IA + acervo)
W4 (Bloco 1 polimento) ─ T9 janela da manhã + lock ─ T10 dedup no banco ─ T11 live/UX da Home
W5 (Bloco 2 polimento) ─ T12 content-factory assets + smoke
W8 (Quick Wins, roda após W3/W4) ─ Q0 design-system.md + modalHost → Q1 deep-link → Q2 WhatsApp → Q3 placar pop-up → Q4 envio em modal
                                   ─ Q5 Em Alta 🔥 ─ Q6 reações ─ Q7 badges ─ Q8 testes
W6 (testes) ─ T13 suíte Radar/Aprovação ─ T14 suíte Torneios/Standings/Acervo/Visão ─ T15 suíte Fábrica Social (inclui checks da W8)
W7 (pré-deploy) ─ T16 lint/sintaxe/responsivo ─ T17 checklist + commit final (sem push)
```

---

## ONDA 1 — Base

### W1-T1 · Commitar o WIP do Bloco 3 (constantes, variáveis de ambiente, migrations)
- **Depende de:** —
- **Arquivos:** `src/backend/.env.example`, `src/backend/src/config/env.js`, `src/backend/src/constants/domain.js`, `src/database/migrations/008_*.sql`, `src/database/migrations/999_*.sql`
- **Aceite:** `npm test` (em `src/backend`) passa 87/87; `git status` limpo; commit local criado; nada enviado.
- **Prompt:**
  > No repo `C:\Users\pedro\Projetos\sitefutsal`, rode `cd src/backend && npm test`. Se tudo passar, faça stage exatamente de: `src/backend/.env.example`, `src/backend/src/config/env.js`, `src/backend/src/constants/domain.js`, `src/database/migrations/008_tournaments_standings_and_archives.sql`, `src/database/migrations/999_consolidated_blocks_1_2_3.sql`. Commit: `chore(block3): tournament statuses, archive doc types, vision env vars and migrations 008/999`. NÃO faça push. Se algum teste falhar, pare e relate o output.

### W1-T2 · Finalizar o SQL consolidado idempotente
- **Depende de:** W1-T1
- **Arquivos:** `src/database/migrations/009_radar_dedup_and_archive_bucket.sql` (novo), `src/database/migrations/999_consolidated_blocks_1_2_3.sql` (anexar o mesmo conteúdo ao final)
- **Conteúdo exigido:**
  1. Coluna `submissions.source_url_canonical TEXT` (`ADD COLUMN IF NOT EXISTS`) + backfill a partir da coluna de URL original já existente (inspecione o nome real na 001).
  2. Índice `CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_source_url_canonical ON public.submissions (source_url_canonical) WHERE source_url_canonical IS NOT NULL;`. **Antes**, um bloco `DO $$` que detecta duplicatas e emite `RAISE NOTICE` sem apagar nada; se houver duplicatas, cria um índice não-único em vez do único.
  3. O mesmo para `moments` (`source_url_canonical`).
  4. Bucket de storage `tournament-archives` (público para leitura), no padrão da 003 (`INSERT … ON CONFLICT (id) DO NOTHING`).
  5. Bloco de verificação no final (comentado como `-- VERIFY`) com `SELECT`s das tabelas/índices.
- **Aceite:** o script não contém `DROP TABLE`, `TRUNCATE` nem `DELETE`; cada `CREATE` tem guarda; rodar duas vezes seguidas num Postgres local/Supabase branch não gera erro (se houver `psql`/`supabase` CLI disponível; senão, revisão estática + checklist no PR).
- **Prompt:**
  > Crie `src/database/migrations/009_radar_dedup_and_archive_bucket.sql` seguindo os itens 1–5 acima. Leia antes `001_initial_schema.sql` e `003_storage_buckets.sql` para usar os nomes reais de colunas e o padrão de buckets. O script deve ser 100% idempotente e não destrutivo. Depois, anexe o mesmo conteúdo ao final de `999_consolidated_blocks_1_2_3.sql`, sob o cabeçalho `-- BLOCO 4 (009): Dedup + Archive Bucket`, e atualize o comentário do topo. Commit local `feat(db): canonical source url dedup index and tournament-archives bucket`. Sem push.

---

## ONDA 2 — Bloco 3 Backend

### W2-T3 · Repositório de torneios: standings + acervo + colunas novas
- **Depende de:** W1-T2
- **Arquivos:** `src/backend/src/repositories/tournamentRepository.js`
- **Aceite:** o `TOURNAMENT_SELECT` inclui `season_year, cover_url, champion_team, runner_up_team`; novos métodos `listStandings(tournamentId)`, `replaceStandings(tournamentId, groupName, rows)` (delete+insert do grupo), `listArchives(tournamentId, {docType})`, `createArchive`, `deleteArchive`, `listByStatus(['archived'])`; sem regra de negócio no repositório; `npm test` continua verde.
- **Prompt:**
  > Em `src/backend/src/repositories/tournamentRepository.js`, siga o padrão dos outros repositórios (`repositoryUtils.js`, factory com client Supabase injetado). Adicione as colunas novas ao `TOURNAMENT_SELECT` e os métodos: `listStandings(tournamentId)` (ordenado por `group_name, position`), `replaceStandings(tournamentId, groupName, rows)` (apaga as linhas do grupo e insere as novas), `listArchives(tournamentId, { docType } = {})` (ordenado por `recorded_year desc nulls last, created_at desc`), `createArchive(payload)`, `deleteArchive(id)`. Use somente as tabelas `tournament_standings`/`tournament_archives` da migration 008. Rode `npm test`.

### W2-T4 · Serviço + validators (Zod)
- **Depende de:** W2-T3
- **Arquivos:** `src/backend/src/services/tournamentService.js`, `src/backend/src/validators/tournamentValidators.js`
- **Aceite:** `getTournamentDetail(slug)` retorna `{ ...tournament, standings: {grupo: rows[]}, archives: rows[] }`; `goal_diff` é calculado no serviço (`gf - ga`), nunca confiado ao cliente; `doc_type` é validado contra `TOURNAMENT_ARCHIVE_DOC_TYPES`; status contra `TOURNAMENT_STATUSES`; `media_url` só aceita `https`; mensagens de erro em PT-BR; o serviço não importa Express nem Supabase (o teste constitucional C05 continua passando).
- **Prompt:**
  > Estenda `tournamentService.js` e `tournamentValidators.js` seguindo os padrões existentes. Adicione: schemas Zod `standingsRowSchema` (position ≥ 1, team_name obrigatório, inteiros ≥ 0 para P/V/E/D/GP/GC, points inteiro), `standingsPayloadSchema` ({group_name, rows[] 1..40}) e `archiveCreateSchema` (doc_type ∈ TOURNAMENT_ARCHIVE_DOC_TYPES, title ≥ 2, media_url https opcional, source_credit, notes, recorded_year 1950–2100). No serviço: `getTournamentDetail` passa a incluir standings agrupados e archives; `saveStandings(tournamentId, payload)` recalcula goal_diff; `addArchive`, `removeArchive`; `listHistoricalArchive()` (torneios com status `archived` ou `finished` com archives). Serviços sem HTTP/Supabase direto. Rode `npm test`.

### W2-T5 · Rotas públicas e admin
- **Depende de:** W2-T4
- **Arquivos:** `src/backend/src/routes/tournamentRoutes.js`, `src/backend/src/routes/admin/adminTournamentRoutes.js`, `src/backend/src/routes/index.js` (se precisar)
- **Rotas:**
  - `GET /api/v1/tournaments/:slug` (já existe → agora com standings + archives)
  - `GET /api/v1/tournaments/:slug/standings`
  - `GET /api/v1/tournaments/:slug/archives?doc_type=`
  - `GET /api/v1/tournaments/archive` (acervo histórico — registrar **antes** de `/:slug`)
  - `PUT /api/v1/admin/tournaments/:id/standings` (auth)
  - `POST /api/v1/admin/tournaments/:id/archives` (auth, multipart opcional via `uploadMiddleware` → bucket `tournament-archives`)
  - `DELETE /api/v1/admin/tournaments/:id/archives/:archiveId` (auth)
- **Aceite:** as rotas admin retornam 401 sem token; payload inválido → 400 com mensagem PT-BR; `npm test` verde.
- **Prompt:**
  > Implemente as rotas acima seguindo o estilo de `adminRadarRoutes.js`/`adminMomentRoutes.js` (factory com deps injetadas, `next(err)`, `authMiddleware`). Para upload de acervo, reuse `uploadMiddleware.js` e `storageRepository.js` com o bucket `tournament-archives` (imagens/PDF, máx. 10 MB). Garanta que `/archive` é registrada antes de `/:slug`. Rode `npm test`.

### W2-T6 · Leitor de Print de Tabela por Visão IA
- **Depende de:** W2-T5
- **Arquivos:** `src/backend/src/services/standingsVisionService.js` (novo), `src/backend/src/routes/admin/adminTournamentRoutes.js`, `src/backend/src/app.js` (injeção de dependências)
- **Rota:** `POST /api/v1/admin/tournaments/:id/standings/parse-image` (auth, multipart `image`)
- **Comportamento:** usa `GEMINI_API_KEY` se existir, senão `OPENAI_API_KEY`, senão **503** com a mensagem “Configure GEMINI_API_KEY ou OPENAI_API_KEY no Railway”. Envia a imagem pedindo **JSON estrito** `{group_name, rows:[{position,team_name,played,wins,draws,losses,goals_for,goals_against,points}]}`, valida com `standingsPayloadSchema` e **retorna só um rascunho, sem gravar nada**. O admin revisa e salva via `PUT …/standings` (triagem humana obrigatória). Usa `fetch` nativo do Node 22, sem SDK novo; timeout de 30s; cliente HTTP injetável para testes.
- **Aceite:** sem chave → 503; resposta de IA malformada → 422 com mensagem PT-BR; nada persiste no banco nessa rota; `npm test` verde.
- **Prompt:**
  > Crie `standingsVisionService.js` como factory `createStandingsVisionService({ envVars, httpClient = fetch })` com o método `parseStandingsImage({ buffer, mimeType })`. Provider: Gemini (`generateContent` com `inline_data` base64 e `responseMimeType: application/json`) se `GEMINI_API_KEY`; senão OpenAI (chat completions com `image_url` data-URI e `response_format: json_object`). Prompt em PT-BR descrevendo o schema JSON exato. Valide com `standingsPayloadSchema`; em falha, lance AppError 422. Sem chave, AppError 503. Registre a rota `POST /:id/standings/parse-image` (auth + upload de imagem até 8 MB). A rota NÃO grava no banco. Injete o serviço em `app.js`. Rode `npm test`.

---

## ONDA 3 — Bloco 3 Frontend (vanilla JS, Design System)

**Regras visuais para W3 inteira:** fundo dark profundo, acento `#BDFF06`, sem gradientes pesados ou sombras; tokens de `css/tokens.css`; tabelas com scroll horizontal **dentro** do container no mobile (nunca da página).

### W3-T7 · Página do torneio: Tabela + Acervo/Súmulas
- **Depende de:** W2-T5
- **Arquivos:** `src/frontend/js/pages/tournamentDetailPage.js`, `src/frontend/js/pages/tournamentsPage.js`, `src/frontend/js/components/standingsTable.js` (novo), `src/frontend/js/components/archiveGallery.js` (novo), `src/frontend/js/api/apiClient.js`, `src/frontend/js/router.js`, `src/frontend/css/pages.css`
- **Aceite:** abas “Jogos | Tabela | Acervo” no detalhe; tabela com Pos/Time/P/J/V/E/D/GP/GC/SG agrupada por grupo e o líder destacado em `#BDFF06`; o acervo filtra por tipo (Súmula, Registro Histórico, Regulamento/Tabela, Relato) e abre imagem em lightbox no estilo do modal Instagram; em `tournamentsPage`, seção “Arquivo Histórico” (status `archived`, ex.: Copa Ouro de Itaituba, Paraense) com `season_year` e campeão; estados vazios via `emptyState.js`; sem `innerHTML` com dados do servidor (use os helpers existentes / `textContent`); em 360px não há scroll horizontal da página.
- **Prompt:**
  > Implemente W3-T7 seguindo os padrões de `momentModal.js`, `bracketView.js` e `emptyState.js`. Adicione ao `apiClient.js`: `getTournamentStandings(slug)`, `getTournamentArchives(slug, docType)`, `getHistoricalArchive()`. Crie `standingsTable.js` e `archiveGallery.js`. Respeite as regras visuais da W3. Use as labels PT-BR de `TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR` (replique no front em `utils/`). Valide abrindo `npm run serve:frontend` e verificando 360px/768px/1280px. Rode `npm test` (inclui `designSystemCompliance` e `frontendCore`).

### W3-T8 · Admin: editor de Tabela + Leitor de Print IA + upload de Acervo
- **Depende de:** W2-T6, W3-T7
- **Arquivos:** `src/frontend/js/components/adminTournamentPanel.js` (novo), `src/frontend/js/pages/adminDashboardPage.js`, `src/frontend/js/api/apiClient.js`, `src/frontend/css/pages.css`
- **Aceite:** o admin escolhe o torneio, edita as linhas da tabela inline e salva via `PUT`; botão “Ler print da tabela (IA)” → upload → o rascunho preenche o editor com o aviso “Revise antes de salvar”; nada é salvo automaticamente; o erro 503 mostra um toast orientando configurar a chave; formulário de acervo com upload + metadados; reutiliza `toast.js` e o padrão visual do `adminApprovalModal.js`.
- **Prompt:**
  > Crie `adminTournamentPanel.js` e plugue-o como nova aba “Torneios” em `adminDashboardPage.js`, no padrão de `adminRadarPanel.js`/`adminSocialFactoryPanel.js`. Fluxos: (1) editor de standings com adicionar/remover linha e SG calculado na tela; (2) “Ler print (IA)” chamando `POST /admin/tournaments/:id/standings/parse-image` e populando o editor como rascunho; (3) upload de acervo (`POST …/archives`) e exclusão. Nunca salve automaticamente o retorno da IA. Rode `npm test`.

---

## ONDA 4 — Polimento do Bloco 1 (Radar / Aprovação / Live / Home)

### W4-T9 · Varredura de ressaca matinal + trava de concorrência
- **Depende de:** W1-T1
- **Arquivos:** `src/backend/src/services/radarWorkerService.js`, `src/backend/src/server.js`, `src/backend/src/config/env.js`, `src/backend/.env.example`
- **Aceite:** perfis `daily` só rodam numa janela matinal configurável (`RADAR_MORNING_WINDOW=07:00-10:00`, fuso `America/Belem`), no máximo 1x por dia; perfis `matchday` continuam restritos a `hasActiveOrUpcomingMatchWindow()`; uma flag em memória `isRunning` impede duas execuções simultâneas (o tick é ignorado com `reason: 'already_running'`); fora das janelas **nenhum** request vai ao Instagram; `RADAR_CRON_ENABLED=false` desliga tudo.
- **Prompt:**
  > Em `radarWorkerService.js`, troque o cooldown Daily de 12h por uma janela matinal: adicione um helper puro `isWithinMorningWindow(now, windowStr, tz='America/Belem')` (testável) e a regra “último check < hoje às início-da-janela”. Adicione a variável `RADAR_MORNING_WINDOW` (default `07:00-10:00`) em `env.js` e `.env.example`. Adicione a trava `isRunning` em `runScheduledRadarCheck`. Mantenha a prioridade YouTube RSS/API → Apify → yt-dlp com cookies. Atualize os testes existentes em `tests/unit/radarWorkerService.test.js` que dependam do cooldown de 12h. Rode `npm test`.

### W4-T10 · Deduplicação também no banco
- **Depende de:** W1-T2, W4-T9
- **Arquivos:** `src/backend/src/services/radarWorkerService.js`, `src/backend/src/services/submissionService.js`, `src/backend/src/repositories/submissionRepository.js`, `src/backend/src/repositories/momentRepository.js`
- **Aceite:** toda submission criada (Radar ou formulário) grava `source_url_canonical = canonicalizeMediaUrl(url)`; violação de unique (`23505`) é tratada como “duplicado” (o Radar conta como skipped; o formulário responde 409 em PT-BR); o Radar continua inserindo 100% como `pending`.
- **Prompt:**
  > Faça a gravação de `source_url_canonical` em submissions e moments (na aprovação) usando `canonicalizeMediaUrl` do radarWorkerService (extraia para `src/backend/src/utils/` ou `services/` se necessário, sem quebrar imports). Trate o erro Postgres `23505` como duplicado. Garanta que o status inicial de toda captura do Radar é `pending`. Rode `npm test`.

### W4-T11 · Lives e UX da Home
- **Depende de:** W1-T1
- **Arquivos:** `src/frontend/js/components/momentCard.js`, `src/frontend/js/components/momentModal.js`, `src/frontend/js/pages/homePage.js`, `src/frontend/css/components.css`, `src/frontend/css/pages.css`
- **Aceite:** o card de live só é renderizado quando `is_live === true`; clicar abre `source_url`/canal oficial em nova aba (`rel="noopener noreferrer"`), **nunca** um iframe/player; as ações rápidas (curtir/compartilhar/repostar) usam `@media (hover:hover) and (pointer:fine)` e não aparecem no mobile; a faixa de placares e a barra de categorias seguem compactas; a seção de Criadores/Canais no rodapé tem logos grandes (≥ 72px); sem gradientes pesados nem `box-shadow` decorativo novo.
- **Prompt:**
  > Revise os arquivos listados e corrija o que não cumprir os critérios de aceite. Procure por `iframe` ligado a lives e remova. Ações rápidas apenas sob `@media (hover:hover) and (pointer:fine)`. Verifique a Home em 360px e 1280px via `npm run serve:frontend`. Rode `npm test`.

---

## ONDA 5 — Polimento do Bloco 2 (Fábrica Autoral)

### W5-T12 · Assets reais + smoke de render
- **Depende de:** W1-T1
- **Arquivos:** `content-factory/assets/README.md` (novo), `content-factory/AGENTS.md`, `content-factory/render-cards.js`, `content-factory/render-reel.js`, `.gitignore`
- **Aceite:** `assets/README.md` documenta a estrutura (`assets/photos/<torneio>/<ano>/`) e a regra “sempre usar foto real como referência no `gerar_imagem_tcs`/`gerar_video_tcs`”; `render-cards.js` e `render-reel.js` aceitam `--dry-run` (valida a entrada/API e sai com 0 sem abrir o browser); `node render-cards.js --dry-run` sai com 0; `.gitignore` ignora `content-factory/assets/photos/**` (direitos de imagem) mas não o README; sem segredos no repo.
- **Prompt:**
  > No `content-factory/`, crie `assets/README.md`, adicione a flag `--dry-run` aos dois scripts de render (parse de argv, validação de config/API base via `lib/apiClient.js`, sem lançar Playwright/Remotion) e reforce no `AGENTS.md` a regra de foto real de referência para o MCP `tcs-spy`. Atualize `.gitignore`. Rode `cd content-factory && npm install && node render-cards.js --dry-run && node render-reel.js --dry-run`, e depois `cd ../src/backend && npm test`.

---

## ONDA 8 — Quick Wins de Engajamento e Valor Percebido (Zero Páginas Novas)

> Executar **depois** de W3 e W4 e **antes** da W6 (a numeração reflete a ordem em que as ondas foram adicionadas, não a ordem de execução).

### Regras rígidas para TODA a W8 (incluir em cada prompt)
1. **Zero páginas novas:** não criar arquivos em `src/frontend/js/pages/` nem rotas novas em `router.js`/`main.js`. Toda interação nova abre como **modal, bottom-sheet (mobile) ou drawer (desktop)** sobre a tela atual, sem recarregar e **preservando o scroll** (salvar `window.scrollY` ao abrir e restaurar ao fechar). As páginas antigas (`/submit`, `/matches/:id`, `/tournaments/:slug`) continuam funcionando para links externos e SEO.
2. **Fechar sempre funciona:** `Esc`, clique no backdrop, botão ✕ e o botão Voltar do celular (`history.pushState` com `?modal=` + `popstate`). O foco fica preso no modal e volta ao elemento de origem ao fechar; `aria-modal="true"`; `body` com `overflow:hidden` enquanto aberto.
3. **Design System:** dark profundo, acento `#BDFF06`, sem gradientes pesados nem sombras decorativas. Os cards do Bento continuam limpos no mobile; os extras só aparecem no hover desktop (`@media (hover:hover) and (pointer:fine)`). Animações ≤ 300ms e desligadas com `prefers-reduced-motion`.
4. **Sem login:** tudo que é do usuário fica no `localStorage`, sempre dentro de `try/catch` (o modo anônimo pode bloquear o acesso). Se o storage falhar, a feature degrada em silêncio, sem quebrar a página.
5. **Segurança:** dados do servidor só via `textContent` e os helpers de `utils/dom.js`; links externos com `rel="noopener noreferrer"`; nenhum player de live embutido.

### W8-Q0 · `design-system.md` + infraestrutura de modal única
- **Depende de:** W3-T7, W4-T11
- **Arquivos:** `design-system.md` (novo, na raiz), `src/frontend/js/components/modalHost.js` (novo), `src/frontend/js/components/momentModal.js` (migrar para o `modalHost`), `src/frontend/css/components.css`
- **Contexto da auditoria:** o `design-system.md` **não existe** no repo; os tokens vivem em `src/frontend/css/tokens.css`.
- **Aceite:** o `design-system.md` documenta os tokens reais (cores, espaçamentos, raios, tipografia, `#BDFF06`), as regras de card Bento, modal, bottom-sheet, toast e badge, e a lista do que é proibido (gradientes pesados, sombras com blur > 24px, iframe de live). O `modalHost.js` exporta `openModal({ id, title, render, variant: 'center'|'sheet'|'drawer', onClose })` e `closeModal()`, cumpre todas as regras 1–2 e mantém um único modal aberto por vez (abrir outro substitui o atual). O `momentModal.js` passa a usar o `modalHost` sem perder comportamento. `npm test` verde.
- **Prompt:**
  > Leia `src/frontend/css/tokens.css`, `components.css` e `momentModal.js`. (1) Crie `design-system.md` na raiz documentando os tokens e componentes reais e as proibições listadas. (2) Crie `src/frontend/js/components/modalHost.js` com `openModal`/`closeModal`: variantes center/sheet/drawer (sheet automático em ≤ 640px), focus-trap, Esc, backdrop, ✕, integração com o Voltar via `history.pushState({modal:id}, '', '?modal='+id)` + `popstate`, preservação do `scrollY` e um modal por vez. (3) Refatore `momentModal.js` para usar o host. Não crie páginas nem rotas. Rode `cd src/backend && npm test` e valide em 360px e 1280px com `npm run serve:frontend`.

### W8-Q1 · Deep-link `/?moment=<id>` abre o modal direto
- **Depende de:** W8-Q0
- **Arquivos:** `src/frontend/js/pages/homePage.js`, `src/frontend/js/main.js`, `src/frontend/js/api/apiClient.js` (usar ou adicionar `getMoment(id)`), `src/backend/src/routes/momentRoutes.js` (só se não existir `GET /moments/:id` público)
- **Aceite:** abrir `/?moment=<uuid>` renderiza a Home e abre o modal do lance; fechar remove o parâmetro (`history.replaceState`) sem recarregar; abrir um lance pela Home atualiza a URL para `?moment=<id>` (permite copiar); id inexistente → toast “Lance não encontrado” e a Home segue normal; o `_redirects` do Cloudflare continua servindo o `index.html`.
- **Prompt:**
  > Implemente o deep-link `?moment=<id>` conforme os critérios. Se o lance não estiver no feed carregado, busque-o pela API. Valide o id como UUID antes de chamar a API. Sem rotas novas no router. Rode `npm test`.

### W8-Q2 · Compartilhar no WhatsApp com texto pronto
- **Depende de:** W8-Q1
- **Arquivos:** `src/frontend/js/utils/share.js` (novo; mover para cá a lógica de share de `utils/likes.js` sem quebrar imports), `src/frontend/js/components/momentModal.js`, `src/frontend/js/components/momentCard.js`, `src/frontend/js/config.js`
- **Comportamento:** `buildWhatsAppText(moment)` gera mensagem curta e chamativa: emoji por categoria (⚽ Gols, 🧤 Defesas, 🎯 Dribles, 📜 Histórico) + título + torneio/cidade se houver + `👉 ${SITE_URL}/?moment=<id>` + `#VarzeaFutsal`, até 280 caracteres. O botão abre `https://wa.me/?text=<encodeURIComponent>`. No modal: botões **WhatsApp**, **Copiar link** e **Compartilhar** (nativo, só se `navigator.share` existir). No card: o ícone WhatsApp entra na barra de ações rápidas (só no hover desktop). No mobile, o modal tem o WhatsApp como botão primário em `#BDFF06`.
- **Aceite:** o link gerado contém `?moment=`; o texto é codificado corretamente (acentos e emojis); `SITE_URL` vem de `config.js`; cada compartilhamento chama `recordAction('share')` da Q7 (stub no-op até a Q7 existir).
- **Prompt:**
  > Crie `utils/share.js` com `buildMomentShareUrl`, `buildWhatsAppText`, `openWhatsAppShare` e `copyToClipboard` (fallback com `document.execCommand` em `try/catch`). Mova o código de share de `likes.js` para cá, mantendo os re-exports para compatibilidade. Adicione os botões conforme descrito e respeite as regras da W8. Rode `npm test`.

### W8-Q3 · Pop-up rápido ao clicar no placar do topo
- **Depende de:** W8-Q0
- **Arquivos:** `src/frontend/js/components/matchCard.js`, `src/frontend/js/components/matchQuickModal.js` (novo), `src/frontend/js/api/apiClient.js`, `src/backend/src/services/matchService.js` + `src/backend/src/routes/matchRoutes.js` (só se faltar o endpoint de lances da partida)
- **Comportamento:** hoje o `matchCard.js` faz `href: /matches/:id` (navega de página). Passa a interceptar o clique (mantendo o `href` para ctrl/cmd-clique e SEO) e abrir o `matchQuickModal`: times, placar, status, torneio, local e horário (`America/Belem`); se `status === 'live'`, botão **“Assistir na transmissão oficial”** → link externo (nunca embed); lista de até 6 lances vinculados (`moments.match_id` ou `tournament_id`), cada um abrindo o `momentModal`; botão **“Mandar lance desse jogo”** → abre a Q4 pré-preenchida com `match_id`/`tournament_id`; link discreto **“Ver tabela do torneio”** → abre a tabela (`standingsTable` da W3-T7) em drawer, sem trocar de página.
- **Aceite:** clique simples não muda o `location.pathname`; ctrl-clique abre a página antiga numa aba nova; sem lances → empty state com CTA de envio; o modal carrega em < 1 requisição extra quando os dados já estão na Home.
- **Prompt:**
  > Crie `matchQuickModal.js` usando o `modalHost` e altere `matchCard.js` para interceptar o clique simples (`e.button===0 && !e.metaKey && !e.ctrlKey`). Garanta a API `GET /api/v1/matches/:id/moments` (crie no padrão de `matchRoutes.js`, com teste, se não existir). Reuse `standingsTable.js` para o drawer da tabela. Nunca embuta player. Rode `npm test`.

### W8-Q4 · Envio de lance/súmula em modal (pré-preenchível)
- **Depende de:** W8-Q0
- **Arquivos:** `src/frontend/js/components/submitModal.js` (novo; extrair o formulário de `pages/submitPage.js`), `src/frontend/js/pages/submitPage.js` (passa a só montar o mesmo componente em página), `src/frontend/js/components/appShell.js` (o CTA “Enviar lance” abre o modal), `src/frontend/css/components.css`
- **Aceite:** o formulário existe num único componente `createSubmitForm({ prefill })`, usado pelo modal e pela página; `openSubmitModal({ match_id, tournament_id, category })` preenche e trava esses campos com um chip removível; a validação e o endpoint `POST /api/v1/submissions` não mudam; ao enviar, toast “Recebido! Vai para a triagem” e `recordAction('submit')`; URL duplicada (409 da W4-T10) mostra “Esse lance já está na fila 👀”; dá para enviar súmula como tipo documento/foto se a validação atual permitir (não alterar o backend aqui); `/submit` continua funcionando.
- **Prompt:**
  > Extraia o formulário de `submitPage.js` para `submitModal.js` exportando `createSubmitForm({ prefill, onSuccess })` e `openSubmitModal(prefill)`. Faça `submitPage.js` reutilizar o componente. Troque os CTAs da Home e do appShell para abrir o modal. Trate o 409 com a mensagem amigável. Sem rotas novas. Rode `npm test` (os testes de submissions continuam verdes).

### W8-Q5 · Selo “Em Alta 🔥” automático nos cards
- **Depende de:** W1-T1
- **Arquivos:** `src/database/migrations/010_engagement_quick_wins.sql` (novo; parte 1), `src/backend/src/services/homeService.js`, `src/backend/src/services/momentService.js`, `src/frontend/js/components/momentCard.js`, `src/frontend/css/components.css`
- **Regra (calculada no backend, nunca no cliente):** `is_hot = true` para os lances do feed atual que estejam no **top 15% por velocidade** = `(likes_count + 2·reactions_total) / (horas_desde_publicação + 2)^1.5`, com mínimo absoluto de 5 interações e no máximo 3 selos por tela. O campo `hot_score` é calculado no serviço e não é persistido. A velocidade de curtidas recentes usa `likes_count`, já que não existe tabela de eventos (ver a nota abaixo).
- **Visual:** chip pequeno “🔥 Em alta” no canto superior do card; **visível também no mobile** (é prova social, não ação), discreto (fundo translúcido escuro, texto `#BDFF06`, 11–12px); pulso sutil de 2s apenas com `prefers-reduced-motion: no-preference`. Não aparece em cards de live (já têm o “AO VIVO”).
- **Aceite:** função pura `computeHotFlags(moments, now)` exportada e testável; o feed retorna `is_hot`; no máximo 3 selos por resposta; sem migration necessária para esta parte (a 010 só é usada pela Q6).
- **Prompt:**
  > Implemente `computeHotFlags(moments, now)` (pura) em `homeService.js` ou num `services/engagementScoring.js`, aplicando-a ao feed da Home e à listagem de moments. Renderize o chip no `momentCard.js` com as regras visuais. Rode `npm test`.
- **Nota:** a velocidade real (curtidas nas últimas N horas) exigiria registrar eventos; fica fora do escopo dos quick wins. A fórmula com decaimento temporal dá o efeito esperado com o que já existe.

### W8-Q6 · Reações rápidas de várzea no modal (🔥 Brabo · 😱 Absurdo · 👏 Respeito)
- **Depende de:** W8-Q0, W8-Q5
- **Arquivos:** `src/database/migrations/010_engagement_quick_wins.sql`, `src/database/migrations/999_consolidated_blocks_1_2_3.sql` (anexar), `src/backend/src/repositories/momentRepository.js`, `src/backend/src/services/momentService.js`, `src/backend/src/validators/momentValidators.js`, `src/backend/src/routes/momentRoutes.js`, `src/frontend/js/components/momentModal.js`, `src/frontend/js/utils/reactions.js` (novo), `src/frontend/js/api/apiClient.js`
- **SQL 010 (idempotente):** em `moments`, `ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{"brabo":0,"absurdo":0,"respeito":0}'::jsonb`; `CREATE OR REPLACE FUNCTION public.increment_moment_reaction(p_moment_id UUID, p_kind TEXT)`, que valida `p_kind IN ('brabo','absurdo','respeito')` (senão `RAISE EXCEPTION`) e faz um UPDATE atômico com `jsonb_set(…, COALESCE((reactions->>p_kind)::int,0)+1)`, no mesmo padrão de `increment_moment_likes` da 005 (incluindo `SECURITY DEFINER`/grants iguais aos da 005).
- **API:** `POST /api/v1/moments/:id/react` com body `{ kind }`, protegido pelo mesmo `likeRateLimitMiddleware`. `kind` é validado por Zod (enum); responde `{ id, reactions }`.
- **Frontend:** 3 pílulas abaixo do título do modal, com contador compacto (1,2 mil). Clique → atualização otimista + animação “pop” de 200ms; uma reação de cada tipo por lance por navegador (`localStorage` `vf_reactions_v1` = `{momentId: [kinds]}`); se já reagiu, a pílula fica marcada em `#BDFF06` e desabilitada; erro de rede → reverte e mostra toast. **Não aparecem no card do Bento** (cards limpos); no card, só o total entra no cálculo da Q5. Cada reação chama `recordAction('react')`.
- **Aceite:** `kind` inválido → 400; o RPC é atômico; `GET` do moment e o feed retornam `reactions`; `npm test` verde.
- **Prompt:**
  > Crie `010_engagement_quick_wins.sql` com a coluna e o RPC acima, copiando o padrão de segurança de `005_bento_moments_and_likes.sql`, e anexe ao `999_consolidated_blocks_1_2_3.sql` sob `-- BLOCO 5 (010): Reações`. Implemente repositório (chamada `rpc`), serviço, validator, rota `POST /:id/react` com o rate limiter de likes e a UI no `momentModal.js` com `utils/reactions.js`. Inclua `reactions` nos selects. Rode `npm test`.

### W8-Q7 · Badges & Nível do Torcedor/Olheiro (100% client-side)
- **Depende de:** W8-Q2, W8-Q4, W8-Q6
- **Arquivos:** `src/frontend/js/utils/fanProgress.js` (novo), `src/frontend/js/components/fanBadgeModal.js` (novo), `src/frontend/js/components/appShell.js` (chip de nível no header), `src/frontend/js/utils/likes.js` (chamar `recordAction('like')`), `src/frontend/js/components/toast.js` (variante `celebrate`), `src/frontend/css/components.css`
- **Modelo (`localStorage` `vf_fan_v1`):** `{ counts: { like, share, submit, react, view_archive, open_match }, unlocked: [ids], firstSeen, streakDays, lastVisitDate }`. `recordAction(type)` incrementa, recalcula e retorna as conquistas recém-desbloqueadas. Os contadores são locais e honestos: não alimentam nenhum ranking público.
- **Selos (ids estáveis):**
  | id | Nome | Regra |
  |---|---|---|
  | `arquibancada` | Arquibancada | 5 curtidas ou reações |
  | `resenha` | Rei da Resenha | 3 compartilhamentos no WhatsApp |
  | `olheiro` | Olheiro da Várzea | 1 lance enviado |
  | `reporter` | Repórter de Quadra | 5 lances enviados |
  | `historiador` | Historiador do Futsal | abriu 5 itens do Acervo/Súmulas |
  | `pe_de_quadra` | Pé de Quadra | 3 dias seguidos visitando |
  | `pegando_fogo` | Pegou Fogo 🔥 | reagiu a 3 lances com selo Em Alta |
- **Níveis** (pela soma ponderada like=1, react=1, share=3, submit=10, view_archive=1): Torcedor (0) → Arquibancada (15) → Olheiro (50) → Lenda da Várzea (150).
- **UI:** chip compacto no header (ícone + nível + anel de progresso fino em `#BDFF06`), que só aparece depois da **primeira** ação (header limpo para o visitante novo). Clicar abre o `fanBadgeModal` (sheet no mobile) com o nível, uma barra de progresso até o próximo nível, a grade de selos (bloqueados em cinza com a dica “Como liberar”) e o CTA “Compartilhar meu nível no WhatsApp” (texto pronto via `share.js`, com link para a Home). Desbloqueio → toast `celebrate` de 3s (“🏅 Selo liberado: Olheiro da Várzea”), sem confete pesado. Também há um botão “Zerar meu progresso” no modal.
- **Aceite:** `fanProgress.js` é puro e testável (storage injetável), com zero requests ao backend; o storage corrompido ou bloqueado é resetado em silêncio; nenhum selo dispara duas vezes; com cada ação ligada (like/react/share/submit/acervo/abrir jogo), os stubs das Q2/Q4/Q6 viram chamadas reais.
- **Prompt:**
  > Crie `utils/fanProgress.js` com `createFanProgress({ storage = window.localStorage, now = () => new Date() })` → `{ recordAction, getState, reset }`, implementando a tabela de selos e níveis acima, com `try/catch` em todo acesso ao storage. Crie `fanBadgeModal.js` (via `modalHost`), o chip no `appShell.js` e a variante `celebrate` no `toast.js`. Ligue `recordAction` em likes, reações, share, envio, abertura de item do acervo (W3-T7) e abertura do `matchQuickModal`. Sem backend, sem páginas novas. Rode `npm test`.

### W8-Q8 · Testes da Onda 8
- **Depende de:** W8-Q1…Q7
- **Arquivos:** `src/backend/tests/unit/engagementQuickWins.test.js`, `src/backend/tests/integration/momentReactions.test.js`
- **Casos:**
  - `computeHotFlags`: no máximo 3 selos, mínimo de 5 interações, lance antigo perde o selo, live nunca recebe;
  - `POST /moments/:id/react`: kind inválido → 400, ok → reactions incrementado, rate limit aplicado;
  - `GET /matches/:id/moments`;
  - `buildWhatsAppText`: ≤ 280 caracteres, contém `?moment=`, encoding correto;
  - `createFanProgress` com storage fake: desbloqueio de cada selo, não duplica, streak de dias, storage corrompido → reset, storage que lança erro → no-op;
  - estáticos: **nenhum arquivo novo em `src/frontend/js/pages/`** comparado ao baseline (`adminDashboardPage, adminLoginPage, creatorDetailPage, homePage, matchDetailPage, playerPassportPage, radarPage, submitPage, tournamentDetailPage, tournamentsPage, venueDetailPage`), nenhuma rota nova no `router`/`main.js`, `modalHost.js` contém `popstate` e `Escape`, nenhum `<iframe` em `matchQuickModal.js`.
- **Prompt:**
  > Escreva os dois arquivos de teste cobrindo todos os casos, com o estilo e os mocks dos testes existentes. Para testar módulos do frontend no Node, siga o padrão de `tests/unit/frontendCore.test.js`. Rode `npm test`: tudo verde.

---

## ONDA 6 — Suíte de testes (node:test + supertest, com mocks de Supabase/HTTP)

### W6-T13 · Radar + Aprovação
- **Depende de:** W4-T9, W4-T10, W8-Q8 (a W6 roda depois da W8)
- **Arquivos:** `src/backend/tests/unit/radarScheduling.test.js`, `src/backend/tests/integration/adminRadarApproval.test.js`
- **Casos obrigatórios:** janela matinal (dentro/fora/já rodou hoje); matchday fora da janela → 0 chamadas ao Instagram; `isRunning` bloqueia uma execução concorrente; Apify priorizado quando há token; cookie expirado → `last_status='cookie_expired'` + saúde “Cookie expirado”; dedup (canônica igual e erro 23505); 100% `pending`; aprovação via `/admin/submissions/:id/approve` cria o moment com `social_caption` e `source_url_canonical`; rejeição exige motivo; 401 sem token.
- **Prompt:**
  > Escreva os dois arquivos de teste cobrindo todos os casos listados, no estilo de `tests/unit/radarWorkerService.test.js` e `tests/integration/adminSubmissions.test.js` (mesmos helpers/mocks). Nenhuma chamada de rede real. Rode `npm test`: tudo verde.

### W6-T14 · Torneios / Standings / Acervo / Visão IA
- **Depende de:** W2-T6
- **Arquivos:** `src/backend/tests/unit/tournamentStandings.test.js`, `src/backend/tests/unit/standingsVisionService.test.js`, `src/backend/tests/integration/tournamentsArchive.test.js`
- **Casos:** cálculo de goal_diff; validações Zod (negativos, doc_type inválido, URL não-https); `GET /tournaments/:slug` com standings agrupados e archives; `/tournaments/archive` não é capturada por `/:slug`; PUT/POST/DELETE admin exigem auth; Visão IA: sem chave → 503, Gemini preferido sobre OpenAI, JSON inválido → 422, **nenhum write no repositório**.
- **Prompt:**
  > Escreva os testes listados com `httpClient` mockado no `standingsVisionService` e repositório fake injetado. Rode `npm test`: tudo verde.

### W6-T15 · Fábrica Social + Design System + Frontend
- **Depende de:** W3-T8, W4-T11, W5-T12
- **Arquivos:** `src/backend/tests/unit/socialFactoryAndFrontend.test.js`
- **Casos:** `POST /admin/moments/:id/repost-kit` (auth, caption com crédito @autor, comandos CLI corretos); análise estática dos JS/CSS do frontend: nenhum `<iframe` em componentes de live, ações rápidas sob `hover:hover`, nenhum `linear-gradient` com mais de 2 stops nem `box-shadow` com blur > 24px nos CSS novos, `#BDFF06` presente nos tokens; existência de `standingsTable.js`, `archiveGallery.js`, `adminTournamentPanel.js`; `content-factory` com `--dry-run`.
- **Prompt:**
  > Escreva `socialFactoryAndFrontend.test.js` cobrindo os casos acima (leitura de arquivos via `fs` para os checks estáticos, como em `designSystemCompliance.test.js`). Rode `npm test`: tudo verde.

---

## ONDA 7 — Pré-deploy

### W7-T16 · Sintaxe, lint e responsividade
- **Depende de:** W6-*
- **Aceite:**
  - `cd src/backend && npm test` → 0 falhas
  - `for f in $(git ls-files 'src/**/*.js' 'content-factory/*.js' 'content-factory/lib/*.js'); do node --check "$f" || exit 1; done` → sem erro
  - `git grep -nE "console\.log\(.*(TOKEN|KEY|COOKIE)"` → vazio
  - `git grep -nE "(sk-|AIza)[A-Za-z0-9_-]{20,}"` → vazio (sem chaves no código)
  - Manual com `npm run serve:frontend`: Home, Torneios, Detalhe do torneio (abas), Acervo e Admin em 360px, 768px e 1280px, sem scroll horizontal da página
- **Prompt:**
  > Execute todos os comandos de aceite da W7-T16 e corrija qualquer falha encontrada (sem mudar comportamento). Faça a verificação visual nas 3 larguras e liste os resultados num relatório curto `PREDEPLOY_REPORT.md` na raiz. Não faça push.

### W7-T17 · Checklist final + commit (SEM push)
- **Depende de:** W7-T16
- **Prompt:**
  > Atualize `src/DEPLOY.md` com a seção “Blocos 1–3” contendo o checklist abaixo. Garanta que `git status` só tem o que deve ir e faça os commits locais restantes, agrupados por onda. **Pare antes do push** e imprima `git log --oneline origin/master..HEAD`.

#### Checklist de pré-deploy (executado por humano)

**1. Supabase (SQL Editor)**
- [ ] Backup / Point-in-time habilitado
- [ ] Rodar `src/database/migrations/999_consolidated_blocks_1_2_3.sql` (inclui 006, 007, 008, 009 e 010 — reações) **uma vez**; rodar de novo para provar a idempotência
- [ ] Ler os `RAISE NOTICE` de duplicatas; se houver, limpar manualmente e rodar o 999 de novo para criar o índice UNIQUE
- [ ] Executar os `-- VERIFY`: `monitored_profiles`, `tournament_standings`, `tournament_archives`, `moments.social_caption`, `*.source_url_canonical`, bucket `tournament-archives`

**2. Railway — variáveis de ambiente**
| Variável | Obrigatória | Nota |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (+ as já existentes de auth/CORS) | Sim | já em produção |
| `INSTAGRAM_COOKIES` | Opcional | fallback do yt-dlp; renovar ao ver “Cookie expirado” no admin |
| `APIFY_TOKEN` | Recomendado | prioridade sobre cookies no Instagram |
| `YOUTUBE_API_KEY` | Opcional | sem ela usa só o RSS |
| `RADAR_CRON_ENABLED` | Sim | `true` |
| `RADAR_MORNING_WINDOW` | Opcional | default `07:00-10:00` (America/Belem) |
| `GEMINI_API_KEY` **ou** `OPENAI_API_KEY` | Opcional | Leitor de Print IA (sem ela → 503 amigável) |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` | Já existentes | — |

**3. Ordem exata do push**
1. SQL no Supabase **primeiro** (o backend novo lê colunas novas)
2. Configurar as variáveis no Railway (sem redeploy ainda, se possível)
3. `git fetch origin && git log --oneline origin/master..HEAD` → conferir a lista de commits
4. `git push origin master` → Railway (backend) e Cloudflare Pages (frontend) fazem o deploy
5. Smoke em produção: `/?moment=<id>` abre o modal; clique no placar abre o pop-up (sem trocar de URL); reação 🔥 incrementa; botão WhatsApp gera o texto com link; `GET /api/v1/health`; `GET /api/v1/tournaments`; `GET /api/v1/tournaments/archive`; login admin → aba Radar (saúde do cookie) → `POST /admin/radar/run` manual → itens aparecem como `pending` no modal de aprovação; aba Torneios → testar o print IA (só rascunho)
6. Rollback: `git revert` do último range + redeploy (o SQL é aditivo e não precisa de rollback)
