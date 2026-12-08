// Public addresses of the two apps. Server code imports these instead of repeating the literal
// strings, so the Cloudflare cutover changes one place (see docs/cloudflare-cutover.md).
// Values stay the current Vercel addresses until the cutover; env vars still take priority.
export const WACRM_APP_URL = "https://wacrm-seven-dusky.vercel.app";
export const WACRM_APP_HOST = "wacrm-seven-dusky.vercel.app";
export const PUBLISHER_HQ_URL = "https://wacrm-publisher-hq.vercel.app";
