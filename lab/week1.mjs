import { dev1 } from './cases.mjs';
import { configuredExecutor, evaluate, h0, summarize } from './executor.mjs';
const { execute, model } = configuredExecutor();
const rows = await evaluate(dev1, h0, execute);
console.log(JSON.stringify({ model, summary: summarize(rows), rows }, null, 2));
