// The Editor's Format row: the Format picker filtered to formats that can carry this data.
// Picking one sets it on the editor and goes back to the form.
import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { formatChoices, setFormat } from '@/core';
import { useActiveEditorSession } from '@/create/EditorSession';
import { FormatPicker } from '@/create/FormatPicker';

export default function EditorFormatPicker() {
  const router = useRouter();
  const { state, setState } = useActiveEditorSession();
  const allowed = useMemo(() => (state ? formatChoices(state).map((f) => f.id) : null), [state]);
  return (
    <FormatPicker
      allowed={allowed}
      current={state?.format}
      onPick={(id) => {
        setState((s) => (s ? setFormat(s, id) : s));
        router.back();
      }}
    />
  );
}
