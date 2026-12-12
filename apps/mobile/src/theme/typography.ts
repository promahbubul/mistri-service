import {
  HindSiliguri_400Regular,
  HindSiliguri_500Medium,
  HindSiliguri_600SemiBold,
  HindSiliguri_700Bold,
} from '@expo-google-fonts/hind-siliguri';

/** Passed to useFonts() in the root layout; the keys become the font family names. */
export const fontAssets = {
  HindSiliguri_400Regular,
  HindSiliguri_500Medium,
  HindSiliguri_600SemiBold,
  HindSiliguri_700Bold,
};

/**
 * Android cannot make a custom font bold through `fontWeight`, so each weight is its own family.
 * Always pick the weight with `fonts.*`, never with `fontWeight`.
 */
export const fonts = {
  regular: 'HindSiliguri_400Regular',
  medium: 'HindSiliguri_500Medium',
  semibold: 'HindSiliguri_600SemiBold',
  bold: 'HindSiliguri_700Bold',
} as const;
export type FontWeightName = keyof typeof fonts;

/** Text sizes. Bangla needs more line height than Latin, so lineHeight is ~1.5× the size. */
export const textVariants = {
  title: { fontSize: 22, lineHeight: 32, fontFamily: fonts.bold },
  heading: { fontSize: 18, lineHeight: 27, fontFamily: fonts.semibold },
  body: { fontSize: 15, lineHeight: 23, fontFamily: fonts.regular },
  label: { fontSize: 14, lineHeight: 21, fontFamily: fonts.medium },
  caption: { fontSize: 12, lineHeight: 18, fontFamily: fonts.regular },
} as const;
export type TextVariant = keyof typeof textVariants;
