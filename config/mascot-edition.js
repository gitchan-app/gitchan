const fs = require('node:fs');
const path = require('node:path');

const { verifyVrm } = require('./verify-vrm.cjs');

const root = path.join(__dirname, '../assets/mascots');
const editions = ['personal', 'company'];
const licenses = ['L1', 'L2-draft', 'L3', 'L4', 'live2d-sample'];
const expressions = [
  'idle',
  'blink',
  'tap',
  'pullRequest',
  'review',
  'mention',
  'notification',
  'random',
  'startle',
];
const effects = [
  'duck',
  'squash',
  'jumpShake',
  'wiggle',
  'spinHop',
  'nod',
  'startle',
];
const animations = ['bob', 'orbit', 'pulse', 'scan', 'twitch'];
const puppetLayers = [
  'body',
  'bangs',
  'white',
  'iris',
  'lash',
  'lip',
  'open',
  'oh',
  'joy',
  'spark',
];
const puppetMoves = [
  'rest',
  'pop',
  'nod',
  'sway',
  'bow',
  'cheer',
  'dance',
  'spin',
  'shake',
  'peek',
  'float',
  'cast',
  'idol',
  'tinker',
  'blink',
  'ritual',
  'combo',
  'groove',
  'serve',
  'strike',
];
const puppetSkills = [
  'prism',
  'stage',
  'clockwork',
  'hack',
  'shrine',
  'arcade',
  'grimoire',
  'onair',
  'banquet',
  'superstar',
];
const isImage = (value) =>
  typeof value === 'string' && /^[a-z0-9-]+\.webp$/.test(value);
const isPoint = (value) =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

function validIntroFrames(intro) {
  const frames = Array.isArray(intro) ? intro : [intro];
  return (
    frames.length > 0 &&
    frames.every(
      (frame) =>
        isImage(frame?.image) &&
        Number.isInteger(frame.durationMs) &&
        frame.durationMs > 0,
    ) &&
    frames.reduce((duration, frame) => duration + frame.durationMs, 0) <= 900
  );
}

function manifestFiles(manifest) {
  return [
    'manifest.json',
    ...(manifest.kind === 'vrm' ? [manifest.model] : []),
    ...(manifest.kind === 'puppet' ? Object.values(manifest.layers) : []),
    ...new Set([
      manifest.preview,
      ...Object.values(manifest.frames ?? {}),
      ...Object.values(manifest.introFrames ?? {})
        .flat()
        .map(({ image }) => image),
      ...manifest.parts.flatMap((part) => [
        part.image,
        ...Object.values(part.expressions ?? {}),
      ]),
    ]),
  ];
}

function validPoseRegions({ poseRegions, frames, parts, size }) {
  const poseLayers = parts.filter((part) => part.poseLayer);
  if (!poseRegions) {
    return poseLayers.length === 0;
  }
  const [layer] = poseLayers;
  const events = expressions.filter((key) => key !== 'idle' && key !== 'blink');
  if (frames?.idleStretch) {
    events.push('idleStretch');
  }
  return (
    poseLayers.length === 1 &&
    layer.origin.every((value) => value === 0) &&
    layer.pivot.every((value) => value === 0) &&
    !layer.sway &&
    Object.keys(layer.animations ?? {}).length === 0 &&
    Object.keys(poseRegions).length === events.length &&
    events.every((key) => {
      const region = poseRegions[key];
      return (
        isImage(frames?.[key]) &&
        typeof region?.subject === 'string' &&
        region.subject.trim().length > 0 &&
        Array.isArray(region.bounds) &&
        region.bounds.length > 0 &&
        region.bounds.every(
          (box) =>
            Array.isArray(box) &&
            box.length === 4 &&
            box.every(Number.isInteger) &&
            box[0] >= 0 &&
            box[1] >= 0 &&
            box[0] < box[2] &&
            box[1] < box[3] &&
            box[2] <= size[0] &&
            box[3] <= size[1],
        )
      );
    })
  );
}

function validateVrm(directory, manifest) {
  const { model, sha256, reactions, camera, lighting, credit } = manifest;
  const { rest, motion } = camera?.bounds ?? {};
  const isBox = (box) =>
    Array.isArray(box) &&
    box.length === 6 &&
    box.every(Number.isFinite) &&
    [0, 1, 2].every((axis) => box[axis] < box[axis + 3]);
  const valid =
    manifest.size?.[0] * 450 === manifest.size?.[1] * 200 &&
    isBox(rest) &&
    isBox(motion) &&
    [0, 1, 2].every(
      (axis) =>
        motion[axis] <= rest[axis] && motion[axis + 3] >= rest[axis + 3],
    ) &&
    manifest.builds?.length === 1 &&
    manifest.builds[0] === 'personal' &&
    ['L3', 'L4'].includes(manifest.license) &&
    typeof credit === 'string' &&
    credit.trim() &&
    typeof model === 'string' &&
    /^[a-z0-9-]+\.vrm$/.test(model) &&
    typeof sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(sha256) &&
    Number.isFinite(camera?.padding) &&
    camera.padding >= 0.05 &&
    camera.padding <= 0.4 &&
    [lighting?.ambient, lighting?.key].every(
      (value) => Number.isFinite(value) && value >= 0 && value <= 8,
    ) &&
    expressions.every((event) => isImage(manifest.frames?.[event])) &&
    expressions.every((event) => Object.hasOwn(reactions ?? {}, event)) &&
    Object.entries(reactions ?? {}).every(
      ([event, reaction]) =>
        (expressions.includes(event) || event === 'rightClick') &&
        [
          null,
          'happy',
          'angry',
          'sad',
          'relaxed',
          'surprised',
          'blink',
          'aa',
        ].includes(reaction?.expression) &&
        (reaction.name === undefined ||
          (typeof reaction.name === 'string' && reaction.name.trim())) &&
        ['rest', 'nod', 'wave', 'lean', 'raiseHand'].includes(reaction.pose),
    );
  if (!valid) {
    throw new Error(`Invalid VRM manifest: ${manifest.id}`);
  }
  const file = path.join(directory, model);
  const details = fs.lstatSync(file);
  if (!details.isFile() || details.size > 64 * 1024 * 1024) {
    throw new Error(`Invalid VRM model file: ${manifest.id}`);
  }
  verifyVrm(fs.readFileSync(file), manifest);
}

function validatePuppet(manifest) {
  const { layers, puppet, camera, reactions, frames, builds, skill, taps } =
    manifest;
  const isReaction = (reaction) =>
    puppetMoves.includes(reaction?.pose) &&
    [undefined, 'spark', 'skill'].includes(reaction.effect);
  const { rest, motion } = camera?.bounds ?? {};
  const valid =
    manifest.size?.[0] * 450 === manifest.size?.[1] * 200 &&
    builds.length === 1 &&
    builds[0] === 'personal' &&
    puppetLayers.every((layer) => isImage(layers?.[layer])) &&
    Object.keys(layers).length === puppetLayers.length &&
    [rest, motion].every(
      (box) => box?.length === 6 && box.every(Number.isFinite),
    ) &&
    Number.isFinite(camera.padding) &&
    puppet?.eyes?.length === 2 &&
    puppet.sways?.length === 4 &&
    puppetSkills.includes(skill?.name) &&
    isPoint(skill.source) &&
    skill.colors?.length === 3 &&
    skill.colors.every((color) => /^#[0-9a-f]{6}$/.test(color)) &&
    taps?.length > 0 &&
    taps.every(isReaction) &&
    isPoint(puppet.size) &&
    [
      puppet.feet,
      puppet.mouth?.least,
      puppet.skirt?.top,
      puppet.skirt?.hem,
      puppet.skirt?.still,
      puppet.skirt?.sway,
    ].every(Number.isFinite) &&
    expressions.every(
      (event) => isImage(frames?.[event]) && isReaction(reactions?.[event]),
    );
  if (!valid) {
    throw new Error(`Invalid puppet manifest: ${manifest.id}`);
  }
}

function loadManifest(directory) {
  const id = path.basename(directory);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'),
  );
  const valid =
    /^[a-z][a-z0-9-]*$/.test(id) &&
    manifest.id === id &&
    typeof manifest.name === 'string' &&
    licenses.includes(manifest.license) &&
    Array.isArray(manifest.builds) &&
    manifest.builds.length > 0 &&
    new Set(manifest.builds).size === manifest.builds.length &&
    manifest.builds.every((edition) => editions.includes(edition)) &&
    !(
      manifest.builds.includes('company') &&
      ['L2-draft', 'live2d-sample'].includes(manifest.license)
    ) &&
    Object.entries(manifest.motions ?? {}).every(
      ([key, effect]) => expressions.includes(key) && effects.includes(effect),
    ) &&
    (manifest.idleStretch === undefined
      ? manifest.frames?.idleStretch === undefined
      : manifest.idleStretch === true &&
        Boolean(manifest.poseRegions) &&
        isImage(manifest.frames?.idleStretch)) &&
    Object.entries(manifest.frames ?? {}).every(
      ([key, file]) =>
        (expressions.includes(key) ||
          key === 'idleStretch' ||
          (['vrm', 'puppet'].includes(manifest.kind) &&
            key === 'rightClick')) &&
        isImage(file),
    ) &&
    Object.entries(manifest.introFrames ?? {}).every(
      ([key, intro]) =>
        key !== 'idle' &&
        key !== 'blink' &&
        isImage(manifest.frames?.[key]) &&
        validIntroFrames(intro),
    ) &&
    isImage(manifest.preview) &&
    isPoint(manifest.size) &&
    manifest.size.every((value) => value > 0) &&
    Array.isArray(manifest.parts) &&
    (manifest.parts.length > 0 || ['vrm', 'puppet'].includes(manifest.kind)) &&
    manifest.parts.every(
      (part) =>
        isImage(part.image) &&
        isPoint(part.origin) &&
        isPoint(part.pivot) &&
        Number.isFinite(part.order) &&
        (part.poseLayer === undefined || typeof part.poseLayer === 'boolean') &&
        (part.overFrame === undefined || typeof part.overFrame === 'boolean') &&
        (part.sway === undefined ||
          (Number.isFinite(part.sway) && Math.abs(part.sway) <= 0.2)) &&
        Object.entries(part.animations ?? {}).every(
          ([key, animation]) =>
            expressions.includes(key) && animations.includes(animation),
        ) &&
        Object.entries(part.expressions ?? {}).every(
          ([key, value]) => expressions.includes(key) && isImage(value),
        ),
    ) &&
    new Set(manifest.parts.map((part) => part.order)).size ===
      manifest.parts.length &&
    validPoseRegions(manifest);

  if (!valid) {
    throw new Error(`Invalid mascot manifest: ${id}`);
  }
  if (manifest.kind === 'vrm') {
    validateVrm(directory, manifest);
  } else if (manifest.kind === 'puppet') {
    validatePuppet(manifest);
  } else if (manifest.kind !== undefined && manifest.kind !== 'illustration') {
    throw new Error(`Unknown mascot kind: ${id}`);
  }
  for (const file of manifestFiles(manifest)) {
    if (!fs.statSync(path.join(directory, file)).isFile()) {
      throw new Error(`Invalid mascot asset: ${id}/${file}`);
    }
  }
  return manifest;
}

function readEdition(value = process.env.GITCHAN_EDITION ?? 'personal') {
  if (!editions.includes(value)) {
    throw new Error(`Unknown GitChan edition: ${value}`);
  }
  return value;
}

function loadRigs(edition) {
  return Object.fromEntries(
    fs
      .readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'previews')
      .map((entry) => loadManifest(path.join(root, entry.name)))
      .filter(
        (manifest) =>
          manifest.builds.includes(edition) &&
          (manifest.kind !== 'vrm' || edition === 'personal'),
      )
      .map((manifest) => [manifest.id, manifest]),
  );
}

module.exports = {
  loadManifest,
  loadRigs,
  manifestFiles,
  readEdition,
  verifyVrm,
};
