import { Menu, MenuItem, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { Menubar } from 'menubar';

import {
  APPLICATION,
  DEFAULT_MASCOT_MODEL,
  MASCOT_MODELS,
  type MascotModelId,
} from '../shared/constants';
import { MASCOT_EDITION } from '../shared/mascot-rigs';
import { isMacOS } from '../shared/platform';

import { setMascotModel, setMascotVisible } from './mascot';
import { openLogsDirectory, resetApp, takeScreenshot } from './utils';

export default class MenuBuilder {
  private readonly checkForUpdatesMenuItem: MenuItem;
  private readonly noUpdateAvailableMenuItem: MenuItem;
  private readonly updateAvailableMenuItem: MenuItem;
  private readonly updateReadyForInstallMenuItem: MenuItem;
  private readonly showMascotMenuItem: MenuItem;
  private readonly mascotCharacterMenuItem: MenuItem;
  private readonly mascotModelMenuItems: Map<MascotModelId, MenuItem>;

  private readonly menubar: Menubar;

  // The updater replaces these once it knows the update policy.
  private checkForUpdatesHandler: () => void = () => {
    autoUpdater.checkForUpdatesAndNotify();
  };
  private updateAvailableHandler?: () => void;

  constructor(menubar: Menubar) {
    this.menubar = menubar;

    this.checkForUpdatesMenuItem = new MenuItem({
      label: 'Check for updates',
      enabled: true,
      visible: MASCOT_EDITION === 'personal',
      click: () => {
        this.checkForUpdatesHandler();
      },
    });

    this.noUpdateAvailableMenuItem = new MenuItem({
      label: 'No updates available',
      enabled: false,
      visible: false,
    });

    this.updateAvailableMenuItem = new MenuItem({
      label: 'An update is available',
      enabled: false,
      visible: false,
      click: () => {
        this.updateAvailableHandler?.();
      },
    });

    this.updateReadyForInstallMenuItem = new MenuItem({
      label: 'Restart to install update',
      enabled: true,
      visible: false,
      click: () => {
        autoUpdater.quitAndInstall();
      },
    });

    // Electron toggles `checked` before firing `click` for checkbox items.
    this.showMascotMenuItem = new MenuItem({
      label: 'Show mascot',
      type: 'checkbox',
      checked: true,
      click: (menuItem) => {
        setMascotVisible(menuItem.checked, { notifyRenderer: true });
      },
    });

    this.mascotModelMenuItems = new Map(
      Object.values(MASCOT_MODELS).map((mascotModel) => [
        mascotModel.id,
        new MenuItem({
          label: mascotModel.name,
          type: 'radio',
          checked: mascotModel.id === DEFAULT_MASCOT_MODEL,
          click: () => {
            setMascotModel(mascotModel.id, { notifyRenderer: true });
          },
        }),
      ]),
    );

    this.mascotCharacterMenuItem = new MenuItem({
      label: 'Character',
      submenu: Menu.buildFromTemplate([...this.mascotModelMenuItems.values()]),
    });
  }

  buildMenu(): Menu {
    const contextMenu = Menu.buildFromTemplate([
      this.checkForUpdatesMenuItem,
      this.noUpdateAvailableMenuItem,
      this.updateAvailableMenuItem,
      this.updateReadyForInstallMenuItem,
      { type: 'separator' },
      {
        label: 'Developer',
        submenu: [
          {
            role: 'reload',
            accelerator: 'CommandOrControl+R',
          },
          {
            role: 'toggleDevTools',
            accelerator: isMacOS() ? 'Alt+Cmd+I' : 'Ctrl+Shift+I',
          },
          {
            label: 'Take Screenshot',
            accelerator: 'CommandOrControl+S',
            click: () => takeScreenshot(this.menubar),
          },
          {
            label: 'View Application Logs',
            click: () => openLogsDirectory(),
          },
          {
            label: 'Visit Repository',
            click: () => {
              shell.openExternal(`https://github.com/${APPLICATION.REPO_SLUG}`);
            },
          },
          {
            label: `Reset ${APPLICATION.NAME}`,
            click: () => {
              resetApp(this.menubar);
            },
          },
        ],
      },
      { type: 'separator' },
      this.showMascotMenuItem,
      this.mascotCharacterMenuItem,
      { type: 'separator' },
      {
        label: 'Visit Website',
        click: () => {
          shell.openExternal(APPLICATION.WEBSITE);
        },
      },
      {
        label: `Quit ${APPLICATION.NAME}`,
        accelerator: 'CommandOrControl+Q',
        click: () => {
          this.menubar.app.quit();
        },
      },
    ]);

    return contextMenu;
  }

  setCheckForUpdatesMenuVisibility(isVisible: boolean) {
    this.checkForUpdatesMenuItem.visible = isVisible;
  }

  setCheckForUpdatesMenuEnabled(enabled: boolean) {
    this.checkForUpdatesMenuItem.enabled = enabled;
  }

  setNoUpdateAvailableMenuVisibility(isVisible: boolean) {
    this.noUpdateAvailableMenuItem.visible = isVisible;
  }

  setUpdateAvailableMenuVisibility(isVisible: boolean) {
    this.updateAvailableMenuItem.visible = isVisible;
  }

  setUpdateReadyForInstallMenuVisibility(isVisible: boolean) {
    this.updateReadyForInstallMenuItem.visible = isVisible;
  }

  setCheckForUpdatesHandler(handler: () => void) {
    this.checkForUpdatesHandler = handler;
  }

  /** A handler makes the update available item clickable. */
  setUpdateAvailableHandler(handler?: () => void) {
    this.updateAvailableHandler = handler;
    this.updateAvailableMenuItem.enabled = handler !== undefined;
  }

  /** Keep the tray checkbox in sync when visibility changes elsewhere. */
  setMascotVisibleChecked(isVisible: boolean) {
    this.showMascotMenuItem.checked = isVisible;
  }

  /** Keep the tray radio group in sync when the model changes elsewhere. */
  setMascotModelChecked(modelId: string) {
    const item = this.mascotModelMenuItems.get(modelId as MascotModelId);
    if (item) {
      item.checked = true;
    }
  }

  isUpdateAvailable() {
    return (
      this.updateAvailableMenuItem.visible ||
      this.updateReadyForInstallMenuItem.visible
    );
  }
}
