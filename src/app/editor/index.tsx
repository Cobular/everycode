// The Editor (DESIGN.md, "Editor"). Params (src/core/create.ts, `editorRoute`):
//   /editor?type=<data type>    a new code of that type
//   /editor?type=<type>&import=<id>  the same, filled from a pending import (src/create/pendingImport)
//   /editor?format=<format id>  a new code in that format
//   /editor?id=<code id>        edit a stored code (Detail → Edit)
//   /editor?id=<code id>&copy=1 a new code that starts as a copy (Create → Duplicate)
import { useLocalSearchParams } from 'expo-router';

import { EditorScreen } from '@/create/EditorScreen';
import { LibraryLock } from '@/lock/LibraryLock';

export default function EditorRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // A stored code is library content, so it stays behind the lock; a new code does not.
  return id ? (
    <LibraryLock>
      <EditorScreen />
    </LibraryLock>
  ) : (
    <EditorScreen />
  );
}
