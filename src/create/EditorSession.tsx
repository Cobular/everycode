// The Editor's state, shared by the screens in the Editor's own stack: the form (editor/index)
// and its Format picker (editor/formats), which reads the choices and sets the format. An import
// opened over an Editor joins that stack, so each import has its own state and Cancel goes back
// to the one below as it was left.
import { useLocalSearchParams } from 'expo-router';
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { EditorState } from '@/core';

export interface EditorSession {
  /** Null until the editor has loaded what it opens. */
  state: EditorState | null;
  setState: Dispatch<SetStateAction<EditorState | null>>;
}

interface Sessions {
  states: Readonly<Record<string, EditorState | null>>;
  setStates: Dispatch<SetStateAction<Readonly<Record<string, EditorState | null>>>>;
  /** The mounted forms' keys, the front one last. */
  forms: readonly string[];
  setForms: Dispatch<SetStateAction<readonly string[]>>;
}

// An Editor that was not opened by an import has the bare prefix as its key.
const sessionKey = (importId = '') => `import:${importId}`;

const EditorSessionContext = createContext<Sessions | null>(null);

export function EditorSessionProvider({ children }: { children: ReactNode }) {
  const [states, setStates] = useState<Readonly<Record<string, EditorState | null>>>({});
  const [forms, setForms] = useState<readonly string[]>([]);
  const sessions = useMemo(() => ({ states, setStates, forms, setForms }), [states, forms]);
  return <EditorSessionContext value={sessions}>{children}</EditorSessionContext>;
}

function useSessions(): Sessions {
  const sessions = use(EditorSessionContext);
  if (!sessions) throw new Error('useEditorSession needs an EditorSessionProvider');
  return sessions;
}

function useSession(key: string): EditorSession {
  const { states, setStates } = useSessions();
  const setState = useCallback<EditorSession['setState']>(
    (next) =>
      setStates((all) => {
        const was = all[key] ?? null;
        const now = typeof next === 'function' ? next(was) : next;
        return now === was ? all : { ...all, [key]: now };
      }),
    [key, setStates]
  );
  return { state: states[key] ?? null, setState };
}

/** The form's own state. */
export function useEditorSession(): EditorSession {
  const key = sessionKey(useLocalSearchParams<{ import?: string }>().import);
  const { setForms } = useSessions();
  useEffect(() => {
    setForms((all) => [...all, key]);
    return () => setForms((all) => all.filter((_, i) => i !== all.lastIndexOf(key)));
  }, [key, setForms]);
  return useSession(key);
}

/** For the Format picker: the state of the form it was opened from. */
export function useActiveEditorSession(): EditorSession {
  return useSession(useSessions().forms.at(-1) ?? sessionKey());
}
