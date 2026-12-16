import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExecutor } from './executor.mjs';
import { openStore } from './store.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.MOCK_OMS_PORT ?? 3210);
const store = openStore({
  file: process.env.MOCK_OMS_DATA ?? join(here, '../.data/mock-oms.json'),
  seedFile: join(here, '../seeds.json'),
});

if (process.argv.includes('--reset')) {
  store.reset();
  console.log('mock-oms: data reset to the seeds');
}

const execute = createExecutor(store);

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-private-network': 'true',
};

createServer((request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, cors).end();

    return;
  }

  if (request.method !== 'POST' || !request.url?.startsWith('/v1/graphql')) {
    response.writeHead(404, cors).end();

    return;
  }

  let body = '';

  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    let result;

    try {
      result = execute(JSON.parse(body));
    } catch (error) {
      result = { errors: [{ message: error.message }] };
    }

    response.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(result));
  });
}).listen(port, '127.0.0.1', () => console.log(`mock-oms: http://localhost:${port}/v1/graphql`));
