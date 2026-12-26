// Images shared into the app, scanned as from a photo (DESIGN.md, "Shared into Everycode").
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';

import { ScanScreen } from '@/scan/ScanScreen';
import { heldSharedImages } from '@/scan/sharedImages';
import { useInSheet } from '@/ui/useInSheet';

export default function SharedImagesRoute() {
  const router = useRouter();
  const [images] = useState(heldSharedImages);
  const inSheet = useInSheet();
  // Opened again without its images: they are only in memory.
  if (images.length === 0) return <Redirect href="/" />;
  return (
    <ScanScreen
      shared={{
        images,
        inSheet,
        onClose: () => (router.canGoBack() ? router.back() : router.replace('/')),
      }}
    />
  );
}
