import {
  ARTWORK_MARGIN_PX,
  fitTurnScale,
  getRigTransform,
  type IArtworkBox,
  type IRigFrame,
  type IRigTransform,
  placeArtwork,
} from './mascot-layout';
import {
  combinePoses,
  getMascotEffectDuration,
  type IMascotPose,
  REST_POSE,
  sampleIdlePose,
  sampleMascotEffect,
} from './mascot-motion';

/** Window size the mascot page authors its positions against. */
const WINDOW = { width: 200, height: 450 };

/**
 * Artwork of the shipped Live2D models as the mascot page measures it when a
 * model loads, in model pixels from the anchor, with the authored scale and
 * anchor of the page.
 */
const LIVE2D_ARTWORK = {
  hiyori: {
    box: { left: -566, top: -1785, right: 638, bottom: 1993 },
    scale: 0.15,
  },
  haru: {
    box: { left: -984, top: -2037, right: 982, bottom: 1981 },
    scale: 0.15,
  },
  mao: {
    box: { left: -2850, top: -3598, right: 1507, bottom: 4012 },
    scale: 0.15,
  },
  natori: {
    box: { left: -1288, top: -3059, right: 1684, bottom: 3180 },
    scale: 0.15,
  },
  mark: {
    box: { left: -522, top: -911, right: 515, bottom: 825 },
    scale: 0.15,
  },
  rice: {
    box: { left: 362, top: -1091, right: 1295, bottom: 1352 },
    scale: 0.25,
  },
  wanko: {
    box: { left: -291, top: -161, right: 309, bottom: 452 },
    scale: 0.25,
  },
} satisfies Record<string, { box: IArtworkBox; scale: number }>;

/**
 * Opaque pixels of the shipped illustrations, in image pixels from the centre
 * of the 512 pixel image.
 */
const ILLUSTRATION_ARTWORK = {
  sprout: { left: -184, top: -228, right: 183, bottom: 228 },
  ember: { left: -220, top: -228, right: 220, bottom: 228 },
  mochi: { left: -228, top: -216, right: 228, bottom: 216 },
  bolt: { left: -163, top: -228, right: 163, bottom: 228 },
  orbit: { left: -167, top: -228, right: 166, bottom: 228 },
  cloud: { left: -215, top: -228, right: 215, bottom: 228 },
  puddle: { left: -222, top: -229, right: 221, bottom: 229 },
  nibble: { left: -200, top: -229, right: 199, bottom: 229 },
  wink: { left: -204, top: -229, right: 204, bottom: 229 },
  hoot: { left: -188, top: -228, right: 187, bottom: 228 },
  patch: { left: -172, top: -228, right: 171, bottom: 228 },
  maple: { left: -199, top: -228, right: 198, bottom: 228 },
  shelly: { left: -162, top: -228, right: 162, bottom: 228 },
  comet: { left: -228, top: -218, right: 228, bottom: 228 },
  bramble: { left: -220, top: -228, right: 219, bottom: 228 },
} satisfies Record<string, IArtworkBox>;

/** Illustration placement of the mascot page. */
const ILLUSTRATION = {
  imageSize: 512,
  baseScale: 0.27,
  anchor: { x: 100, y: 225 },
  footRatio: 0.445,
  pivotMargin: 4,
};

/** Drawn left and right edge of a placed Live2D model, in window pixels. */
function drawnSpan(box: IArtworkBox, scale: number, centerX: number) {
  return {
    left: 100 + (box.left - centerX) * scale,
    right: 100 + (box.right - centerX) * scale,
  };
}

/** Where a rig space point lands, the way PIXI applies the rig transform. */
function applyRig(transform: IRigTransform, x: number, y: number) {
  const cos = Math.cos(transform.rotation);
  const sin = Math.sin(transform.rotation);
  const localX = (x - transform.pivotX) * transform.scaleX;
  const localY = (y - transform.pivotY) * transform.scaleY;

  return {
    x: transform.x + localX * cos - localY * sin,
    y: transform.y + localX * sin + localY * cos,
  };
}

/** Rig frame and artwork corners of an illustration, placed like the page does. */
function placeIllustration(
  box: IArtworkBox,
  sizePercent = 100,
  size = WINDOW,
): { frame: IRigFrame; corners: Array<[number, number]> } {
  const scale = ILLUSTRATION.baseScale * (sizePercent / 100);
  const spriteSize = ILLUSTRATION.imageSize * scale;
  const centerX = (ILLUSTRATION.anchor.x / WINDOW.width) * size.width;
  const centerY = (ILLUSTRATION.anchor.y / WINDOW.height) * size.height;
  const feetY = centerY + spriteSize * ILLUSTRATION.footRatio;
  const pivotY = Math.min(feetY, size.height - ILLUSTRATION.pivotMargin);
  const modelY = centerY - pivotY;
  const left = box.left * scale;
  const right = box.right * scale;
  const top = modelY + box.top * scale;
  const bottom = modelY + box.bottom * scale;

  return {
    frame: {
      baseX: centerX,
      baseY: pivotY,
      unit: sizePercent / 100,
      turnCenterX: (left + right) / 2,
      turnCenterY: (top + bottom) / 2,
      turnHalfWidth: (right - left) / 2,
      turnHalfHeight: (bottom - top) / 2,
      windowWidth: size.width,
      windowHeight: size.height,
    },
    corners: [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ],
  };
}

/** Poses of a full spin hop, on top of idle at several moments of its loop. */
function spinHopPoses(): IMascotPose[] {
  const poses: IMascotPose[] = [];
  const duration = getMascotEffectDuration('spinHop');

  for (const idleMs of [0, 800, 1600, 2400, 4000]) {
    for (let t = 0; t < duration; t += 5) {
      poses.push(
        combinePoses(
          sampleIdlePose(idleMs + t),
          sampleMascotEffect('spinHop', t, 1).pose,
        ),
      );
    }
  }

  return poses;
}

/** Furthest the artwork reaches over a set of poses, in window pixels. */
function reach(
  placed: ReturnType<typeof placeIllustration>,
  poses: IMascotPose[],
  toTransform: (pose: IMascotPose) => IRigTransform,
) {
  const out = {
    left: Number.POSITIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
    top: Number.POSITIVE_INFINITY,
    bottom: Number.NEGATIVE_INFINITY,
  };

  for (const pose of poses) {
    const transform = toTransform(pose);

    for (const [x, y] of placed.corners) {
      const point = applyRig(transform, x, y);
      out.left = Math.min(out.left, point.x);
      out.right = Math.max(out.right, point.x);
      out.top = Math.min(out.top, point.y);
      out.bottom = Math.max(out.bottom, point.y);
    }
  }

  return out;
}

describe('main/mascot-layout', () => {
  describe('placeArtwork', () => {
    const authored = (scale: number) => ({
      scale,
      anchorX: 100,
      windowWidth: WINDOW.width,
    });

    it.each(
      Object.entries(LIVE2D_ARTWORK).filter(([id]) => id !== 'rice'),
    )('keeps the authored placement of %s', (_id, { box, scale }) => {
      expect(placeArtwork(box, authored(scale))).toEqual({
        scale,
        centerX: 0,
      });
    });

    it('brings Rice into the window, centered and fitted to its width', () => {
      const { box, scale } = LIVE2D_ARTWORK.rice;
      const before = drawnSpan(box, scale, 0);

      // The authored placement shows a sliver at the right edge only.
      expect(Math.min(before.right, 200) - before.left).toBeLessThan(15);

      const placed = placeArtwork(box, authored(scale));
      const after = drawnSpan(box, placed.scale, placed.centerX);

      expect(placed.scale).toBeLessThan(scale);
      expect(placed.scale).toBeGreaterThan(0.18);
      expect(after.left).toBeCloseTo(ARTWORK_MARGIN_PX);
      expect(after.right).toBeCloseTo(WINDOW.width - ARTWORK_MARGIN_PX);
    });

    it.each(
      Object.entries(ILLUSTRATION_ARTWORK),
    )('keeps the authored placement of %s', (_id, box) => {
      expect(placeArtwork(box, authored(0.27))).toEqual({
        scale: 0.27,
        centerX: 0,
      });
    });

    it('brings artwork back from either side and never scales it up', () => {
      for (const shift of [-3000, -900, 900, 3000]) {
        const box = {
          left: shift - 200,
          top: -400,
          right: shift + 200,
          bottom: 400,
        };
        const placed = placeArtwork(box, authored(0.2));
        const span = drawnSpan(box, placed.scale, placed.centerX);

        expect(placed.scale).toBe(0.2);
        expect(span.left).toBeGreaterThanOrEqual(0);
        expect(span.right).toBeLessThanOrEqual(WINDOW.width);
        expect((span.left + span.right) / 2).toBeCloseTo(100);
      }
    });

    it('keeps a model that cannot be measured', () => {
      expect(placeArtwork(null, authored(0.25))).toEqual({
        scale: 0.25,
        centerX: 0,
      });
      expect(
        placeArtwork(
          { left: 500, top: 0, right: 500, bottom: 10 },
          authored(0.25),
        ),
      ).toEqual({ scale: 0.25, centerX: 0 });
    });
  });

  describe('fitTurnScale', () => {
    it('leaves a turn alone while it fits', () => {
      for (const angle of [0, 0.4, Math.PI / 4, Math.PI / 2, Math.PI]) {
        expect(
          fitTurnScale({
            angle,
            halfWidth: 60,
            halfHeight: 60,
            roomX: 90,
            roomY: 200,
          }),
        ).toBe(1);
      }
    });

    it('keeps the turned box inside the room', () => {
      for (let angle = 0; angle <= Math.PI * 2; angle += 0.05) {
        const halfWidth = 70;
        const halfHeight = 90;
        const fit = fitTurnScale({
          angle,
          halfWidth,
          halfHeight,
          roomX: 80,
          roomY: 400,
        });
        const extentX =
          (Math.abs(Math.cos(angle)) * halfWidth +
            Math.abs(Math.sin(angle)) * halfHeight) *
          fit;

        expect(fit).toBeLessThanOrEqual(1);
        expect(extentX).toBeLessThanOrEqual(80 + 1e-9);
      }
    });

    it('never shrinks a mascot below its own rest size', () => {
      const fit = fitTurnScale({
        angle: 0,
        halfWidth: 70,
        halfHeight: 70,
        roomX: 40,
        roomY: 40,
      });

      expect(fit).toBe(1);
    });
  });

  describe('getRigTransform', () => {
    const placed = placeIllustration(ILLUSTRATION_ARTWORK.wink);

    it('is the plain transform around the feet without a spin', () => {
      const pose = { ...REST_POSE, x: 3, y: -10, scaleX: 1.1, rotation: 0.1 };

      expect(getRigTransform(pose, placed.frame)).toEqual({
        x: placed.frame.baseX + 3,
        y: placed.frame.baseY - 10,
        pivotX: 0,
        pivotY: 0,
        scaleX: 1.1,
        scaleY: 1,
        rotation: 0.1,
      });
    });

    it('turns around the middle of the artwork', () => {
      const { frame } = placed;
      const rest = applyRig(
        getRigTransform(REST_POSE, frame),
        frame.turnCenterX,
        frame.turnCenterY,
      );

      for (const spin of [0.5, Math.PI / 2, Math.PI, 5]) {
        const turned = applyRig(
          getRigTransform({ ...REST_POSE, spin }, frame),
          frame.turnCenterX,
          frame.turnCenterY,
        );

        expect(turned.x).toBeCloseTo(rest.x);
        expect(turned.y).toBeCloseTo(rest.y);
      }
    });

    it('matches the plain transform when a spin is a full turn', () => {
      const pose = { ...REST_POSE, y: -12, scaleY: 1.05, rotation: 0.03 };
      const plain = getRigTransform(pose, placed.frame);
      const turned = getRigTransform(
        { ...pose, spin: Math.PI * 2 },
        placed.frame,
      );

      for (const [x, y] of placed.corners) {
        const a = applyRig(plain, x, y);
        const b = applyRig(turned, x, y);
        expect(b.x).toBeCloseTo(a.x);
        expect(b.y).toBeCloseTo(a.y);
      }
    });
  });

  describe('spin hop', () => {
    const poses = spinHopPoses();
    /** Poses in the middle of the turn, without the squash before and after it. */
    const turning = poses.filter(
      (pose) => pose.spin > 0.01 && pose.spin < Math.PI * 2 - 0.01,
    );
    const ids = Object.keys(ILLUSTRATION_ARTWORK) as Array<
      keyof typeof ILLUSTRATION_ARTWORK
    >;

    it.each(ids)('keeps %s inside the window for the whole turn', (id) => {
      const placed = placeIllustration(ILLUSTRATION_ARTWORK[id]);
      const out = reach(placed, poses, (pose) =>
        getRigTransform(pose, placed.frame),
      );

      expect(out.left).toBeGreaterThanOrEqual(ARTWORK_MARGIN_PX - 1e-6);
      expect(out.right).toBeLessThanOrEqual(
        WINDOW.width - ARTWORK_MARGIN_PX + 1e-6,
      );
      expect(out.top).toBeGreaterThan(0);
      expect(out.bottom).toBeLessThan(WINDOW.height);
    });

    it.each(ids)('turns %s at full size at the default mascot size', (id) => {
      const placed = placeIllustration(ILLUSTRATION_ARTWORK[id]);

      for (const pose of poses) {
        const transform = getRigTransform(pose, placed.frame);
        expect(transform.scaleX).toBeCloseTo(pose.scaleX, 10);
        expect(transform.scaleY).toBeCloseTo(pose.scaleY, 10);
      }
    });

    it('used to reach past the window edges when it turned around the feet', () => {
      const placed = placeIllustration(ILLUSTRATION_ARTWORK.wink);
      const out = reach(placed, poses, (pose) =>
        getRigTransform(
          { ...pose, rotation: pose.rotation + pose.spin, spin: 0 },
          placed.frame,
        ),
      );

      expect(out.left).toBeLessThan(0);
      expect(out.right).toBeGreaterThan(WINDOW.width);
    });

    it('stays inside the window at a mascot size of 150 percent', () => {
      for (const id of ids) {
        const placed = placeIllustration(ILLUSTRATION_ARTWORK[id], 150);
        const out = reach(placed, turning, (pose) =>
          getRigTransform(pose, placed.frame),
        );

        expect({ id, left: out.left >= 0, right: out.right <= 200 }).toEqual({
          id,
          left: true,
          right: true,
        });
      }
    });

    it('never grows past its rest size in a window narrower than the art', () => {
      const narrow = { width: 100, height: 225 };
      const placed = placeIllustration(ILLUSTRATION_ARTWORK.comet, 100, narrow);
      const rest = reach(placed, [REST_POSE], (pose) =>
        getRigTransform(pose, placed.frame),
      );
      const turn = reach(placed, turning, (pose) =>
        getRigTransform(pose, placed.frame),
      );

      expect(turn.right - turn.left).toBeLessThanOrEqual(
        (rest.right - rest.left) * 1.05,
      );
    });
  });
});
