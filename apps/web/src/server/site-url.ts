/** The public address of this site, without a slash at the end (docs/DEPLOYMENT.md). */
export const SITE_URL = (process.env.SITE_URL?.trim() || 'https://mistri24seven.com').replace(
  /\/+$/,
  '',
);
