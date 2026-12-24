import {
  type IPuppetManifest,
  PUPPET_LAYERS,
  puppetFace,
  puppetPose,
} from '../shared/mascot-puppet';
import {
  createVrmClock,
  layoutVrmArtwork,
  VRM_REACTION_FPS,
  type VrmEvent,
  vrmPixelsPerUnit,
} from '../shared/mascot-vrm';

import { PUPPET_FRAGMENT, PUPPET_VERTEX } from './mascot-puppet-shader';

const IDLE_FPS = 24;
const LOOK_MS = 2500;

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, PUPPET_VERTEX],
    [gl.FRAGMENT_SHADER, PUPPET_FRAGMENT],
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
    const program = compile(gl);
    const activate = gl.useProgram.bind(gl);
    activate(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    const set = (name: string, ...values: number[]) => {
      if (!places.has(name)) {
        places.set(name, gl.getUniformLocation(program, name));
      }
      const place = places.get(name) ?? null;
      const write = [gl.uniform1f, gl.uniform2f, gl.uniform3f, gl.uniform4f][
        values.length - 1
      ] as (place: WebGLUniformLocation | null, ...values: number[]) => void;
      write.call(gl, place, ...values);
    };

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
    const density = vrmPixelsPerUnit(
      rest[3] - rest[0],
      rest[4] - rest[1],
      manifest.camera.padding,
    );
    const reactions = {
      ...manifest.reactions,
      rightClick: manifest.reactions.rightClick ?? manifest.reactions.startle,
    };
    const pixel = new Uint8Array(4);
    const look = { x: 0, y: 0, toX: 0, toY: 0, at: Number.NEGATIVE_INFINITY };
    let reduced = false;
    let available = false;
    let disposed = false;
    let reaction: { event: VrmEvent; at: number } | undefined;
    let firstFrame = onFirstFrame;

    const clock = createVrmClock((now) => {
      const duration = reduced ? 450 : 900;
      const elapsed = reaction ? now - reaction.at : Number.POSITIVE_INFINITY;
      if (elapsed >= duration) {
        reaction = undefined;
      }
      clock.setRate(reaction && !reduced ? VRM_REACTION_FPS : IDLE_FPS);
      const seconds = now / 1000;
      const calm = reduced ? 0 : 1;
      const blink = Math.max(0, 1 - Math.abs((now % 4200) - 4080) / 110);
      const envelope = reaction ? Math.sin((Math.PI * elapsed) / duration) : 0;
      const entry = reactions[reaction?.event ?? 'idle'];
      const state = reaction
        ? puppetFace(entry.expression, reduced ? 1 : envelope)
        : puppetFace('blink', blink * calm);
      const pose = puppetPose(
        entry.pose,
        envelope * calm,
        Math.sin(elapsed / 90),
      );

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
        0,
      );
      set('gaze', x * 2.2, y * 1.3);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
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
        set(
          'view',
          (motion[0] + motion[3]) / 2 - (width * unit) / 2,
          rig.feet - motion[1] - bottom * unit,
          width * unit,
          height * unit,
        );
      },
      react(event: VrmEvent) {
        if (!available) {
          return;
        }
        reaction = { event, at: performance.now() };
        clock.setRate(reduced ? IDLE_FPS : VRM_REACTION_FPS);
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
        gl.readPixels(
          Math.floor((x * canvas.width) / width),
          canvas.height - 1 - Math.floor((y * canvas.height) / height),
          1,
          1,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixel,
        );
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
