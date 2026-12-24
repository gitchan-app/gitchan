// Bakes the fallback frames of a mascot with its real renderer,
// then stores the file digest and bounds of a VRM in the manifest.

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const root = path.join(__dirname, '../..');
const id = process.argv.at(-1);
const directory = path.join(root, 'assets/mascots', id);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gitchan-bake-'));

app.setPath('userData', profile);
app.dock?.hide();

// Runs in the page. Time is driven by hand so every bake is repeatable.
async function bake(manifest, bytes, layers) {
  let now = 0;
  let queue = [];
  Object.defineProperty(window, 'devicePixelRatio', { value: 2 });
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => queue.push(callback);
  window.cancelAnimationFrame = () => {
    queue = [];
  };
  function run(milliseconds) {
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(now + 10, end);
      const callbacks = queue;
      queue = [];
      for (const callback of callbacks) {
        callback(now);
      }
    }
  }
  async function shoot(event, elapsed) {
    const canvas = document.createElement('canvas');
    document.body.replaceChildren(canvas);
    now = 0;
    queue = [];
    const avatar = await (layers
      ? window.GitChanPuppet
      : window.GitChan3D
    ).mount(
      canvas,
      manifest,
      layers
        ? (file) => layers[file]
        : Uint8Array.from(atob(bytes), (value) => value.charCodeAt(0)),
      () => {},
    );
    avatar.resize(200, 450, 100);
    avatar.setAvailable(true);
    // Settle the hair and stop where the idle sway is centered
    run(850 * Math.PI);
    if (event) {
      avatar.react(event);
      run(elapsed);
    }
    const url = canvas.toDataURL('image/webp', 0.92);
    const { bounds } = avatar;
    avatar.dispose();
    return { url, bounds };
  }

  const { bounds } = await shoot();
  manifest.camera.bounds = bounds;
  const images = {};
  images.idle = (await shoot()).url;
  for (const event of Object.keys(manifest.reactions)) {
    if (event !== 'idle') {
      images[event] = (await shoot(event, 450)).url;
    }
  }
  return { bounds, images };
}

async function main() {
  await app.whenReady();
  const file = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  const puppet = manifest.kind === 'puppet';
  const bytes = puppet
    ? Buffer.alloc(0)
    : fs.readFileSync(path.join(directory, manifest.model));
  const layers = puppet
    ? Object.fromEntries(
        Object.values(manifest.layers).map((name) => [
          name,
          `data:image/webp;base64,${fs.readFileSync(path.join(directory, name)).toString('base64')}`,
        ]),
      )
    : null;
  if (!puppet) {
    delete manifest.camera.bounds;
  }

  // The fallback frames show poses only, without the light of a skill
  const { skill: _skill, ...still } = structuredClone(manifest);
  if (puppet) {
    for (const reaction of [
      ...Object.values(still.reactions),
      ...(still.taps ?? []),
    ]) {
      // A spin is seen from its edge halfway, which makes a poor still
      reaction.pose = reaction.pose === 'spin' ? 'dance' : reaction.pose;
    }
  }

  const window = new BrowserWindow({
    show: false,
    webPreferences: { backgroundThrottling: false },
  });
  const page = path.join(profile, 'index.html');
  fs.writeFileSync(page, '<!doctype html><body></body>');
  await window.loadFile(page);
  await window.webContents.executeJavaScript(
    `${fs.readFileSync(
      path.join(root, `build/mascot-${puppet ? 'puppet' : '3d'}-renderer.js`),
      'utf8',
    )};0`,
  );
  const { bounds, images } = await window.webContents.executeJavaScript(
    `(${bake})(${JSON.stringify(still)}, "${bytes.toString('base64')}", ${JSON.stringify(layers)})`,
  );

  for (const [event, url] of Object.entries(images)) {
    fs.writeFileSync(
      path.join(directory, manifest.frames[event]),
      Buffer.from(url.split(',')[1], 'base64'),
    );
  }
  if (!puppet) {
    manifest.sha256 = createHash('sha256').update(bytes).digest('hex');
    manifest.camera.bounds = bounds;
  }
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(
    `Baked ${Object.keys(images).length} frames for ${id}\n`,
  );
}

main()
  .catch((error) => {
    process.stderr.write(`${error.stack}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(profile, { recursive: true, force: true });
    app.exit(process.exitCode ?? 0);
  });
