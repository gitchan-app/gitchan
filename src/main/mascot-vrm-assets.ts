import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { app } from 'electron';

import {
  isVrmManifest,
  MASCOT_EDITION,
  MASCOT_RIGS,
} from '../shared/mascot-rigs';
import { type IVrmManifest, VRM_REACTIONS } from '../shared/mascot-vrm';

import { verifyVrm } from '../../config/verify-vrm.cjs';

export const TRIAL_ID = 'shino-trial';
const sampleDigest =
  '1e177c1a7b14f783a9c48395831db8616260d3bddd4154cb2784b779adca49b5';

export function trialManifest(): IVrmManifest | undefined {
  if (
    process.env.NODE_ENV === 'production' ||
    app.isPackaged ||
    MASCOT_EDITION !== 'personal'
  ) {
    return;
  }
  const model = process.env.GITCHAN_VRM_DEV_MODEL;
  const fallback = process.env.GITCHAN_VRM_DEV_FRAME;
  if (
    !model ||
    !path.isAbsolute(model) ||
    !fallback ||
    !path.isAbsolute(fallback)
  ) {
    return;
  }
  const image = pathToFileURL(fallback).href;
  return {
    id: TRIAL_ID,
    name: 'Sendagaya Shino (development)',
    credit: 'Sendagaya Shino by pixiv Inc. · CC0',
    kind: 'vrm',
    builds: ['personal'],
    license: 'L4',
    model,
    sha256: sampleDigest,
    preview: image,
    size: [200, 450],
    parts: [],
    frames: Object.fromEntries(
      Object.keys(VRM_REACTIONS).map((event) => [event, image]),
    ) as IVrmManifest['frames'],
    reactions: VRM_REACTIONS,
    camera: {
      padding: 0.25,
      bounds: {
        rest: [
          -0.33620387411562935, -7.59205462711184e-5, -0.2013659081139019,
          0.33558594667590436, 1.8394914583379611, 0.1389854548115952,
        ],
        motion: [
          -0.6998112959417253, -7.59205462711184e-5, -0.2013659081139019,
          0.45000788058937324, 1.8774799658271342, 0.19145244024302843,
        ],
      },
    },
    lighting: { ambient: 2, key: 2 },
  };
}

export async function readMascotVrm(id: string) {
  if (MASCOT_EDITION !== 'personal') {
    return null;
  }
  const manifest = id === TRIAL_ID ? trialManifest() : MASCOT_RIGS[id];
  if (!isVrmManifest(manifest)) {
    return null;
  }
  const file =
    id === TRIAL_ID
      ? manifest.model
      : path.join(__dirname, '../assets/mascots', id, manifest.model);
  const details = await stat(file);
  if (!details.isFile() || details.size > 64 * 1024 * 1024) {
    return null;
  }
  const bytes = await readFile(file);
  verifyVrm(bytes, manifest);
  return new Uint8Array(bytes);
}
