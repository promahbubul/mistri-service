/** localStorage key of the visitor's choice: 'light' or 'dark'. No key: follow the device. */
export const THEME_STORAGE_KEY = 'mistri-theme';

/**
 * Runs before the first paint (in <head>), so a dark-mode visitor never sees a white flash.
 * Kept tiny and dependency-free on purpose.
 */
const SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(_){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
