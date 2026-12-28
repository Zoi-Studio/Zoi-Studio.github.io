// Films tools/app-video/index.html into the site's hero video, poster and captions.
//   node tools/app-video/render.mjs            the whole film (a few minutes)
//   node tools/app-video/render.mjs 5 12.5     only stills at these seconds, into a temporary folder
// Needs Node 22+, Google Chrome and ffmpeg.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '../..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WIDTH = 280, HEIGHT = 598, SCALE = 2, FPS = 30;   // the phone's screen on the page, at 2x
const POSTER_AT = 10;                                   // the cup, found and within reach
const WORKERS = 4;                                      // Chromes filming at the same time
const SHIFT = 200;                                      // frames before a Chrome is replaced: it dies after about 600
const stills = process.argv.slice(2).map(Number);

/* A headless Chrome showing the film. Every call fails, rather than hangs, if Chrome dies. */
async function openCamera() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'app-film-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = once(chrome, 'close');
  const close = async () => {
    chrome.kill();
    await gone;
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  const within = (promise, what) => {
    let timer;
    return Promise.race([
      promise,
      gone.then(() => { throw new Error('Chrome quit'); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} took too long`)), 15000); }),
    ]).finally(() => clearTimeout(timer));
  };
  try {
    const port = await within(new Promise((resolve) => {
      let log = '';
      chrome.stderr.on('data', (chunk) => {
        log += chunk;
        const match = log.match(/ws:\/\/[^:]+:(\d+)/);
        if (match) resolve(match[1]);
      });
    }), 'Starting Chrome');
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    const socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
    await within(once(socket, 'open'), 'Connecting');
    let lastId = 0;
    const waiting = new Map();
    let pageLoaded;
    const loaded = new Promise((resolve) => { pageLoaded = resolve; });
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === 'Page.loadEventFired') pageLoaded();
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    };
    const send = (method, params = {}) => within(new Promise((resolve, reject) => {
      waiting.set(++lastId, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
      socket.send(JSON.stringify({ id: lastId, method, params }));
    }), method);
    const run = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    const shoot = async (time, format) => {
      const lost = await run(`AppFilm.render(${time}); document.querySelector('canvas').getContext('webgl2').isContextLost()`);
      if (lost) throw new Error('3D context lost');
      const { data } = await send('Page.captureScreenshot', format === 'png' ? { format } : { format, quality: 96 });
      return Buffer.from(data, 'base64');
    };
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });
    await send('Page.enable');
    await send('Page.navigate', { url: pathToFileURL(path.join(HERE, 'index.html')).href + '#still' });
    await within(loaded, 'Loading the page');
    return { run, shoot, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/* Saves every shot { time, file }, several Chromes at once; a failed shot is taken again by a new one. */
async function film(shots, format) {
  const queue = [];
  for (let i = 0; i < shots.length; i += SHIFT) queue.push(shots.slice(i, i + SHIFT));
  let saved = 0;
  const work = async () => {
    for (let batch = queue.shift(); batch; batch = queue.shift()) {
      for (let next = 0, failures = 0; next < batch.length;) {
        let camera;
        try {
          camera = await openCamera();
          for (; next < batch.length; next++, failures = 0) {
            fs.writeFileSync(batch[next].file, await camera.shoot(batch[next].time, format));
            if (++saved % 400 === 0) console.log(`${Math.round(saved / shots.length * 100)}%`);
          }
        } catch (error) {
          if (++failures === 4) throw error;
          console.log(`${batch[next].time.toFixed(2)} s: ${error.message}, trying again`);
        } finally {
          await camera?.close();
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, work));
}
async function ffmpeg(args) {
  const [code] = await once(spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }), 'close');
  if (code) throw new Error(`ffmpeg failed (${code})`);
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'app-frames-'));
if (stills.length) {
  await film(stills.map((time) => ({ time, file: path.join(folder, `${time}.png`) })), 'png');
  console.log(folder);
} else {
  try {
    const camera = await openCamera();
    const length = await camera.run('AppFilm.length');
    const lines = (await camera.run('AppFilm.captions()')).map((cue) => '  ' + JSON.stringify(cue)).join(',\n');
    const poster = path.join(folder, 'poster.png');
    fs.writeFileSync(poster, await camera.shoot(POSTER_AT, 'png'));
    await camera.close();

    const shots = Array.from({ length: Math.round(length * FPS) }, (_, i) => ({ time: i / FPS, file: path.join(folder, `${String(i).padStart(5, '0')}.jpg`) }));
    await film(shots, 'jpeg');

    const video = path.join(SITE, 'Assets/Video/tasksight.mp4');
    await ffmpeg(['-framerate', String(FPS), '-i', path.join(folder, '%05d.jpg'),
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-g', String(FPS * 5), '-movflags', '+faststart', video]);
    await ffmpeg(['-i', poster, '-q:v', '4', path.join(SITE, 'Assets/Video/tasksight.jpg')]);
    fs.writeFileSync(path.join(SITE, 'js/app-captions.js'),
      `/* Written by tools/app-video/render.mjs: what the app says in the hero video, as [seconds, words]. */\nvar appCaptions = [\n${lines}\n];\n`);
    console.log(`${video}: ${(fs.statSync(video).size / 1e6).toFixed(1)} MB`);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
