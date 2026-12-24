import { type VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
  createVrmClock,
  type IVrmBounds,
  type IVrmManifest,
  layoutVrmArtwork,
  resolveVrmExpression,
  VRM_IDLE_FPS,
  VRM_REACTION_FPS,
  type VrmEvent,
  vrmPixelsPerUnit,
} from '../shared/mascot-vrm';

import { measureVrmBounds, vrmPoseAngles } from './mascot-vrm-bounds';

function boxFromArray(box: IVrmBounds['rest']) {
  return new Box3(
    new Vector3(box[0], box[1], box[2]),
    new Vector3(box[3], box[4], box[5]),
  );
}

function boxToArray(box: Box3): IVrmBounds['rest'] {
  return [...box.min.toArray(), ...box.max.toArray()];
}

function disposeModel(scene: Scene | VRM['scene']) {
  const bitmaps = new Set<ImageBitmap>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    for (const material of [object.material].flat()) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture && value.image instanceof ImageBitmap) {
          bitmaps.add(value.image);
        }
      }
    }
  });
  VRMUtils.deepDispose(scene);
  for (const bitmap of bitmaps) {
    bitmap.close();
  }
}

export async function mount(
  canvas: HTMLCanvasElement,
  manifest: IVrmManifest,
  bytes: Uint8Array,
  onLoss: () => void,
  onFirstFrame?: () => void,
) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error('WebGL2 unavailable');
  }

  let renderer: WebGLRenderer | undefined;
  let modelScene: VRM['scene'] | undefined;
  const release = () => {
    if (modelScene) {
      disposeModel(modelScene);
    }
    renderer?.dispose();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  try {
    const loader = new GLTFLoader().register(
      (parser) => new VRMLoaderPlugin(parser),
    );
    const asset = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
    const vrm: VRM | undefined = asset.userData.vrm;
    modelScene = vrm?.scene ?? asset.scene;
    if (!vrm || gl.isContextLost()) {
      throw new Error('VRM or WebGL2 unavailable');
    }

    renderer = new WebGLRenderer({ canvas, context: gl, alpha: true });
    // Thin outlines break into dots at one pixel per point, so draw at double size
    renderer.setPixelRatio(2);
    renderer.setClearColor(0, 0);
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    scene.add(
      new HemisphereLight(0xffffff, 0x777087, manifest.lighting.ambient),
    );
    const key = new DirectionalLight(0xffffff, manifest.lighting.key);
    key.position.set(2, 3, 4);
    scene.add(key, vrm.scene);
    VRMUtils.rotateVRM0(vrm);

    const { humanoid, expressionManager } = vrm;
    const head = humanoid.getNormalizedBoneNode('head');
    const spine = humanoid.getNormalizedBoneNode('spine');
    const left = humanoid.getNormalizedBoneNode('leftUpperArm');
    const right = humanoid.getNormalizedBoneNode('rightUpperArm');
    const elbow = humanoid.getNormalizedBoneNode('rightLowerArm');
    const hand = humanoid.getNormalizedBoneNode('rightHand');
    const reactions = {
      ...manifest.reactions,
      rightClick: manifest.reactions.rightClick ?? manifest.reactions.startle,
    };
    function applyPose(angles: ReturnType<typeof vrmPoseAngles>) {
      if (head) {
        head.rotation.x = angles.headX;
      }
      if (spine) {
        spine.rotation.z = angles.spineZ;
      }
      if (left) {
        left.rotation.z = angles.leftArmZ;
      }
      if (right) {
        right.rotation.set(
          angles.rightArmX,
          right.rotation.y,
          angles.rightArmZ,
        );
      }
      if (elbow) {
        elbow.rotation.z = angles.rightElbowZ;
      }
      if (hand) {
        hand.rotation.x = angles.rightHandX;
      }
    }

    const storedBounds = manifest.camera.bounds;
    const sample = new Box3();
    const { rest, motion } = storedBounds
      ? {
          rest: boxFromArray(storedBounds.rest),
          motion: boxFromArray(storedBounds.motion),
        }
      : measureVrmBounds(
          Object.values(reactions).map(({ pose }) => pose),
          (angles) => {
            applyPose(angles);
            humanoid.update();
            vrm.scene.updateMatrixWorld(true);
            return sample.setFromObject(vrm.scene, true);
          },
        );
    applyPose(vrmPoseAngles('rest', 0, 0, 0));
    humanoid.update();
    vrm.scene.updateMatrixWorld(true);

    const restSize = rest.getSize(new Vector3());
    const size = motion.getSize(new Vector3());
    const center = motion.getCenter(new Vector3());
    if (rest.isEmpty() || restSize.y <= 0) {
      throw new Error('VRM has no drawable bounds');
    }
    const pixelsPerUnit = vrmPixelsPerUnit(
      restSize.x,
      restSize.y,
      manifest.camera.padding,
    );
    const expressionNames = Object.keys(expressionManager?.expressionMap ?? {});
    const expressions = new Map(
      Object.entries(reactions).map(([event, entry]) => [
        event,
        resolveVrmExpression(entry, expressionNames),
      ]),
    );
    const pixel = new Uint8Array(4);
    let reduced = false;
    let reaction: { event: VrmEvent; at: number } | undefined;
    let previousExpression: string | null = null;
    let available = false;
    let disposed = false;
    let firstFrame = onFirstFrame;

    const clock = createVrmClock((now, delta) => {
      const elapsed = reaction ? now - reaction.at : Number.POSITIVE_INFINITY;
      const duration = reduced ? 450 : 900;
      if (elapsed >= duration) {
        reaction = undefined;
      }
      clock.setRate(reaction && !reduced ? VRM_REACTION_FPS : VRM_IDLE_FPS);
      const phase = now % 4200;
      const blink = reduced ? 0 : Math.max(0, 1 - Math.abs(phase - 4080) / 110);
      const event = reaction?.event ?? (blink ? 'blink' : 'idle');
      const entry = reactions[event];
      const expression = expressions.get(event) ?? null;
      const envelope = reaction ? Math.sin((Math.PI * elapsed) / duration) : 0;
      const pose = reduced ? 0 : envelope;
      if (previousExpression) {
        expressionManager?.setValue(previousExpression, 0);
      }
      if (expression) {
        expressionManager?.setValue(
          expression,
          reaction && !reduced ? envelope : event === 'blink' ? blink : 1,
        );
      }
      previousExpression = expression;

      applyPose(
        vrmPoseAngles(
          entry.pose,
          pose,
          reduced ? 0 : Math.sin(now / 850),
          reaction && entry.pose === 'wave' ? Math.sin(elapsed / 65) : 0,
        ),
      );
      vrm.update(reduced ? 0 : delta);
      renderer.render(scene, camera);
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
      bounds: { rest: boxToArray(rest), motion: boxToArray(motion) },
      resize(width: number, height: number, scale: number) {
        renderer.setSize(width, height, false);
        const aspect = width / height;
        const { factor, bottom } = layoutVrmArtwork(
          width,
          height,
          scale,
          size.x * pixelsPerUnit,
          size.y * pixelsPerUnit,
        );
        const unitsPerPixel = 1 / (pixelsPerUnit * factor);
        const halfHeight = (height * unitsPerPixel) / 2;
        const targetY = motion.min.y + (bottom - height / 2) * unitsPerPixel;
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.position.set(center.x, targetY, motion.max.z + 3);
        camera.lookAt(center.x, targetY, center.z);
        camera.updateProjectionMatrix();
      },
      react(event: VrmEvent) {
        if (!available) {
          return;
        }
        reaction = { event, at: performance.now() };
        clock.setRate(reduced ? VRM_IDLE_FPS : VRM_REACTION_FPS);
      },
      setReduced(value: boolean) {
        if (value && !reduced) {
          vrm.springBoneManager?.reset();
        }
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
