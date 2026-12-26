// The Jetpack Compose host for Material controls. Before Android 12 there is no Material You
// palette, and Compose would fall back to Material's baseline purple; the accent seeds it there,
// as it does for the app's own colours (materialColors.android.ts).
import { Host, isDynamicColorAvailable } from '@expo/ui/jetpack-compose';
import type { ComponentProps } from 'react';

import { accent } from './palette';
import { useTheme } from './theme';

export const materialSeed = isDynamicColorAvailable ? undefined : accent;

export function MaterialHost(props: ComponentProps<typeof Host>) {
  const { scheme } = useTheme();
  return <Host colorScheme={scheme} seedColor={materialSeed} {...props} />;
}
