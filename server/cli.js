import { createLarpifyServer } from './index.js';

const PORT = parseInt(process.env.PORT || '3477', 10);

const { port } = await createLarpifyServer({ port: PORT, serveStatic: true });
console.log(`[larpify] Local server running at http://127.0.0.1:${port}`);
