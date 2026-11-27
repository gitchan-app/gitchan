/**
 * Method names exposed by `api.mascot` in `src/preload/index.ts`.
 *
 * Shared by the jsdom mock installed in `jest.setup.ts` and the key-parity test
 * in `src/preload/index.test.ts`, so the test double can never silently drift
 * from the real context bridge API.
 */
export const MASCOT_API_METHOD_NAMES = [
  'notify',
  'setVisible',
  'changeModel',
  'setScale',
  'setBadgeY',
  'setWindowScale',
  'setBadgeCount',
  'syncSettings',
  'resetPosition',
  'onVisibilityChanged',
  'onModelChanged',
] as const;

export type MascotApiMethodName = (typeof MASCOT_API_METHOD_NAMES)[number];

export type MascotApiMock = Record<MascotApiMethodName, jest.Mock>;

export function createMascotApiMock(): MascotApiMock {
  return Object.fromEntries(
    MASCOT_API_METHOD_NAMES.map((name) => [name, jest.fn()]),
  ) as MascotApiMock;
}
