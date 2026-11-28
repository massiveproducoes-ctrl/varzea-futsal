import { AppError } from '../constants/errors.js';

const EXTRACTION_PROMPT = `Você é um extrator de tabelas de classificação de futsal.
Analise a imagem enviada (print de tabela do Instagram ou súmula) e retorne APENAS um JSON válido sem markdown no formato:
{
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

export function normalizeParsedStandingsRows(rawRows) {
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
        group_name: String(row.group_name || row.group || 'Classificação Geral').trim() || 'Classificação Geral',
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

export function createStandingsVisionService({
  fetchFn = globalThis.fetch,
  getEnv = () => process.env,
} = {}) {
  return {
    async parseStandingsFromImage({ buffer, contentType = 'image/png' }) {
      if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw AppError.unprocessable('Envie uma imagem PNG, JPG ou WEBP da tabela de classificação.');
      }

      const envVars = getEnv() || {};
      const geminiKey = envVars.GEMINI_API_KEY?.trim() || null;
      const openaiKey = envVars.OPENAI_API_KEY?.trim() || null;
      const base64Data = buffer.toString('base64');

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
        if (geminiKey) {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
            geminiKey,
          )}`;
          const res = await fetchFn(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: EXTRACTION_PROMPT },
                    { inline_data: { mime_type: contentType, data: base64Data } },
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
          const parsedObj = extractJsonObject(rawText);
          const rows = normalizeParsedStandingsRows(parsedObj?.rows);

          return {
            parsed: rows.length > 0,
            provider: 'gemini',
            message:
              rows.length > 0
                ? `${rows.length} equipe(s) extraída(s) da imagem via Gemini Vision. Revise e clique em Salvar tabela.`
                : 'A IA não encontrou linhas legíveis na imagem. Ajuste manualmente abaixo.',
            rows,
          };
        }

        // OpenAI Vision fallback
        const res = await fetchFn('https://api.openai.com/v1/chat/completions', {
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
                    image_url: { url: `data:${contentType};base64,${base64Data}` },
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
        const parsedObj = extractJsonObject(rawText);
        const rows = normalizeParsedStandingsRows(parsedObj?.rows);

        return {
          parsed: rows.length > 0,
          provider: 'openai',
          message:
            rows.length > 0
              ? `${rows.length} equipe(s) extraída(s) da imagem via OpenAI Vision. Revise e clique em Salvar tabela.`
              : 'A IA não encontrou linhas legíveis na imagem. Ajuste manualmente abaixo.',
          rows,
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
