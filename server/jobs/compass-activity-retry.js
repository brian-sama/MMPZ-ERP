import { sql } from '../api/utils/db.js';
import { tryPushFieldActivityToCompass } from '../api/activities.js';

const RETRY_INTERVAL_MS = 5 * 60 * 1000;
let retryTimer = null;
let running = false;

/** Resend field activities whose Compass push failed once their retry time has passed. */
export const retryFailedCompassActivities = async () => {
    if (running) return;
    running = true;
    try {
        const due = await sql`
            SELECT id FROM field_activities
            WHERE compass_sync_status = 'FAILED'
              AND (compass_next_retry_at IS NULL OR compass_next_retry_at <= CURRENT_TIMESTAMP)
            ORDER BY compass_last_attempt_at NULLS FIRST
            LIMIT 25
        `;
        for (const row of due) await tryPushFieldActivityToCompass(row.id);
    } catch (error) {
        console.warn('Compass activity retry failed:', error.message);
    } finally {
        running = false;
    }
};

export const startCompassActivityRetryScheduler = () => {
    if (retryTimer) clearInterval(retryTimer);
    retryTimer = setInterval(retryFailedCompassActivities, RETRY_INTERVAL_MS);
    retryTimer.unref?.();
};
