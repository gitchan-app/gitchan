const { TextDecoder } = require('node:util');

function inspectVrm(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    data.byteLength < 20 ||
    data.getUint32(0, true) !== 0x46546c67 ||
    data.getUint32(4, true) !== 2 ||
    data.getUint32(8, true) !== data.byteLength
  ) {
    throw new Error('Invalid VRM GLB header');
  }

  const length = data.getUint32(12, true);
  const end = 20 + length;
  if (
    length % 4 ||
    end > data.byteLength ||
    data.getUint32(16, true) !== 0x4e4f534a
  ) {
    throw new Error('Invalid VRM JSON chunk');
  }
  if (
    end !== data.byteLength &&
    (end + 8 > data.byteLength ||
      data.getUint32(end + 4, true) !== 0x004e4942 ||
      data.getUint32(end, true) % 4 ||
      end + 8 + data.getUint32(end, true) !== data.byteLength)
  ) {
    throw new Error('Invalid VRM binary chunk');
  }

  const gltf = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(20, end)),
  );
  if (
    gltf.asset?.version !== '2.0' ||
    (gltf.buffers ?? []).some((buffer) => Object.hasOwn(buffer, 'uri')) ||
    (gltf.images ?? []).some(
      (image) =>
        !Number.isInteger(image.bufferView) || Object.hasOwn(image, 'uri'),
    )
  ) {
    throw new Error('VRM must embed all buffers and images');
  }

  const modern = gltf.extensions?.VRMC_vrm;
  const legacy = gltf.extensions?.VRM;
  if (modern && !legacy && modern.specVersion === '1.0' && modern.meta) {
    const meta = modern.meta;
    if (
      meta.allowRedistribution !== true ||
      meta.licenseUrl !== 'https://vrm.dev/licenses/1.0/' ||
      meta.otherLicenseUrl ||
      !['onlyAuthor', 'onlySeparatelyLicensedPerson', 'everyone'].includes(
        meta.avatarPermission ?? 'onlyAuthor',
      ) ||
      !['personalNonProfit', 'personalProfit', 'corporation'].includes(
        meta.commercialUsage ?? 'personalNonProfit',
      ) ||
      ![
        'prohibited',
        'allowModification',
        'allowModificationRedistribution',
      ].includes(meta.modification ?? 'prohibited') ||
      !['required', 'unnecessary'].includes(
        meta.creditNotation ?? 'required',
      ) ||
      typeof meta.name !== 'string' ||
      !Array.isArray(meta.authors) ||
      !meta.authors.length ||
      !meta.authors.every(
        (author) => typeof author === 'string' && author.trim(),
      )
    ) {
      throw new Error('VRM 1.0 redistribution or metadata rejected');
    }
    return {
      version: '1.0',
      avatar: meta.avatarPermission ?? 'onlyAuthor',
      commercial: meta.commercialUsage ?? 'personalNonProfit',
      modification: meta.modification ?? 'prohibited',
      meta,
    };
  }
  if (
    legacy &&
    !modern &&
    [undefined, '0.0', '0.0.0'].includes(legacy.specVersion) &&
    legacy.meta &&
    ['CC0', 'CC_BY', 'CC_BY_SA', 'CC_BY_NC', 'CC_BY_NC_SA'].includes(
      legacy.meta.licenseName,
    ) &&
    ['OnlyAuthor', 'ExplicitlyLicensedPerson', 'Everyone'].includes(
      legacy.meta.allowedUserName,
    ) &&
    ['Allow', 'Disallow'].includes(legacy.meta.commercialUssageName) &&
    !legacy.meta.otherLicenseUrl &&
    !legacy.meta.otherPermissionUrl &&
    typeof legacy.meta.author === 'string'
  ) {
    return {
      version: '0.x',
      avatar: legacy.meta.allowedUserName,
      commercial: legacy.meta.commercialUssageName,
      modification: legacy.meta.licenseName,
      meta: legacy.meta,
    };
  }
  throw new Error('VRM 0.x redistribution or metadata rejected');
}

module.exports = { inspectVrm };
