import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SERVE_DIR = path.join(__dirname, process.env.SERVE_PUBLIC === 'true' ? 'public' : 'src');

// Serve built zip for convenient download after running `npm run build`
app.get('/download/metadata-push.zip', (_req, res) => {
  const zipPath = path.join(__dirname, 'build', 'metadata-push.zip');
  res.download(zipPath, 'metadata-push.zip', (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ error: 'Build zip not found. Run npm run build first.' });
    }
  });
});

app.use(express.static(SERVE_DIR));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Metadata Push dev server running on http://0.0.0.0:${PORT} (serving ${path.basename(SERVE_DIR)}/)`);
});
