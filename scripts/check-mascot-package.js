const fs = require('node:fs');
const path = require('node:path');
const { extractFile, listPackage } = require('@electron/asar');
const {
  loadRigs,
  manifestFiles,
  readEdition,
  verifyVrm,
} = require('../config/mascot-edition');

// The archive reader splits entry names with the separator of the platform.
function readEntry(archive, name) {
  return extractFile(archive, path.join(...name.split('/')));
}

function filesUnder(directory, prefix = '') {
  if (!fs.existsSync(directory)) {
    return [];
  }
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = `${prefix}${entry.name}`;
    return entry.isDirectory()
      ? filesUnder(path.join(directory, entry.name), `${name}/`)
      : [name];
  });
}

function checkMascotPackage(archive, edition) {
  const files = listPackage(archive).map((file) =>
    file.replaceAll('\\', '/').replace(/^\//, ''),
  );
  const inventory = [
    ...new Set([...files, ...filesUnder(`${archive}.unpacked`)]),
  ];
  const roster = Object.values(loadRigs(edition));
  const expected = new Set(
    roster.flatMap((manifest) =>
      manifestFiles(manifest).map(
        (file) => `assets/mascots/${manifest.id}/${file}`,
      ),
    ),
  );
  const rigAssets = inventory.filter((file) =>
    /^assets\/mascots\/(?!previews\/)[^/]+\/.+/.test(file),
  );

  for (const file of rigAssets) {
    if (!expected.delete(file)) {
      throw new Error(`Unexpected mascot asset in ${edition}: ${file}`);
    }
  }
  if (expected.size) {
    throw new Error(
      `Missing mascot assets in ${edition}: ${[...expected].join(', ')}`,
    );
  }

  const vrmAssets = inventory.filter((file) =>
    /\.(?:vrm|vrma|glb|gltf)$/i.test(file),
  );
  const models = roster.filter((manifest) => manifest.kind === 'vrm');
  const allowedModels = new Set(
    models.map(({ id, model }) => `assets/mascots/${id}/${model}`),
  );
  for (const file of vrmAssets) {
    if (!allowedModels.has(file)) {
      throw new Error(`Unexpected 3D asset: ${file}`);
    }
  }
  for (const model of models) {
    verifyVrm(
      readEntry(archive, `assets/mascots/${model.id}/${model.model}`),
      model,
    );
  }
  const renderers = inventory.filter((file) =>
    /(?:^|\/)mascot-3d-renderer\.js$/.test(file),
  );
  const main = readEntry(archive, 'build/main.js').toString();
  if (
    main.includes('GITCHAN_VRM_DEV_MODEL') ||
    main.includes('GITCHAN_VRM_DEV_FRAME')
  ) {
    throw new Error('Development VRM path in package');
  }
  if (edition === 'company') {
    const forbidden = inventory.filter((file) =>
      /^(?:assets\/live2d(?:\/|$)|assets\/mascots\/previews(?:\/|$))|live2d|cubism|mascot-3d|mascot-puppet|mascot-skill|three-vrm|(?:^|\/)three(?:\/|\.js$)/i.test(
        file,
      ),
    );
    if (forbidden.length) {
      throw new Error(
        `Personal-only renderer artifacts in company package: ${forbidden.join(', ')}`,
      );
    }
    const settings = readEntry(archive, 'build/renderer.js').toString();
    if (
      /Turn off 3D \(low power\)|3D 표시 끄기|mascotLowPower/.test(settings)
    ) {
      throw new Error('3D setting in company package');
    }
  } else if (renderers.length !== 1) {
    throw new Error('Missing personal 3D renderer');
  }
  return {
    edition,
    rigFiles: rigAssets.length,
    vrmModels: vrmAssets.length,
    vrmRenderers: renderers.length,
  };
}

module.exports = { checkMascotPackage };

if (require.main === module) {
  const [archive, requestedEdition] = process.argv.slice(2);
  const result = checkMascotPackage(archive, readEdition(requestedEdition));
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
