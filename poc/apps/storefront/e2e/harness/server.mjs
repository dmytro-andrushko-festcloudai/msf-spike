import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const html = readFileSync(new URL('./index.html', import.meta.url));

for (const port of process.argv.slice(2).map(Number)) {
  createServer((req, res) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/') {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
  }).listen(port, '127.0.0.1');
}
