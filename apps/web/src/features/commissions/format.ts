import { toBanglaDigits } from '@mistri/shared';

/** 1000 → "১০%", 1250 → "১২.৫%". */
export const formatRate = (rateBps: number) => `${toBanglaDigits(String(rateBps / 100))}%`;
