import { AppError } from '../constants/errors.js';
import { standingsPayloadSchema } from '../validators/tournamentValidators.js';

const EXTRACTION_PROMPT = `Você é um extrator de tabelas de classificação de futsal.
Analise a imagem enviada (print de tabela do Instagram ou súmula) e retorne APENAS um JSON válido sem markdown no formato:
{
  "group_name": "Classificação Geral",
  "rows": [
    {
      "group_name": "Classificação Geral",
      "position": 1,
      "team_name": "Nome do Time",
      "points": 12,
      "played": 5,
      "wins": 4,
      "draws": 0,
      "losses": 1,
      "goals_for": 18,
      "goals_against": 7
    }
  ]
}
Se houver grupos (ex: Grupo A, Grupo B), preencha group_name com o nome do grupo correspondente.
Retorne apenas números inteiros para estatísticas. Se algum campo não aparecer na imagem, use 0.`;

function toInt(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function normalizeParsedStandingsRows(rawRows, defaultGroupName = 'Classificação Geral') {
  if (!Array.isArray(rawRows)) return [];
  return rawRows
    .map((row, idx) => {
      const teamName = String(row?.team_name || row?.team || row?.name || '').trim();
      if (!teamName) return null;
      const goalsFor = Math.max(0, toInt(row.goals_for ?? row.gp ?? 0));
      const goalsAgainst = Math.max(0, toInt(row.goals_against ?? row.gc ?? 0));
      const goalDiff =
        row.goal_diff !== undefined && row.goal_diff !== null && row.goal_diff !== ''
          ? toInt(row.goal_diff)
          : goalsFor - goalsAgainst;

      return {
        group_name:
          String(row.group_name || row.group || defaultGroupName || 'Classificação Geral').trim() ||
          'Classificação Geral',
        position: Math.max(1, toInt(row.position ?? row.pos ?? idx + 1, idx + 1)),
        team_name: teamName,
        points: toInt(row.points ?? row.pts ?? 0),
        played: Math.max(0, toInt(row.played ?? row.j ?? 0)),
        wins: Math.max(0, toInt(row.wins ?? row.v ?? 0)),
        draws: Math.max(0, toInt(row.draws ?? row.e ?? 0)),
        losses: Math.max(0, toInt(row.losses ?? row.d ?? 0)),
        goals_for: goalsFor,
        goals_against: goalsAgainst,
        goal_diff: goalDiff,
      };
    })
    .filter(Boolean);
}

function extractJsonObject(rawText) {
  const text = String(rawText || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Resposta da IA não retornou JSON estruturado.');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function callVisionProvider({ httpClient, geminiKey, openaiKey, mimeType, base64Data }) {
  if (geminiKey) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
      geminiKey,
    )}`;
    const res = await httpClient(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: EXTRACTION_PROMPT },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) {
      throw new Error(`Gemini Vision retornou HTTP ${res.status}.`);
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { provider: 'gemini', rawText };
  }

  const res = await httpClient('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openaiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: EXTRACTION_PROMPT },
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${base64Data}` },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    throw new Error(`OpenAI Vision retornou HTTP ${res.status}.`);
  }

  const json = await res.json();
  const rawText = json?.choices?.[0]?.message?.content || '';
  return { provider: 'openai', rawText };
}

export function createStandingsVisionService({
  envVars = null,
  httpClient = null,
  fetchFn = null,
  getEnv = () => process.env,
} = {}) {
  const client = httpClient || fetchFn || globalThis.fetch;
  const resolveEnv = () => (envVars !== null ? envVars : getEnv()) || {};

  return {
    /**
     * Strict Vision AI parser for POST /api/v1/admin/tournaments/:id/standings/parse-image
     * Returns draft-only { group_name, rows, provider } — NEVER persists to DB.
     * Throws 503 if no API key configured, 422 if image/JSON is malformed.
     */
    async parseStandingsImage({ buffer, mimeType = 'image/png', contentType = null } = {}) {
      if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw AppError.unprocessable('Envie uma imagem PNG, JPG ou WEBP da tabela de classificação.');
      }

      const env = resolveEnv();
      const geminiKey = env.GEMINI_API_KEY?.trim() || null;
      const openaiKey = env.OPENAI_API_KEY?.trim() || null;

      if (!geminiKey && !openaiKey) {
        throw AppError.serviceUnavailable(
          'Configure GEMINI_API_KEY ou OPENAI_API_KEY no Railway',
        );
      }

      const resolvedMime = mimeType || contentType || 'image/png';
      const base64Data = buffer.toString('base64');

      let providerResult;
      try {
        providerResult = await callVisionProvider({
          httpClient: client,
          geminiKey,
          openaiKey,
          mimeType: resolvedMime,
          base64Data,
        });
      } catch (error) {
        throw AppError.unprocessable(
          `Não foi possível extrair a tabela da imagem (${error.message}).`,
        );
      }

      let parsedObj;
      try {
        parsedObj = extractJsonObject(providerResult.rawText);
      } catch {
        throw AppError.unprocessable(
          'A IA retornou uma resposta malformada. Tente outro print ou preencha manualmente.',
        );
      }

      const defaultGroup = String(parsedObj?.group_name || 'Classificação Geral').trim() || 'Classificação Geral';
      const normalizedRows = normalizeParsedStandingsRows(parsedObj?.rows, defaultGroup);

      const validated = standingsPayloadSchema.safeParse({
        group_name: defaultGroup,
        rows: normalizedRows,
      });

      if (!validated.success || validated.data.rows.length === 0) {
        throw AppError.unprocessable(
          'Não foi possível identificar equipes válidas na tabela da imagem.',
        );
      }

      return {
        parsed: true,
        provider: providerResult.provider,
        group_name: validated.data.group_name || validated.data.rows[0].group_name,
        rows: validated.data.rows.map((row) => ({
          ...row,
          goal_diff: row.goals_for - row.goals_against,
        })),
      };
    },

    /**
     * Backward-compatible graceful parser for legacy POST /:id/parse-standings-image callers.
     */
    async parseStandingsFromImage({ buffer, contentType = 'image/png', mimeType = null } = {}) {
      if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw AppError.unprocessable('Envie uma imagem PNG, JPG ou WEBP da tabela de classificação.');
      }

      const env = resolveEnv();
      const geminiKey = env.GEMINI_API_KEY?.trim() || null;
      const openaiKey = env.OPENAI_API_KEY?.trim() || null;

      if (!geminiKey && !openaiKey) {
        return {
          parsed: false,
          provider: 'none',
          message:
            'Nenhuma chave de Visão IA configurada (GEMINI_API_KEY ou OPENAI_API_KEY). Preencha a tabela manualmente no editor abaixo.',
          rows: [],
        };
      }

      try {
        const result = await this.parseStandingsImage({
          buffer,
          mimeType: mimeType || contentType || 'image/png',
        });
        const providerLabel = result.provider === 'gemini' ? 'Gemini Vision' : 'OpenAI Vision';
        return {
          parsed: result.rows.length > 0,
          provider: result.provider,
          group_name: result.group_name,
          message:
            result.rows.length > 0
              ? `${result.rows.length} equipe(s) extraída(s) da imagem via ${providerLabel}. Revise e clique em Salvar tabela.`
              : 'A IA não encontrou linhas legíveis na imagem. Ajuste manualmente abaixo.',
          rows: result.rows,
        };
      } catch (error) {
        return {
          parsed: false,
          provider: geminiKey ? 'gemini' : 'openai',
          message: `Não foi possível extrair a tabela automaticamente (${error.message}). Você pode preencher manualmente abaixo.`,
          rows: [],
        };
      }
    },
  };
}

export const standingsVisionService = createStandingsVisionService();
