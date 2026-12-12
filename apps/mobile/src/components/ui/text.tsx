import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import {
  colors,
  fonts,
  textVariants,
  type ColorName,
  type FontWeightName,
  type TextVariant,
} from '@/theme';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: ColorName;
  /** Overrides the variant's weight. */
  weight?: FontWeightName;
}

/**
 * Use this instead of react-native's Text: React Native does not inherit fonts, so every piece of
 * text needs the Bangla font set on it.
 */
export function Text({ variant = 'body', color = 'text', weight, style, ...props }: TextProps) {
  return (
    <RNText
      style={[
        textVariants[variant],
        { color: colors[color] },
        weight ? { fontFamily: fonts[weight] } : null,
        style,
      ]}
      {...props}
    />
  );
}
