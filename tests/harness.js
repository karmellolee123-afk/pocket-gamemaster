// Loads the real Pocket Gamemaster page (app/renderer/index.html) in a simulated browser, so tests run
// the exact rules code the app uses. Nothing here re-implements a rule.
const path = require('path');
const fs = require('fs');
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom');

const ORIGIN = 'http://pocket-gamemaster.test/';
// serves app/renderer as if it were a website, so localStorage works like in a browser
class AppFiles extends ResourceLoader {
  fetch(url, opts) {
    if (!url.startsWith(ORIGIN)) return null;
    const file = path.join(RENDERER, decodeURIComponent(url.slice(ORIGIN.length).split(/[?#]/)[0]));
    if (!file.startsWith(RENDERER)) return null;
    return Promise.resolve(fs.readFileSync(file));
  }
}

const RENDERER = path.resolve(__dirname, '../app/renderer');

async function loadApp() {
  const html = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String((e && e.message) || e)));
  const dom = new JSDOM(html, {
    url: ORIGIN + 'index.html',
    runScripts: 'dangerously',
    resources: new AppFiles(),
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      // things jsdom doesn't have
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
      w.ResizeObserver = w.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
      w.IntersectionObserver = w.IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} };
      // a do-nothing drawing surface: every call works, nothing is drawn
      const noop = new Proxy(function () {}, { get: (t, k) => (k === 'canvas' ? null : k === 'measureText' ? () => ({ width: 0 }) : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop), apply: () => noop, set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop;
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
      w.scrollTo = () => {};
      w.AudioContext = undefined;
    },
  });
  const w = dom.window;
  await new Promise((res) => (w.document.readyState === 'complete' ? res() : w.addEventListener('load', res)));
  // let deferred start-up code run
  for (let i = 0; i < 20 && !(w.D35 && w.Engine && w.FX35 && w.SRD); i++) await new Promise((r) => setTimeout(r, 50));
  return { w, errors, close: () => w.close() };
}

module.exports = { loadApp, RENDERER };
