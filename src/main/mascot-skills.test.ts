import { MASCOT_MODELS } from '../shared/constants';
import { MASCOT_RIGS } from '../shared/mascot-rigs';

import { EFFECT_SKILLS } from './mascot-effect-skills';
import { effectFragment } from './mascot-effects';
import { MASCOT_EFFECTS } from './mascot-motion';
import { createCues, placeSkill } from './mascot-skill-renderer';
import { MASCOT_SKILLS } from './mascot-skills';

describe('mascot skills', () => {
  it('covers every mascot that is not a layered drawing', () => {
    const drawings = Object.values(MASCOT_RIGS)
      .filter((rig) => 'kind' in rig && rig.kind === 'puppet')
      .map(({ id }) => id);
    const others = Object.keys(MASCOT_MODELS).filter(
      (id) => !drawings.includes(id),
    );

    expect(Object.keys(MASCOT_SKILLS).sort()).toEqual(others.sort());
  });

  it.each(
    Object.entries(MASCOT_SKILLS),
  )('%s has a complete skill', (_, entry) => {
    expect(EFFECT_SKILLS).toHaveProperty(entry.skill);
    for (const color of entry.colors) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const move of [entry.cast, ...entry.moves]) {
      expect(MASCOT_EFFECTS).toHaveProperty(move);
    }
    for (const share of entry.source) {
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  });

  it('compiles only the chosen skill into the shader', () => {
    const shader = effectFragment('ocean');
    expect(shader).toContain(EFFECT_SKILLS.ocean.draw);
    expect(shader).not.toContain(EFFECT_SKILLS.blaze.draw);
  });

  it('cycles through the skill and two moves on clicks', () => {
    const cues = createCues('lumi');
    const moves = [1, 2, 3, 4].map(() => cues.react('tap', 'tap'));
    expect(moves.map((cue) => cue?.move)).toEqual([
      'whirl',
      'twirl',
      'skip',
      'whirl',
    ]);
    expect(moves.map((cue) => cue?.isSkill)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it('plays the skill for a pull request and leaves right clicks alone', () => {
    const cues = createCues('ember');
    expect(cues.react('notification', 'pullRequest')?.isSkill).toBe(true);
    expect(cues.react('notification', 'review')?.isSkill).toBe(false);
    expect(cues.react('rightClick', 'startle')).toBeNull();
    expect(cues.wander().isSkill).toBe(true);
  });

  it('gives round figures more room and keeps tall ones inside the window', () => {
    const window_ = { width: 200, height: 450 };
    const round = placeSkill({
      ...window_,
      left: 10,
      right: 190,
      top: 135,
      bottom: 315,
    });
    expect(round.middle).toBe(100);
    expect(round.feet).toBe(315);
    expect(round.tall).toBeCloseTo(230);

    const large = placeSkill({
      ...window_,
      left: -40,
      right: 260,
      top: 20,
      bottom: 700,
    });
    expect(large.middle).toBe(100);
    expect(large.tall).toBe(260);
    expect(large.feet).toBe(280);
  });
});
