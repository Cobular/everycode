import { useLocalSearchParams } from 'expo-router';

import { DetailScreen } from '@/detail/DetailScreen';
import { LibraryLock } from '@/lock/LibraryLock';

export default function CodeDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LibraryLock>{id ? <DetailScreen id={id} /> : null}</LibraryLock>;
}
