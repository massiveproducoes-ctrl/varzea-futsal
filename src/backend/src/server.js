import { createApp } from './app.js';
import { env } from './config/env.js';
import { radarWorkerService } from './services/radarWorkerService.js';

const RADAR_INTERVAL_MS = 30 * 60 * 1000;

const app = createApp();

let radarTimer = null;

const server = app.listen(env.PORT, () => {
  console.log(`[${env.PORTAL_NAME}] API running on port ${env.PORT} (${env.NODE_ENV})`);

  if (env.NODE_ENV !== 'test' && env.RADAR_CRON_ENABLED && env.SUPABASE_URL) {
    radarTimer = setInterval(() => {
      radarWorkerService
        .runScheduledRadarCheck()
        .then((res) => {
          if (!res?.skipped) {
            console.log(
              `[RADAR CRON] Scanned ${res.scanned_profiles} profile(s): +${res.queued_items} pending, ${res.skipped_duplicates} duplicates skipped`,
            );
          }
        })
        .catch((err) => {
          console.error('[RADAR CRON ERROR]', err);
        });
    }, RADAR_INTERVAL_MS);
    radarTimer.unref?.();
  }
});

function shutdown(signal) {
  console.log(`[${env.PORTAL_NAME}] Received ${signal}, shutting down HTTP server...`);
  if (radarTimer) {
    clearInterval(radarTimer);
    radarTimer = null;
  }
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
