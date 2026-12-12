/** 4-point spacing scale: spacing.md = 16. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  full: 999,
} as const;

/** Smallest comfortable touch target (Android guideline: 48dp). */
export const MIN_TOUCH_SIZE = 48;
