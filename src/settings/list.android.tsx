// The pieces of a Settings list on Android: a Material 3 Expressive list in Jetpack Compose
// (iOS: list.tsx). @expo/ui's own FieldGroup draws the same shape, but its colours, its section
// labels and its text-field Picker don't match the app's other lists, and only the text of its
// switch rows takes a tap.
import {
  Box,
  Column,
  DropdownMenuGroup,
  DropdownMenuPopup,
  Host,
  Icon,
  isDynamicColorAvailable,
  LazyColumn,
  ListItem,
  Row,
  SelectableDropdownMenuItem,
  Switch,
  Text,
} from '@expo/ui/jetpack-compose';
import {
  clickable,
  clip,
  fillMaxWidth,
  type ModifierConfig,
  padding,
  Shapes,
  toggleable,
  verticalScroll,
} from '@expo/ui/jetpack-compose/modifiers';
import { Children, createContext, isValidElement, type ReactNode, use, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accent } from '@/ui/palette';
import { groupedList, radii, spacing, useTheme, withAlpha } from '@/ui/theme';
import { useToolbarIcons } from '@/ui/toolbarIcon.android';

import type { ActionRowProps, MenuRowProps, SettingsListProps, ValueRowProps } from './list.types';

export function SettingsList({ children }: SettingsListProps) {
  const { colors, scheme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Host
      style={{ flex: 1, backgroundColor: colors.background }}
      colorScheme={scheme}
      seedColor={isDynamicColorAvailable ? undefined : accent}
    >
      <LazyColumn
        verticalArrangement={{ spacedBy: 18 }}
        contentPadding={{
          start: spacing.screenMargin,
          end: spacing.screenMargin,
          top: 8,
          bottom: 24 + bottom,
        }}
        modifiers={[fillMaxWidth()]}
      >
        {children}
      </LazyColumn>
    </Host>
  );
}

/** Where a row sits in its section, which sets the corners of its surface. */
const RowShape = createContext({ first: true, last: true });

export function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const all = Children.toArray(children).filter(isValidElement);
  const rows = all.filter((c) => c.type !== SettingsFooter);
  const footer = all.find((c) => c.type === SettingsFooter);
  return (
    <Column modifiers={[fillMaxWidth()]}>
      {title ? (
        <Text
          color={colors.accentText}
          style={{ typography: 'labelLarge' }}
          modifiers={[padding(spacing.rowPadding, 8, spacing.rowPadding, 8)]}
        >
          {title}
        </Text>
      ) : null}
      <Column verticalArrangement={{ spacedBy: groupedList.rowGap }} modifiers={[fillMaxWidth()]}>
        {rows.map((row, i) => (
          <RowShape key={row.key ?? i} value={{ first: i === 0, last: i === rows.length - 1 }}>
            {row}
          </RowShape>
        ))}
      </Column>
      {footer}
    </Column>
  );
}

export function SettingsFooter({ children }: { children: ReactNode }) {
  return (
    <Column modifiers={[padding(spacing.rowPadding, 8, spacing.rowPadding, 0)]}>{children}</Column>
  );
}

/** One row's surface. `press` comes after the clip, so its ripple fills the row's own shape. */
function RowSurface({
  label,
  labelColor,
  trailing,
  press,
  disabled = false,
}: {
  label: string;
  labelColor?: string;
  trailing?: ReactNode;
  press?: ModifierConfig;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { first, last } = use(RowShape);
  const top = first ? radii.groupedCard : groupedList.innerRadius;
  const bottom = last ? radii.groupedCard : groupedList.innerRadius;
  const shape = Shapes.RoundedCorner({
    topStart: top,
    topEnd: top,
    bottomStart: bottom,
    bottomEnd: bottom,
  });
  // Material's disabled content is on-surface at 38%.
  const color = disabled ? withAlpha(colors.text, 0.38) : (labelColor ?? colors.text);
  return (
    <ListItem
      colors={{ containerColor: colors.card }}
      modifiers={[fillMaxWidth(), clip(shape), ...(press ? [press] : [])]}
    >
      <ListItem.HeadlineContent>
        <Text color={color} style={{ typography: 'bodyLarge' }}>
          {label}
        </Text>
      </ListItem.HeadlineContent>
      {trailing ? <ListItem.TrailingContent>{trailing}</ListItem.TrailingContent> : null}
    </ListItem>
  );
}

/** The whole row is the switch, for touch and for TalkBack. */
export function SwitchRow({
  label,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onValueChange(value: boolean): void;
  disabled?: boolean;
}) {
  return (
    <RowSurface
      label={label}
      disabled={disabled}
      press={toggleable(value, () => onValueChange(!value), { role: 'switch', enabled: !disabled })}
      trailing={<Switch value={value} enabled={!disabled} />}
    />
  );
}

function Value({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text color={colors.secondaryText} style={{ typography: 'bodyMedium' }}>
      {children}
    </Text>
  );
}

/** A label and its value. Material marks a row that opens something with nothing extra. */
export function ValueRow({ label, value, onPress }: ValueRowProps) {
  return (
    <RowSurface
      label={label}
      press={onPress && clickable(onPress)}
      trailing={value ? <Value>{value}</Value> : undefined}
    />
  );
}

/** A row that does something right away, in the accent colour (or the error colour). */
export function ActionRow({ label, onPress, destructive = false }: ActionRowProps) {
  const { colors } = useTheme();
  return (
    <RowSurface
      label={label}
      labelColor={destructive ? colors.destructive : colors.accentText}
      disabled={!onPress}
      press={onPress && clickable(onPress)}
    />
  );
}

/** A row that picks one of a few options: the whole row opens a menu at its value. */
export function MenuRow<T extends string>({ label, options, value, onChange }: MenuRowProps<T>) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const icons = useToolbarIcons({ down: 'chevron-down', check: 'checkmark' }, colors.secondaryText);
  return (
    <RowSurface
      label={label}
      press={clickable(() => setOpen(true))}
      trailing={
        <Box>
          <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 4 }}>
            <Value>{options.find((o) => o.value === value)?.label ?? ''}</Value>
            {icons.down ? <Icon source={icons.down} size={20} /> : null}
          </Row>
          {/* Material's grouped menu: in a plain one each choice sits on a patch of its own. */}
          <DropdownMenuPopup
            expanded={open}
            onDismissRequest={() => setOpen(false)}
            modifiers={[verticalScroll()]}
          >
            <DropdownMenuGroup shapes={{ index: 0, count: 1 }}>
              {options.map((o, i) => (
                <SelectableDropdownMenuItem
                  key={o.value}
                  shapes={{ index: i, count: options.length }}
                  selected={o.value === value}
                  onClick={() => {
                    setOpen(false);
                    onChange(o.value);
                  }}
                >
                  <SelectableDropdownMenuItem.Text>
                    <Text>{o.label}</Text>
                  </SelectableDropdownMenuItem.Text>
                  <SelectableDropdownMenuItem.SelectedLeadingIcon>
                    {icons.check ? <Icon source={icons.check} size={20} /> : null}
                  </SelectableDropdownMenuItem.SelectedLeadingIcon>
                </SelectableDropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuPopup>
        </Box>
      }
    />
  );
}
