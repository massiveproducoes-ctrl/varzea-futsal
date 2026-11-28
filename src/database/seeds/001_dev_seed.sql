-- ============================================================================
-- Seed 001: Development Seed Data (Varzea Futsal - v1.0)
-- Idempotent seed covering PA, AP, AM, NE, OTHER regions, all match formats,
-- all 7 moment categories, multi-team trophy cabinet (RN03), homonyms (CB04),
-- stale AO VIVO alert (CB10), and sample submissions.
-- References: C04, D14, RN05, RN06, CA01-CA12
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. VENUES (PA, AP, AM, NE [MA, CE], OTHER [TO])
-- ----------------------------------------------------------------------------

INSERT INTO public.venues (id, name, slug, city, state_code, neighborhood, address_reference, data_origin)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Arena Mangueirinho', 'arena-mangueirinho-belem-pa', 'Belém', 'PA', 'Mangueirão', 'Av. Augusto Montenegro, Km 3', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000002', 'Ginásio Almir Gabriel', 'ginasio-almir-gabriel-ananindeua-pa', 'Ananindeua', 'PA', 'Cidade Nova', 'Próximo à Praça da Bíblia', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000003', 'Ginásio Avertino Ramos', 'ginasio-avertino-ramos-macapa-ap', 'Macapá', 'AP', 'Central', 'Av. FAB, Centro', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000004', 'Arena Amadeu Teixeira', 'arena-amadeu-teixeira-manaus-am', 'Manaus', 'AM', 'Flores', 'Av. Constantino Nery', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000005', 'Ginásio Castelinho', 'ginasio-castelinho-sao-luis-ma', 'São Luís', 'MA', 'Outeiro da Cruz', 'Complexo Canhoteiro', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000006', 'Ginásio Paulo Sarasate', 'ginasio-paulo-sarasate-fortaleza-ce', 'Fortaleza', 'CE', 'Dionísio Torres', 'Rua Ildefonso Albano, 2050', 'manual_curation'),
  ('10000000-0000-4000-8000-000000000007', 'Ginásio Ayrton Senna', 'ginasio-ayrton-senna-palmas-to', 'Palmas', 'TO', 'Taquaralto', 'Av. Tocantins, Setor Sul', 'manual_curation')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. CREATORS (Independent channels, broadcasters, narrators and influencers)
-- ----------------------------------------------------------------------------

INSERT INTO public.creators (id, name, slug, handle, role, city, state_code, external_url, bio, is_featured, data_origin)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'Pará Futsal TV', 'para-futsal-tv', '@parafutsaltv', 'broadcaster', 'Belém', 'PA', 'https://www.youtube.com/@parafutsaltv', 'Transmissões ao vivo das grandes copas de várzea de Belém e interior do Pará.', TRUE, 'manual_curation'),
  ('20000000-0000-4000-8000-000000000002', 'Voz da Quadra PA', 'voz-da-quadra-pa', '@vozdaquadrapa', 'narrator', 'Castanhal', 'PA', 'https://www.instagram.com/vozdaquadrapa', 'Narração vibrante dos lances decisivos do futsal paraense.', TRUE, 'manual_curation'),
  ('20000000-0000-4000-8000-000000000003', 'Manaus Várzea Clips', 'manaus-varzea-clips', '@manausvarzeaclips', 'editor', 'Manaus', 'AM', 'https://www.tiktok.com/@manausvarzeaclips', 'Edits 9:16 e bastidores da cena de futsal em Manaus.', TRUE, 'manual_curation'),
  ('20000000-0000-4000-8000-000000000004', 'Tucuju Futsal Ao Vivo', 'tucuju-futsal-ao-vivo', '@tucujufutsal', 'broadcaster', 'Macapá', 'AP', 'https://www.youtube.com/@tucujufutsal', 'Cobertura completa de torneios e desafios no Amapá.', FALSE, 'manual_curation'),
  ('20000000-0000-4000-8000-000000000005', 'Nordeste na Quadra', 'nordeste-na-quadra', '@nordestenaquadra', 'media', 'Fortaleza', 'CE', 'https://www.youtube.com/@nordestenaquadra', 'Highlights, finais e cobertura independente de futsal no Nordeste.', TRUE, 'manual_curation'),
  ('20000000-0000-4000-8000-000000000006', 'Memes da Quadra NE', 'memes-da-quadra-ne', '@memesdaquadrane', 'influencer', 'Recife', 'PE', 'https://www.instagram.com/memesdaquadrane', 'Humor, memes e bastidores das quadras do Norte e Nordeste.', FALSE, 'manual_curation')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. TEAMS (Support catalog)
-- ----------------------------------------------------------------------------

INSERT INTO public.teams (id, name, short_name, slug, city, state_code, data_origin)
VALUES
  ('30000000-0000-4000-8000-000000000001', 'Real Pedreira Futsal', 'RPF', 'real-pedreira-futsal', 'Belém', 'PA', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000002', 'Unidos da Cabanagem', 'UDC', 'unidos-da-cabanagem', 'Belém', 'PA', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000003', 'Estrela de Ananindeua', 'EDA', 'estrela-de-ananindeua', 'Ananindeua', 'PA', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000004', 'Tubarão do Amapá', 'TUB', 'tubarao-do-amapa', 'Macapá', 'AP', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000005', 'Manaus City Futsal', 'MCF', 'manaus-city-futsal', 'Manaus', 'AM', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000006', 'Atlético Maranhão', 'ATM', 'atletico-maranhao', 'São Luís', 'MA', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000007', 'Dragões do Ceará', 'DDC', 'dragoes-do-ceara', 'Fortaleza', 'CE', 'manual_curation'),
  ('30000000-0000-4000-8000-000000000008', 'Tocantins Real', 'TCR', 'tocantins-real', 'Palmas', 'TO', 'manual_curation')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. PLAYERS (Includes homonyms "Bielzinho" in PA and AM to validate CB04)
-- ----------------------------------------------------------------------------

INSERT INTO public.players (id, nickname, full_name, slug, position, city, state_code, current_team_id, social_url, data_origin)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'Bielzinho', 'Gabriel Souza', 'bielzinho-belem-pa', 'winger', 'Belém', 'PA', '30000000-0000-4000-8000-000000000001', 'https://www.instagram.com/bielzinho.pa', 'manual_curation'),
  ('40000000-0000-4000-8000-000000000002', 'Bielzinho', 'Gabriel Lima', 'bielzinho-manaus-am', 'pivot', 'Manaus', 'AM', '30000000-0000-4000-8000-000000000005', 'https://www.instagram.com/bielzinho.am', 'manual_curation'),
  ('40000000-0000-4000-8000-000000000003', 'Muralha', 'Rafael Costa', 'muralha-belem-pa', 'goalkeeper', 'Belém', 'PA', '30000000-0000-4000-8000-000000000001', NULL, 'manual_curation'),
  ('40000000-0000-4000-8000-000000000004', 'Dudu Fixo', 'Eduardo Mendes', 'dudu-fixo-ananindeua-pa', 'defender', 'Ananindeua', 'PA', '30000000-0000-4000-8000-000000000003', NULL, 'manual_curation'),
  ('40000000-0000-4000-8000-000000000005', 'Negueba', 'Lucas Ferreira', 'negueba-macapa-ap', 'pivot', 'Macapá', 'AP', '30000000-0000-4000-8000-000000000004', NULL, 'manual_curation'),
  ('40000000-0000-4000-8000-000000000006', 'Vitinho', 'Vitor Almeida', 'vitinho-sao-luis-ma', 'winger', 'São Luís', 'MA', '30000000-0000-4000-8000-000000000006', NULL, 'manual_curation'),
  ('40000000-0000-4000-8000-000000000007', 'Kauan 10', 'Kauan Ribeiro', 'kauan-10-fortaleza-ce', 'universal', 'Fortaleza', 'CE', '30000000-0000-4000-8000-000000000007', 'https://www.instagram.com/kauan10ce', 'manual_curation'),
  ('40000000-0000-4000-8000-000000000008', 'Rayan', 'Rayan Oliveira', 'rayan-palmas-to', 'defender', 'Palmas', 'TO', '30000000-0000-4000-8000-000000000008', NULL, 'manual_curation')
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. TOURNAMENTS (finished, ongoing, scheduled across PA, AM, NE, OTHER)
-- ----------------------------------------------------------------------------

INSERT INTO public.tournaments (
  id, name, edition, slug, city, state_code, start_date, end_date, status,
  venue_id, broadcaster_creator_id, top_scorer_player_id, top_scorer_goals, mvp_player_id,
  description, data_origin
)
VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    'Copa Belém de Várzea',
    '2026',
    'copa-belem-de-varzea-2026',
    'Belém',
    'PA',
    '2026-08-01',
    '2026-08-30',
    'finished',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    14,
    '40000000-0000-4000-8000-000000000001',
    'Principal copa de futsal de várzea da Região Metropolitana de Belém.',
    'manual_curation'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    'Supercopa Norte de Futsal',
    '2026',
    'supercopa-norte-de-futsal-2026',
    'Manaus',
    'AM',
    '2026-09-10',
    '2026-09-28',
    'finished',
    '10000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000005',
    9,
    '40000000-0000-4000-8000-000000000002',
    'Encontro interestadual reunindo campeões do Pará, Amazonas e Amapá.',
    'manual_curation'
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    'Copa Nordeste Aberta',
    '2026',
    'copa-nordeste-aberta-2026',
    'Fortaleza',
    'CE',
    '2026-11-15',
    '2026-12-06',
    'ongoing',
    '10000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000005',
    NULL,
    NULL,
    NULL,
    'Fases finais da Copa Nordeste Aberta em Fortaleza e São Luís.',
    'manual_curation'
  ),
  (
    '50000000-0000-4000-8000-000000000004',
    'Torneio do Cerrado Norte',
    '2027',
    'torneio-do-cerrado-norte-2027',
    'Palmas',
    'TO',
    '2027-01-15',
    '2027-01-30',
    'scheduled',
    '10000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000002',
    NULL,
    NULL,
    NULL,
    'Torneio de abertura de temporada no Tocantins.',
    'manual_curation'
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. TOURNAMENT_ENTRIES & TOURNAMENT_ENTRY_PLAYERS (RN03 multi-team titles)
-- ----------------------------------------------------------------------------

INSERT INTO public.tournament_entries (id, tournament_id, team_id, placement)
VALUES
  -- Copa Belém 2026 (finished)
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'champion'),
  ('60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'runner_up'),
  ('60000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'third_place'),
  -- Supercopa Norte 2026 (finished)
  ('60000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'champion'),
  ('60000000-0000-4000-8000-000000000005', '50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', 'runner_up'),
  ('60000000-0000-4000-8000-000000000006', '50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004', 'third_place'),
  -- Copa Nordeste Aberta 2026 (ongoing)
  ('60000000-0000-4000-8000-000000000007', '50000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000007', 'participant'),
  ('60000000-0000-4000-8000-000000000008', '50000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000006', 'participant')
ON CONFLICT (id) DO NOTHING;

-- Bielzinho (PA) is champion in Copa Belém (Real Pedreira) AND Supercopa Norte (Estrela de Ananindeua)
INSERT INTO public.tournament_entry_players (tournament_entry_id, player_id)
VALUES
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003'),
  ('60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000004'),
  ('60000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000004'),
  ('60000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000002')
ON CONFLICT (tournament_entry_id, player_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. MATCHES (Inserted in parent-first order for next_match_id FK safety)
-- ----------------------------------------------------------------------------

INSERT INTO public.matches (
  id, tournament_id, stage, bracket_slot, next_match_id,
  home_team_id, away_team_id, home_score, away_score,
  home_penalty_score, away_penalty_score, tiebreaker_note, winner_team_id,
  status, live_started_at, kickoff_at, venue_id, broadcaster_creator_id,
  fallback_state_code, summary_notes, summary_events, data_origin
)
VALUES
  -- 1) Final Copa Belém: knockout draw decided on penalties (RN06)
  (
    '70000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    'final',
    1,
    NULL,
    '30000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000002',
    3, 3,
    5, 4,
    NULL,
    '30000000-0000-4000-8000-000000000001',
    'finished',
    NULL,
    '2026-08-30T21:00:00-03:00',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'PA',
    'Final eletrizante com ginásio lotado decidida na última cobrança defendida por Muralha.',
    '[{"minute":"07","type":"goal","team":"home","player":"Bielzinho"},{"minute":"19","type":"goal","team":"away","player":"Dudu Fixo"},{"minute":"38","type":"goal","team":"home","player":"Bielzinho"}]'::jsonb,
    'manual_curation'
  ),
  -- 2) Semifinal 1 Copa Belém: links to Final + secondary venue & broadcaster (RF05)
  (
    '70000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000001',
    'semifinal',
    1,
    '70000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000003',
    4, 2,
    NULL, NULL,
    NULL,
    '30000000-0000-4000-8000-000000000001',
    'finished',
    NULL,
    '2026-08-23T20:00:00-03:00',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'PA',
    'Real Pedreira virou no segundo tempo com atuação decisiva de Bielzinho.',
    '[{"minute":"12","type":"goal","team":"away","player":"Dudu Fixo"},{"minute":"28","type":"goal","team":"home","player":"Bielzinho"}]'::jsonb,
    'manual_curation'
  ),
  -- 3) Semifinal 2 Copa Belém: knockout draw decided via tiebreaker_note without penalties (RN06)
  (
    '70000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-000000000001',
    'semifinal',
    2,
    '70000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000004',
    2, 2,
    NULL, NULL,
    'Classificado por melhor campanha na fase de grupos',
    '30000000-0000-4000-8000-000000000002',
    'finished',
    NULL,
    '2026-08-23T21:30:00-03:00',
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'PA',
    'Unidos da Cabanagem avançou pelo regulamento de melhor campanha.',
    '[]'::jsonb,
    'manual_curation'
  ),
  -- 4) Group stage match: hides Chaveamento tab (CB09)
  (
    '70000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-000000000001',
    'group',
    NULL,
    NULL,
    '30000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000004',
    5, 1,
    NULL, NULL,
    NULL,
    '30000000-0000-4000-8000-000000000001',
    'finished',
    NULL,
    '2026-08-10T19:30:00-03:00',
    '10000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'PA',
    'Estreia dominante na fase de grupos.',
    '[]'::jsonb,
    'manual_curation'
  ),
  -- 5) Active LIVE match (< 3h) in NE (Fortaleza, CE)
  (
    '70000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000003',
    'semifinal',
    1,
    NULL,
    '30000000-0000-4000-8000-000000000007',
    '30000000-0000-4000-8000-000000000006',
    2, 1,
    NULL, NULL,
    NULL,
    NULL,
    'live',
    NOW() - INTERVAL '35 minutes',
    NOW() - INTERVAL '35 minutes',
    '10000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000005',
    'CE',
    'Segundo tempo em andamento no Paulo Sarasate.',
    '[{"minute":"09","type":"goal","team":"home","player":"Kauan 10"},{"minute":"17","type":"goal","team":"away","player":"Vitinho"}]'::jsonb,
    'manual_curation'
  ),
  -- 6) Stale LIVE match (> 3h) in NE (São Luís, MA) to validate CB10 admin alert
  (
    '70000000-0000-4000-8000-000000000006',
    '50000000-0000-4000-8000-000000000003',
    'semifinal',
    2,
    NULL,
    '30000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000004',
    1, 1,
    NULL, NULL,
    NULL,
    NULL,
    'live',
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '4 hours',
    '10000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000005',
    'MA',
    'Partida mantida ao vivo há mais de 3 horas para teste de alerta editorial.',
    '[]'::jsonb,
    'manual_curation'
  ),
  -- 7) Scheduled match in OTHER region (Palmas, TO)
  (
    '70000000-0000-4000-8000-000000000007',
    '50000000-0000-4000-8000-000000000004',
    'group',
    NULL,
    NULL,
    '30000000-0000-4000-8000-000000000008',
    '30000000-0000-4000-8000-000000000001',
    NULL, NULL,
    NULL, NULL,
    NULL,
    NULL,
    'scheduled',
    NULL,
    NOW() + INTERVAL '5 days',
    '10000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000002',
    'TO',
    'Jogo de abertura do Torneio do Cerrado Norte.',
    '[]'::jsonb,
    'manual_curation'
  ),
  -- 8) Standalone challenge in AP (no tournament, hides Chaveamento tab — CB09)
  (
    '70000000-0000-4000-8000-000000000008',
    NULL,
    'friendly',
    NULL,
    NULL,
    '30000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000005',
    6, 5,
    NULL, NULL,
    NULL,
    '30000000-0000-4000-8000-000000000004',
    'finished',
    NULL,
    '2026-10-18T20:30:00-03:00',
    '10000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000004',
    'AP',
    'Desafio interestadual valendo premiação no Avertino Ramos.',
    '[{"minute":"05","type":"goal","team":"home","player":"Negueba"},{"minute":"39","type":"goal","team":"home","player":"Negueba"}]'::jsonb,
    'manual_curation'
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. MOMENTS (All 7 categories: goals, edits, narrations, highlights, dribbles, saves, memes)
-- ----------------------------------------------------------------------------

INSERT INTO public.moments (
  id, title, category, external_url, embed_url, platform, thumbnail_url,
  duration_seconds, creator_id, tournament_id, match_id, player_id,
  state_code, is_featured, is_available, published_at, data_origin
)
VALUES
  (
    '80000000-0000-4000-8000-000000000001',
    'Golaço de cavadinha do Bielzinho na final',
    'goals',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'youtube_shorts',
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    28,
    '20000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    'PA',
    TRUE,
    TRUE,
    NOW() - INTERVAL '2 hours',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000002',
    'Edit insano da Supercopa Norte em Manaus',
    'edits',
    'https://www.tiktok.com/@manausvarzeaclips/video/7300000000000000001',
    'https://www.tiktok.com/embed/v2/7300000000000000001',
    'tiktok',
    'https://placehold.co/540x960/121215/BDFF06?text=Edit+AM',
    35,
    '20000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-000000000002',
    '70000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000002',
    'AM',
    TRUE,
    TRUE,
    NOW() - INTERVAL '5 hours',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000003',
    'Narração arrepiante no pênalti do título',
    'narrations',
    'https://www.instagram.com/reel/C0VarzeaFutsal01/',
    NULL,
    'instagram_reels',
    'https://placehold.co/540x960/121215/FFFFFF?text=Narracao+PA',
    42,
    '20000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001',
    'PA',
    FALSE,
    TRUE,
    NOW() - INTERVAL '1 day',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000004',
    'Melhores momentos da semi em Fortaleza',
    'highlights',
    'https://www.youtube.com/shorts/9bZkp7q19f0',
    'https://www.youtube.com/embed/9bZkp7q19f0',
    'youtube_shorts',
    'https://i.ytimg.com/vi/9bZkp7q19f0/hqdefault.jpg',
    58,
    '20000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000003',
    '70000000-0000-4000-8000-000000000005',
    '40000000-0000-4000-8000-000000000007',
    'CE',
    TRUE,
    TRUE,
    NOW() - INTERVAL '3 hours',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000005',
    'Caneta desconcertante do Negueba no desafio do Amapá',
    'dribbles',
    'https://www.instagram.com/reel/C0VarzeaFutsal02/',
    NULL,
    'instagram_reels',
    'https://placehold.co/540x960/121215/FFFFFF?text=Drible+AP',
    19,
    '20000000-0000-4000-8000-000000000004',
    NULL,
    '70000000-0000-4000-8000-000000000008',
    '40000000-0000-4000-8000-000000000005',
    'AP',
    FALSE,
    TRUE,
    NOW() - INTERVAL '2 days',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000006',
    'Defesa impossível do Muralha nos pênaltis',
    'saves',
    'https://www.tiktok.com/@parafutsaltv/video/7300000000000000006',
    'https://www.tiktok.com/embed/v2/7300000000000000006',
    'tiktok',
    'https://placehold.co/540x960/121215/BDFF06?text=Defesa+PA',
    24,
    '20000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000003',
    'PA',
    FALSE,
    TRUE,
    NOW() - INTERVAL '18 hours',
    'manual_curation'
  ),
  (
    '80000000-0000-4000-8000-000000000007',
    'Torcida invadindo a entrevista pós-jogo no Castelinho',
    'memes',
    'https://www.instagram.com/reel/C0VarzeaFutsal03/',
    NULL,
    'instagram_reels',
    'https://placehold.co/540x960/121215/FFFFFF?text=Memes+NE',
    31,
    '20000000-0000-4000-8000-000000000006',
    '50000000-0000-4000-8000-000000000003',
    '70000000-0000-4000-8000-000000000006',
    '40000000-0000-4000-8000-000000000006',
    'PE',
    FALSE,
    TRUE,
    NOW() - INTERVAL '6 hours',
    'manual_curation'
  )
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 9. SUBMISSIONS (Sample pending & rejected items for admin queue testing)
-- ----------------------------------------------------------------------------

INSERT INTO public.submissions (
  id, submission_type, payload, proof_url, proof_image_path, data_origin,
  contributor_name, contributor_contact, status, rejection_reason, reviewer_notes
)
VALUES
  (
    '90000000-0000-4000-8000-000000000001',
    'match_result',
    '{"tournament_name":"Copa Nordeste Aberta 2026","home_team":"Dragões do Ceará","away_team":"Atlético Maranhão","home_score":3,"away_score":1,"state_code":"CE"}'::jsonb,
    'https://www.instagram.com/p/C0ProvaResultado01/',
    NULL,
    'community_submission',
    'Carlos Torcedor',
    'carlos.dev@example.com',
    'pending',
    NULL,
    NULL
  ),
  (
    '90000000-0000-4000-8000-000000000002',
    'moment',
    '{"title":"Golaço repetido da final","category":"goals","external_url":"https://www.youtube.com/shorts/dQw4w9WgXcQ","creator_name":"Pará Futsal TV"}'::jsonb,
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    NULL,
    'community_submission',
    'João Envio',
    NULL,
    'rejected',
    'duplicate_submission',
    'Lance já publicado oficialmente na vitrine.'
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
