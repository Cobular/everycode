import { coordinatesFromMapLink, isMapLink, parseCoordinates } from './places';

const FERRY = { latitude: 37.7955, longitude: -122.3937 };

describe('coordinatesFromMapLink', () => {
  it.each([
    // Apple Maps: the older link, and the unified one (iOS 18.4).
    ['https://maps.apple.com/?ll=37.7955,-122.3937&q=Ferry%20Building&t=m', 'Ferry Building'],
    [
      'https://maps.apple.com/?address=1%20Ferry%20Building&auid=123&ll=37.7955,-122.3937&lsp=9902&q=Ferry+Building',
      'Ferry Building',
    ],
    [
      'https://maps.apple.com/place?address=1%20Ferry%20Building,%20San%20Francisco&coordinate=37.7955,-122.3937&name=Ferry%20Building&place-id=I7C250D2CDCB364A',
      'Ferry Building',
    ],
    ['https://maps.apple.com/?ll=37.7955,-122.3937&q=Dropped%20Pin', undefined],
    ['http://maps.apple.com/?q=37.7955,-122.3937', undefined],
    ['https://maps.apple.com/frame?center=37.7955%2C-122.3937&span=0.01%2C0.01', undefined],
    // Google Maps: the pin (!3d!4d) wins over the middle of the map (@).
    [
      'https://www.google.com/maps/place/Ferry+Building/@37.7900,-122.4000,17z/data=!3m1!4b1!4m6!3m5!1s0x80858064:0x4f7e!8m2!3d37.7955!4d-122.3937!16zL20v?entry=ttu&g_ep=EgoyMDI',
      'Ferry Building',
    ],
    ['https://www.google.co.uk/maps/place/Ferry+Building/@37.7955,-122.3937,17z', 'Ferry Building'],
    ['https://www.google.com/maps/@37.7955,-122.3937,15z', undefined],
    [
      'https://www.google.com/maps/search/?api=1&query=37.7955%2C-122.3937&query_place_id=ChIJ',
      undefined,
    ],
    ['https://www.google.com/maps/search/37.7955,+-122.3937?entry=tts', undefined],
    [
      "https://www.google.com/maps/place/37%C2%B047'43.8%22N+122%C2%B023'37.3%22W/@37.7900,-122.4,17z",
      undefined,
    ],
    ['https://maps.google.com/?q=37.7955,-122.3937', undefined],
    ['https://maps.google.de/maps?q=loc:37.7955,-122.3937(Ferry+Building)&z=17', 'Ferry Building'],
    ['https://maps.google.com/maps?q=Ferry+Building@37.7955,-122.3937', 'Ferry Building'],
    ['https://maps.google.com/?q=Ferry+Building&ll=37.7955,-122.3937&z=16', 'Ferry Building'],
    // OpenStreetMap, and the geo: URIs Organic Maps, OsmAnd and Android write.
    ['https://www.openstreetmap.org/?mlat=37.7955&mlon=-122.3937#map=17/37.79/-122.40', undefined],
    ['https://www.openstreetmap.org/#map=17/37.7955/-122.3937&layers=N', undefined],
    ['geo:37.7955,-122.3937?z=17&q=Ferry%20Building', 'Ferry Building'],
    ['geo:0,0?q=37.7955,-122.3937(Ferry+Building)', 'Ferry Building'],
  ])('%s', (link, query) => {
    const place = coordinatesFromMapLink(link);
    expect(place?.latitude).toBeCloseTo(FERRY.latitude, 4);
    expect(place?.longitude).toBeCloseTo(FERRY.longitude, 4);
    expect(place?.query).toBe(query);
  });

  it('reads southern, eastern and near-zero places', () => {
    expect(
      coordinatesFromMapLink('https://maps.apple.com/?ll=-33.856784,151.215297&q=Opera%20House')
    ).toEqual({ latitude: -33.856784, longitude: 151.215297, query: 'Opera House' });
    expect(coordinatesFromMapLink('https://maps.google.com/?q=-0.00000004,-78.4558')).toEqual({
      latitude: 0,
      longitude: -78.4558,
    });
  });

  it.each([
    'https://maps.app.goo.gl/Xk3vB9QmT2rLw8aZ6',
    'https://goo.gl/maps/Xk3vB9QmT2r',
    'https://maps.apple/p/Xk3vB9QmT2rLw8',
    'https://maps.apple.com/place?place-id=I7C250D2CDCB364A',
    // Searches, directions and lookups by name: the numbers are where the map was, not a place.
    'https://maps.apple.com/search?query=coffee&center=37.7955,-122.3937',
    'https://maps.apple.com/?q=coffee&sll=37.7955,-122.3937',
    'https://maps.apple.com/?saddr=37.7,-122.4&daddr=37.7955,-122.3937',
    'https://www.google.com/maps/search/coffee/@37.7955,-122.3937,15z',
    'https://www.google.com/maps/dir/37.7,-122.4/Ferry+Building/@37.7955,-122.3937,15z',
    'https://www.google.com/maps/search/?api=1&query=Ferry+Building',
    'https://maps.google.com/?cid=5728391827364518273',
    // Out of range: swapped numbers are not guessed at.
    'https://maps.google.com/?q=-122.3937,37.7955',
    'https://maps.apple.com/?ll=137.7955,-222.3937',
  ])('has no coordinates to read in %s', (link) => {
    expect(coordinatesFromMapLink(link)).toBeNull();
    expect(isMapLink(link)).toBe(true);
  });

  it('leaves other links alone', () => {
    for (const link of [
      'https://example.com/?q=37.7955,-122.3937',
      'https://www.google.com/search?q=37.7955,-122.3937',
      'https://maps.apple.com.evil.example/?ll=37.7955,-122.3937',
      'not a link',
      '',
    ]) {
      expect(coordinatesFromMapLink(link)).toBeNull();
      expect(isMapLink(link)).toBe(false);
    }
  });
});

describe('parseCoordinates', () => {
  it.each([
    ['37.7955, -122.3937'],
    ['37.7955,-122.3937'],
    ['(37.79550, -122.39370)'],
    ['37.7955 −122.3937'],
    ['37,7955; -122,3937'],
    ['37,7955, -122,3937'],
    ['37,7955 -122,3937'],
    ['37.79550° N, 122.39370° W'],
    ['122.3937° W, 37.7955° N'],
    ['N 37.7955° W 122.3937°'],
    ['37.7955°, -122.3937°'],
    [`37°47'43.8"N 122°23'37.3"W`],
    ['37° 47′ 43.8″ N, 122° 23′ 37.3″ W'],
    ['37º47’43,8”N 122º23’37,3”W'],
    [`N 37°47.730' W 122°23.622'`],
    ['Latitude: 37.7955, Longitude: -122.3937'],
    ['\u202a37.7955, -122.3937\u202c'],
  ])('%s', (text) => {
    const c = parseCoordinates(text);
    expect(c?.latitude).toBeCloseTo(FERRY.latitude, 4);
    expect(c?.longitude).toBeCloseTo(FERRY.longitude, 4);
  });

  it.each([
    '-122.3937, 37.7955', // longitude first
    '95.1234, 12.3456',
    '12.50, 13.99', // prices
    '3, 4',
    '1,234,5,678',
    '1.2.3456, 4.5',
    '37.7955',
    '37.7955, -122.3937, 12',
    '37.7955° N, 122.3937° N',
    `37°61'00"N 122°23'37"W`,
    '+1 415 555 0100',
    '2026-12-01 09:30',
    '192.168.1.1',
    '',
  ])('is not coordinates: %s', (text) => {
    expect(parseCoordinates(text)).toBeNull();
  });
});
