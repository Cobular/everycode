import { LibraryScreen } from '@/library/LibraryScreen';
import { LibraryLock } from '@/lock/LibraryLock';

export default function LibraryTab() {
  return (
    <LibraryLock>
      <LibraryScreen />
    </LibraryLock>
  );
}
