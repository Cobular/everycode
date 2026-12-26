import { editorRoute } from '@/core';

import { openImport, pendingImportRoute, takePendingImport } from './pendingImport';

const importId = (params: Record<string, string | undefined>) => {
  const route = editorRoute(params);
  return route.kind === 'type' ? route.importId : undefined;
};

it('hands an import to its route once, without its content in the URL', () => {
  const route = pendingImportRoute({ type: 'contact', text: 'BEGIN:VCARD…' });
  expect(route.pathname).toBe('/editor');
  expect(route.params.type).toBe('contact');
  expect(JSON.stringify(route)).not.toContain('VCARD');
  const id = importId(route.params);
  expect(takePendingImport(id)).toEqual({ type: 'contact', text: 'BEGIN:VCARD…' });
  expect(takePendingImport(id)).toBeNull();
});

it('keeps only the newest, and only for its own route', () => {
  const first = pendingImportRoute({ type: 'text', text: 'one' });
  const second = pendingImportRoute({ type: 'text', text: 'two' });
  expect(takePendingImport(importId(first.params))).toBeNull();
  expect(takePendingImport(undefined)).toBeNull();
  expect(takePendingImport(importId(second.params))?.text).toBe('two');
});

it('opens shared text over what was open', () => {
  const router = { push: jest.fn(), replace: jest.fn() };
  openImport(router, 'geo:37.7955,-122.3937');
  openImport(router, 'Hello', { mimeType: 'text/plain', replace: true });
  expect(router.push.mock.calls[0][0].params.type).toBe('location');
  expect(router.replace.mock.calls[0][0].params.type).toBe('text');
});
