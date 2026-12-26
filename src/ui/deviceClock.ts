// Tells the core how the device writes the time of day. Imported once, by the root layout.
import { getCalendars } from 'expo-localization';

import { setDeviceClock } from '@/core';

// Read each time: it can change while the app is open.
setDeviceClock(() => getCalendars()[0]?.uses24hourClock ?? null);
