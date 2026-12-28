import type { Box3 } from 'three';

import type { VrmPose } from '../shared/mascot-vrm';

const IDLE_SWAY = 0.025;
const SHOULDER_WAVE = 0.08;
const ELBOW_WAVE = 0.3;
const POSE_STEPS = 8;

export function vrmPoseAngles(
  pose: VrmPose,
  strength: number,
  sway: number,
  wave: number,
) {
  return {
    headX: pose === 'nod' ? 0.24 * strength : 0,
    spineZ: pose === 'lean' ? 0.14 * strength : IDLE_SWAY * sway,
    leftArmZ: -1.19,
    rightArmZ:
      1.19 -
      (pose === 'wave'
        ? (1.05 + SHOULDER_WAVE * wave) * strength
        : pose === 'raiseHand'
          ? 0.87 * strength
          : 0),
    rightArmX: pose === 'raiseHand' ? -0.55 * strength : 0,
    rightElbowZ:
      pose === 'wave'
        ? -(1.3 + ELBOW_WAVE * wave) * strength
        : pose === 'raiseHand'
          ? -1.25 * strength
          : 0,
    // Turn the palm toward the viewer while the hand is up.
    rightHandX: pose === 'wave' || pose === 'raiseHand' ? -1.5 * strength : 0,
  };
}

export function measureVrmBounds(
  poses: Iterable<VrmPose>,
  measure: (angles: ReturnType<typeof vrmPoseAngles>) => Box3,
) {
  const restAngles = vrmPoseAngles('rest', 0, 0, 0);
  const rest = measure(restAngles).clone();
  const motion = rest.clone();
  for (const sway of [-1, 1]) {
    motion.union(measure(vrmPoseAngles('rest', 0, sway, 0)));
    for (const pose of new Set(poses)) {
      if (pose === 'rest') {
        continue;
      }
      // Rotating limbs can extend farther at intermediate angles.
      for (let step = 1; step <= POSE_STEPS; step++) {
        const strength = step / POSE_STEPS;
        motion.union(measure(vrmPoseAngles(pose, strength, sway, -1)));
        if (pose === 'wave') {
          motion.union(measure(vrmPoseAngles(pose, strength, sway, 1)));
        }
      }
    }
  }
  return { rest, motion };
}
