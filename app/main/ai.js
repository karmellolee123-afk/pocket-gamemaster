/* Local AI manager (main process).
   The model only runs inside a separate low-priority helper process (ai-worker.mjs) that starts when someone asks
   something, answers, and then exits, so it frees all its memory. "Stay ready" keeps it alive for a few minutes. */
const { utilityProcess } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// smallest to biggest: the power slider picks one (bigger is smarter but needs more memory and a better graphics card)
const MODELS = [
  { id: 'qwen35-0.8b', name: 'Tiny brain', detail: 'Qwen3.5 0.8B · about 0.6 GB · for older or low-memory PCs · Apache 2.0', uri: 'hf:unsloth/Qwen3.5-0.8B-GGUF:Q4_K_M', sizeGB: 0.6, tier: 1 },
  { id: 'qwen35-2b', name: 'Small brain', detail: 'Qwen3.5 2B · about 1.4 GB · good on laptops · Apache 2.0', uri: 'hf:unsloth/Qwen3.5-2B-GGUF:Q4_K_M', sizeGB: 1.4, tier: 2 },
  { id: 'qwen35-4b', name: 'Standard brain', detail: 'Qwen3.5 4B · about 3 GB · Apache 2.0', uri: 'hf:bartowski/Qwen_Qwen3.5-4B-GGUF:Q4_K_M', sizeGB: 3.0, tier: 3 },
  { id: 'qwen35-9b', name: 'Big brain', detail: 'Qwen3.5 9B · about 5.7 GB · best with a graphics card with 8 GB or more · Apache 2.0', uri: 'hf:bartowski/Qwen_Qwen3.5-9B-GGUF:Q4_K_M', sizeGB: 5.7, tier: 4 },
];
const MODEL_DEFAULT = 'qwen35-4b';

let app = null, store = null, win = null;
let worker = null, workerReady = false, idleTimer = null;
let downloading = null; // { modelId, downloader, total, done }
const pending = new Map(); // id -> { resolve, reject }
const queue = [];
let busy = false;

function init(a, s) { app = a; store = s; fs.mkdirSync(modelsDir(), { recursive: true }); }
function attach(w) { win = w; }
const modelsDir = () => path.join(app.getPath('userData'), 'models');
const send = (ev) => { if (win && !win.isDestroyed()) win.webContents.send('ai:event', ev); };

function cfg() {
  const s = store.getSettings().ai || {};
  return { autoDownload: s.autoDownload !== false, model: s.model || MODEL_DEFAULT, power: s.power || 'ondemand', stayMinutes: Number(s.stayMinutes) || 5, paths: s.paths || {}, customPath: s.customPath || '', gpu: ['auto', 'cpu', 'max'].includes(s.gpu) ? s.gpu : 'auto', context: [4096, 8192, 16384].includes(Number(s.context)) ? Number(s.context) : 8192 };
}
function configure(patch) {
  const cur = cfg();
  const next = Object.assign({}, cur, patch || {});
  if (!['off', 'ondemand', 'stay'].includes(next.power)) next.power = 'ondemand';
  store.setSettings({ ai: next });
  if (next.power !== 'stay' || next.model !== cur.model || next.gpu !== cur.gpu) stopWorker();
  return status();
}
function modelPath(c = cfg()) {
  if (c.model === 'custom') return c.customPath && fs.existsSync(c.customPath) ? c.customPath : '';
  const p = c.paths[c.model];
  return p && fs.existsSync(p) ? p : '';
}
function status() {
  const c = cfg();
  return {
    power: c.power, model: c.model, stayMinutes: c.stayMinutes, customPath: c.customPath, gpu: c.gpu, context: c.context,
    models: MODELS.map((m) => ({ id: m.id, name: m.name, detail: m.detail, sizeGB: m.sizeGB, tier: m.tier, downloaded: !!(c.paths[m.id] && fs.existsSync(c.paths[m.id])) })),
    ready: !!modelPath(c), running: !!worker, busy,
    downloading: downloading ? { modelId: downloading.modelId, total: downloading.total, done: downloading.done } : null,
    cpus: os.cpus().length, ramGB: Math.round(os.totalmem() / 1073741824),
  };
}

/* ---------- downloading a brain ---------- */
async function download(modelId) {
  const m = MODELS.find((x) => x.id === modelId);
  if (!m) throw new Error('Unknown model');
  if (downloading) throw new Error('A download is already running');
  const { createModelDownloader } = await import('node-llama-cpp');
  downloading = { modelId, downloader: null, total: 0, done: 0 };
  send({ type: 'download', state: 'start', modelId });
  try {
    const d = await createModelDownloader({
      modelUri: m.uri, dirPath: modelsDir(), showCliProgress: false, deleteTempFileOnCancel: false, skipExisting: true,
      onProgress: ({ totalSize, downloadedSize }) => {
        if (!downloading) return;
        downloading.total = totalSize; downloading.done = downloadedSize;
        send({ type: 'download', state: 'progress', modelId, total: totalSize, done: downloadedSize });
      },
    });
    downloading.downloader = d;
    const file = await d.download();
    const c = cfg(); const paths = Object.assign({}, c.paths, { [modelId]: file });
    store.setSettings({ ai: Object.assign({}, c, { paths, model: c.model === 'custom' && c.customPath ? c.model : modelId }) });
    send({ type: 'download', state: 'done', modelId });
    return status();
  } catch (e) {
    send({ type: 'download', state: 'error', modelId, message: String((e && e.message) || e) });
    throw e;
  } finally { downloading = null; }
}
async function cancelDownload() {
  if (downloading && downloading.downloader) { try { await downloading.downloader.cancel(); } catch (e) { /* ignore */ } }
  downloading = null; send({ type: 'download', state: 'cancelled' });
  return true;
}

/* ---------- the helper process ---------- */
// Each helper process keeps its own list of questions, so one that is shutting down can never swallow a new question.
function startWorker() {
  if (worker) return worker;
  const w = utilityProcess.fork(path.join(__dirname, 'ai-worker.mjs'), [], { serviceName: 'Pocket Gamemaster AI', stdio: 'ignore' });
  w.jobs = new Set();
  worker = w; workerReady = false;
  const lower = () => { try { os.setPriority(w.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* not allowed on some systems */ } };
  lower(); w.on('spawn', lower);
  w.on('message', (msg) => onWorkerMessage(w, msg));
  w.on('exit', () => {
    if (worker === w) { worker = null; workerReady = false; }
    if (w.jobs.size) {
      for (const id of w.jobs) {
        const p = pending.get(id); if (!p) continue;
        pending.delete(id);
        p.reject(w.stopping ? Object.assign(new Error('Stopped'), { code: 'cancelled' }) : Object.assign(new Error('The AI stopped unexpectedly'), { code: 'crashed' }));
      }
      w.jobs.clear(); busy = false;
    }
    send({ type: 'status', running: !!worker }); pump();
  });
  send({ type: 'status', running: true });
  return w;
}
function stopWorker() {
  clearTimeout(idleTimer);
  const w = worker; worker = null; workerReady = false;
  if (w) { w.stopping = true; try { w.kill(); } catch (e) { /* already gone */ } send({ type: 'status', running: false }); }
}
function onWorkerMessage(w, msg) {
  if (!msg || !msg.type) return;
  if (msg.type === 'token') return send({ type: 'token', id: msg.id, text: msg.text });
  if (msg.type === 'loading') return send({ type: 'loading', id: msg.id, stage: msg.stage });
  const p = pending.get(msg.id); if (!p) return;
  pending.delete(msg.id); w.jobs.delete(msg.id); clearTimeout(p.killTimer);
  busy = false;
  if (msg.type === 'done') p.resolve({ text: msg.text, json: msg.json, ms: msg.ms, stopped: !!msg.stopped });
  else p.reject(Object.assign(new Error(msg.message || 'AI error'), { code: msg.code || 'ai_error' }));
  // free everything right away unless the player asked it to stay ready
  const c = cfg();
  if (w !== worker) { /* already being shut down */ }
  else if (c.power === 'stay') { clearTimeout(idleTimer); idleTimer = setTimeout(stopWorker, c.stayMinutes * 60000); }
  else if (!queue.length) stopWorker();
  pump();
}

function ask(req) {
  const c = cfg();
  if (c.power === 'off') return Promise.reject(Object.assign(new Error('The AI is turned off in settings.'), { code: 'ai_off' }));
  const mp = modelPath(c);
  if (!mp) return Promise.reject(Object.assign(new Error('The AI brain is not downloaded yet.'), { code: 'no_model' }));
  return new Promise((resolve, reject) => {
    const id = String(req.id || Date.now() + Math.random());
    queue.push({ id, mp, req, resolve, reject });
    pump();
  });
}
function pump() {
  if (busy || !queue.length) return;
  const job = queue.shift();
  busy = true;
  clearTimeout(idleTimer);
  const w = startWorker();
  pending.set(job.id, { resolve: job.resolve, reject: job.reject });
  w.jobs.add(job.id);
  const threads = Math.max(2, Math.min(8, Math.floor(os.cpus().length / 2)));
  w.postMessage({
    type: 'ask', id: job.id, modelPath: job.mp, threads,
    system: String(job.req.system || '').slice(0, 40000), prompt: String(job.req.prompt || '').slice(0, 60000),
    schema: job.req.schema || null, jsonMode: !!job.req.jsonMode, maxTokens: Math.min(4096, Number(job.req.maxTokens) || 700),
    temperature: typeof job.req.temperature === 'number' ? job.req.temperature : 0.6,
    contextSize: Math.min(cfg().context || 16384, Number(job.req.contextSize) || 8192), gpu: cfg().gpu,
  });
}
function cancel(id) {
  const qi = queue.findIndex((j) => j.id === id);
  if (qi >= 0) { const [j] = queue.splice(qi, 1); j.reject(Object.assign(new Error('Stopped'), { code: 'cancelled' })); return true; }
  const p = pending.get(id);
  if (p && worker && worker.jobs.has(id)) {
    worker.postMessage({ type: 'cancel', id });
    // if it doesn't stop quickly (for example it is still loading), end the helper; it restarts on the next question
    clearTimeout(p.killTimer); p.killTimer = setTimeout(() => { if (pending.has(id)) stopWorker(); }, 1500);
    return true;
  }
  return false;
}
/* ---------- automatic first download ----------
   The AI downloads by itself the first time the app runs (and resumes after an interruption), picking the brain that
   fits this PC's memory. It waits a little after start-up so the app opens fast, never runs on battery-saver "off",
   and stops trying once a brain is on disk or the player turned the AI off or picked their own model file. */
function pickForThisPC() {
  const ram = os.totalmem() / 1073741824;
  if (ram < 6) return 'qwen35-0.8b';
  if (ram < 10) return 'qwen35-2b';
  return 'qwen35-4b';
}
let autoTimer = null;
function autoDownload(delayMs = 20000) {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(async () => {
    try {
      const c = cfg(), s = store.getSettings().ai || {};
      if (c.power === 'off' || s.autoDownload === false || downloading) return;
      if (c.model === 'custom' && c.customPath) return;
      if (MODELS.some((m) => c.paths[m.id] && fs.existsSync(c.paths[m.id]))) return; // already have one
      const id = s.model && MODELS.some((m) => m.id === s.model) ? s.model : pickForThisPC();
      send({ type: 'download', state: 'auto', modelId: id });
      await download(id);
    } catch (e) {
      // offline or interrupted: try again in 10 minutes; the partial file is kept and resumed
      autoDownload(600000);
    }
  }, delayMs);
}
function shutdown() { clearTimeout(autoTimer); queue.length = 0; stopWorker(); if (downloading) cancelDownload(); }

module.exports = { MODELS, init, attach, modelsDir, status, configure, download, cancelDownload, ask, cancel, shutdown, autoDownload };
