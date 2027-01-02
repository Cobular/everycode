// Which of the root stack's screens iOS presents as sheets on this device.
import { Dimensions, Platform } from 'react-native';

import { opensEditorAsPage } from '@/wide/breakpoint';

/** The Editor is a page of its own on an iPad and an iPhone Duo. Settled once: see the function. */
export const EDITOR_IS_PAGE = opensEditorAsPage(Dimensions.get('screen'), Platform.OS);

/** Everything opened over one of these is a sheet too. */
export const SHEETS: readonly string[] = EDITOR_IS_PAGE ? ['settings'] : ['editor', 'settings'];
