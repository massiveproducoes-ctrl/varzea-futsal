import { AppError } from '../constants/errors.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';

const CATEGORY_HOOKS = Object.freeze({
  goals: 'OLHA ESSA PINTURA NA VÁRZEA! 🔥⚽',
  dribbles: 'QUE RABISCADA NA QUADRA! 😮‍💨⚡',
  saves: 'FECHOU O GOL NA VÁRZEA! 🧤🔥',
  narrations: 'ARREPIA ESSA NARRAÇÃO! 🎙️🔥',
  edits: 'EDIT PESADO DO FUTSAL DE VÁRZEA! 🎬⚡',
  memes: 'SÓ A VÁRZEA PROPORCIONA ISSO! 😂⚽',
  highlights: 'CLIMA DE DECISÃO NA QUADRA! 🔥⚽',
});

const CATEGORY_HASHTAGS = Object.freeze({
  goals: '#Golaco #FutsalGoals',
  dribbles: '#Drible #FutsalSkills',
  saves: '#GoleiroDeFutsal #Defesaca',
  narrations: '#Narracao #FutsalAoVivo',
  edits: '#FutsalEdit #ReelsFutsal',
  memes: '#ResenhaDaVarzea #FutsalMemes',
  highlights: '#MelhoresMomentos #FutsalHighlights',
});

const STATE_HASHTAGS = Object.freeze({
  PA: '#FutsalParaense #Para #BelemPA',
  AP: '#FutsalAmapaense #Amapa #Macapa',
  AM: '#FutsalAmazonense #Amazonas #Manaus',
  CE: '#FutsalCearense #Fortaleza #FutsalNordeste',
  PE: '#FutsalPernambucano #Recife #FutsalNordeste',
  MA: '#FutsalMaranhense #SaoLuis #FutsalNordeste',
  BA: '#FutsalBaiano #FutsalNordeste',
  RN: '#FutsalPotiguar #FutsalNordeste',
  PB: '#FutsalParaibano #FutsalNordeste',
  PI: '#FutsalPiauiense #FutsalNordeste',
  AL: '#FutsalAlagoano #FutsalNordeste',
  SE: '#FutsalSergipano #FutsalNordeste',
});

function formatAuthorHandle(moment) {
  if (moment?.creator?.handle) {
    const clean = String(moment.creator.handle).trim().replace(/^@+/, '');
    return clean ? `@${clean}` : null;
  }
  if (moment?.creator?.name) return moment.creator.name;
  if (moment?.creator_name) return moment.creator_name;
  return null;
}

export function buildSocialCaption(moment = {}) {
  const category = moment.category || 'highlights';
  const hook = CATEGORY_HOOKS[category] || CATEGORY_HOOKS.highlights;
  const title = String(moment.title || 'Lance da várzea').trim();

  const locationParts = [];
  if (moment.tournament?.name) {
    locationParts.push(moment.tournament.name);
  }
  const city = moment.tournament?.city || moment.city || null;
  const stateCode = (moment.state_code || moment.tournament?.state_code || 'PA')
    .toString()
    .toUpperCase();

  if (city && stateCode) {
    locationParts.push(`${city}/${stateCode}`);
  } else if (stateCode) {
    locationParts.push(stateCode);
  }

  const contextExtra =
    moment.context && String(moment.context).trim()
      ? String(moment.context).trim().slice(0, 180)
      : null;

  const author = formatAuthorHandle(moment);
  const creditLine = author
    ? `🎥 Crédito: ${author}`
    : '🎥 Crédito: Registro da várzea';

  const catTags = CATEGORY_HASHTAGS[category] || CATEGORY_HASHTAGS.highlights;
  const regionTags = STATE_HASHTAGS[stateCode] || '#FutsalParaense #FutsalNorte';

  const lines = [
    hook,
    '',
    locationParts.length > 0 ? `${title} — ${locationParts.join(' · ')}` : title,
  ];

  if (contextExtra && contextExtra.toLowerCase() !== title.toLowerCase()) {
    lines.push(contextExtra);
  }

  lines.push(
    '',
    'A quadra ferveu! Qual nota tu dá pra esse lance? Comenta aí 👇',
    '',
    creditLine,
    '📲 Placares, torneios e mais lances em varzeafutsal.com.br (link na bio)',
    '',
    `#VarzeaFutsal #FutsalDeVarzea ${regionTags} ${catTags} #FutsalBrasil`,
  );

  return lines.join('\n');
}

export function createRepostKitService({
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    buildSocialCaption,

    async generateRepostKit(momentId, { forceRegenerate = true } = {}) {
      const moment = await momentRepository.findById(momentId, {
        includeUnavailable: true,
      });

      if (!moment) {
        throw AppError.notFound('Vídeo não encontrado.');
      }

      const caption =
        forceRegenerate || !moment.social_caption
          ? buildSocialCaption(moment)
          : moment.social_caption;

      const updated = await momentRepository.update(moment.id, {
        social_caption: caption,
      });

      const finalRecord = updated || { ...moment, social_caption: caption };

      return {
        moment_id: finalRecord.id,
        social_caption: finalRecord.social_caption,
        external_url: finalRecord.external_url,
        preview_url: finalRecord.preview_url || null,
        thumbnail_url: finalRecord.thumbnail_url || null,
        author_handle: formatAuthorHandle(finalRecord),
        cli_commands: {
          render_reel: `node content-factory/render-reel.js --moment-id=${finalRecord.id}`,
          render_carousel: `node content-factory/render-cards.js --moment-id=${finalRecord.id}`,
        },
        moment: finalRecord,
      };
    },
  };
}

export const repostKitService = createRepostKitService();
