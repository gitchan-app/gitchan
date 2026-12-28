const { createHash } = require('node:crypto');
const { inspectVrm } = require('./vrm-metadata.cjs');

function verifyVrm(bytes, manifest) {
  if (createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) {
    throw new Error(`VRM hash mismatch: ${manifest.id}`);
  }
  return inspectVrm(bytes);
}

module.exports = { verifyVrm };
