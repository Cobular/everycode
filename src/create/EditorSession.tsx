// The Editor's state, shared by the screens in the Editor's own stack: the form (editor/index)
// and its Format picker (editor/formats), which reads the choices and sets the format.
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useState,
} from 'react';

import type { EditorState } from '@/core';

export interface EditorSession {
  /** Null until the editor has loaded what it opens. */
  state: EditorState | null;
  setState: Dispatch<SetStateAction<EditorState | null>>;
}

const EditorSessionContext = createContext<EditorSession | null>(null);

export function EditorSessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<EditorState | null>(null);
  return <EditorSessionContext value={{ state, setState }}>{children}</EditorSessionContext>;
}

export function useEditorSession(): EditorSession {
  const session = use(EditorSessionContext);
  if (!session) throw new Error('useEditorSession needs an EditorSessionProvider');
  return session;
}
