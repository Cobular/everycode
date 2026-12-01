import { useLocalSearchParams } from 'expo-router';

import { LibraryLock } from '@/lock/LibraryLock';
import { ShowCodeScreen } from '@/show/ShowCodeScreen';

export default function ShowCodeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LibraryLock>{id ? <ShowCodeScreen id={id} /> : null}</LibraryLock>;
}
