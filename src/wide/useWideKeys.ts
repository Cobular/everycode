// The wide layout's keyboard is a web feature; on iPad this hook does nothing.
// Web: useWideKeys.web.ts.
import type { RefObject } from 'react';
import type { SearchInput } from '@/library/LibraryScreen';

import type { WideCommand } from './model';

export function useWideKeys(
  _onCommand: (command: WideCommand) => void,
  _searchRef: RefObject<SearchInput | null>,
  _enabled: boolean
): void {}
