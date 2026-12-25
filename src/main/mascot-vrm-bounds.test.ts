import { Box3, Vector3 } from 'three';

import { measureVrmBounds, vrmPoseAngles } from './mascot-vrm-bounds';

describe('measureVrmBounds', () => {
  it('copies rest bounds and combines pose extrema and intermediate bounds', () => {
    const sample = new Box3();
    const { rest, motion } = measureVrmBounds(
      ['rest', 'nod', 'lean', 'raiseHand', 'wave'],
      ({ headX, spineZ, rightArmX, rightArmZ }) => {
        const x = rightArmX < 0 ? -4 : -1;
        const y = headX === 0.12 ? 6 : 2;
        return sample.set(
          new Vector3(x, -headX, rightArmZ),
          new Vector3(1 + spineZ, y, rightArmZ + 1),
        );
      },
    );
    expect(rest.min.toArray()).toEqual([-1, -0, 1.19]);
    expect(rest.max.toArray()).toEqual([1, 2, 2.19]);
    expect(motion.min.x).toBe(-4);
    expect(motion.min.y).toBe(-0.24);
    expect(motion.min.z).toBeCloseTo(vrmPoseAngles('wave', 1, 0, 1).rightArmZ);
    expect(motion.max.x).toBeCloseTo(1.14);
    expect(motion.max.y).toBe(6);
    expect(motion.max.z).toBeCloseTo(2.19);
  });

  it('bends the elbow and turns the palm only while a hand is up', () => {
    for (const pose of ['wave', 'raiseHand'] as const) {
      const angles = vrmPoseAngles(pose, 1, 0, 0);
      expect(angles.rightElbowZ).toBeLessThan(-1);
      expect(angles.rightHandX).toBeLessThan(-1);
    }
    for (const pose of ['rest', 'nod', 'lean'] as const) {
      const angles = vrmPoseAngles(pose, 1, 0, 0);
      expect(angles.rightElbowZ).toBe(0);
      expect(angles.rightHandX).toBe(0);
    }
  });

  it('always measures neutral rest and both idle sway extremes', () => {
    const measure = jest.fn(() => new Box3());
    measureVrmBounds([], measure);
    expect(measure.mock.calls).toEqual(
      [0, -1, 1].map((sway) => [vrmPoseAngles('rest', 0, sway, 0)]),
    );
  });
});
