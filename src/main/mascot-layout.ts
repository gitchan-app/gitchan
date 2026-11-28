/**
 * Layout rules for the desktop mascot.
 *
 * The mascot page measures the artwork a model actually draws when the model
 * loads. A Live2D model is measured from its visible drawables and an
 * illustration from the opaque pixels of its image. These pure functions turn
 * that measurement into a placement, which keeps the rules unit testable.
 */

import type { IMascotPose } from './mascot-motion';

/**
 * Box around the drawn artwork, in unscaled model pixels, relative to the
 * anchor point of the model. Negative values are left of or above the anchor.
 */
export interface IArtworkBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How a model is placed in the mascot window. */
export interface IArtworkPlacement {
  /** Scale of the model at a mascot size of 100 percent. */
  scale: number;
  /**
   * Point of the artwork, in unscaled model pixels from the anchor, that sits
   * on the anchor position of the window. Zero keeps the authored placement.
   */
  centerX: number;
}

/** Room kept between the artwork and the window edges. */
export const ARTWORK_MARGIN_PX = 6;

/**
 * Share of the artwork that has to show for the authored placement to stand.
 * It is measured against the smaller of the artwork width and the window width.
 */
export const MIN_VISIBLE_ARTWORK_SHARE = 0.5;

/**
 * Place a model by the artwork it draws.
 *
 * Models are authored with a scale and an anchor position in the window. That
 * works while the character sits near the middle of its own canvas. When most
 * of the artwork would land outside the window, the authored values do not fit
 * this canvas, so the artwork is centered on the anchor instead and scaled down
 * until its width fits the window. Models that already show their artwork keep
 * their authored placement unchanged. Parts that are measured but hidden later
 * only make the box wider, which never moves a model that already shows.
 */
export function placeArtwork(
  box: IArtworkBox | null,
  authored: { scale: number; anchorX: number; windowWidth: number },
  margin = ARTWORK_MARGIN_PX,
): IArtworkPlacement {
  const kept = { scale: authored.scale, centerX: 0 };
  const width = box ? box.right - box.left : 0;

  if (!box || !(width > 0) || !(authored.scale > 0)) {
    return kept;
  }

  const drawnLeft = authored.anchorX + box.left * authored.scale;
  const drawnRight = authored.anchorX + box.right * authored.scale;
  const shown =
    Math.min(drawnRight, authored.windowWidth) - Math.max(drawnLeft, 0);
  const showable = Math.min(width * authored.scale, authored.windowWidth);

  if (shown >= showable * MIN_VISIBLE_ARTWORK_SHARE) {
    return kept;
  }

  const room = Math.max(authored.windowWidth - margin * 2, 1);

  return {
    scale: Math.min(authored.scale, room / width),
    centerX: (box.left + box.right) / 2,
  };
}

/**
 * Uniform scale that keeps a turning mascot inside the window.
 *
 * A box turned by an angle is wider and taller than at rest. The half sizes
 * are the artwork at its current size, and the room is the free space from
 * the turn center to the nearest window edge on each axis. The scale never
 * goes below what the artwork already takes at rest, so a mascot that is
 * larger than its window does not shrink more while it turns.
 */
export function fitTurnScale(turn: {
  angle: number;
  halfWidth: number;
  halfHeight: number;
  roomX: number;
  roomY: number;
}): number {
  const { angle, halfWidth, halfHeight, roomX, roomY } = turn;

  if (!(halfWidth > 0) || !(halfHeight > 0)) {
    return 1;
  }

  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const extentX = cos * halfWidth + sin * halfHeight;
  const extentY = sin * halfWidth + cos * halfHeight;

  return Math.min(
    1,
    Math.max(roomX, halfWidth) / extentX,
    Math.max(roomY, halfHeight) / extentY,
  );
}

/** Where the rig sits in the window and what it turns around. */
export interface IRigFrame {
  /** Resting origin of the rig at the feet of the mascot, in window pixels. */
  baseX: number;
  baseY: number;
  /** Pixels per authored pose pixel, which follows the mascot size. */
  unit: number;
  /** Middle of the artwork in rig space, which a spin turns around. */
  turnCenterX: number;
  turnCenterY: number;
  /** Half size of the artwork in window pixels at rest. */
  turnHalfWidth: number;
  turnHalfHeight: number;
  windowWidth: number;
  windowHeight: number;
}

/** Transform of the rig container, in the terms the page applies it. */
export interface IRigTransform {
  x: number;
  y: number;
  pivotX: number;
  pivotY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

/**
 * Transform of the rig for a pose.
 *
 * Offsets, scale and rotation act around the feet, so squash and stretch keeps
 * the mascot grounded. A spin turns around the middle of the artwork instead,
 * because a turn around the feet swings the head out of a narrow window. The
 * turn center is carried through the scale and rotation of the rig first, and
 * the mascot shrinks around it only as far as the window needs. Without a spin
 * the result is the plain transform around the feet.
 */
export function getRigTransform(
  pose: IMascotPose,
  frame: IRigFrame,
  margin = ARTWORK_MARGIN_PX,
): IRigTransform {
  const x = frame.baseX + pose.x * frame.unit;
  const y = frame.baseY + pose.y * frame.unit;

  if (!pose.spin) {
    return {
      x,
      y,
      pivotX: 0,
      pivotY: 0,
      scaleX: pose.scaleX,
      scaleY: pose.scaleY,
      rotation: pose.rotation,
    };
  }

  const cos = Math.cos(pose.rotation);
  const sin = Math.sin(pose.rotation);
  const offsetX = pose.scaleX * frame.turnCenterX;
  const offsetY = pose.scaleY * frame.turnCenterY;
  const centerX = x + offsetX * cos - offsetY * sin;
  const centerY = y + offsetX * sin + offsetY * cos;
  const fit = fitTurnScale({
    angle: pose.rotation + pose.spin,
    halfWidth: frame.turnHalfWidth * Math.abs(pose.scaleX),
    halfHeight: frame.turnHalfHeight * Math.abs(pose.scaleY),
    roomX: Math.min(centerX, frame.windowWidth - centerX) - margin,
    roomY: Math.min(centerY, frame.windowHeight - centerY) - margin,
  });

  return {
    x: centerX,
    y: centerY,
    pivotX: frame.turnCenterX,
    pivotY: frame.turnCenterY,
    scaleX: pose.scaleX * fit,
    scaleY: pose.scaleY * fit,
    rotation: pose.rotation + pose.spin,
  };
}
