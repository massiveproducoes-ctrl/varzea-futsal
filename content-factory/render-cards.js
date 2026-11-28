#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchHomeFeed,
  fetchMatchById,
  fetchMomentById,
  getDemoFixtures,
  parseCliArgs,
} from './lib/apiClient.js';
import { renderCardPlacarHtml } from './templates/cardPlacar.js';
import { renderCarrosselRodadaSlides } from './templates/carrosselRodada.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.join(__dirname, 'output');

async function loadImageAsDataUri(imagePath) {
  if (!imagePath) return null;
  const resolved = path.isAbsolute(imagePath)
    ? imagePath
    : path.resolve(process.cwd(), imagePath);
  const buffer = await fs.readFile(resolved);
  const ext = path.extname(resolved).toLowerCase().replace('.', '');
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

async function renderHtmlToPng(browser, html, outputPath, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.screenshot({ path: outputPath, type: 'png' });
  } finally {
    await page.close();
  }
}

async function main() {
  const args = parseCliArgs();
  const matchId = args['match-id'];
  const momentId = args['moment-id'];
  const isDemo = Boolean(args.demo);
  const isDryRun = Boolean(args['dry-run']);
  const apiUrl = args['api-url'];
  const bgImage = args['bg-image'];

  if (isDryRun) {
    const fixtures = getDemoFixtures();
    const feedHtml = renderCardPlacarHtml(fixtures.match, { format: 'feed' });
    const slides = renderCarrosselRodadaSlides({
      tournamentTitle: fixtures.moment.tournament?.name || 'Resumo da Rodada',
      subtitle: 'Pará · Norte · Nordeste',
      matches: [fixtures.match],
      highlightMoment: fixtures.moment,
      bgImageDataUri: null,
    });
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          script: 'render-cards.js',
          cardPlacarHtmlBytes: feedHtml.length,
          carouselSlides: slides.map((s) => s.filename),
          outputDir: path.relative(process.cwd(), OUTPUT_DIR),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (!matchId && !momentId && !isDemo) {
    console.log(
      'Uso:\n' +
        '  node content-factory/render-cards.js --match-id=<uuid>\n' +
        '  node content-factory/render-cards.js --moment-id=<uuid>\n' +
        '  node content-factory/render-cards.js --demo [--bg-image=content-factory/assets/capa.png]\n' +
        '  node content-factory/render-cards.js --dry-run',
    );
    process.exit(1);
  }

  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.error(
      'Playwright não encontrado. Execute "cd content-factory && npm install" (ou instale playwright no ambiente).',
    );
    process.exit(1);
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const bgImageDataUri = bgImage ? await loadImageAsDataUri(bgImage) : null;

  const browser = await playwright.chromium.launch();
  const generatedFiles = [];

  try {
    if (matchId || isDemo) {
      const match = isDemo
        ? getDemoFixtures().match
        : await fetchMatchById(matchId, apiUrl);

      const safeId = String(match.id || 'match').slice(0, 12);
      const feedPath = path.join(OUTPUT_DIR, `card-placar-feed-${safeId}.png`);
      const storyPath = path.join(OUTPUT_DIR, `card-placar-story-${safeId}.png`);

      await renderHtmlToPng(
        browser,
        renderCardPlacarHtml(match, { format: 'feed' }),
        feedPath,
        1080,
        1080,
      );
      await renderHtmlToPng(
        browser,
        renderCardPlacarHtml(match, { format: 'story' }),
        storyPath,
        1080,
        1920,
      );
      generatedFiles.push(feedPath, storyPath);
    }

    if (momentId || isDemo) {
      let moment;
      let homeMatches = [];

      if (isDemo) {
        const fixtures = getDemoFixtures();
        moment = fixtures.moment;
        homeMatches = [fixtures.match];
      } else {
        const [mom, home] = await Promise.all([
          fetchMomentById(momentId, apiUrl),
          fetchHomeFeed(apiUrl).catch(() => ({ matches: [] })),
        ]);
        moment = mom;
        homeMatches = home?.matches || [];
      }

      const safeId = String(moment.id || 'rodada').slice(0, 12);
      const slides = renderCarrosselRodadaSlides({
        tournamentTitle: moment.tournament?.name || 'Resumo da Rodada',
        subtitle:
          [moment.tournament?.city, moment.state_code].filter(Boolean).join('/') ||
          'Pará · Norte · Nordeste',
        matches: homeMatches,
        highlightMoment: moment,
        bgImageDataUri,
      });

      const carouselDir = path.join(OUTPUT_DIR, `carrossel-${safeId}`);
      await fs.mkdir(carouselDir, { recursive: true });

      for (const slide of slides) {
        const outPath = path.join(carouselDir, slide.filename);
        await renderHtmlToPng(browser, slide.html, outPath, 1080, 1350);
        generatedFiles.push(outPath);
      }
    }
  } finally {
    await browser.close();
  }

  console.log('PNGs gerados com sucesso em content-factory/output/:');
  for (const file of generatedFiles) {
    console.log(`  - ${path.relative(process.cwd(), file)}`);
  }
}

main().catch((err) => {
  console.error('[render-cards ERROR]', err.message || err);
  process.exit(1);
});
