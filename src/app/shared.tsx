// Images shared into the app, scanned as from a photo (DESIGN.md, "Shared into Everycode").
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';

import { ScanScreen } from '@/scan/ScanScreen';
import { heldSharedImages } from '@/scan/sharedImages';

export default function SharedImagesRoute() {
  const router = useRouter();
  const [images] = useState(heldSharedImages);
  // Opened again without its images: they are only in memory.
  if (images.length === 0) return <Redirect href="/" />;
  return (
    <ScanScreen
      shared={{
        images,
        onClose: () => (router.canGoBack() ? router.back() : router.replace('/')),
      }}
    />
  );
}
