/**
 * Mistri 24/7 colours (PROJECT_STORY §10), same values as apps/web. This file is the ONLY place
 * colours are written as hex; components use `colors.*`. Light theme only for now.
 */
export const colors = {
  /** সবুজ: brand, verified, online */
  primary: '#0B7D45',
  primaryForeground: '#FFFFFF',
  primarySoft: '#E6F2EC',
  /** কমলা: booking and call-to-action buttons. Dark text: white on this orange is hard to read. */
  action: '#F28C1B',
  actionForeground: '#1F2328',
  actionSoft: '#FEF1E2',
  /** লাল: urgent warnings and dues */
  danger: '#D62828',
  dangerForeground: '#FFFFFF',
  dangerSoft: '#FBE9E9',

  /** সাদা-ধূসর: screen background; cards stay white on top of it */
  background: '#F2F3F5',
  card: '#FFFFFF',
  text: '#1F2328',
  textMuted: '#5F6368',
  border: '#D9DCE1',
  muted: '#E8EAED',
  /** Dims the screen behind a bottom sheet (text colour at 45%). */
  overlay: 'rgba(31, 35, 40, 0.45)',
  /** Behind white text on a photo (banners). */
  scrim: 'rgba(14, 16, 20, 0.55)',
} as const;

export type ColorName = keyof typeof colors;
