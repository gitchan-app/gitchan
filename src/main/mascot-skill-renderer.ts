import type { RigExpression } from '../shared/mascot-rigs';

import type { EffectSkillName } from './mascot-effect-skills';
import { effectFragment } from './mascot-effects';
import type { MascotEffectId, MascotMotionKind } from './mascot-motion';
import { PUPPET_VERTEX } from './mascot-puppet-shader';
import { MASCOT_FACES, MASCOT_SKILLS } from './mascot-skills';

const SKILL_MS = 3400;
const SPARK_MS = 1700;
const GREETING_MS = 900;
const RESTLESS_MS = 45000;

/** One reaction. The page moves the figure and this module draws the light. */
export interface ISkillCue {
  move: MascotEffectId;
  isSkill: boolean;
  durationMs: number;
}

/** Drawn figure in window pixels. */
export interface ISkillFrame {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface IHost {
  /** The canvas of the mascot, which may be replaced at any time. */
  canvas: () => HTMLCanvasElement;
  frame: () => ISkillFrame | null;
  perform: (cue: ISkillCue) => void;
}

/** Where the effect stands, in window pixels. */
export function placeSkill(frame: ISkillFrame) {
  const top = Math.max(frame.top, 0);
  const bottom = Math.min(frame.bottom, frame.height);
  const height = bottom - top;
  // Round figures need room for the light to show beside them
  const tall = Math.min(
    Math.max(height, Math.min(height * 1.28, frame.width * 1.15)),
    frame.width * 1.3,
  );
  return {
    middle: (Math.max(frame.left, 0) + Math.min(frame.right, frame.width)) / 2,
    // A figure taller than the light carries it at the chest
    feet: Math.min(bottom, top + tall),
    tall,
  };
}

/** Chooses reactions in turn, so that repeated clicks stay interesting. */
export function createCues(id: string) {
  const { cast, moves } = MASCOT_SKILLS[id];
  const skill: ISkillCue = { move: cast, isSkill: true, durationMs: SKILL_MS };
  const [first, second] = moves.map(
    (move): ISkillCue => ({ move, isSkill: false, durationMs: SPARK_MS }),
  );
  let taps = 0;
  let others = 0;
  let turns = 0;
  return {
    react(kind: MascotMotionKind, expression: RigExpression): ISkillCue | null {
      switch (kind) {
        case 'tap':
          return [skill, first, second][taps++ % 3];
        case 'random':
          return [second, skill, first][others++ % 3];
        case 'notification':
          return expression === 'pullRequest'
            ? skill
            : expression === 'review'
              ? second
              : first;
        default:
          return null;
      }
    },
    /** Greets with the skill, then mostly moves without it. */
    wander: () => [skill, first, second, first][turns++ % 4],
  };
}

function parseColor(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255].map(
    (part) => part / 255,
  ) as [number, number, number];
}

function createPainter(name: EffectSkillName) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
  });
  if (!gl) {
    return null;
  }
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, PUPPET_VERTEX],
    [gl.FRAGMENT_SHADER, effectFragment(name)],
  ] as const) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  const dispose = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    throw new Error(`Skill shader failed: ${gl.getProgramInfoLog(program)}`);
  }
  const { useProgram } = gl;
  useProgram.call(gl, program);
  const place = (uniform: string) => gl.getUniformLocation(program, uniform);
  return { canvas, gl, place, dispose };
}

/** Plays the skill of a mascot behind and in front of its canvas. */
export function mount(id: string, host: IHost) {
  const entry = MASCOT_SKILLS[id];
  const painter = entry ? createPainter(entry.skill) : null;
  if (!entry || !painter) {
    return null;
  }
  const { gl, place } = painter;
  const face = MASCOT_FACES[entry.build];
  const back = document.createElement('canvas');
  const front = painter.canvas;
  const copy = back.getContext('2d');
  const shared =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  back.style.cssText = `${shared}z-index:-1`;
  front.style.cssText = `${shared}z-index:1`;
  document.body.append(back, front);

  const [first, second, third] = entry.colors.map(parseColor);
  gl.uniform3f(place('tintA'), ...first);
  gl.uniform3f(place('tintB'), ...second);
  gl.uniform3f(place('tintC'), ...third);
  gl.uniform2f(place('veil'), ...face.veil);

  const cues = createCues(id);
  let current: { cue: ISkillCue; at: number } | undefined;
  let request: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isReduced = false;
  let isAvailable = false;

  function clear() {
    current = undefined;
    if (request !== undefined) {
      cancelAnimationFrame(request);
      request = undefined;
    }
    back.hidden = true;
    front.hidden = true;
    host.canvas().style.filter = '';
  }

  function draw(now: number) {
    request = undefined;
    const frame = host.frame();
    if (!current || !frame) {
      clear();
      return;
    }
    const age = Math.max(now - current.at, 0);
    if (age >= current.cue.durationMs) {
      clear();
      return;
    }
    const power = Math.min(age / 200, (current.cue.durationMs - age) / 550, 1);
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(frame.width * ratio);
    const height = Math.round(frame.height * ratio);
    if (front.width !== width || front.height !== height) {
      front.width = back.width = width;
      front.height = back.height = height;
      gl.viewport(0, 0, width, height);
    }
    const { middle, feet, tall } = placeSkill(frame);
    const at = ([x, y]: [number, number]) =>
      [
        frame.left + (frame.right - frame.left) * x,
        frame.top + (frame.bottom - frame.top) * y,
      ] as const;
    gl.uniform4f(place('view'), 0, 0, frame.width, frame.height);
    gl.uniform4f(place('stage'), middle, feet, tall, 0);
    gl.uniform2f(place('source'), ...at(entry.source));
    gl.uniform2f(place('head'), ...at(face.center));
    const skill = current.cue.isSkill ? 1 : 0;
    gl.uniform4f(place('cue'), age / 1000, power, skill, 0);
    gl.uniform1i(place('front'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    copy?.clearRect(0, 0, width, height);
    copy?.drawImage(front, 0, 0);
    gl.uniform1i(place('front'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    back.hidden = false;
    front.hidden = false;
    const reach = current.cue.isSkill ? 7 * power : 3 * power;
    host.canvas().style.filter = `drop-shadow(0 0 ${reach.toFixed(1)}px ${entry.colors[1]})`;
    request = requestAnimationFrame(draw);
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!isAvailable || isReduced) {
      return;
    }
    timer = setTimeout(() => host.perform(play(cues.wander())), delay);
  }

  function play(cue: ISkillCue) {
    current = { cue, at: performance.now() };
    request ??= requestAnimationFrame(draw);
    schedule(RESTLESS_MS * (1 + Math.random()));
    return cue;
  }

  let greeting = GREETING_MS;
  function restart() {
    if (!isAvailable || isReduced) {
      clearTimeout(timer);
      clear();
      return;
    }
    schedule(greeting);
    greeting = RESTLESS_MS;
  }

  clear();
  return {
    /** Null leaves the reaction to the plain motion of the mascot. */
    react(kind: MascotMotionKind, expression: RigExpression) {
      const cue =
        isAvailable && !isReduced ? cues.react(kind, expression) : null;
      return cue && play(cue);
    },
    setReduced(value: boolean) {
      if (isReduced !== value) {
        isReduced = value;
        restart();
      }
    },
    setAvailable(value: boolean) {
      if (isAvailable !== value) {
        isAvailable = value;
        restart();
      }
    },
    dispose() {
      clearTimeout(timer);
      clear();
      back.remove();
      front.remove();
      painter.dispose();
    },
  };
}
