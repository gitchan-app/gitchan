import fs from 'node:fs';
import path from 'node:path';

import { dialog, type MessageBoxOptions, shell } from 'electron';
import log from 'electron-log';
import {
  autoUpdater,
  type UpdateCheckResult,
  type UpdateInfo,
} from 'electron-updater';
import type { Menubar } from 'menubar';

import { APPLICATION } from '../shared/constants';
import { logError, logInfo, logWarn } from '../shared/logger';
import { MASCOT_EDITION } from '../shared/mascot-rigs';

import type MenuBuilder from './menu';
import {
  checkMacSignature,
  decideUpdateMode,
  loadUpdatePolicy,
  type MacSignature,
  macAppBundlePath,
  type UpdateMode,
  type UpdatePolicy,
} from './update-policy';

/**
 * Errors that only mean there is no release to update to yet. Every GitChan
 * release so far is a pre release, and the stable channel ignores those.
 */
const NO_PUBLISHED_RELEASE_CODES = [
  'ERR_UPDATER_LATEST_VERSION_NOT_FOUND',
  'ERR_UPDATER_NO_PUBLISHED_VERSIONS',
];

export function isNoPublishedReleaseError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' && NO_PUBLISHED_RELEASE_CODES.includes(code);
}

export interface AppUpdaterDeps {
  platform: NodeJS.Platform;
  loadPolicy: () => UpdatePolicy;
  checkMacSignature: () => Promise<MacSignature>;
}

type CheckTrigger = 'launch' | 'schedule' | 'menu';

/**
 * Updater class for handling application updates.
 *
 * Supports scheduled and manual updates for all platforms.
 *
 * Documentation: https://www.electron.build/auto-update
 *
 * NOTE: previously used update-electron-app (Squirrel-focused, no Linux + NSIS). electron-updater gives cross-platform support.
 * Caller guarantees app is ready before initialize() is invoked.
 *
 * The update policy decides the mode. A macOS build without a Developer ID
 * signature only tells the user about new versions, because macOS cannot
 * install an update into it.
 */
export default class AppUpdater {
  private readonly menubar: Menubar;
  private readonly menuBuilder: MenuBuilder;
  private readonly deps: AppUpdaterDeps;
  private started = false;
  private mode: UpdateMode = 'off';
  private policy?: UpdatePolicy;
  private noUpdateMessageTimeout?: NodeJS.Timeout;

  constructor(
    menubar: Menubar,
    menuBuilder: MenuBuilder,
    deps: Partial<AppUpdaterDeps> = {},
  ) {
    this.menubar = menubar;
    this.menuBuilder = menuBuilder;
    this.deps = {
      platform: process.platform,
      loadPolicy: () =>
        loadUpdatePolicy({
          platform: this.deps.platform,
          env: process.env,
          userDataPath: this.menubar.app.getPath('userData'),
          ...(MASCOT_EDITION === 'company'
            ? { company: { packagedFeedUrl: this.readPackagedFeedUrl() } }
            : {}),
        }),
      checkMacSignature: () =>
        checkMacSignature(macAppBundlePath(this.menubar.app.getPath('exe'))),
      ...deps,
    };
    autoUpdater.logger = log;
  }

  async start(): Promise<void> {
    if (this.started) {
      return; // idempotent
    }

    if (!this.menubar.app.isPackaged) {
      logInfo(
        'app updater',
        'Skipping updater since app is in development mode',
      );
      return;
    }

    this.started = true;

    const policy = this.deps.loadPolicy();
    this.policy = policy;
    for (const warning of policy.warnings) {
      logWarn('app updater', warning);
    }

    const macSignature =
      this.deps.platform === 'darwin'
        ? await this.deps.checkMacSignature()
        : null;
    this.mode = decideUpdateMode(policy, this.deps.platform, macSignature);
    this.logMode(policy);

    if (MASCOT_EDITION === 'company') {
      this.menuBuilder.setCheckForUpdatesMenuVisibility(this.mode !== 'off');
    }

    this.menuBuilder.setCheckForUpdatesHandler(() => {
      void this.checkFromMenu();
    });

    if (this.mode === 'off') {
      return;
    }

    this.configureAutoUpdater(policy);
    this.registerListeners();
    await this.runCheck('launch');
    this.schedulePeriodicChecks();
  }

  private readPackagedFeedUrl(): unknown {
    try {
      const metadata = JSON.parse(
        fs.readFileSync(
          path.join(this.menubar.app.getAppPath(), 'package.json'),
          'utf8',
        ),
      );
      return metadata.gitchanUpdateFeedUrl;
    } catch {
      return undefined;
    }
  }

  private logMode(policy: UpdatePolicy) {
    const feed = policy.feedUrl ?? 'GitHub Releases';

    if (this.mode === 'off') {
      logInfo(
        'app updater',
        `Automatic updates are off, set by ${policy.decidedBy}`,
      );
      return;
    }

    if (this.mode === 'notify') {
      logInfo(
        'app updater',
        `This macOS app has no Developer ID signature, so updates are only announced, never downloaded or installed (channel ${policy.channel}, feed ${feed})`,
      );
      return;
    }

    logInfo(
      'app updater',
      `Automatic updates are on (channel ${policy.channel}, feed ${feed})`,
    );
  }

  private configureAutoUpdater(policy: UpdatePolicy) {
    autoUpdater.allowPrerelease = policy.channel === 'prerelease';

    if (policy.feedUrl) {
      if (MASCOT_EDITION === 'company') {
        const mirrorOrigin = new URL(policy.feedUrl).origin;
        // This session is dedicated to updater requests, including redirects and downloads.
        autoUpdater.netSession.webRequest.onBeforeRequest(
          (details, callback) => {
            const cancel = new URL(details.url).origin !== mirrorOrigin;
            if (cancel) {
              logWarn(
                'app updater',
                'Blocked request outside the company update mirror',
              );
            }
            callback({ cancel });
          },
        );
      }
      autoUpdater.setFeedURL({ provider: 'generic', url: policy.feedUrl });
    }

    if (this.mode === 'notify') {
      autoUpdater.autoDownload = false;
      autoUpdater.autoInstallOnAppQuit = false;
    }
  }

  private registerListeners() {
    autoUpdater.on('checking-for-update', () => {
      logInfo('auto updater', 'Checking for update');
      this.menuBuilder.setCheckForUpdatesMenuEnabled(false);
      this.menuBuilder.setNoUpdateAvailableMenuVisibility(false);

      // Clear any existing timeout when starting a new check
      this.clearNoUpdateTimeout();
    });

    autoUpdater.on('update-available', (info?: UpdateInfo) => {
      logInfo('auto updater', 'Update available');
      this.menuBuilder.setUpdateAvailableMenuVisibility(true);

      if (this.mode === 'notify') {
        this.setTooltipWithStatus(
          'A new version is available on the download page',
        );
        this.menuBuilder.setCheckForUpdatesMenuEnabled(true);
        this.menuBuilder.setUpdateAvailableHandler(() =>
          this.showDownloadDialog(info?.version),
        );
        return;
      }

      this.setTooltipWithStatus('A new update is available');
    });

    autoUpdater.on('download-progress', (progressObj) => {
      this.setTooltipWithStatus(
        `Downloading update: ${progressObj.percent.toFixed(2)}%`,
      );
    });

    autoUpdater.on('update-downloaded', (event) => {
      logInfo('auto updater', 'Update downloaded');
      this.setTooltipWithStatus('A new update is ready to install');
      this.menuBuilder.setUpdateAvailableMenuVisibility(false);
      this.menuBuilder.setUpdateReadyForInstallMenuVisibility(true);
      this.showUpdateReadyDialog(event.releaseName);
    });

    autoUpdater.on('update-not-available', () => {
      logInfo('auto updater', 'Update not available');
      this.showNoUpdateAvailable();
    });

    autoUpdater.on('update-cancelled', () => {
      logInfo('auto updater', 'Update cancelled');
      this.resetState();
    });

    autoUpdater.on('error', (err) => {
      if (isNoPublishedReleaseError(err)) {
        logInfo(
          'auto updater',
          `No release is available on the ${this.policy?.channel ?? 'stable'} channel, so there is no update to offer. The stable channel only follows the release marked Latest.`,
        );
        this.showNoUpdateAvailable();
        return;
      }

      logError('auto updater', 'Error checking for update', err);
      this.resetState();
    });
  }

  private async runCheck(
    trigger: CheckTrigger,
  ): Promise<UpdateCheckResult | null> {
    logInfo('app updater', `Checking for updates (${trigger})`);

    try {
      const result =
        this.mode === 'auto'
          ? await autoUpdater.checkForUpdatesAndNotify()
          : await autoUpdater.checkForUpdates();
      return result ?? null;
    } catch (e) {
      // The error listener has already handled releases that do not exist.
      if (!isNoPublishedReleaseError(e)) {
        logError(
          'auto updater',
          `Update check failed (${trigger})`,
          e as Error,
        );
      }
      return null;
    }
  }

  private async checkFromMenu() {
    if (this.mode === 'off') {
      this.showUpdatesOffDialog();
      return;
    }

    const result = await this.runCheck('menu');
    if (this.mode === 'notify' && result?.isUpdateAvailable) {
      this.showDownloadDialog(result.updateInfo.version);
    }
  }

  private schedulePeriodicChecks() {
    setInterval(() => {
      void this.runCheck('schedule');
    }, APPLICATION.UPDATE_CHECK_INTERVAL_MS);
  }

  private setTooltipWithStatus(status: string) {
    this.menubar.tray.setToolTip(`${APPLICATION.NAME}\n${status}`);
  }

  private clearNoUpdateTimeout() {
    if (this.noUpdateMessageTimeout) {
      clearTimeout(this.noUpdateMessageTimeout);
      this.noUpdateMessageTimeout = undefined;
    }
  }

  private showNoUpdateAvailable() {
    this.menuBuilder.setCheckForUpdatesMenuEnabled(true);
    this.menuBuilder.setNoUpdateAvailableMenuVisibility(true);
    this.menuBuilder.setUpdateAvailableMenuVisibility(false);
    this.menuBuilder.setUpdateReadyForInstallMenuVisibility(false);

    // Hide the no updates message again after a while
    this.clearNoUpdateTimeout();
    this.noUpdateMessageTimeout = setTimeout(() => {
      this.menuBuilder.setNoUpdateAvailableMenuVisibility(false);
    }, APPLICATION.UPDATE_NOT_AVAILABLE_DISPLAY_MS);
  }

  private resetState() {
    this.menubar.tray.setToolTip(APPLICATION.NAME);
    this.menuBuilder.setCheckForUpdatesMenuEnabled(true);
    this.menuBuilder.setNoUpdateAvailableMenuVisibility(false);
    this.menuBuilder.setUpdateAvailableMenuVisibility(false);
    this.menuBuilder.setUpdateReadyForInstallMenuVisibility(false);

    // Clear any pending timeout
    this.clearNoUpdateTimeout();
  }

  private openDownloadPage() {
    shell.openExternal(this.policy?.downloadPageUrl ?? APPLICATION.WEBSITE);
  }

  private showDownloadDialog(version?: string) {
    const dialogOpts: MessageBoxOptions = {
      type: 'info',
      buttons: ['Open download page', 'Later'],
      defaultId: 0,
      cancelId: 1,
      title: 'Update available',
      message: version
        ? `${APPLICATION.NAME} ${version} is available`
        : `A new version of ${APPLICATION.NAME} is available`,
      detail: `This copy of ${APPLICATION.NAME} is not signed with a Developer ID, so it cannot install updates by itself. Download the new version and replace the app in your Applications folder.`,
    };

    dialog.showMessageBox(dialogOpts).then((returnValue) => {
      if (returnValue.response === 0) {
        this.openDownloadPage();
      }
    });
  }

  private showUpdatesOffDialog() {
    const dialogOpts: MessageBoxOptions = {
      type: 'info',
      buttons: ['Open download page', 'Close'],
      defaultId: 1,
      cancelId: 1,
      title: 'Updates are off',
      message: 'Automatic updates are turned off',
      detail: `Set by ${this.policy?.decidedBy ?? 'the update policy'}. ${APPLICATION.NAME} does not check for new versions. Ask whoever manages this computer, or get a new version from the download page.`,
    };

    dialog.showMessageBox(dialogOpts).then((returnValue) => {
      if (returnValue.response === 0) {
        this.openDownloadPage();
      }
    });
  }

  private showUpdateReadyDialog(releaseName: string) {
    const dialogOpts: MessageBoxOptions = {
      type: 'info',
      buttons: ['Restart', 'Later'],
      title: 'Application Update',
      message: `${APPLICATION.NAME} ${releaseName} has been downloaded`,
      detail:
        'Restart to apply the update. You can also restart later from the tray menu.',
    };

    dialog.showMessageBox(dialogOpts).then((returnValue) => {
      if (returnValue.response === 0) {
        autoUpdater.quitAndInstall();
      }
    });
  }
}
