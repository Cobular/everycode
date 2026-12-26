// One of a few options on Android: Material 3's segmented buttons while every label fits its
// segment, and otherwise its filter chips, which are as wide as their labels and wrap.
import {
  FilterChip,
  FlowRow,
  Icon,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text,
} from '@expo/ui/jetpack-compose';
import { selectableGroup } from '@expo/ui/jetpack-compose/modifiers';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { MaterialHost } from './MaterialHost.android';
import type { SegmentedChoiceProps } from './SegmentedChoice.types';
import { segmentsFit } from './segmentFit';
import { spacing, useTheme } from './theme';
import { useToolbarIcons } from './toolbarIcon.android';

export function SegmentedChoice({ labels, selected, onSelect }: SegmentedChoiceProps) {
  const { colors } = useTheme();
  const { width: screen, fontScale } = useWindowDimensions();
  // Until it is laid out, the width inside a card: nearly always right, so nothing moves.
  const [width, setWidth] = useState(
    Math.min(screen, 680) - 2 * (spacing.screenMargin + spacing.rowPadding)
  );
  const icons = useToolbarIcons({ check: 'checkmark' }, colors.text);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <MaterialHost matchContents={{ vertical: true }}>
        {segmentsFit(labels, width, fontScale) ? (
          <SingleChoiceSegmentedButtonRow>
            {labels.map((label, i) => (
              <SegmentedButton key={label} selected={i === selected} onClick={() => onSelect(i)}>
                <SegmentedButton.Label>
                  <Text>{label}</Text>
                </SegmentedButton.Label>
              </SegmentedButton>
            ))}
          </SingleChoiceSegmentedButtonRow>
        ) : (
          <FlowRow
            // A chip drawn before its check mark is loaded doesn't pick it up.
            key={icons.check ? 'checks' : 'loading'}
            horizontalArrangement={{ spacedBy: 8 }}
            modifiers={[selectableGroup()]}
          >
            {labels.map((label, i) => (
              <FilterChip key={label} selected={i === selected} onClick={() => onSelect(i)}>
                {i === selected && icons.check ? (
                  <FilterChip.LeadingIcon>
                    <Icon source={icons.check} size={18} />
                  </FilterChip.LeadingIcon>
                ) : null}
                <FilterChip.Label>
                  <Text>{label}</Text>
                </FilterChip.Label>
              </FilterChip>
            ))}
          </FlowRow>
        )}
      </MaterialHost>
    </View>
  );
}
