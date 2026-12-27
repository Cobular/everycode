import { useLocalSearchParams } from 'expo-router';

import { DetailScreen } from '@/detail/DetailScreen';
import { LibraryLock } from '@/lock/LibraryLock';
import { useInSheet } from '@/ui/useInSheet';

export default function CodeDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const inSheet = useInSheet();
  return <LibraryLock>{id ? <DetailScreen id={id} inSheet={inSheet} /> : null}</LibraryLock>;
}
