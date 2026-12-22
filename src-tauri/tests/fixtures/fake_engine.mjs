// Minimal JSON-RPC sidecar double used by Rust integration tests.
// Runs over stdin/stdout exactly like ANLAbel.PrintEngine.
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let counter = 0;

function respond(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}

function respondError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

rl.on('line', (line) => {
  if (!line.trim()) return;
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
    return;
  }

  const { id, method, params = {} } = request;

  switch (method) {
    case 'system.ping':
      respond(id, { status: 'ok', version: 'test' });
      break;
    case 'test.echo':
      respond(id, params);
      break;
    case 'test.counter':
      counter += 1;
      respond(id, { counter });
      break;
    case 'test.error':
      respondError(id, -32001, 'simulated failure');
      break;
    case 'test.sleep':
      setTimeout(() => respond(id, { slept: params.ms }), Number(params.ms) || 0);
      break;
    case 'test.crash':
      process.exit(1);
      break;
    case 'test.hang':
      // Never responds; keeps process alive until killed by client timeout.
      setInterval(() => {}, 1000);
      break;
    case 'test.large':
      respond(id, { payload: 'x'.repeat(Number(params.size) || 1000000) });
      break;
    case 'system.shutdown':
      respond(id, { status: 'shutting_down' });
      setTimeout(() => process.exit(0), 25);
      break;
    default:
      respondError(id, -32601, `Method '${method}' not found`);
  }
});
