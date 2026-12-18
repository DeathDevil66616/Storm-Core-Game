import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const PORT = Number(process.env.PORT || 3000);

interface CachedAsset {
  raw: Buffer;
  gzip: Buffer | null;
  contentType: string;
  cacheControl: string;
}

function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.js' || ext === '.mjs') return 'application/javascript; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.wav') return 'audio/wav';
  return 'application/octet-stream';
}

const memoryAssets = new Map<string, CachedAsset>();

function preloadStaticCache(): void {
  memoryAssets.clear();
  if (!fs.existsSync(DIST_DIR)) return;

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // Keep large user media folder uncached in memory
        if (full.includes(`${path.sep}aistudio`)) continue;
        walk(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.html', '.js', '.mjs', '.css', '.json', '.svg'].includes(ext)) continue;

      const rel = '/' + path.relative(DIST_DIR, full).split(path.sep).join('/');
      const raw = fs.readFileSync(full);
      const gzip = raw.length > 512 ? zlib.gzipSync(raw, { level: 6 }) : null;
      const isIndex = rel === '/index.html';
      const cacheControl = isIndex
        ? 'no-cache'
        : rel.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400';

      memoryAssets.set(rel, {
        raw,
        gzip,
        contentType: getContentType(full),
        cacheControl,
      });
    }
  };

  walk(DIST_DIR);
}

preloadStaticCache();

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const reqPath = req.path === '/' ? '/index.html' : req.path;
  const cached = memoryAssets.get(reqPath);
  if (!cached) return next();

  res.setHeader('Content-Type', cached.contentType);
  res.setHeader('Cache-Control', cached.cacheControl);
  res.setHeader('Vary', 'Accept-Encoding');

  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (cached.gzip && acceptEnc.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', String(cached.gzip.length));
    return res.status(200).end(req.method === 'HEAD' ? undefined : cached.gzip);
  }

  res.setHeader('Content-Length', String(cached.raw.length));
  return res.status(200).end(req.method === 'HEAD' ? undefined : cached.raw);
});

app.use(
  '/assets',
  express.static(path.join(DIST_DIR, 'assets'), {
    maxAge: '1y',
    immutable: true,
  })
);

app.use(
  '/sounds',
  express.static(path.join(DIST_DIR, 'sounds'), {
    maxAge: '1d',
  })
);

app.use(express.static(DIST_DIR));

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const indexAsset = memoryAssets.get('/index.html');
  if (indexAsset) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).end(req.method === 'HEAD' ? undefined : indexAsset.raw);
  }
  return res.sendFile(path.join(DIST_DIR, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Static preview server listening on http://0.0.0.0:${PORT}`);
});
