# Plano Técnico de Implementação (v1.0)

Este documento traduz [spec.md](file:///C:/Users/pedro/Projetos/sitefutsal/specs/spec.md) em arquitetura, decisões técnicas justificadas, schema SQL, contratos de API e gestão de riscos, obedecendo integralmente todas as cláusulas de [constitution.md](file:///C:/Users/pedro/Projetos/sitefutsal/specs/constitution.md) (`C01`–`C16`).

---

## 1. Arquitetura Completa

### 1.1 Estrutura de Pastas em `src/` (`C04`, `C05`, `C12`)

Todo o código-fonte da aplicação, banco de dados e testes reside exclusivamente em `src/`:

```text
src/
├── database/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql          # Tabelas, constraints, índices e triggers
│   │   ├── 002_views_and_rls.sql           # Views analíticas (Estante de Troféus, Partidas) e RLS
│   │   └── 003_storage_buckets.sql         # Buckets public-media (público) e submission-proofs (privado)
│   └── seeds/
│       └── 001_dev_seed.sql                # Massa de dados inicial (PA, AP, AM, NE, Outros)
│
├── backend/                                # Deploy independente no Railway (C02)
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js                       # Bootstrap HTTP (listen)
│       ├── app.js                          # Configuração Express, middlewares globais e registro de rotas
│       ├── config/
│       │   ├── env.js                      # Validação de variáveis de ambiente
│       │   └── supabase.js                 # Clientes Supabase (service role + auth verifier)
│       ├── constants/
│       │   ├── regions.js                  # Mapeamento oficial UFs -> PA, AP, AM, NE, OTHER (RN05)
│       │   ├── domain.js                   # Enums de domínio e mensagens PT-BR (C12, C13)
│       │   └── errors.js                   # Classe AppError com códigos HTTP e mensagens PT-BR
│       ├── middlewares/
│       │   ├── authMiddleware.js           # Validação de Bearer Token via adminAuthService (C05, D05)
│       │   ├── uploadMiddleware.js         # Multer em memória (limites de tamanho e MIME de imagens)
│       │   ├── rateLimitMiddleware.js      # Proteção em memória contra flood no envio público (D13)
│       │   └── errorMiddleware.js          # Serialização padronizada de erros em PT-BR
│       ├── validators/                     # Schemas Zod por recurso (fronteira HTTP)
│       │   ├── commonValidators.js
│       │   ├── tournamentValidators.js
│       │   ├── teamValidators.js
│       │   ├── matchValidators.js
│       │   ├── playerValidators.js
│       │   ├── creatorValidators.js
│       │   ├── venueValidators.js
│       │   ├── momentValidators.js
│       │   └── submissionValidators.js
│       ├── routes/                         # CAMADA 1: Somente HTTP (C05)
│       │   ├── index.js
│       │   ├── healthRoutes.js
│       │   ├── homeRoutes.js
│       │   ├── tournamentRoutes.js
│       │   ├── matchRoutes.js
│       │   ├── playerRoutes.js
│       │   ├── creatorRoutes.js
│       │   ├── venueRoutes.js
│       │   ├── momentRoutes.js
│       │   ├── submissionRoutes.js
│       │   └── admin/
│       │       ├── adminAuthRoutes.js
│       │       ├── adminDashboardRoutes.js
│       │       ├── adminSubmissionRoutes.js
│       │       ├── adminTournamentRoutes.js
│       │       ├── adminTeamRoutes.js
│       │       ├── adminMatchRoutes.js
│       │       ├── adminPlayerRoutes.js
│       │       ├── adminCreatorRoutes.js
│       │       ├── adminVenueRoutes.js
│       │       ├── adminMomentRoutes.js
│       │       └── adminMediaRoutes.js
│       ├── services/                       # CAMADA 2: Somente regras de negócio (C05)
│       │   ├── homeService.js
│       │   ├── tournamentService.js
│       │   ├── teamService.js
│       │   ├── matchService.js
│       │   ├── playerService.js
│       │   ├── creatorService.js
│       │   ├── venueService.js
│       │   ├── momentService.js
│       │   ├── submissionService.js
│       │   ├── adminAuthService.js
│       │   └── mediaService.js
│       └── repositories/                   # CAMADA 3: Somente acesso ao Supabase (C05)
│           ├── authRepository.js           # Isola Supabase Auth (login, logout, getUser — C05, D05)
│           ├── tournamentRepository.js
│           ├── teamRepository.js
│           ├── matchRepository.js
│           ├── playerRepository.js
│           ├── creatorRepository.js
│           ├── venueRepository.js
│           ├── momentRepository.js
│           ├── submissionRepository.js
│           └── storageRepository.js
│   └── tests/                              # Testes automatizados com node --test + supertest
│       ├── unit/
│       └── integration/
│
└── frontend/                               # Deploy estático no Cloudflare Pages (C01)
    ├── index.html                          # Shell HTML5 mobile-first + fontes Geist / Geist Mono
    ├── _redirects                          # Fallback SPA Cloudflare Pages: /* /index.html 200
    ├── assets/
    │   └── icons/                          # SVGs lineares minimalistas inline/estáticos
    ├── css/
    │   ├── tokens.css                      # Tokens imutáveis do Design System (C07–C11)
    │   ├── base.css                        # Reset, tipografia Geist/Geist Mono, layout mobile-first
    │   ├── components.css                  # Cards, badges, tabs, filtros, modal 9:16, chaveamento
    │   └── pages.css                       # Ajustes específicos de Home, Passaporte, Radar e Admin
    └── js/
        ├── main.js                         # Bootstrap SPA e navegação inferior/superior
        ├── config.js                       # URL base da API (configurável por ambiente)
        ├── router.js                       # Roteador History API em vanilla JS
        ├── api/
        │   └── apiClient.js                # Wrapper fetch (JSON, multipart, Bearer token admin)
        ├── utils/
        │   ├── dom.js                      # Helpers seguros de criação DOM (escape XSS)
        │   ├── formatters.js               # Datas, durações mm:ss, placares, labels PT-BR
        │   └── videoEmbed.js               # Resolução de player 9:16 vs fallback de capa externa
        ├── components/
        │   ├── appShell.js                 # Cabeçalho + barra de navegação mobile-first
        │   ├── regionFilter.js             # Chips PA, AP, AM, NE, Outros (NO/BR), Todos
        │   ├── matchCard.js                # Card compacto de placar (Geist Mono + AO VIVO #BDFF06)
        │   ├── momentCard.js               # Card vertical 9:16 com crédito obrigatório
        │   ├── momentModal.js              # Visualizador 9:16 (embed ou fallback para canal original)
        │   ├── bracketView.js              # Chaveamento visual das fases finais
        │   ├── emptyState.js               # Estado vazio PT-BR com CTA para envio público (CB06)
        │   └── toast.js                    # Feedbacks de erro/sucesso em PT-BR
        └── pages/
            ├── homePage.js                 # RF01, RF02, RF03
            ├── tournamentsPage.js          # RF04
            ├── tournamentDetailPage.js     # RF05
            ├── matchDetailPage.js          # RF06
            ├── playerPassportPage.js       # RF07
            ├── creatorDetailPage.js        # RF01, RF05, RF08 (/creators/:slug)
            ├── venueDetailPage.js          # RF05, RF08 (/venues/:slug)
            ├── radarPage.js                # RF08
            ├── submitPage.js               # RF10
            ├── adminLoginPage.js           # Autenticação PU03
            └── adminDashboardPage.js       # RF11, RF12
```

### 1.2 Fluxo de Comunicação entre Camadas

```text
[Dispositivo Móvel / Browser]
        │  HTML5 + CSS3 + ES Modules (Cloudflare Pages)
        ▼
[Frontend Vanilla JS (src/frontend)]
        │  HTTP/JSON (+ multipart/form-data no envio de prints)
        │  Authorization: Bearer <token> somente em /api/admin/*
        ▼
[API Express no Railway (src/backend)]
   ├── 1. Routes + Validators (Zod) ──► Parsing HTTP, auth middleware, resposta JSON PT-BR
   ├── 2. Services                  ──► Regras de negócio (RN01–RN06), sem req/res, sem SQL
   └── 3. Repositories              ──► Consultas/escritas via @supabase/supabase-js
        │
        ▼
[Supabase]
   ├── PostgreSQL (tabelas, constraints, views, RLS)
   ├── Supabase Auth (somente contas Curador/Admin)
   └── Supabase Storage
         ├── bucket `public-media` (público: escudos, avatares, capas de vídeo)
         └── bucket `submission-proofs` (privado: prints de prova via Signed URL de 5 min)
```

### 1.3 Mapa de Rotas do Frontend (Mobile-First, em Inglês conforme `C12`)

| Rota Frontend | Módulo de Página | Tela | Requisitos |
|---|---|---|---|
| `/` | `homePage.js` | Home Híbrida (Criadores + Jogos/Finais + Vitrine 9:16) | `RF01`, `RF02`, `RF03`, `RF09` |
| `/tournaments` | `tournamentsPage.js` | Diretório de Torneios | `RF04` |
| `/tournaments/:slug` | `tournamentDetailPage.js` | Página do Torneio | `RF05`, `RF09` |
| `/matches/:id` | `matchDetailPage.js` | Página da Partida (`Vídeos`, `Resumo`, `Chaveamento` condicional) | `RF06`, `RF09` |
| `/players/:slug` | `playerPassportPage.js` | Perfil do Jogador ("Passaporte da Várzea") | `RF07`, `RF09` |
| `/creators/:slug` | `creatorDetailPage.js` | Detalhe do Criador / Canal de Mídia | `RF01`, `RF05`, `RF08`, `RF09` |
| `/venues/:slug` | `venueDetailPage.js` | Ficha do Ginásio | `RF05`, `RF08` |
| `/radar` | `radarPage.js` | Radar da Cena (`?tab=players\|creators\|venues`) | `RF08`, `RF09` |
| `/submit` | `submitPage.js` | Formulário Público de Envio com Prova | `RF10` |
| `/admin/login` | `adminLoginPage.js` | Login restrito do Curador/Admin | `PU03`, `RN01` |
| `/admin` | `adminDashboardPage.js` | Painel Admin (Fila de Curadoria, Alertas `AO VIVO` e Gestão Editorial) | `RF11`, `RF12` |

---

## 2. Decisões Técnicas Justificadas

| ID | Decisão Técnica | Origem (`C`/`RF`/`RN`) | Justificativa |
|---|---|---|---|
| **D01** | Monorepo em `src/` dividido em `src/frontend`, `src/backend` e `src/database` com deploy independente | `C01`, `C02`, `C03`, `C04` | Mantém 100% do código sob `src/` conforme `C04` e permite apontar Cloudflare Pages diretamente para `src/frontend` e Railway para `src/backend`, sem etapa de build complexa. |
| **D02** | Frontend SPA leve com HTML5, CSS3 e ES Modules nativos (`<script type="module">`) + roteamento History API e `_redirects` | `C01`, `C06`, `RF01`–`RF12` | Elimina frameworks e bundlers (`C01`), evita recarregamento completo entre telas mobile-first e mantém o modal `9:16` e os filtros responsivos com zero dependências externas de UI. |
| **D03** | Design System estrito por CSS Custom Properties em `tokens.css` + teste automatizado de conformidade CSS | `C07`, `C08`, `C09`, `C10`, `C11` | Centraliza `#09090B`, `#121215`, `#242429` (`1px`) e `#BDFF06` cirúrgico; um teste automatizado varre todos os `.css` em `src/frontend/css/` garantindo zero ocorrência de `gradient`, `box-shadow`, `text-shadow` ou `drop-shadow`. |
| **D04** | Separação estrita em 3 camadas no backend (`routes` → `services` → `repositories`) com fábrica de injeção simples | `C02`, `C05`, `C12` | Garante testabilidade unitária dos `services` com repositórios mockados sem tocar no Supabase e impede vazamento de `req`/`res` na lógica de domínio ou de queries nas rotas. |
| **D05** | Autenticação exclusiva de Curador/Admin via Supabase Auth (e-mail/senha) encapsulada em `repositories/authRepository.js` → `services/adminAuthService.js` → `middlewares/authMiddleware.js` nas rotas `/api/v1/admin/*` | `C03`, `C05`, `PU01`, `PU03`, `RN01`, `FE01` | Reutiliza a infraestrutura nativa do Supabase (`C03`) sem criar cadastro público (`FE01`) e preserva estritamente a separação de 3 camadas (`C05`), garantindo que nem o middleware HTTP nem o serviço importem o SDK do Supabase diretamente. |
| **D06** | Separação de mídia em dois buckets no Supabase Storage: `submission-proofs` (privado, acessado exclusivamente via Signed URL de 300s gerada no backend admin) e `public-media` (público editorial para escudos, avatares, fotos de ginásios e capas `9:16` enviados via `POST /api/v1/admin/media/upload`) | `C03`, `RF10`, `RF11`, `RF12`, `RN02` | Garante privacidade estrita dos prints enviados por colaboradores (sem URL pública permanente) ao mesmo tempo em que oferece armazenamento oficial e controlado exclusivamente pelo Curador/Admin para imagens estáticas das entidades do portal. |
| **D07** | Separação entre `tournament_entries` (pódio/participação de equipe) e tabela associativa `tournament_entry_players` + View SQL `v_player_trophy_cabinet` | `RF05`, `RF07`, `RF12`, `RN03`, `CB08` | Permite vincular jogadores ao elenco campeão/vice por edição sem repetir `placement` e com integridade referencial real em `players(id)`. A view recalcula automaticamente a Estante de Troféus sempre que um torneio encerrado é atualizado. |
| **D08** | Detecção determinística de `platform` e derivação opcional de `embed_url` para links externos `9:16` usando exclusivamente `<iframe>` nativo (sem scripts JS externos de terceiros via CDN), com distinção clara entre ocultação editorial (`is_available = FALSE`) e falha na origem | `C06`, `RF03`, `RF09`, `RN04`, `CB01`, `FE05` | Suporta YouTube Shorts, TikTok e Instagram Reels sem hospedar arquivos de vídeo (`FE05`) e sem introduzir scripts CDN não aprovados (`C06`). `is_available = FALSE` oculta o vídeo das vitrines públicas (via ação do Curador/Admin), enquanto falhas externas de carregamento/embed ou capa quebrada exibem estado informativo de indisponibilidade + botão direto para o canal original (`CB01`). |
| **D09** | Normalização territorial centralizada (`PA`, `AP`, `AM`, `NE`, `OTHER`) e herança de UF da partida via `COALESCE(venue.state_code, tournament.state_code, match.fallback_state_code)` | `RF02`, `RF04`, `RF08`, `RN05`, `CA02` | Elimina divergência entre filtros de Home, Diretório e Radar, cobre todos os 27 estados (sem órfãos em `AC/RO/RR/TO`) e garante que toda partida (inclusive desafio avulso) tenha UF determinística. |
| **D10** | Controle operacional de jogos `AO VIVO` por `live_started_at` preenchido automaticamente na camada de serviço | `RF11`, `RN06`, `CB10` | Ao transicionar `matches.status` para `live`, o serviço grava `live_started_at = NOW()` (e limpa ao sair de `live`). O painel admin consulta partidas com `status = 'live'` e `live_started_at < NOW() - INTERVAL '3 hours'` para emitir alerta imediato. |
| **D11** | Modelo extensível de submissões com `payload` (JSONB), `proof_url`/`proof_image_path`, `data_origin` e vínculo de auditoria (`published_entity_type`, `published_entity_id`) | `RF10`, `RF11`, `RN02`, `FE06`, `FE07`, `CA12` | Permite aprovar submissões comunitárias hoje e plugar coletores automatizados/IA (Etapa 2) na mesma fila sem alterar o schema ou o fluxo de moderação. |
| **D12** | Validação declarativa de entrada com `zod`, upload em memória com `multer` e camada centralizada de erros em PT-BR | `C06`, `C13`, `CB07` | Evita gravação em disco efêmero no Railway, garante mensagens de validação claras e padronizadas em português (`C13`) e bloqueia submissões sem prova antes de chegar ao banco (`CB07`). |
| **D13** | Proteção anti-spam no envio público sem login combinando `rateLimitMiddleware.js` (limite por IP em `POST /api/v1/submissions`) e campo oculto *honeypot* (`website`, que deve permanecer vazio) | `RF10`, `FE01`, `R02` | Mitiga abuso e flood automatizado no formulário público mantendo acesso 100% livre sem login/cadastro (`FE01`) e sem adicionar dependências externas (`C06`). |
| **D14** | Seed determinístico e idempotente de desenvolvimento (`src/database/seeds/001_dev_seed.sql`) cobrindo todas as regiões (`PA`, `AP`, `AM`, `NE`, `OTHER`), formatos de partida e categorias `9:16` | `C04`, `RN05`, `RN06`, `CA01`–`CA12` | Permite reproduzir e validar ponta a ponta todos os filtros regionais, cálculos de Estante de Troféus, chaveamentos, desafios avulsos e alertas `AO VIVO` em ambiente de desenvolvimento e testes sem depender de dados reais. |

### 2.1 Dependências Externas Aprovadas (`C06`)

Nenhuma dependência além das listadas abaixo pode ser adicionada sem atualização prévia deste plano:

| Escopo | Dependência | Justificativa Técnica |
|---|---|---|
| Backend (`dependencies`) | `express` | Exigida por `C02` para o servidor HTTP no Railway. |
| Backend (`dependencies`) | `@supabase/supabase-js` | Cliente oficial exigido para comunicação com Supabase PostgreSQL, Auth e Storage (`C03`). |
| Backend (`dependencies`) | `cors` | Habilita requisições cross-origin restritas ao domínio do frontend no Cloudflare Pages (`C01`, `C02`). |
| Backend (`dependencies`) | `helmet` | Define cabeçalhos HTTP seguros padrão na API Express sem overhead. |
| Backend (`dependencies`) | `multer` | Necessária para receber prints de prova (`RF10`) e imagens editoriais (`RF12`) via `multipart/form-data` em memória (sem gravar disco efêmero no Railway). |
| Backend (`dependencies`) | `zod` | Validação tipada de contratos HTTP e regras de entrada com mensagens padronizadas em PT-BR (`C13`, `D12`). |
| Backend (`dependencies`) | `dotenv` | Carregamento de variáveis de ambiente locais em desenvolvimento (sem efeito quando env vars vêm do Railway). |
| Backend (`devDependencies`) | `supertest` | Testes de integração das rotas Express junto ao runner nativo `node --test` (evitando instalar frameworks pesados de teste). |
| Frontend (CDN Fontes) | Google Fonts (`Geist` e `Geist Mono`) | Carregamento das duas famílias tipográficas obrigatórias por `C11` sem bundler, garantindo cobertura completa de caracteres latinos/acentuação em PT-BR (`á, é, í, ó, ú, â, ê, ô, ã, õ, ç`). |

### 2.2 Mapeamento de Enums (Inglês no Código `C12` ↔ Português na UI `C13`)

| Domínio | Valor Técnico (Inglês) | Rótulo de Interface (PT-BR) |
|---|---|---|
| Região (`region`) | `ALL`, `PA`, `AP`, `AM`, `NE`, `OTHER` | `Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)` |
| Status do Torneio | `scheduled`, `ongoing`, `finished` | `Previsto`, `Em andamento`, `Encerrado` |
| Status da Partida | `scheduled`, `live`, `finished`, `postponed`, `cancelled` | `Agendada`, `AO VIVO`, `Encerrada`, `Adiada`, `Cancelada` |
| Fase da Partida (`stage`) | `group`, `round_of_16`, `quarterfinal`, `semifinal`, `third_place`, `final`, `friendly` | `Fase de Grupos`, `Oitavas de Final`, `Quartas de Final`, `Semifinal`, `Disputa de 3º Lugar`, `Final`, `Desafio Avulso` |
| Categoria do Vídeo (`moments.category`) | `goals`, `edits`, `narrations`, `highlights`, `dribbles`, `saves`, `memes` | `Gols`, `Edits`, `Narrações`, `Highlights`, `Dribles`, `Defesas`, `Memes` |
| Colocação (`placement`) | `champion`, `runner_up`, `third_place`, `participant` | `Campeão`, `Vice-campeão`, `3º Lugar`, `Participante` |
| Posição do Jogador (`players.position`) | `goalkeeper`, `defender`, `winger`, `pivot`, `universal` | `Goleiro`, `Fixo`, `Ala`, `Pivô`, `Universal` |
| Origem do Dado (`data_origin`) | `community_submission`, `manual_curation`, `automated_scraper`, `ai_extraction` | `Submissão Comunitária`, `Curadoria Manual`, `Coleta Automatizada`, `Extração IA` |
| Motivo de Rejeição (`rejection_reason`) | `unreadable_or_insufficient_proof`, `broken_or_expired_link`, `duplicate_submission`, `conflicts_with_official_source`, `out_of_scope` | `Prova ilegível ou insuficiente`, `Link inacessível ou expirado`, `Submissão duplicada`, `Informação conflitante com fonte oficial`, `Conteúdo fora do escopo do portal` |

---

## 3. Schema SQL Completo para o Supabase (PostgreSQL)

O schema abaixo deve ser dividido nas migrations em `src/database/migrations/`. Ele contempla todas as 9 tabelas principais solicitadas (`venues`, `creators`, `teams`, `players`, `tournaments`, `tournament_entries`, `matches`, `moments`, `submissions`), a tabela associativa normalizada `tournament_entry_players` (para `D07`/`RN03`), views analíticas e políticas de Row Level Security (RLS).

```sql
-- ============================================================================
-- 001_initial_schema.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Função auxiliar para manter updated_at sincronizado
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Função auxiliar para validar UF brasileira (RN05)
CREATE OR REPLACE FUNCTION public.is_valid_br_state(code CHAR(2))
RETURNS BOOLEAN AS $$
BEGIN
  RETURN code IN (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
    'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Função auxiliar para mapear UF em recorte territorial oficial (RN05)
CREATE OR REPLACE FUNCTION public.state_to_region_filter(code CHAR(2))
RETURNS TEXT AS $$
BEGIN
  IF code IN ('PA', 'AP', 'AM') THEN
    RETURN code;
  ELSIF code IN ('AL','BA','CE','MA','PB','PE','PI','RN','SE') THEN
    RETURN 'NE';
  ELSE
    RETURN 'OTHER';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ----------------------------------------------------------------------------
-- 1. VENUES (Ginásios e quadras)
-- ----------------------------------------------------------------------------
CREATE TABLE public.venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  neighborhood TEXT,
  address_reference TEXT,
  photo_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_venues_state_code ON public.venues (state_code);
CREATE INDEX idx_venues_name ON public.venues (lower(name));

CREATE TRIGGER trg_venues_updated_at
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. CREATORS (Criadores, influenciadores e canais de mídia/transmissão)
-- ----------------------------------------------------------------------------
CREATE TABLE public.creators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE,
  handle TEXT,
  role TEXT NOT NULL DEFAULT 'media'
    CHECK (role IN ('broadcaster','media','narrator','influencer','editor')),
  city TEXT,
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  avatar_url TEXT,
  external_url TEXT NOT NULL,
  bio TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_creators_state_code ON public.creators (state_code);
CREATE INDEX idx_creators_featured ON public.creators (is_featured DESC, name ASC);

CREATE TRIGGER trg_creators_updated_at
  BEFORE UPDATE ON public.creators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TEAMS (Entidade cadastral de apoio para placares, pódios e chaveamentos)
-- ----------------------------------------------------------------------------
CREATE TABLE public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  short_name TEXT NOT NULL CHECK (char_length(trim(short_name)) BETWEEN 2 AND 10),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  badge_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_teams_state_code ON public.teams (state_code);
CREATE INDEX idx_teams_name ON public.teams (lower(name));

CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. PLAYERS (Jogadores — "Passaporte da Várzea")
-- ----------------------------------------------------------------------------
CREATE TABLE public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname TEXT NOT NULL CHECK (char_length(trim(nickname)) >= 2),
  full_name TEXT,
  slug TEXT NOT NULL UNIQUE,
  position TEXT CHECK (position IN ('goalkeeper','defender','winger','pivot','universal')),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  current_team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  avatar_url TEXT,
  social_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_players_state_code ON public.players (state_code);
CREATE INDEX idx_players_nickname ON public.players (lower(nickname));
CREATE INDEX idx_players_current_team ON public.players (current_team_id);

CREATE TRIGGER trg_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. TOURNAMENTS (Torneios e copas)
-- ----------------------------------------------------------------------------
CREATE TABLE public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  edition TEXT NOT NULL CHECK (char_length(trim(edition)) >= 1),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  start_date DATE NOT NULL,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','ongoing','finished')),
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL, -- ginásio sede principal (demais ginásios agregados via matches — RF05)
  broadcaster_creator_id UUID REFERENCES public.creators(id) ON DELETE SET NULL, -- canal principal (demais canais agregados via matches — RF05)
  top_scorer_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  top_scorer_goals INTEGER CHECK (top_scorer_goals IS NULL OR top_scorer_goals >= 0),
  mvp_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  description TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tournaments_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_tournaments_state_status ON public.tournaments (state_code, status);
CREATE INDEX idx_tournaments_dates ON public.tournaments (start_date DESC);

CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. TOURNAMENT_ENTRIES (Participação e pódio oficial por edição)
--    + TOURNAMENT_ENTRY_PLAYERS (Elenco premiado por edição para RN03)
-- ----------------------------------------------------------------------------
CREATE TABLE public.tournament_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  placement TEXT NOT NULL DEFAULT 'participant'
    CHECK (placement IN ('champion','runner_up','third_place','participant')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_entry_team UNIQUE (tournament_id, team_id)
);

-- Garante no máximo 1 campeão, 1 vice e 1 terceiro lugar por torneio
CREATE UNIQUE INDEX uq_tournament_single_podium_slot
  ON public.tournament_entries (tournament_id, placement)
  WHERE placement IN ('champion', 'runner_up', 'third_place');

CREATE INDEX idx_tournament_entries_tournament ON public.tournament_entries (tournament_id);

CREATE TRIGGER trg_tournament_entries_updated_at
  BEFORE UPDATE ON public.tournament_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tournament_entry_players (
  tournament_entry_id UUID NOT NULL REFERENCES public.tournament_entries(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tournament_entry_id, player_id)
);

CREATE INDEX idx_tournament_entry_players_player ON public.tournament_entry_players (player_id);

-- ----------------------------------------------------------------------------
-- 7. MATCHES (Partidas de torneio e desafios avulsos em jogo único)
-- ----------------------------------------------------------------------------
CREATE TABLE public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'friendly'
    CHECK (stage IN ('group','round_of_16','quarterfinal','semifinal','third_place','final','friendly')),
  bracket_slot INTEGER CHECK (bracket_slot IS NULL OR bracket_slot > 0),
  next_match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  home_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  away_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  home_score INTEGER CHECK (home_score IS NULL OR home_score >= 0),
  away_score INTEGER CHECK (away_score IS NULL OR away_score >= 0),
  home_penalty_score INTEGER CHECK (home_penalty_score IS NULL OR home_penalty_score >= 0),
  away_penalty_score INTEGER CHECK (away_penalty_score IS NULL OR away_penalty_score >= 0),
  tiebreaker_note TEXT,
  winner_team_id UUID REFERENCES public.teams(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','live','finished','postponed','cancelled')),
  live_started_at TIMESTAMPTZ,
  kickoff_at TIMESTAMPTZ NOT NULL,
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  broadcaster_creator_id UUID REFERENCES public.creators(id) ON DELETE SET NULL,
  fallback_state_code CHAR(2) CHECK (fallback_state_code IS NULL OR public.is_valid_br_state(fallback_state_code)),
  summary_notes TEXT,
  summary_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_matches_distinct_teams CHECK (home_team_id <> away_team_id),
  CONSTRAINT chk_matches_standalone_stage CHECK (
    (tournament_id IS NULL AND stage = 'friendly' AND bracket_slot IS NULL AND next_match_id IS NULL)
    OR (tournament_id IS NOT NULL)
  ),
  CONSTRAINT chk_matches_standalone_state CHECK (
    tournament_id IS NOT NULL OR venue_id IS NOT NULL OR fallback_state_code IS NOT NULL
  ),
  CONSTRAINT chk_matches_winner_is_participant CHECK (
    winner_team_id IS NULL OR winner_team_id IN (home_team_id, away_team_id)
  ),
  CONSTRAINT chk_matches_penalties_pair CHECK (
    (home_penalty_score IS NULL AND away_penalty_score IS NULL)
    OR (home_penalty_score IS NOT NULL AND away_penalty_score IS NOT NULL)
  ),
  CONSTRAINT chk_matches_knockout_tiebreaker CHECK (
    NOT (
      status = 'finished'
      AND stage IN ('round_of_16','quarterfinal','semifinal','third_place','final')
      AND home_score IS NOT NULL
      AND away_score IS NOT NULL
      AND home_score = away_score
      AND (
        winner_team_id IS NULL
        OR NOT (
          (home_penalty_score IS NOT NULL AND away_penalty_score IS NOT NULL AND home_penalty_score <> away_penalty_score)
          OR (tiebreaker_note IS NOT NULL AND char_length(trim(tiebreaker_note)) >= 3)
        )
      )
    )
  )
);

CREATE INDEX idx_matches_tournament_stage ON public.matches (tournament_id, stage, bracket_slot);
CREATE INDEX idx_matches_status_kickoff ON public.matches (status, kickoff_at DESC);
CREATE INDEX idx_matches_live_alert ON public.matches (live_started_at) WHERE status = 'live';
CREATE INDEX idx_matches_venue ON public.matches (venue_id);

CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. MOMENTS (Vídeos verticais 9:16 com crédito obrigatório)
-- ----------------------------------------------------------------------------
CREATE TABLE public.moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  category TEXT NOT NULL
    CHECK (category IN ('goals','edits','narrations','highlights','dribbles','saves','memes')),
  external_url TEXT NOT NULL,
  embed_url TEXT,
  platform TEXT NOT NULL DEFAULT 'other'
    CHECK (platform IN ('youtube_shorts','instagram_reels','tiktok','other')),
  thumbnail_url TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  creator_id UUID NOT NULL REFERENCES public.creators(id) ON DELETE RESTRICT,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  state_code CHAR(2) CHECK (state_code IS NULL OR public.is_valid_br_state(state_code)),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_moments_feed ON public.moments (is_featured DESC, published_at DESC) WHERE is_available = TRUE;
CREATE INDEX idx_moments_category ON public.moments (category, is_featured DESC, published_at DESC);
CREATE INDEX idx_moments_creator ON public.moments (creator_id, published_at DESC);
CREATE INDEX idx_moments_tournament ON public.moments (tournament_id, published_at DESC);
CREATE INDEX idx_moments_match ON public.moments (match_id, published_at DESC);
CREATE INDEX idx_moments_player ON public.moments (player_id, published_at DESC);

CREATE TRIGGER trg_moments_updated_at
  BEFORE UPDATE ON public.moments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. SUBMISSIONS (Fila pública com prova obrigatória, privacidade e origem)
-- ----------------------------------------------------------------------------
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_type TEXT NOT NULL
    CHECK (submission_type IN ('match_result','moment','tournament','player','creator','venue')),
  payload JSONB NOT NULL,
  proof_url TEXT,
  proof_image_path TEXT,
  data_origin TEXT NOT NULL DEFAULT 'community_submission'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  contributor_name TEXT,
  contributor_contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  rejection_reason TEXT
    CHECK (
      rejection_reason IS NULL
      OR rejection_reason IN (
        'unreadable_or_insufficient_proof',
        'broken_or_expired_link',
        'duplicate_submission',
        'conflicts_with_official_source',
        'out_of_scope'
      )
    ),
  reviewer_notes TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  published_entity_type TEXT,
  published_entity_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_submissions_proof_required CHECK (
    (proof_url IS NOT NULL AND char_length(trim(proof_url)) > 0)
    OR (proof_image_path IS NOT NULL AND char_length(trim(proof_image_path)) > 0)
  ),
  CONSTRAINT chk_submissions_rejection_reason_required CHECK (
    status <> 'rejected' OR rejection_reason IS NOT NULL
  )
);

CREATE INDEX idx_submissions_queue ON public.submissions (status, created_at ASC);
CREATE INDEX idx_submissions_type_origin ON public.submissions (submission_type, data_origin);

CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

```sql
-- ============================================================================
-- 002_views_and_rls.sql
-- ============================================================================

-- View: Estante de Troféus calculada automaticamente (RN03, CB08)
CREATE OR REPLACE VIEW public.v_player_trophy_cabinet AS
SELECT
  tep.player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  te.placement AS trophy_type,
  tm.id AS team_id,
  tm.name AS team_name
FROM public.tournament_entry_players tep
JOIN public.tournament_entries te ON te.id = tep.tournament_entry_id
JOIN public.tournaments t ON t.id = te.tournament_id
JOIN public.teams tm ON tm.id = te.team_id
WHERE t.status = 'finished'
  AND te.placement IN ('champion', 'runner_up')

UNION ALL

SELECT
  t.top_scorer_player_id AS player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  'top_scorer' AS trophy_type,
  NULL::UUID AS team_id,
  NULL::TEXT AS team_name
FROM public.tournaments t
WHERE t.status = 'finished'
  AND t.top_scorer_player_id IS NOT NULL

UNION ALL

SELECT
  t.mvp_player_id AS player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  'mvp' AS trophy_type,
  NULL::UUID AS team_id,
  NULL::TEXT AS team_name
FROM public.tournaments t
WHERE t.status = 'finished'
  AND t.mvp_player_id IS NOT NULL;

-- View: Partidas com UF efetiva herdada e grupo regional (RN05)
CREATE OR REPLACE VIEW public.v_matches_enriched AS
SELECT
  m.*,
  COALESCE(v.state_code, t.state_code, m.fallback_state_code) AS effective_state_code,
  public.state_to_region_filter(COALESCE(v.state_code, t.state_code, m.fallback_state_code)) AS region_group,
  (m.stage IN ('round_of_16','quarterfinal','semifinal','third_place','final')) AS is_knockout,
  (m.status = 'live' AND m.live_started_at IS NOT NULL AND m.live_started_at < NOW() - INTERVAL '3 hours') AS is_live_stale
FROM public.matches m
LEFT JOIN public.venues v ON v.id = m.venue_id
LEFT JOIN public.tournaments t ON t.id = m.tournament_id;

-- Row Level Security (RLS): protege submissões privadas e restringe escrita à API/Admin
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_entry_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Leitura pública apenas nas entidades oficiais aprovadas
CREATE POLICY "public_read_venues" ON public.venues FOR SELECT USING (TRUE);
CREATE POLICY "public_read_creators" ON public.creators FOR SELECT USING (TRUE);
CREATE POLICY "public_read_teams" ON public.teams FOR SELECT USING (TRUE);
CREATE POLICY "public_read_players" ON public.players FOR SELECT USING (TRUE);
CREATE POLICY "public_read_tournaments" ON public.tournaments FOR SELECT USING (TRUE);
CREATE POLICY "public_read_tournament_entries" ON public.tournament_entries FOR SELECT USING (TRUE);
CREATE POLICY "public_read_tournament_entry_players" ON public.tournament_entry_players FOR SELECT USING (TRUE);
CREATE POLICY "public_read_matches" ON public.matches FOR SELECT USING (TRUE);
CREATE POLICY "public_read_moments" ON public.moments FOR SELECT USING (is_available = TRUE);

-- NENHUMA política pública de SELECT em `submissions` (provas e contatos estritamente privados — RN02).
-- A API Express no Railway utiliza Service Role Key exclusivamente nos repositories controlados.
```

```sql
-- ============================================================================
-- 003_storage_buckets.sql
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('public-media', 'public-media', TRUE),
  ('submission-proofs', 'submission-proofs', FALSE)
ON CONFLICT (id) DO NOTHING;
```

---

## 4. Contratos da API Express (`/api/v1`)

### 4.1 Convenções Globais da API
- **Prefixo base:** `/api/v1`
- **Formato de resposta de sucesso:** `{ "data": ..., "meta": { ... } }`
- **Formato padronizado de erro (PT-BR — `C13`):**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "É obrigatório informar um link de prova ou enviar um print comprobatório.",
      "details": [{ "field": "proof", "message": "Campo obrigatório." }]
    }
  }
  ```
- **Autenticação Admin (`D05`):** Header `Authorization: Bearer <supabase_access_token>` exigido exclusivamente nas rotas `/api/v1/admin/*` (exceto `/api/v1/admin/auth/login`). Respostas sem token ou sem perfil admin retornam `401` / `403`.

### 4.2 Endpoints Públicos (Consumo sem Login — `PU01`, `RN01`)

| Método | Rota | Query / Payload | Resposta (`data`) | Status Codes |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | — | `{ status: "ok", timestamp }` | `200` |
| `GET` | `/api/v1/home` | `?region=ALL\|PA\|AP\|AM\|NE\|OTHER&momentCategory=all\|goals\|edits\|narrations\|highlights\|dribbles\|saves\|memes` | `{ creators: CreatorCard[], matches: MatchCard[], moments: MomentCard[] }` já ordenados conforme `RF01`–`RF03` | `200`, `400` |
| `GET` | `/api/v1/tournaments` | `?region=...&status=scheduled\|ongoing\|finished&search=...&page=1&limit=20` | Lista de torneios com resumo de equipe campeã (quando encerrado) + `meta.pagination` | `200`, `400` |
| `GET` | `/api/v1/tournaments/:slug` | — | Ficha do torneio, `podium` (`champion`, `runner_up`, `third_place` com lista de jogadores vinculados), `awards` (`top_scorer`, `mvp`), `venue` (principal), `venues` (lista agregada distinta com sede principal + ginásios das partidas do torneio), `broadcaster` (principal), `broadcasters` (lista agregada distinta com canal principal + canais das partidas do torneio), `knockout_bracket`, `group_matches`, `moments` | `200`, `404` |
| `GET` | `/api/v1/matches` | `?region=...&status=...&tournamentId=...&page=1&limit=20` | Lista de partidas enriquecidas com UF herdada (`RN05`) e equipes | `200`, `400` |
| `GET` | `/api/v1/matches/:id` | — | Placar completo (incluindo pênaltis e `is_knockout`), `moments` (aba `Vídeos`), `summary` (`summary_notes`, `summary_events`, `broadcaster` — aba `Resumo`) e `bracket` (`null` quando `is_knockout = false` — aba `Chaveamento`) | `200`, `400`, `404` |
| `GET` | `/api/v1/players` | `?region=...&search=...&page=1&limit=20` | Lista de jogadores para o Radar (`nickname`, `full_name`, `city`, `state_code`, `current_team`, `trophy_summary`) | `200`, `400` |
| `GET` | `/api/v1/players/:slug` | — | "Passaporte da Várzea": dados do atleta, `trophy_cabinet` (contagens + lista detalhada por torneio calculada via `v_player_trophy_cabinet`), `moments` | `200`, `404` |
| `GET` | `/api/v1/creators` | `?region=...&role=...&search=...&page=1&limit=20` | Lista de mídias/influenciadores para o Radar e Home | `200`, `400` |
| `GET` | `/api/v1/creators/:slug` | — | Perfil do canal/criador, links externos, torneios transmitidos e `moments` creditados | `200`, `404` |
| `GET` | `/api/v1/venues` | `?region=...&search=...&page=1&limit=20` | Catálogo de ginásios para o Radar | `200`, `400` |
| `GET` | `/api/v1/venues/:slug` | — | Ficha do ginásio com lista de torneios e partidas sediados | `200`, `404` |
| `GET` | `/api/v1/moments` | `?category=...&region=...&creatorId=...&tournamentId=...&matchId=...&playerId=...&page=1&limit=24` | Vitrine de vídeos `9:16` disponíveis com `embed_url`, `external_url`, `thumbnail_url`, `duration_seconds` e `creator` | `200`, `400` |
| `GET` | `/api/v1/moments/:id` | — | Detalhe completo de um vídeo `9:16` para o modal/compartilhamento | `200`, `404` |

### 4.3 Endpoint Público de Submissão (`PU02`, `RF10`, `RN02`)

| Método | Rota | Payload (`multipart/form-data` ou `application/json`) | Resposta (`data`) | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/submissions` | `submission_type` (`match_result\|moment\|tournament\|player\|creator\|venue`), `payload` (JSON string ou objeto com dados do item), `proof_url` (opcional se enviar imagem), `proof_image` (arquivo PNG/JPG/WEBP até 5MB — opcional se enviar `proof_url`), `contributor_name` (opcional), `contributor_contact` (opcional), `website` (campo *honeypot* oculto anti-spam — deve permanecer vazio conforme `D13`) | `{ id, status: "pending", created_at, message: "Envio recebido! Nossa curadoria vai conferir a prova antes de publicar." }` | `201`, `400`, `413`, `422`, `429` |

> Regra de contrato: `data_origin` é sempre forçado para `'community_submission'` no serviço quando originado deste endpoint público (ignora qualquer valor enviado pelo cliente).

### 4.4 Endpoints Administrativos (`/api/v1/admin/*` — `PU03`, `RF11`, `RF12`)

#### Autenticação & Dashboard
| Método | Rota | Payload | Resposta (`data`) | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/admin/auth/login` | `{ email, password }` | `{ access_token, refresh_token, user: { id, email } }` | `200`, `400`, `401`, `403` |
| `POST` | `/api/v1/admin/auth/logout` | — (Bearer) | `204 No Content` | `204`, `401` |
| `GET` | `/api/v1/admin/auth/me` | — (Bearer) | `{ id, email, role: "admin" }` | `200`, `401`, `403` |
| `GET` | `/api/v1/admin/dashboard` | — (Bearer) | `{ pending_submissions_count, stale_live_matches: MatchCard[], totals: { tournaments, matches, players, creators, venues, moments } }` | `200`, `401`, `403` |

#### Fila de Curadoria (`RF11`)
| Método | Rota | Query / Payload | Resposta (`data`) | Status Codes |
|---|---|---|---|---|
| `GET` | `/api/v1/admin/submissions` | `?status=pending\|approved\|rejected&submissionType=...&dataOrigin=...&page=1&limit=20` | Lista de submissões com metadados de origem e indicador de prova | `200`, `401`, `403` |
| `GET` | `/api/v1/admin/submissions/:id` | — | Detalhe completo da submissão incluindo `contributor_name`, `contributor_contact`, `proof_url` e `proof_image_signed_url` (expira em 300s) | `200`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/submissions/:id` | `{ payload?, proof_url?, reviewer_notes? }` | Submissão normalizada antes da aprovação | `200`, `400`, `401`, `403`, `404`, `409` |
| `POST` | `/api/v1/admin/submissions/:id/approve` | `{ normalized_payload?, target_entity_id?, reviewer_notes? }` | `{ submission, published_entity: { type, id } }` — cria ou atualiza a entidade oficial e marca submissão como `approved` | `200`, `400`, `401`, `403`, `404`, `409`, `422` |
| `POST` | `/api/v1/admin/submissions/:id/reject` | `{ rejection_reason, reviewer_notes? }` | `{ id, status: "rejected", rejection_reason, reviewed_at }` | `200`, `400`, `401`, `403`, `404`, `409` |

#### Gestão Editorial Direta (`RF12`)
Todos os endpoints abaixo exigem Bearer Token de admin, registram `data_origin = 'manual_curation'` em criações diretas e retornam `200`/`201`/`204`, `400`/`422` (validação PT-BR), `401`/`403`, `404` ou `409` (conflito de slug/pódio/restrição):

| Recurso | Rotas | Campos Principais no Payload |
|---|---|---|
| **Torneios** | `GET /api/v1/admin/tournaments`, `POST /api/v1/admin/tournaments`, `PATCH /api/v1/admin/tournaments/:id`, `DELETE /api/v1/admin/tournaments/:id` | `name`, `edition`, `city`, `state_code`, `start_date`, `end_date`, `status`, `venue_id`, `broadcaster_creator_id`, `top_scorer_player_id`, `top_scorer_goals`, `mvp_player_id`, `description` |
| **Pódio & Elencos** | `PUT /api/v1/admin/tournaments/:id/entries` | `{ entries: [{ team_id, placement, player_ids: UUID[] }] }` (substitui atomicamente pódio e elencos da edição, atualizando automaticamente `v_player_trophy_cabinet`) |
| **Equipes** | `GET /api/v1/admin/teams`, `POST /api/v1/admin/teams`, `PATCH /api/v1/admin/teams/:id`, `DELETE /api/v1/admin/teams/:id` | `name`, `short_name`, `city`, `state_code`, `badge_url` |
| **Partidas** | `GET /api/v1/admin/matches`, `POST /api/v1/admin/matches`, `PATCH /api/v1/admin/matches/:id`, `DELETE /api/v1/admin/matches/:id` | `tournament_id`, `stage`, `bracket_slot`, `next_match_id`, `home_team_id`, `away_team_id`, `home_score`, `away_score`, `home_penalty_score`, `away_penalty_score`, `tiebreaker_note`, `winner_team_id`, `status`, `kickoff_at`, `venue_id`, `broadcaster_creator_id`, `fallback_state_code`, `summary_notes`, `summary_events` |
| **Jogadores** | `GET /api/v1/admin/players`, `POST /api/v1/admin/players`, `PATCH /api/v1/admin/players/:id`, `DELETE /api/v1/admin/players/:id` | `nickname`, `full_name`, `position`, `city`, `state_code`, `current_team_id`, `avatar_url`, `social_url` |
| **Criadores / Canais** | `GET /api/v1/admin/creators`, `POST /api/v1/admin/creators`, `PATCH /api/v1/admin/creators/:id`, `DELETE /api/v1/admin/creators/:id` | `name`, `handle`, `role`, `city`, `state_code`, `avatar_url`, `external_url`, `bio`, `is_featured` |
| **Ginásios** | `GET /api/v1/admin/venues`, `POST /api/v1/admin/venues`, `PATCH /api/v1/admin/venues/:id`, `DELETE /api/v1/admin/venues/:id` | `name`, `city`, `state_code`, `neighborhood`, `address_reference`, `photo_url` |
| **Vídeos `9:16`** | `GET /api/v1/admin/moments`, `POST /api/v1/admin/moments`, `PATCH /api/v1/admin/moments/:id`, `DELETE /api/v1/admin/moments/:id` | `title`, `category`, `external_url`, `thumbnail_url`, `duration_seconds`, `creator_id`, `tournament_id`, `match_id`, `player_id`, `state_code`, `is_featured`, `is_available` |
| **Upload Público Editorial** | `POST /api/v1/admin/media/upload` (`multipart/form-data`) | `file` (PNG/JPG/WEBP até 3MB), `folder` (`teams\|players\|creators\|venues\|moments`) → retorna `{ public_url }` no bucket `public-media` |

---

## 5. Mapeamento de Riscos e Mitigações

| ID | Risco | Impacto | Probabilidade | Mitigação Planejada |
|---|---|---|---|---|
| **R01** | Instagram Reels ou TikTok bloquearem reprodução incorporada ou alterarem formato de URL (`CB01`, `RF09`) | Alto | Alta | `videoEmbed.js` usa exclusivamente `<iframe>` nativo (sem scripts CDN externos — `C06`, `D08`) apenas para padrões reconhecidos e sempre exibe estado informativo de indisponibilidade + capa vertical `9:16` + CTA direto "Assistir no canal original" em falhas na origem. O curador pode trocar `external_url` ou ocultar o item marcando `is_available = false`. |
| **R02** | Flood ou spam no Formulário Público sem login (`RF10`, `FE01`) | Alto | Média | Mitigado formalmente por `D13`: `rateLimitMiddleware.js` por IP em `POST /api/v1/submissions`, campo *honeypot* oculto (`website`), limite de 5MB e validação estrita de MIME no upload de imagem, e moderação obrigatória (`RN01`) impedindo publicação automática. |
| **R03** | Exposição indevida de prints de prova ou contatos pessoais de colaboradores (`RN02`) | Alto | Baixa | Bucket `submission-proofs` configurado como privado no Supabase Storage (`D06`), RLS sem política pública em `submissions` e geração de Signed URL de 300s exclusivamente na rota `/api/v1/admin/submissions/:id`. |
| **R04** | Inconsistência entre placar eliminatório empatado e avanço no chaveamento (`RN06`, `CB03`) | Médio | Média | Validação dupla: constraint SQL `chk_matches_knockout_tiebreaker` no PostgreSQL + regra no `matchService.js` exigindo `winner_team_id` acompanhado de placar de pênaltis (`home_penalty_score` e `away_penalty_score` distintos) **ou** de `tiebreaker_note` preenchido (critério oficial de desempate) quando partida eliminatória termina empatada no tempo normal. |
| **R05** | Partidas esquecidas com status `AO VIVO` após o fim do jogo (`CB10`) | Médio | Alta | Campo `live_started_at` preenchido automaticamente pelo `matchService` e alerta de destaque no `/api/v1/admin/dashboard` para jogos com mais de 3 horas em `live`. |
| **R06** | Violação acidental das regras de Design System (`C07`–`C11`) durante a escrita do CSS | Médio | Média | Tokens centralizados em `tokens.css` e teste automatizado em `src/backend/tests/` (ou script de verificação) que falha se encontrar `gradient`, `box-shadow`, `text-shadow`, `drop-shadow` ou cores fora dos tokens aprovados. |
| **R07** | Violação da separação de 3 camadas no backend (`C05`) | Médio | Média | Convenção rígida de imports (`routes` importa apenas `services`/`validators`; `services` importa apenas `repositories`/`constants`; `repositories` importa apenas `config/supabase`) revisada nas tarefas e verificada por teste estático de dependências entre pastas. |
| **R08** | Erro de CORS ou cold start entre Cloudflare Pages e Railway (`C01`, `C02`) | Baixo | Média | Variável `CORS_ORIGINS` explícita no Railway, endpoint `/api/v1/health` para healthcheck do Railway e estados de carregamento (skeletons sólidos em `#121215` com borda `#242429`, sem gradiente) no frontend. |
