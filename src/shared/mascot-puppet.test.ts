import { puppetFace, puppetPose } from './mascot-puppet';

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

  it.each([
    'rest',
    'nod',
    'wave',
    'lean',
    'raiseHand',
  ])('returns to rest when the %s pose fades out', (pose) => {
    expect(Object.values(puppetPose(pose, 0, 1)).every((v) => v === 0)).toBe(
      true,
    );
  });

  it('moves the body in each reaction pose', () => {
    expect(puppetPose('nod', 1, 0).nod).toBeGreaterThan(0);
    expect(puppetPose('wave', 1, -1).lean).toBeLessThan(0);
    expect(puppetPose('lean', 1, 0).tilt).toBeLessThan(0);
    expect(puppetPose('raiseHand', 1, 0).hop).toBeGreaterThan(0);
  });
});
