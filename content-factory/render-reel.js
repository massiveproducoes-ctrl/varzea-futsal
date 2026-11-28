#!/usr/bin/env node
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  fetchMomentById,
  getDemoFixtures,
  parseCliArgs,
} from './lib/apiClient.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.join(__dirname, 'output');
const TMP_DIR = path.join(__dirname, 'tmp');

const CATEGORY_LABELS = Object.freeze({
  goals: 'Gols',
  edits: 'Edits',
  narrations: 'Narrações',
  highlights: 'Highlights',
  dribbles: 'Dribles',
  saves: 'Defesas',
  memes: 'Memes',
});

async function downloadOriginalVideo(externalUrl, targetBasePath) {
  await fs.mkdir(TMP_DIR, { recursive: true });
  const cookiesEnv = process.env.INSTAGRAM_COOKIES?.trim();
  let cookiesFile = null;

  if (cookiesEnv) {
    cookiesFile = path.join(TMP_DIR, 'cookies.txt');
    const content =
      !cookiesEnv.includes('\n') && cookiesEnv.includes('\\n')
        ? cookiesEnv.replace(/\\n/g, '\n')
        : cookiesEnv;
    await fs.writeFile(cookiesFile, content, 'utf8');
  }

  const outTemplate = `${targetBasePath}.%(ext)s`;
  const args = [
    '--no-playlist',
    '--no-warnings',
    '-f',
    'bv*[height<=1080]+ba/b[height<=1080]/b',
    '--merge-output-format',
    'mp4',
    '-o',
    outTemplate,
    ...(cookiesFile ? ['--cookies', cookiesFile] : []),
    externalUrl,
  ];

  try {
    await execFileAsync('yt-dlp', args, { timeout: 60_000, maxBuffer: 15 * 1024 * 1024 });
    const files = await fs.readdir(TMP_DIR);
    const baseName = path.basename(targetBasePath);
    const downloaded = files.find(
      (f) => f.startsWith(`${baseName}.`) && !f.endsWith('.part') && !f.endsWith('.ytdl'),
    );
    if (!downloaded) {
      throw new Error('yt-dlp concluiu sem gerar arquivo de vídeo.');
    }
    return path.join(TMP_DIR, downloaded);
  } finally {
    if (cookiesFile) {
      await fs.rm(cookiesFile, { force: true }).catch(() => {});
    }
  }
}

async function main() {
  const args = parseCliArgs();
  const momentId = args['moment-id'];
  const isDemo = Boolean(args.demo);
  const isDryRun = Boolean(args['dry-run']);
  const apiUrl = args['api-url'];
  const usePreview = Boolean(args['use-preview']);
  const localVideoArg = args.video;

  if (isDryRun) {
    const moment = getDemoFixtures().moment;
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          script: 'render-reel.js',
          composition: 'VarzeaReel',
          sampleTitle: moment.title,
          outputDir: path.relative(process.cwd(), OUTPUT_DIR),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (!momentId && !isDemo) {
    console.log(
      'Uso:\n' +
        '  node content-factory/render-reel.js --moment-id=<uuid> [--use-preview] [--video=caminho.mp4]\n' +
        '  node content-factory/render-reel.js --demo --video=caminho.mp4\n' +
        '  node content-factory/render-reel.js --dry-run',
    );
    process.exit(1);
  }

  const moment = isDemo
    ? getDemoFixtures().moment
    : await fetchMomentById(momentId, apiUrl);

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.mkdir(TMP_DIR, { recursive: true });

  const safeId = String(moment.id || 'reel').slice(0, 12);
  let resolvedVideoPath = localVideoArg ? path.resolve(process.cwd(), localVideoArg) : null;
  let downloadedTempPath = null;

  try {
    if (!resolvedVideoPath) {
      if (usePreview && moment.preview_url) {
        resolvedVideoPath = moment.preview_url;
      } else if (moment.external_url) {
        console.log(`Baixando vídeo original via yt-dlp: ${moment.external_url}`);
        downloadedTempPath = await downloadOriginalVideo(
          moment.external_url,
          path.join(TMP_DIR, `source-${safeId}`),
        );
        resolvedVideoPath = downloadedTempPath;
      } else if (moment.preview_url) {
        resolvedVideoPath = moment.preview_url;
      }
    }

    const authorHandle = moment.creator?.handle
      ? `@${String(moment.creator.handle).replace(/^@+/, '')}`
      : moment.creator?.name || moment.creator_name || '@varzeafutsal';

    const cityLabel = [
      moment.tournament?.city || moment.city,
      moment.state_code || moment.tournament?.state_code,
    ]
      .filter(Boolean)
      .join('/');

    const props = {
      videoUrl: resolvedVideoPath || '',
      title: moment.title || 'Lance da Várzea',
      subtitle: moment.context || '',
      tournament: moment.tournament?.name || '',
      city: cityLabel,
      authorHandle,
      categoryTag: CATEGORY_LABELS[moment.category] || 'Futsal',
    };

    const propsFile = path.join(TMP_DIR, `props-${safeId}.json`);
    await fs.writeFile(propsFile, JSON.stringify(props, null, 2), 'utf8');

    const outputPath = path.join(OUTPUT_DIR, `reel-${safeId}.mp4`);
    const remotionBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';

    console.log(`Renderizando VarzeaReel via Remotion -> ${path.relative(process.cwd(), outputPath)}`);

    try {
      await execFileAsync(
        remotionBin,
        [
          'remotion',
          'render',
          path.join(__dirname, 'remotion', 'index.jsx'),
          'VarzeaReel',
          outputPath,
          `--props=${propsFile}`,
        ],
        {
          cwd: __dirname,
          timeout: 180_000,
          maxBuffer: 20 * 1024 * 1024,
        },
      );
      console.log(`Reel renderizado com sucesso: ${path.relative(process.cwd(), outputPath)}`);
    } catch (renderErr) {
      console.error(
        'Falha ao executar Remotion CLI. Certifique-se de rodar "cd content-factory && npm install" primeiro.\n' +
          `Props preparados em: ${path.relative(process.cwd(), propsFile)}\n` +
          `Detalhe: ${renderErr.stderr || renderErr.message}`,
      );
      process.exitCode = 1;
    }
  } finally {
    if (downloadedTempPath) {
      await fs.rm(downloadedTempPath, { force: true }).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error('[render-reel ERROR]', err.message || err);
  process.exit(1);
});
