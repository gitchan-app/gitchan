import type { Menubar } from 'menubar';

import { EVENTS } from '../shared/events';

const showMessageBoxSyncMock = jest.fn();
const openPathMock = jest.fn();

jest.mock('electron', () => ({
  dialog: {
    showMessageBoxSync: (...a: unknown[]) => showMessageBoxSyncMock(...a),
  },
  shell: { openPath: (...a: unknown[]) => openPathMock(...a) },
}));

jest.mock('electron-log', () => ({
  __esModule: true,
  default: {
    transports: {
      file: { getFile: () => ({ path: '/User/Logs/main.log' }) },
    },
  },
}));

const sendRendererEventMock = jest.fn();
jest.mock('./events', () => ({
  sendRendererEvent: (...a: unknown[]) => sendRendererEventMock(...a),
}));

const resetMascotStateMock = jest.fn();
jest.mock('./mascot', () => ({
  resetMascotState: (...a: unknown[]) => resetMascotStateMock(...a),
}));

const resetWebhookSettingsMock = jest.fn().mockResolvedValue({});
jest.mock('./webhook', () => ({
  resetWebhookSettings: () => resetWebhookSettingsMock(),
}));

import { openLogsDirectory, resetApp } from './utils';

const CANCEL_BUTTON = 0;
const RESET_BUTTON = 1;

describe('main/utils', () => {
  let mb: Menubar;

  beforeEach(() => {
    jest.clearAllMocks();
    mb = {
      window: {},
      app: { quit: jest.fn() },
    } as unknown as Menubar;
  });

  describe('resetApp', () => {
    it('resets the renderer, mascot and webhook before quitting', async () => {
      showMessageBoxSyncMock.mockReturnValue(RESET_BUTTON);

      await resetApp(mb);

      expect(sendRendererEventMock).toHaveBeenCalledWith(mb, EVENTS.RESET_APP);
      expect(resetMascotStateMock).toHaveBeenCalled();
      expect(resetWebhookSettingsMock).toHaveBeenCalled();
      expect(mb.app.quit).toHaveBeenCalled();
    });

    it('does nothing when the user cancels', async () => {
      showMessageBoxSyncMock.mockReturnValue(CANCEL_BUTTON);

      await resetApp(mb);

      expect(sendRendererEventMock).not.toHaveBeenCalled();
      expect(resetMascotStateMock).not.toHaveBeenCalled();
      expect(resetWebhookSettingsMock).not.toHaveBeenCalled();
      expect(mb.app.quit).not.toHaveBeenCalled();
    });
  });

  describe('openLogsDirectory', () => {
    it('opens the directory holding the log file', () => {
      openLogsDirectory();

      expect(openPathMock).toHaveBeenCalledWith('/User/Logs');
    });
  });
});
