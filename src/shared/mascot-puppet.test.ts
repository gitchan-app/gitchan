import {
  blendMotion,
  PUPPET_MOVES,
  PUPPET_REST,
  PUPPET_SKILL_MS,
  puppetFace,
  puppetMove,
  puppetMoveMs,
} from './mascot-puppet';

describe('shared/mascot-puppet.ts', () => {
  it('keeps the eyes open and the mouth closed without an expression', () => {
    expect(puppetFace(null, 1)).toEqual({ open: 1, joy: 0, mouth: 0, oh: 0 });
  });

  it('closes the eyes for a blink and smiles when happy', () => {
    expect(puppetFace('blink', 1).open).toBe(0);
    expect(puppetFace('happy', 1)).toEqual({
      open: 0,
      joy: 1,
      mouth: 1,
      oh: 0,
    });
    expect(puppetFace('happy', 0.15)).toMatchObject({ joy: 0, open: 0.5 });
  });

  it('opens the mouth for the other expressions', () => {
    expect(puppetFace('surprised', 1).oh).toBe(1);
    expect(puppetFace('aa', 1).mouth).toBeCloseTo(0.7);
    expect(puppetFace('relaxed', 1).open).toBeCloseTo(0.65);
  });

  it.each(PUPPET_MOVES)('starts and ends the %s move at rest', (move) => {
    expect(puppetMove(move, 0)).toEqual(PUPPET_REST);
    expect(puppetMove(move, 1)).toEqual(PUPPET_REST);
    for (const share of [0.001, 0.999]) {
      const motion = puppetMove(move, share);
      expect(Math.abs(motion.hop)).toBeLessThan(4);
      expect(Math.abs(motion.dash)).toBeLessThan(4);
      expect(motion.flip).toBeCloseTo(1, 1);
    }
  });

  it.each(
    PUPPET_MOVES.filter((move) => move !== 'rest'),
  )('moves the body within the window during %s', (move) => {
    const steps = Array.from({ length: 99 }, (_, i) =>
      puppetMove(move, (i + 1) / 100),
    );
    const hops = steps.map((step) => step.hop);
    expect(
      steps.some(
        (step) => step.hop || step.lean || step.nod || step.tall !== 1,
      ),
    ).toBe(true);
    expect(Math.max(...hops)).toBeLessThan(170);
    expect(Math.min(...hops)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...steps.map((step) => step.tall))).toBeGreaterThan(0.8);
  });

  it('gives a skill its full time and blends interrupted moves', () => {
    expect(puppetMoveMs('float', 'skill')).toBe(PUPPET_SKILL_MS);
    expect(puppetMoveMs('cast')).toBe(PUPPET_SKILL_MS);
    expect(puppetMoveMs('pop')).toBe(700);
    const jump = { ...PUPPET_REST, hop: 100 };
    expect(blendMotion(jump, PUPPET_REST, 0)).toEqual(jump);
    expect(blendMotion(jump, PUPPET_REST, 0.5).hop).toBe(50);
  });
});
