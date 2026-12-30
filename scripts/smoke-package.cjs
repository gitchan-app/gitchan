/**
 * Starts an installed app with a fresh profile and waits until the mascot is
 * drawn, so a package that installs but does not run fails the build.
 *
 * Usage: node scripts/smoke-package.cjs path-to-the-app [extra arguments]
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 9333;
const LIMIT_MS = 120000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs an expression in a page through the debugging protocol. */
async function evaluate(page, expression) {
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  try {
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(new Error('Page connection failed'));
    });
    const answer = new Promise((resolve) => {
      socket.onmessage = ({ data }) => resolve(JSON.parse(data));
    });
    socket.send(
      JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true },
      }),
    );
    return (await answer).result?.result?.value;
  } finally {
    socket.close();
  }
}

async function main([executable, ...extra]) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gitchan-smoke-'));
  // The first run asks to move the app on macOS, which nobody can answer here
  fs.mkdirSync(path.join(profile, 'FirstRun'));
  fs.writeFileSync(path.join(profile, 'FirstRun', 'gitchan-first-run'), '');

  const app = spawn(
    executable,
    [
      `--user-data-dir=${profile}`,
      `--remote-debugging-port=${PORT}`,
      '--enable-logging',
      ...extra,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let log = '';
  let ended = null;
  for (const stream of [app.stdout, app.stderr]) {
    stream.on('data', (chunk) => {
      log += chunk;
    });
  }
  app.on('error', (error) => {
    ended = error.message;
  });
  app.on('exit', (code, signal) => {
    ended ??= `exit ${code ?? signal}`;
  });

  let state = 'no window yet';
  try {
    for (const start = Date.now(); Date.now() - start < LIMIT_MS; ) {
      if (ended) {
        throw new Error(`The app stopped early, ${ended}`);
      }
      await wait(1000);
      const pages = await fetch(`http://127.0.0.1:${PORT}/json`)
        .then((response) => response.json())
        .catch(() => []);
      const mascot = pages.find(({ url }) => url.endsWith('mascot.html'));
      const main = pages.find(({ url }) => url.includes('index.html'));
      if (!mascot || !main) {
        state = `windows: ${pages.map(({ url }) => url).join(', ') || 'none'}`;
        continue;
      }
      const shown = await evaluate(
        mascot,
        'Boolean(currentModelId && !isLoading && (model || avatar || flatFallback)) && currentModelId',
      ).catch(() => null);
      const drawn = await evaluate(
        main,
        'document.getElementById("root")?.childElementCount > 0',
      ).catch(() => null);
      state = `mascot ${shown}, main window ${drawn}`;
      if (shown && drawn) {
        // biome-ignore lint/suspicious/noConsole: report the result
        console.log(`The app runs. Mascot ${shown} is on screen.`);
        return;
      }
    }
    throw new Error(`The app never became ready, ${state}`);
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: show why the app failed
    console.error(log.slice(-6000));
    throw error;
  } finally {
    app.kill();
  }
}

main(process.argv.slice(2)).then(
  () => process.exit(0),
  (error) => {
    // biome-ignore lint/suspicious/noConsole: report the result
    console.error(error.message);
    process.exit(1);
  },
);
