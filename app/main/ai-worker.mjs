/* The AI helper process. Loads the model only when a question arrives, answers it, and lets the manager end it.
   Runs at below-normal priority with a capped thread count so games and voice chat stay smooth. */
import { getLlama, LlamaChatSession } from 'node-llama-cpp';

const port = process.parentPort;
let llama = null, model = null, modelFile = '';
const controllers = new Map();

const post = (m) => { try { port.postMessage(m); } catch (e) { /* parent went away */ } };
const stripThoughts = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();

let gpuMode = 'auto';
async function ensureModel(id, modelPath, gpu) {
  const want = ['auto', 'cpu', 'max'].includes(gpu) ? gpu : 'auto';
  if (llama && want !== gpuMode) { if (model) { await model.dispose(); model = null; } try { await llama.dispose(); } catch (e) { /* fine */ } llama = null; }
  gpuMode = want;
  if (!llama) { post({ type: 'loading', id, stage: 'engine' }); llama = await getLlama({ gpu: want === 'cpu' ? false : 'auto', build: 'never' }); }
  if (!model || modelFile !== modelPath) {
    if (model) { await model.dispose(); model = null; }
    post({ type: 'loading', id, stage: 'model' });
    model = await llama.loadModel({ modelPath, gpuLayers: want === 'cpu' ? 0 : want === 'max' ? 'max' : 'auto' });
    modelFile = modelPath;
  }
  return model;
}

async function handleAsk(msg) {
  const t0 = Date.now();
  const ctrl = new AbortController(); controllers.set(msg.id, ctrl);
  let context = null;
  try {
    const m = await ensureModel(msg.id, msg.modelPath, msg.gpu);
    if (ctrl.signal.aborted) throw new Error('Stopped');
    post({ type: 'loading', id: msg.id, stage: 'thinking' });
    context = await m.createContext({ contextSize: { max: msg.contextSize }, threads: msg.threads });
    const session = new LlamaChatSession({ contextSequence: context.getSequence(), systemPrompt: msg.system || undefined });
    const grammar = msg.schema ? await llama.createGrammarForJsonSchema(msg.schema) : msg.jsonMode ? await llama.getGrammarFor('json') : undefined;
    let text = await session.prompt(msg.prompt, {
      grammar, maxTokens: msg.maxTokens, temperature: msg.temperature, signal: ctrl.signal, stopOnAbortSignal: true,
      budgets: { thoughtTokens: 0 },
      onTextChunk: grammar ? undefined : (chunk) => post({ type: 'token', id: msg.id, text: chunk }),
    });
    text = stripThoughts(text);
    let json = null;
    if (grammar) { try { json = msg.schema ? grammar.parse(text) : JSON.parse(text); } catch (e) { json = null; } }
    post({ type: 'done', id: msg.id, text, json, ms: Date.now() - t0, stopped: ctrl.signal.aborted });
  } catch (e) {
    const aborted = ctrl.signal.aborted;
    post({ type: 'error', id: msg.id, code: aborted ? 'cancelled' : 'ai_error', message: aborted ? 'Stopped' : String((e && e.message) || e) });
  } finally {
    controllers.delete(msg.id);
    if (context) { try { await context.dispose(); } catch (e) { /* ignore */ } }
  }
}

port.on('message', (e) => {
  const msg = e.data || {};
  if (msg.type === 'ask') handleAsk(msg);
  else if (msg.type === 'cancel') { const c = controllers.get(msg.id); if (c) c.abort(); }
});
