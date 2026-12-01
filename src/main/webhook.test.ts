import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { DEFAULT_WEBHOOK_SETTINGS } from '../shared/webhook';

let mockUserDataPath: string;
const mockWriteText = jest.fn(async (_value: string) => undefined);
const mockIsEncryptionAvailable = jest.fn(() => true);
const mockClose = jest.fn();
const mockCloseAllConnections = jest.fn();

jest.mock('electron', () => ({
  app: {
    getPath: () => mockUserDataPath,
    on: jest.fn(),
  },
  clipboard: { writeText: (value: string) => mockWriteText(value) },
  safeStorage: {
    isEncryptionAvailable: () => mockIsEncryptionAvailable(),
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: jest.fn((value: string) => Buffer.from(value, 'utf8')),
    decryptString: jest.fn((value: Buffer) => value.toString('utf8')),
  },
}));

jest.mock('./webhook-receiver', () => ({
  startWebhookReceiver: jest.fn(async () => ({
    listening: true,
    close: mockClose,
    closeAllConnections: mockCloseAllConnections,
  })),
}));

import {
  copyWebhookAddress,
  getWebhookStatus,
  resetWebhookSettings,
  saveWebhookSettings,
} from './webhook';

describe('GitHub webhook settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUserDataPath = fs.mkdtempSync(
      path.join(os.tmpdir(), 'gitchan-webhook-'),
    );
    mockIsEncryptionAvailable.mockReturnValue(true);
  });

  afterEach(async () => {
    await resetWebhookSettings();
    fs.rmdirSync(mockUserDataPath);
  });

  it('validates, saves and copies the running addresses with the same path', async () => {
    const options = {
      enabled: true,
      publicOrigin: 'https://hooks.example.test:8443/',
      route: '/team-a/notifications',
      repository: 'Example/Widgets',
      secret: 'fixture-secret-for-webhooks',
    };

    expect(await copyWebhookAddress('public')).toBe(false);
    expect(
      (await saveWebhookSettings({ ...options, route: '/a?b' })).error,
    ).toBe('invalidRoute');
    expect(
      (
        await saveWebhookSettings({
          ...options,
          publicOrigin: 'https://hooks.example.test/extra',
        })
      ).error,
    ).toBe('invalidAddress');

    const saved = await saveWebhookSettings(options);
    expect(saved.listening).toBe(true);
    expect(saved.hasSecret).toBe(true);
    expect(saved.settings).toEqual({
      enabled: true,
      publicOrigin: 'https://hooks.example.test:8443',
      route: options.route,
      repository: options.repository,
    });
    expect(await copyWebhookAddress('public')).toBe(true);
    expect(mockWriteText).toHaveBeenLastCalledWith(
      'https://hooks.example.test:8443/team-a/notifications',
    );
    expect(await copyWebhookAddress('local')).toBe(true);
    expect(mockWriteText).toHaveBeenLastCalledWith(
      'http://127.0.0.1:38147/team-a/notifications',
    );
    mockWriteText.mockRejectedValueOnce(new Error('clipboard unavailable'));
    expect(await copyWebhookAddress('local')).toBe(false);

    mockIsEncryptionAvailable.mockReturnValue(false);
    expect(
      (
        await saveWebhookSettings({
          ...options,
          route: '/another-path',
          secret: '',
        })
      ).error,
    ).toBe('storage');
    expect((await getWebhookStatus()).settings).toEqual(saved.settings);
  });

  it('clears the saved settings and stops the receiver on reset', async () => {
    await saveWebhookSettings({
      ...DEFAULT_WEBHOOK_SETTINGS,
      enabled: true,
      repository: 'Example/Widgets',
      secret: 'fixture-secret-for-webhooks',
    });
    expect(await resetWebhookSettings()).toMatchObject({
      settings: DEFAULT_WEBHOOK_SETTINGS,
      listening: false,
      hasSecret: false,
    });
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockCloseAllConnections).toHaveBeenCalledTimes(1);
    expect(fs.readdirSync(mockUserDataPath)).toEqual([]);
  });
});
