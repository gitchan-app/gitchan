const path = require('node:path');
const fs = require('node:fs');

const { checkMascotPackage } = require('./check-mascot-package');
const { readEdition } = require('../config/mascot-edition');

const builderConfig = require('../config/electron-builder');
const {
  describePlan,
  macSigningPlan,
  windowsSigningPlan,
} = require('./release-plan');

const electronLanguages = builderConfig.electronLanguages;
const reportedPlatforms = new Set();

function logAfterPackProgress(msg) {
  // biome-ignore lint/suspicious/noConsole: log notarizing progress
  console.log(`  • [afterPack]: ${msg}`);
}

/**
 * @param {import('electron-builder').AfterPackContext} context
 */
const afterPack = async (context) => {
  logAfterPackProgress('Starting...');

  const appName = context.packager.appInfo.productFilename;
  const appOutDir = context.appOutDir;
  const platform = context.electronPlatformName;

  if (platform === 'darwin') {
    removeUnusedLocales(appOutDir, appName);
  }

  reportSigningPlan(platform);
  const resources =
    platform === 'darwin'
      ? path.join(appOutDir, `${appName}.app`, 'Contents', 'Resources')
      : path.join(appOutDir, 'resources');
  const { edition, rigFiles } = checkMascotPackage(
    path.join(resources, 'app.asar'),
    readEdition(),
  );
  logAfterPackProgress(
    `Verified ${edition} mascot assets. ${rigFiles} rig files.`,
  );

  logAfterPackProgress('Completed');
};

/**
 * Prints the signing plan once per platform, just before signing, and stops
 * the build when the signing settings are only partly set.
 */
const reportSigningPlan = (platform) => {
  if (reportedPlatforms.has(platform)) {
    return;
  }
  reportedPlatforms.add(platform);

  let plan = null;
  if (platform === 'darwin') {
    plan = macSigningPlan(process.env);
  } else if (platform === 'win32') {
    plan = windowsSigningPlan(process.env);
  } else {
    logAfterPackProgress('Linux packages are not signed.');
    return;
  }

  for (const line of describePlan(plan)) {
    logAfterPackProgress(line);
  }

  if (plan.problems.length > 0) {
    throw new Error(
      `Signing settings are incomplete. ${plan.problems.join(' ')}`,
    );
  }
};

/**
 * Removes unused locales for macOS builds.
 * @param {string} appOutDir
 * @param {string} appName
 */
const removeUnusedLocales = (appOutDir, appName) => {
  logAfterPackProgress('removing unused locales');

  const resourcesPath = path.join(
    appOutDir,
    `${appName}.app`,
    'Contents',
    'Frameworks',
    'Electron Framework.framework',
    'Versions',
    'A',
    'Resources',
  );

  // Get all locale directories
  const allLocales = fs
    .readdirSync(resourcesPath)
    .filter((file) => file.endsWith('.lproj'));

  const langLocales = electronLanguages.map((lang) => `${lang}.lproj`);

  // Remove unused locales
  for (const locale of allLocales) {
    if (!langLocales.includes(locale)) {
      const localePath = path.join(resourcesPath, locale);
      fs.rmSync(localePath, { recursive: true });
    }
  }
};

exports.default = afterPack;
