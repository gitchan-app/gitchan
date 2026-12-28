const { companyUpdateFeed } = require('../scripts/company-update-feed.cjs');
const {
  macSigningPlan,
  updatePublishConfig,
  windowsSigningPlan,
} = require('../scripts/release-plan');

const macSigning = macSigningPlan(process.env);
const windowsSigning = windowsSigningPlan(process.env);
const { loadRigs, manifestFiles, readEdition } = require('./mascot-edition');

const edition = readEdition();
const company = edition === 'company';
const companyMirror = companyUpdateFeed(process.env.GITCHAN_UPDATE_FEED_URL);
const publish = company
  ? companyMirror && { provider: 'generic', url: companyMirror.href }
  : updatePublishConfig(process.env);
const rigFiles = Object.values(loadRigs(edition)).flatMap((manifest) =>
  manifestFiles(manifest).map(
    (file) => `assets/mascots/${manifest.id}/${file}`,
  ),
);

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
    'assets/sounds/*',
    'assets/lib/pixi.v6.min.js',
    ...rigFiles,
    ...(company
      ? [{ from: 'build-company', to: 'build' }]
      : [
          'assets/mascots/previews/*.webp',
          'assets/live2d/Hiyori/**/*',
          'assets/live2d/Haru/**/*',
          'assets/live2d/Mao/**/*',
          'assets/live2d/Mark/**/*',
          'assets/live2d/Rice/**/*',
          'assets/live2d/Wanko/**/*',
          'assets/lib/live2dcubismcore.min.js',
          'assets/lib/pixi-live2d-display-cubism4.min.js',
          'build/**/*',
        ]),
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
    // the build gets an ad hoc signature. It names no developer, but it seals
    // the app, and macOS calls an app with a broken seal damaged. With one, a
    // certificate that cannot be used fails the build instead of falling back
    // to an ad hoc signature.
    ...(macSigning.sign ? {} : { identity: '-' }),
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
  publish,
  ...(company && companyMirror
    ? { extraMetadata: { gitchanUpdateFeedUrl: companyMirror.href } }
    : {}),
  afterPack: 'scripts/afterPack.js',
};

module.exports = config;
