/** The public address of this site, without a slash at the end (docs/DEPLOYMENT.md). */
export const SITE_URL = (process.env.SITE_URL?.trim() || 'https://mistri24seven.com').replace(
  /\/+$/,
  '',
);

/** Open Graph data of every page. Next.js adds each page's own title and description. */
export const SITE_OPEN_GRAPH = {
  type: 'website',
  siteName: 'মিস্ত্রী ২৪/৭',
  locale: 'bn_BD',
  url: './',
} as const;
