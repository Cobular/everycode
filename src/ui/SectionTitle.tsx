// A grouped-list section header (DESIGN.md, "Visual system" › Type). iOS 26 and web: title case
// in Headline, secondary colour, lined up with the row text. Android: Material's sentence-case
// label in the primary colour. Copy is written in sentence case; see core/titleCase.
import type { StyleProp, TextStyle } from 'react-native';

import { titleCase } from '@/core/titleCase';

import { spacing, typePlatform, useTheme } from './theme';
import { Txt } from './Txt';

const MATERIAL = typePlatform === 'material';

/** Header copy as this platform writes it. */
export function headerCase(text: string): string {
  return MATERIAL ? text : titleCase(text);
}

export function SectionTitle({ title, style }: { title: string; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  return (
    <Txt
      accessibilityRole="header"
      variant={MATERIAL ? 'subheadline' : 'headline'}
      emphasis={MATERIAL ? 'emphasized' : 'regular'}
      color={MATERIAL ? colors.accentText : colors.secondaryText}
      style={[{ paddingHorizontal: spacing.sectionHeaderInset, paddingBottom: 8 }, style]}
    >
      {headerCase(title)}
    </Txt>
  );
}
