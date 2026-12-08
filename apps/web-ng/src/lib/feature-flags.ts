/**
 * Feature flags read from the environment (server and build time).
 *
 * ALERTS_ENABLED=1 shows the job-alert signup UI (header/footer/home/job page CTAs and the /alerts page).
 * Default is OFF: the email provider is changing (Resend -> send.io, pending), so the alert code is kept
 * but hidden, /alerts is noindex with a "coming soon" note, and the signup API refuses requests.
 */
export function alertsEnabled(): boolean {
  return process.env.ALERTS_ENABLED === "1";
}
