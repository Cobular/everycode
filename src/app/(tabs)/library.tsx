import { LibraryLock } from '@/lock/LibraryLock';
import { PlaceholderScreen } from '@/ui/placeholder-screen';

export default function LibraryScreen() {
  return (
    <LibraryLock>
      <PlaceholderScreen title="Library" />
    </LibraryLock>
  );
}
