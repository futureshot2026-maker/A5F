import { buildApp } from './app.js';
import { openDb } from './db.js';
const db = openDb(process.env.DB_PATH || './data.sqlite');
const app = await buildApp({ db });
const port = Number(process.env.PORT || 3000);
await app.listen({ port, host: '0.0.0.0' });
console.log(`delivery server listening on :${port}`);
