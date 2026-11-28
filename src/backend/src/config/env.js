import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORTAL_NAME: z.string().trim().min(1).default('Varzea Futsal'),
  CORS_ORIGINS: z.string().default('http://localhost:8080,http://127.0.0.1:8080'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_ANON_KEY: z.string().optional().or(z.literal('')),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().or(z.literal('')),
  INSTAGRAM_COOKIES: z.string().optional().or(z.literal('')),
  YOUTUBE_API_KEY: z.string().optional().or(z.literal('')),
  APIFY_TOKEN: z.string().optional().or(z.literal('')),
  GEMINI_API_KEY: z.string().optional().or(z.literal('')),
  OPENAI_API_KEY: z.string().optional().or(z.literal('')),
  RADAR_CRON_ENABLED: z.string().optional().default('true'),
  RADAR_MORNING_WINDOW: z
    .string()
    .regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/, 'Use o formato HH:MM-HH:MM')
    .optional()
    .default('07:00-10:00'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),
});

export function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return Object.freeze({
    ...data,
    SUPABASE_URL: data.SUPABASE_URL || null,
    SUPABASE_ANON_KEY: data.SUPABASE_ANON_KEY || null,
    SUPABASE_SERVICE_ROLE_KEY: data.SUPABASE_SERVICE_ROLE_KEY || null,
    INSTAGRAM_COOKIES: data.INSTAGRAM_COOKIES || null,
    YOUTUBE_API_KEY: data.YOUTUBE_API_KEY || null,
    APIFY_TOKEN: data.APIFY_TOKEN || null,
    GEMINI_API_KEY: data.GEMINI_API_KEY || null,
    OPENAI_API_KEY: data.OPENAI_API_KEY || null,
    RADAR_CRON_ENABLED: data.RADAR_CRON_ENABLED !== 'false',
    corsOrigins,
  });
}

export const env = loadEnv();
