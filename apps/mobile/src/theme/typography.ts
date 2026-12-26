import { AnekBangla_600SemiBold, AnekBangla_700Bold } from '@expo-google-fonts/anek-bangla';
import {
  NotoSansBengali_400Regular,
  NotoSansBengali_500Medium,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
} from '@expo-google-fonts/noto-sans-bengali';

/** Passed to useFonts() in the root layout; the keys become the font family names. */
export const fontAssets = {
  NotoSansBengali_400Regular,
  NotoSansBengali_500Medium,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
  AnekBangla_600SemiBold,
  AnekBangla_700Bold,
};

/**
 * Android cannot make a custom font bold through `fontWeight`, so each weight is its own family.
 * Always pick the weight with `fonts.*`, never with `fontWeight`.
 */
export const fonts = {
  regular: 'NotoSansBengali_400Regular',
  medium: 'NotoSansBengali_500Medium',
  semibold: 'NotoSansBengali_600SemiBold',
  bold: 'NotoSansBengali_700Bold',
} as const;
export type FontWeightName = keyof typeof fonts;

/** Titles and headings use Anek Bangla, the same as the website. */
export const headingFonts = {
  semibold: 'AnekBangla_600SemiBold',
  bold: 'AnekBangla_700Bold',
} as const;

/** Text sizes. Bangla needs more line height than Latin, so lineHeight is ~1.5× the size. */
export const textVariants = {
  title: { fontSize: 22, lineHeight: 32, fontFamily: headingFonts.bold },
  heading: { fontSize: 18, lineHeight: 27, fontFamily: headingFonts.semibold },
  body: { fontSize: 15, lineHeight: 23, fontFamily: fonts.regular },
  label: { fontSize: 14, lineHeight: 21, fontFamily: fonts.medium },
  caption: { fontSize: 12, lineHeight: 18, fontFamily: fonts.regular },
} as const;
export type TextVariant = keyof typeof textVariants;
