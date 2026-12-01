/**
 * Release plan for signing, notarization and the update feed.
 *
 * The builder config, the after pack hook and the release workflow all read
 * this one file, so they always agree on whether a build is signed.
 * Every decision comes from environment variables. Secrets never live in the
 * repository.
 *
 * Without signing credentials the build stays unsigned, as before, and the
 * plan says so in the build log.
 */

const GITHUB_PUBLISH = {
  provider: 'github',
  owner: 'gitchan-app',
  repo: 'gitchan',
};

const APPLE_ID_VARS = [
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
];
const APPLE_API_KEY_VARS = [
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
];
const AZURE_SIGNING_VARS = [
  'AZURE_TENANT_ID',
  'AZURE_CLIENT_ID',
  'AZURE_CLIENT_SECRET',
  'AZURE_TRUSTED_SIGNING_ENDPOINT',
  'AZURE_TRUSTED_SIGNING_ACCOUNT',
  'AZURE_TRUSTED_SIGNING_PROFILE',
  'WIN_PUBLISHER_NAME',
];

const isSet = (env, name) =>
  typeof env[name] === 'string' && env[name].trim() !== '';

const isTrue = (env, name) =>
  isSet(env, name) && ['1', 'true', 'yes'].includes(env[name].toLowerCase());

const missing = (env, names) => names.filter((name) => !isSet(env, name));

/**
 * Notarization credentials, checked in the same order as the builder reads
 * them, so the plan names the method that will really be used.
 */
function macNotarizeMethod(env, problems) {
  if (isSet(env, 'APPLE_ID') || isSet(env, 'APPLE_APP_SPECIFIC_PASSWORD')) {
    const absent = missing(env, APPLE_ID_VARS);
    if (absent.length > 0) {
      problems.push(`Apple ID notarization also needs ${absent.join(', ')}.`);
      return null;
    }
    return 'apple-id';
  }

  if (APPLE_API_KEY_VARS.some((name) => isSet(env, name))) {
    const absent = missing(env, APPLE_API_KEY_VARS);
    if (absent.length > 0) {
      problems.push(`API key notarization also needs ${absent.join(', ')}.`);
      return null;
    }
    return 'api-key';
  }

  if (isSet(env, 'APPLE_KEYCHAIN_PROFILE')) {
    return 'keychain-profile';
  }

  return null;
}

function macSigningPlan(env = process.env) {
  const problems = [];
  const notes = [];

  let identitySource = null;
  if (isSet(env, 'CSC_LINK')) {
    identitySource = 'CSC_LINK';
    if (!isSet(env, 'CSC_KEY_PASSWORD')) {
      problems.push('CSC_LINK is set but CSC_KEY_PASSWORD is empty.');
    }
  } else if (isSet(env, 'CSC_NAME')) {
    identitySource = 'CSC_NAME';
  }

  const sign = identitySource !== null && problems.length === 0;
  const notarizeMethod = macNotarizeMethod(env, problems);
  const notarize = sign && notarizeMethod !== null;

  if (!sign && identitySource === null) {
    notes.push(
      'No Developer ID certificate (CSC_LINK or CSC_NAME), so the app is not signed or notarized.',
    );
    if (notarizeMethod !== null) {
      notes.push(
        'Notarization credentials are set but ignored without a certificate.',
      );
    }
    if (isTrue(env, 'GITCHAN_REQUIRE_SIGNING')) {
      problems.push(
        'GITCHAN_REQUIRE_SIGNING is on, but there is no signing certificate.',
      );
    }
  }

  if (
    sign &&
    notarizeMethod === null &&
    isTrue(env, 'GITCHAN_REQUIRE_NOTARIZATION')
  ) {
    problems.push(
      'The app would be signed but not notarized. Set notarization credentials.',
    );
  }

  return {
    platform: 'mac',
    sign,
    identitySource,
    notarize,
    notarizeMethod,
    problems,
    notes,
  };
}

function windowsSigningPlan(env = process.env) {
  const problems = [];
  const notes = [];
  const hasCertificate = isSet(env, 'WIN_CSC_LINK');
  const usesAzure = AZURE_SIGNING_VARS.some((name) => isSet(env, name));

  let method = null;
  let azureSignOptions = null;

  if (hasCertificate && usesAzure) {
    problems.push(
      'Both WIN_CSC_LINK and Azure Trusted Signing settings are set. Keep only one.',
    );
  } else if (usesAzure) {
    const absent = missing(env, AZURE_SIGNING_VARS);
    if (absent.length > 0) {
      problems.push(`Azure Trusted Signing also needs ${absent.join(', ')}.`);
    } else {
      method = 'azure-trusted-signing';
      azureSignOptions = {
        endpoint: env.AZURE_TRUSTED_SIGNING_ENDPOINT,
        codeSigningAccountName: env.AZURE_TRUSTED_SIGNING_ACCOUNT,
        certificateProfileName: env.AZURE_TRUSTED_SIGNING_PROFILE,
        publisherName: env.WIN_PUBLISHER_NAME,
      };
    }
  } else if (hasCertificate) {
    if (isSet(env, 'WIN_CSC_KEY_PASSWORD')) {
      method = 'certificate-file';
    } else {
      problems.push('WIN_CSC_LINK is set but WIN_CSC_KEY_PASSWORD is empty.');
    }
  }

  if (method === null && problems.length === 0) {
    notes.push(
      'No Windows signing settings (WIN_CSC_LINK or Azure Trusted Signing), so the installer is not signed.',
    );
    if (isTrue(env, 'GITCHAN_REQUIRE_SIGNING')) {
      problems.push(
        'GITCHAN_REQUIRE_SIGNING is on, but there are no Windows signing settings.',
      );
    }
  }

  return {
    platform: 'win',
    sign: method !== null,
    method,
    azureSignOptions,
    problems,
    notes,
  };
}

/**
 * Where installed apps look for updates. GitHub Releases by default. A company
 * mirror build sets the feed URL variable to an HTTPS folder that holds the
 * latest yml files and the update archives.
 */
function updatePublishConfig(env = process.env) {
  if (!isSet(env, 'GITCHAN_UPDATE_FEED_URL')) {
    return GITHUB_PUBLISH;
  }

  const feedUrl = env.GITCHAN_UPDATE_FEED_URL.trim();
  let parsed;
  try {
    parsed = new URL(feedUrl);
  } catch {
    throw new Error('GITCHAN_UPDATE_FEED_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('GITCHAN_UPDATE_FEED_URL must use https.');
  }

  return { provider: 'generic', url: feedUrl };
}

function describePlan(plan) {
  const lines = [];

  if (plan.platform === 'mac') {
    lines.push(
      plan.sign
        ? `macOS signing: on, identity from ${plan.identitySource}.`
        : 'macOS signing: off.',
    );
    lines.push(
      plan.notarize
        ? `macOS notarization: on, ${plan.notarizeMethod}.`
        : 'macOS notarization: off.',
    );
  } else {
    lines.push(
      plan.sign
        ? `Windows signing: on, ${plan.method}.`
        : 'Windows signing: off.',
    );
  }

  return [...lines, ...plan.notes];
}

function planFor(platform, env) {
  if (platform === 'mac') {
    return macSigningPlan(env);
  }
  if (platform === 'win') {
    return windowsSigningPlan(env);
  }
  throw new Error(`Unknown platform ${platform}. Use mac or win.`);
}

/**
 * Command line use in CI, before packaging. Prints the plan, adds GitHub
 * annotations so an unsigned build is visible on the run page, writes step
 * outputs, and fails when the settings are only half there.
 */
function main(argv = process.argv.slice(2), env = process.env, out = console) {
  const plan = planFor(argv[0], env);
  const inActions = env.GITHUB_ACTIONS === 'true';

  for (const line of describePlan(plan)) {
    out.log(`[release-plan] ${line}`);
  }

  if (inActions && !plan.sign) {
    out.log(
      `::warning title=Unsigned ${plan.platform} build::This build is not signed. See scripts/release-plan.js for the settings it needs.`,
    );
  }

  for (const problem of plan.problems) {
    out.log(inActions ? `::error::${problem}` : `[release-plan] ${problem}`);
  }

  if (inActions && env.GITHUB_OUTPUT) {
    require('node:fs').appendFileSync(
      env.GITHUB_OUTPUT,
      `sign=${plan.sign}\nnotarize=${plan.notarize === true}\n`,
    );
  }

  return plan.problems.length === 0 ? 0 : 1;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2), process.env, console);
}

module.exports = {
  describePlan,
  macSigningPlan,
  main,
  updatePublishConfig,
  windowsSigningPlan,
};
