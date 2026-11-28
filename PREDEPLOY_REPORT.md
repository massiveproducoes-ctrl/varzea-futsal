# Relatório de Auditoria Pré-Deploy — Varzea Futsal (Blocos 1–3 + Quick Wins)

**Branch:** `master` (commits locais prontos para revisão — **nenhum `git push` executado**)  
**Runtime validado:** Node.js v24 / Express / Vanilla HTML5+CSS3+ES Modules / Supabase

---

## 1. Resumo das Verificações Automatizadas

| Verificação | Resultado | Detalhe |
|---|---|---|
| `npm test` (`src/backend`) | **109 / 109 PASS** | 0 falhas, 0 pulados (unitários, integração, E2E CA01–CA12, Quick Wins, Radar, Torneios/Acervo/Visão IA) |
| `node --check` em todo o código JS | **151 / 151 PASS** | 0 erros de sintaxe em `src/` e `content-factory/` |
| Auditoria Constitucional (`C04–C12`) | **PASS** | Raiz limpa, separação estrita 3 camadas (`C05`), zero deps não aprovadas (`C06`), zero gradientes/sombras (`C07–C11`), rotas em inglês (`C12`) |
| Regra "Zero Páginas Novas" (Wave 8) | **PASS** | Exatamente os 11 arquivos originais em `src/frontend/js/pages/`; todas as interações novas usam `modalHost.js` |
| Varredura de segredos e logs sensíveis | **PASS** | 0 ocorrências de `console.log` com `TOKEN`/`KEY`/`COOKIE` e 0 chaves hardcoded (`sk-` / `AIza`) |
| Smoke test `content-factory/` | **PASS** | `render-cards.js --dry-run` e `render-reel.js --dry-run` encerram com exit code `0` |

---

## 2. Inventário de Migrations SQL (Supabase)

Todas as migrations são **idempotentes e não-destrutivas** (preservam todos os registros existentes) e estão consolidadas no arquivo único `src/database/migrations/999_consolidated_blocks_1_2_3.sql`:

1. `006_monitored_profiles.sql` — Tabela `public.monitored_profiles` (Radar Seguro de Perfis) + RLS.
2. `007_moment_social_caption.sql` — Coluna `public.moments.social_caption` (Kit de Repost Social).
3. `008_tournaments_standings_and_archives.sql` — Expansão de `tournaments`, tabelas `tournament_standings` e `tournament_archives` + RLS de leitura pública.
4. `009_radar_dedup_and_archive_bucket.sql` — Colunas `source_url_canonical` com backfill e índices condicionais `UNIQUE` em `submissions` e `moments`, + bucket público `tournament-archives` (PNG/JPG/WEBP/PDF até 10 MB) + policy `SELECT`.
5. `010_engagement_quick_wins.sql` — Coluna `public.moments.reactions` (JSONB) + função RPC atômica `public.increment_moment_reaction(UUID, TEXT)`.

---

## 3. Ondas Executadas e Commits Locais

| Onda | Commit | Entregas Principais |
|---|---|---|
| Base Blocos 1–3 | `db3679b`, `58698dd`, `1b77276`, `21b5f3d` | Scoreboard compacto, modal admin, radar fase 1, `content-factory/`, base de torneios/acervo |
| **Onda 1** | `5448e70` | Migrations `009`, `010` e consolidação completa em `999_consolidated_blocks_1_2_3.sql` |
| **Onda 2** | `f42386c` | Rotas públicas `/tournaments/archive`, `/:slug/standings`, `/:slug/archives`, `/matches/:id/moments`, upload `tournament-archives`, `POST /:id/standings/parse-image` (503/422 draft-only) |
| **Onda 3** | `cdce180` | Componentes `standingsTable.js`, `archiveGallery.js`, `adminTournamentPanel.js` (SG ao vivo + Visão IA com aviso "Revise antes de salvar") |
| **Onda 4** | `38d4622` | `RADAR_MORNING_WINDOW` (`07:00-10:00` America/Belem), dedup DB por `source_url_canonical` + `23505`, guarda `@media (hover: hover) and (pointer: fine)` |
| **Onda 5** | `fa45668` | `content-factory/assets/README.md`, `--dry-run` em `render-cards.js` e `render-reel.js`, `.gitignore` para `assets/photos/**` |
| **Onda 8** | `fe44f45` | `design-system.md`, `modalHost.js`, deep-link `/?moment=<uuid>`, share WhatsApp (<=280 chars), `matchQuickModal.js`, `submitModal.js`, badge `🔥 Em alta`, reações rápidas (`POST /:id/react`), `fanProgress.js` + `fanBadgeModal.js` |
| **Onda 6** | `a557dcc` | Suítes dedicadas: `radarScheduling`, `adminRadarApproval`, `tournamentStandings`, `standingsVisionService`, `tournamentsArchive`, `socialFactoryAndFrontend` |
| **Onda 7** | *(este commit)* | `PREDEPLOY_REPORT.md` e checklist atualizado em `src/DEPLOY.md` |

---

## 4. Ações Manuais Antes do `git push`

1. Executar o conteúdo completo de `src/database/migrations/999_consolidated_blocks_1_2_3.sql` no **Supabase SQL Editor** (e conferir as queries `-- VERIFY` ao final).
2. Confirmar no **Railway** as variáveis de ambiente opcionais desejadas (`RADAR_MORNING_WINDOW=07:00-10:00`, `GEMINI_API_KEY` ou `OPENAI_API_KEY`, `APIFY_TOKEN` ou `INSTAGRAM_COOKIES`).
3. Após revisão local, executar `git push origin master` e validar os endpoints de smoke listados em `src/DEPLOY.md`.
