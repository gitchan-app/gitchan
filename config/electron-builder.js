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
    // Unsigned by default. CI passes -c.mac.identity=null explicitly.
    // To sign locally, set CSC_NAME (keychain identity) or CSC_LINK (.p12 path).
    identity: null,
    type: 'distribution',
    notarize: false, // Handle notarization in afterSign.js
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
  },
  nsis: {
    oneClick: false,
  },
  linux: {
    target: ['AppImage', 'deb', 'rpm'],
    category: 'Development',
    maintainer: 'GitChan',
  },
  publish: {
    provider: 'github',
    owner: 'gitchan-app',
    repo: 'gitchan',
  },
  afterSign: 'scripts/afterSign.js',
  afterPack: 'scripts/afterPack.js',
};

module.exports = config;
