import * as WebBrowser from 'expo-web-browser';

/** The public website; the privacy policy and the terms live only there. */
const SITE_URL = 'https://mistri24seven.com';

export function openSitePage(path: '/privacy' | '/terms'): void {
  WebBrowser.openBrowserAsync(`${SITE_URL}${path}`).catch(() => undefined);
}
