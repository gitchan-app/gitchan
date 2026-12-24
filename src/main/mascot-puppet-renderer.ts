import {
  blendMotion,
  type IPuppetManifest,
  type IPuppetMotion,
  type IPuppetReaction,
  PUPPET_LAYERS,
  PUPPET_REST,
  PUPPET_SKILL_MS,
  PUPPET_SKILLS,
  puppetFace,
  puppetMove,
  puppetMoveMs,
} from '../shared/mascot-puppet';
import {
  createVrmClock,
  layoutVrmArtwork,
  type VrmEvent,
  vrmPixelsPerUnit,
} from '../shared/mascot-vrm';

import { EFFECT_FRAGMENT } from './mascot-puppet-effects';
import { PUPPET_FRAGMENT, PUPPET_VERTEX } from './mascot-puppet-shader';

const IDLE_FPS = 24;
// Fast moves and particles need every frame
const REACTION_FPS = 60;
const SPARK_MS = 1700;
const BLEND_MS = 160;
const RESTLESS_MS = 45000;
const GREETING_MS = 900;
const LOOK_MS = 2500;

function compile(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, PUPPET_VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) {
      throw new Error('Puppet shader unavailable');
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Puppet shader failed: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

function parseColor(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255].map(
    (part) => part / 255,
  ) as [number, number, number];
}

async function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Draws a layered drawing that breathes, blinks and reacts. */
export async function mount(
  canvas: HTMLCanvasElement,
  manifest: IPuppetManifest,
  resolve: (file: string) => string,
  onLoss: () => void,
  onFirstFrame?: () => void,
) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error('WebGL2 unavailable');
  }
  const release = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    const images = await Promise.all(
      PUPPET_LAYERS.map((layer) => loadImage(resolve(manifest.layers[layer]))),
    );
    const { bounds } = manifest.camera;
    if (gl.isContextLost() || !bounds) {
      throw new Error('Puppet cannot be drawn');
    }
    const activate = gl.useProgram.bind(gl);
    // Uniforms of one program, written by name
    const writer = (program: WebGLProgram) => {
      const places = new Map<string, WebGLUniformLocation | null>();
      return (name: string, ...values: number[]) => {
        if (!places.has(name)) {
          places.set(name, gl.getUniformLocation(program, name));
        }
        const place = places.get(name) ?? null;
        const write = [gl.uniform1f, gl.uniform2f, gl.uniform3f, gl.uniform4f][
          values.length - 1
        ] as (place: WebGLUniformLocation | null, ...values: number[]) => void;
        write.call(gl, place, ...values);
      };
    };
    const { skill } = manifest;
    const effects = skill ? compile(gl, EFFECT_FRAGMENT) : null;
    const paint = effects ? writer(effects) : null;
    const program = compile(gl, PUPPET_FRAGMENT);
    activate(program);
    const set = writer(program);

    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    images.forEach((image, index) => {
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program, PUPPET_LAYERS[index]), index);
    });

    const rig = manifest.puppet;
    set('size', ...rig.size);
    set('frame', ...rig.face);
    set('pivot', ...rig.neck.pivot);
    set('neck', rig.neck.still, rig.neck.free, 0, rig.feet);
    set('headCenter', ...rig.head.center);
    set('headRadius', ...rig.head.radius);
    set('headSides', ...rig.head.left, ...rig.head.right);
    set('fringeRange', rig.fringe.top, rig.fringe.bottom, 0, 0);
    set('fringeSides', ...rig.fringe.left, ...rig.fringe.right);
    set('mouthOpen', ...rig.mouth.open);
    set('mouthOh', ...rig.mouth.oh);
    set('skirt', rig.skirt.top, rig.skirt.hem, rig.skirt.still, rig.skirt.sway);
    set('least', rig.mouth.least);
    rig.eyes.forEach((eye, i) => {
      set(`lids[${i}]`, eye.center, eye.half, eye.low, eye.up);
      set(`bends[${i}]`, eye.lowBend, eye.lowTilt, ...eye.upBend);
    });
    rig.sways.forEach((sway, i) => {
      set(`swayLine[${i}]`, ...sway.root, ...sway.tip);
      set(`swayMove[${i}]`, ...sway.amount, sway.radius, 0);
    });

    const { rest, motion } = bounds;
    const middle = (rest[0] + rest[3]) / 2;
    const tall = rest[4] - rest[1];
    const colors = skill?.colors.map(parseColor) ?? [];
    if (effects && paint && skill) {
      activate(effects);
      paint('source', ...skill.source);
      paint('head', ...rig.head.center);
      paint('stage', middle, rig.feet, tall, 0);
      paint('tintA', ...colors[0]);
      paint('tintB', ...colors[1]);
      paint('tintC', ...colors[2]);
      gl.uniform1i(
        gl.getUniformLocation(effects, 'kind'),
        PUPPET_SKILLS.indexOf(skill.name),
      );
      activate(program);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const density = vrmPixelsPerUnit(
      rest[3] - rest[0],
      rest[4] - rest[1],
      manifest.camera.padding,
    );
    const reactions = {
      ...manifest.reactions,
      rightClick: manifest.reactions.rightClick ?? manifest.reactions.startle,
    };
    const taps = manifest.taps ?? [reactions.tap];
    const pixel = new Uint8Array(4);
    const look = { x: 0, y: 0, toX: 0, toY: 0, at: Number.NEGATIVE_INFINITY };
    let reduced = false;
    let available = false;
    let disposed = false;
    let reaction: { entry: IPuppetReaction; at: number } | undefined;
    let last: IPuppetMotion = PUPPET_REST;
    let from: IPuppetMotion = PUPPET_REST;
    let blendAt = Number.NEGATIVE_INFINITY;
    let tapCount = 0;
    let turns = 0;
    let nextTurn: number | undefined;
    let glowing = false;
    let firstFrame = onFirstFrame;

    function play(entry: IPuppetReaction) {
      const now = performance.now();
      from = last;
      blendAt = now;
      reaction = { entry, at: now };
      nextTurn = now + RESTLESS_MS * (1 + Math.random());
      clock.setRate(reduced ? IDLE_FPS : REACTION_FPS);
    }

    // Greets once, then moves on its own from time to time
    function wander(now: number) {
      if (!skill || reduced) {
        return;
      }
      nextTurn ??= now + GREETING_MS;
      if (now < nextTurn) {
        return;
      }
      const calm: IPuppetReaction[] = [
        { expression: null, pose: 'sway' },
        { expression: 'relaxed', pose: 'float', effect: 'spark' },
        taps[1] ?? taps[0],
        { expression: 'happy', pose: 'pop' },
      ];
      play(turns % 5 === 0 ? taps[0] : calm[(turns % 5) - 1]);
      turns++;
    }

    function drawEffects(front: boolean, seconds: number, power: number) {
      if (!effects || !paint) {
        return;
      }
      activate(effects);
      paint(
        'cue',
        seconds,
        power,
        reaction?.entry.effect === 'skill' ? 1 : 0,
        last.hop,
      );
      gl.uniform1i(gl.getUniformLocation(effects, 'front'), front ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      activate(program);
    }

    let drawBody = () => {};
    let drawAll = () => {};
    const clock = createVrmClock((now) => {
      if (!reaction) {
        wander(now);
      }
      const duration = !reaction
        ? 0
        : reduced
          ? 450
          : puppetMoveMs(reaction.entry.pose, reaction.entry.effect);
      const span =
        !reduced && reaction?.entry.effect === 'spark'
          ? Math.max(duration, SPARK_MS)
          : duration;
      const elapsed = reaction ? now - reaction.at : Number.POSITIVE_INFINITY;
      if (elapsed >= span) {
        reaction = undefined;
      }
      clock.setRate(reaction && !reduced ? REACTION_FPS : IDLE_FPS);
      const seconds = now / 1000;
      const calm = reduced ? 0 : 1;
      const blink = Math.max(0, 1 - Math.abs((now % 4200) - 4080) / 110);
      const share = reaction ? Math.min(elapsed / duration, 1) : 0;
      const envelope = Math.min(
        1,
        Math.sin(Math.PI * share) * Math.max(duration / 700, 1),
      );
      const entry = reaction?.entry ?? reactions.idle;
      const state =
        reaction && entry.expression
          ? puppetFace(entry.expression, reduced ? 1 : envelope)
          : puppetFace('blink', blink * calm);
      const pose = blendMotion(
        from,
        reduced ? PUPPET_REST : puppetMove(entry.pose, share),
        Math.min(Math.max((now - blendAt) / BLEND_MS, 0), 1),
      );
      last = pose;

      const effect = reduced || !skill ? undefined : reaction?.entry.effect;
      const age = elapsed / 1000;
      const end = (effect === 'skill' ? PUPPET_SKILL_MS : SPARK_MS) / 1000;
      const power = effect ? Math.min(age / 0.2, (end - age) / 0.55, 1) : 0;
      const casting = effect === 'skill' ? power : 0;
      const release = casting * Math.exp(-(((age - 0.9) / 0.22) ** 2));
      glowing = power > 0;

      // Follows the pointer for a while, then glances around on its own
      const watching = now - look.at < LOOK_MS;
      const glance = Math.sin(seconds * 0.37) * Math.sin(seconds * 0.23 + 1);
      look.x += ((watching ? look.toX : glance * 0.7) - look.x) * 0.12;
      look.y += ((watching ? look.toY : 0) - look.y) * 0.12;
      const x = look.x * calm;
      const y = look.y * calm;

      set('time', reduced ? 0 : seconds);
      set('wind', calm);
      set(
        'head',
        x,
        y + pose.nod,
        x * 0.03 + pose.tilt + 0.008 * Math.sin(seconds * 0.8) * calm,
        0,
      );
      set('face', state.open, state.joy, state.mouth, state.oh);
      set(
        'move',
        pose.lean + 5 * Math.sin(seconds * 0.7) * calm,
        pose.hop,
        Math.sin(seconds * 1.7) * calm,
        casting * 5 * Math.sin(seconds * 9),
      );
      set('scale', pose.flip, pose.wide, pose.tall, middle);
      set('dash', pose.dash);
      const [red, green, blue] = colors[1] ?? [1, 1, 1];
      set('aura', red, green, blue, Math.min(casting * 0.7 + release * 0.3, 1));
      const start = Math.max(Math.abs(age - 0.62), Math.abs(age - 1.05) - 0.1);
      const trick = casting * Math.max(0, 1 - start / 0.32);
      set(
        'magic',
        skill?.name === 'hack' ? trick : 0,
        skill?.name === 'arcade' ? release : 0,
        // The band starts above the head and leaves below the feet
        casting ? -300 + ((age * 1.1) % 1.6) * 2100 : -9000,
        seconds % 60,
      );
      set('gaze', x * 2.2, y * 1.3);
      gl.viewport(0, 0, canvas.width, canvas.height);
      drawBody = () => {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      drawAll = () => {
        if (!glowing) {
          drawBody();
          return;
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        drawEffects(false, age, power);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        drawEffects(true, age, power);
        gl.disable(gl.BLEND);
      };
      drawAll();
      firstFrame?.();
      firstFrame = undefined;
    });

    function setAvailable(value: boolean) {
      if (available && !value) {
        reaction = undefined;
      }
      available = value;
      clock.setActive(available && !disposed);
    }

    function lost(event: Event) {
      event.preventDefault();
      setAvailable(false);
      onLoss();
    }
    canvas.addEventListener('webglcontextlost', lost);

    return {
      bounds,
      resize(width: number, height: number, scale: number) {
        canvas.width = Math.round(width * 2);
        canvas.height = Math.round(height * 2);
        const { factor, bottom } = layoutVrmArtwork(
          width,
          height,
          scale,
          (motion[3] - motion[0]) * density,
          (motion[4] - motion[1]) * density,
        );
        const unit = 1 / (density * factor);
        const view = [
          (motion[0] + motion[3]) / 2 - (width * unit) / 2,
          rig.feet - motion[1] - bottom * unit,
          width * unit,
          height * unit,
        ];
        set('view', ...view);
        if (effects && paint) {
          activate(effects);
          paint('view', ...view);
          activate(program);
        }
      },
      react(event: VrmEvent) {
        if (!available) {
          return;
        }
        play(
          event === 'tap' ? taps[tapCount++ % taps.length] : reactions[event],
        );
      },
      look(x: number, y: number) {
        look.toX = Math.max(-1, Math.min(1, x));
        look.toY = Math.max(-1, Math.min(1, y));
        look.at = performance.now();
      },
      setReduced(value: boolean) {
        reduced = value;
      },
      setAvailable,
      hit(x: number, y: number, threshold: number) {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (x < 0 || y < 0 || x >= width || y >= height || gl.isContextLost()) {
          return false;
        }
        // Light around the figure must not catch clicks
        if (glowing) {
          drawBody();
        }
        gl.readPixels(
          Math.floor((x * canvas.width) / width),
          canvas.height - 1 - Math.floor((y * canvas.height) / height),
          1,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixel,
        );
        if (glowing) {
          drawAll();
        }
        return pixel[3] > threshold;
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        setAvailable(false);
        canvas.removeEventListener('webglcontextlost', lost);
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
