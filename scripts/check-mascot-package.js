const { listPackage } = require('@electron/asar');
const {
  loadRigs,
  manifestFiles,
  readEdition,
} = require('../config/mascot-edition');

function checkMascotPackage(archive, edition) {
  const files = listPackage(archive).map((file) =>
    file.replaceAll('\\', '/').replace(/^\//, ''),
  );
  const expected = new Set(
    Object.values(loadRigs(edition)).flatMap((manifest) =>
      manifestFiles(manifest).map(
        (file) => `assets/mascots/${manifest.id}/${file}`,
      ),
    ),
  );
  const rigAssets = files.filter((file) =>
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

  if (edition === 'company') {
    const forbidden = files.filter((file) =>
      /^(?:assets\/live2d(?:\/|$)|assets\/mascots\/previews(?:\/|$))|live2d|cubism/i.test(
        file,
      ),
    );
    if (forbidden.length) {
      throw new Error(
        `Live2D artifacts in company package: ${forbidden.join(', ')}`,
      );
    }
  }
  return { edition, rigFiles: rigAssets.length };
}

module.exports = { checkMascotPackage };

if (require.main === module) {
  const [archive, requestedEdition] = process.argv.slice(2);
  const result = checkMascotPackage(archive, readEdition(requestedEdition));
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
