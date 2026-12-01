const {
  macSigningPlan,
  updatePublishConfig,
  windowsSigningPlan,
} = require('../scripts/release-plan');

const macSigning = macSigningPlan(process.env);
const windowsSigning = windowsSigningPlan(process.env);

/**
 * @type {import('electron-builder').Configuration}
 */
const config = {
  productName: 'GitChan',
  appId: 'com.electron.gitchan',
  copyright: 'Copyright © 2025 GitChan',
  asar: true,
  files: [
    'assets/images/*',
    'assets/mascots/*.webp',
    'assets/mascots/previews/*.webp',
    'assets/sounds/*',
    // Only the 7 shipped Live2D models — never package assets/live2d/kesyoban
    // (restricted license), Demo/, or TypeScript/ even if present locally.
    'assets/live2d/Hiyori/**/*',
    'assets/live2d/Haru/**/*',
    'assets/live2d/Mao/**/*',
    'assets/live2d/Natori/**/*',
    'assets/live2d/Mark/**/*',
    'assets/live2d/Rice/**/*',
    'assets/live2d/Wanko/**/*',
    'assets/lib/*',
    'build/**/*',
    'LICENSE',
    'node_modules/**/*',
    'package.json',
  ],
  electronLanguages: ['en'],
  protocols: [
    {
      name: 'GitChan',
      schemes: ['gitchan', 'gitchan-dev'],
    },
  ],
  mac: {
    category: 'public.app-category.developer-tools',
    icon: 'assets/images/app-icon.icns',
    // Signing and notarization follow the release plan. Without a certificate
    // the identity stays null, so the build is unsigned as before. With one,
    // a certificate that cannot be used fails the build instead of falling
    // back to an ad hoc signature.
    ...(macSigning.sign ? {} : { identity: null }),
    forceCodeSigning: macSigning.sign,
    type: 'distribution',
    notarize: macSigning.notarize,
    target: {
      target: 'default',
      arch: ['universal'],
    },
    hardenedRuntime: true,
    entitlements: 'assets/entitlements.mac.plist',
    entitlementsInherit: 'assets/entitlements.mac.plist',
    gatekeeperAssess: false,
  },
  dmg: {
    icon: 'assets/images/app-icon.icns',
    sign: false,
  },
  win: {
    target: 'nsis',
    icon: 'assets/images/app-icon.ico',
    forceCodeSigning: windowsSigning.sign,
    ...(windowsSigning.azureSignOptions
      ? { azureSignOptions: windowsSigning.azureSignOptions }
      : {}),
  },
  nsis: {
    oneClick: false,
  },
  linux: {
    target: ['AppImage', 'deb', 'rpm'],
    category: 'Development',
    maintainer: 'GitChan',
  },
  publish: updatePublishConfig(process.env),
  afterPack: 'scripts/afterPack.js',
};

module.exports = config;
