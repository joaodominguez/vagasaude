/**
 * Feature flags read from the environment (server and build time).
 *
 * ALERTS_ENABLED shows the job-alert signup UI (header/footer/home/job page CTAs and the /alerts page).
 * Default is ON since 08/12/2026 (email goes through Emailit, EMAIL_PROVIDER=emailit). Builds run on the
 * Mac without the server env, so the default lives here. ALERTS_ENABLED=0 hides the UI again: /alerts
 * becomes noindex with a "coming soon" note and the signup API refuses requests.
 */
export function alertsEnabled(): boolean {
  return process.env.ALERTS_ENABLED !== "0";
}
