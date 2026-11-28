import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import {
  buildSocialCaption,
  createRepostKitService,
} from '../../src/services/repostKitService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';
import { renderCardPlacarHtml } from '../../../../content-factory/templates/cardPlacar.js';
import { renderCarrosselRodadaSlides } from '../../../../content-factory/templates/carrosselRodada.js';
import { getDemoFixtures } from '../../../../content-factory/lib/apiClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONTENT_FACTORY_DIR = path.resolve(__dirname, '../../../../content-factory');

const MOMENT_ID = '95000000-0000-4000-8000-000000000001';

test('buildSocialCaption generates regional Paraense futsal caption with @author credit and hashtags', () => {
  const caption = buildSocialCaption({
    title: 'Cavadinha gelada no ângulo',
    category: 'goals',
    state_code: 'PA',
    tournament: { name: 'Copa Série A Benevides', city: 'Benevides', state_code: 'PA' },
    creator: { name: 'Pará Futsal TV', handle: 'parafutsaltv' },
  });

  assert.match(caption, /Cavadinha gelada no ângulo/);
  assert.match(caption, /Copa Série A Benevides/);
  assert.match(caption, /Benevides\/PA/);
  assert.match(caption, /@parafutsaltv/);
  assert.match(caption, /#FutsalParaense/);
  assert.match(caption, /#VarzeaFutsal/);
});

test('submissionService.approveSubmission automatically populates social_caption on moment approval', async () => {
  let createdMomentPayload = null;
  const submissionService = createSubmissionService({
    submissionRepository: {
      async findById(id) {
        return {
          id,
          submission_type: 'moment',
          status: 'pending',
          data_origin: 'community_submission',
          payload: {
            title: 'Golaço de falta na quadra de Belém',
            category: 'goals',
            external_url: 'https://www.instagram.com/reel/C0BelemGol01/',
            creator_name: 'Série A Benevides',
            state_code: 'PA',
          },
        };
      },
      async update(id, patch) {
        return { id, ...patch };
      },
    },
    momentRepository: {
      async create(payload) {
        createdMomentPayload = payload;
        return { id: MOMENT_ID, ...payload };
      },
    },
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  await submissionService.approveSubmission('95000000-0000-4000-8000-000000000010');
  assert.ok(createdMomentPayload.social_caption);
  assert.match(createdMomentPayload.social_caption, /Golaço de falta na quadra de Belém/);
  assert.match(createdMomentPayload.social_caption, /#FutsalParaense/);
});

test('POST /api/v1/admin/moments/:id/repost-kit requires auth, saves social_caption and returns CLI commands', async () => {
  let savedPatch = null;
  const repostKitService = createRepostKitService({
    momentRepository: {
      async findById(id) {
        if (id !== MOMENT_ID) return null;
        return {
          id: MOMENT_ID,
          title: 'Drible desconcertante na semi',
          category: 'dribbles',
          external_url: 'https://www.instagram.com/reel/C0Drible01/',
          preview_url: 'https://cdn.example.com/preview.mp4',
          thumbnail_url: 'https://cdn.example.com/poster.webp',
          state_code: 'PA',
          creator: { name: 'Pará Futsal TV', handle: 'parafutsaltv' },
        };
      },
      async update(id, patch) {
        savedPatch = patch;
        return {
          id,
          external_url: 'https://www.instagram.com/reel/C0Drible01/',
          preview_url: 'https://cdn.example.com/preview.mp4',
          thumbnail_url: 'https://cdn.example.com/poster.webp',
          ...patch,
        };
      },
    },
  });

  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'admin-social-token') {
            return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
          }
          throw AppError.unauthorized('Não autorizado.');
        },
      },
      repostKitService,
    },
  });

  const unauth = await request(app).post(`/api/v1/admin/moments/${MOMENT_ID}/repost-kit`);
  assert.equal(unauth.status, 401);

  const ok = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/repost-kit`)
    .set('Authorization', 'Bearer admin-social-token')
    .send({ forceRegenerate: true });

  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.moment_id, MOMENT_ID);
  assert.equal(ok.body.data.external_url, 'https://www.instagram.com/reel/C0Drible01/');
  assert.match(ok.body.data.social_caption, /@parafutsaltv/);
  assert.equal(
    ok.body.data.cli_commands.render_reel,
    `node content-factory/render-reel.js --moment-id=${MOMENT_ID}`,
  );
  assert.equal(savedPatch.social_caption, ok.body.data.social_caption);
});

test('content-factory HTML templates, Remotion composition and AGENTS.md obey Design System and structure', () => {
  const { match, moment } = getDemoFixtures();

  const feedHtml = renderCardPlacarHtml(match, { format: 'feed' });
  assert.match(feedHtml, /width: 1080px/);
  assert.match(feedHtml, /height: 1080px/);
  assert.match(feedHtml, /#09090B/i);
  assert.match(feedHtml, /#BDFF06/i);
  assert.match(feedHtml, /FIM DE JOGO/);

  const storyHtml = renderCardPlacarHtml(match, { format: 'story' });
  assert.match(storyHtml, /height: 1920px/);

  const slides = renderCarrosselRodadaSlides({
    tournamentTitle: 'Copa Série A Benevides',
    matches: [match],
    highlightMoment: moment,
  });
  assert.equal(slides.length, 4);
  assert.match(slides[0].html, /01\/04/);
  assert.match(slides[2].html, /@parafutsaltv/);
  assert.match(slides[3].html, /varzeafutsal\.com\.br\/submit/);

  const agentsMd = fs.readFileSync(path.join(CONTENT_FACTORY_DIR, 'AGENTS.md'), 'utf8');
  assert.match(agentsMd, /gerar_imagem_tcs/);
  assert.match(agentsMd, /gerar_video_tcs/);
  assert.match(agentsMd, /content-factory\/assets\//);

  assert.ok(fs.existsSync(path.join(CONTENT_FACTORY_DIR, 'remotion/VarzeaReel.jsx')));
  assert.ok(fs.existsSync(path.join(CONTENT_FACTORY_DIR, 'render-cards.js')));
  assert.ok(fs.existsSync(path.join(CONTENT_FACTORY_DIR, 'render-reel.js')));
});
