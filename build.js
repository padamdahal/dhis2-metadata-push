import { ZipArchive } from 'archiver';
import { transform } from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC_DIR = path.join(__dirname, 'src');
const PUBLIC_DIR = path.join(__dirname, 'public');
const BUILD_DIR = path.join(__dirname, 'build');
const ZIP_PATH = path.join(BUILD_DIR, 'metadata-push.zip');

async function walkFiles(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

async function processFile(srcFile) {
  const relPath = path.relative(SRC_DIR, srcFile);
  const outFile = path.join(PUBLIC_DIR, relPath);
  const ext = path.extname(srcFile).toLowerCase();

  await fsp.mkdir(path.dirname(outFile), { recursive: true });

  const rawBuffer = await fsp.readFile(srcFile);
  let outBuffer;

  if (ext === '.html') {
    const minified = await minifyHtml(rawBuffer.toString('utf8'), {
      collapseWhitespace: true,
      conservativeCollapse: false,
      removeComments: true,
      removeRedundantAttributes: true,
      removeScriptTypeAttributes: true,
      removeStyleLinkTypeAttributes: true,
      minifyCSS: true,
      minifyJS: true,
    });
    outBuffer = Buffer.from(minified, 'utf8');
  } else if (ext === '.css') {
    const result = await transform(rawBuffer.toString('utf8'), {
      loader: 'css',
      minify: true,
    });
    outBuffer = Buffer.from(result.code, 'utf8');
  } else if (ext === '.js') {
    const result = await transform(rawBuffer.toString('utf8'), {
      loader: 'js',
      minify: true,
    });
    outBuffer = Buffer.from(result.code, 'utf8');
  } else if (ext === '.json' || ext === '.webapp') {
    const parsed = JSON.parse(rawBuffer.toString('utf8'));
    outBuffer = Buffer.from(JSON.stringify(parsed), 'utf8');
  } else {
    outBuffer = rawBuffer;
  }

  await fsp.writeFile(outFile, outBuffer);
  return {
    relPath,
    before: rawBuffer.length,
    after: outBuffer.length,
  };
}

function createZip(sourceDir, outputZip) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputZip);
    const archive = new ZipArchive({ zlib: { level: 9 } });

    output.on('close', () => resolve(archive.pointer()));
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function main() {
  if (!fs.existsSync(SRC_DIR)) {
    throw new Error(`Source directory not found: ${SRC_DIR}`);
  }

  // Clean and recreate public/
  await fsp.rm(PUBLIC_DIR, { recursive: true, force: true });
  await fsp.mkdir(PUBLIC_DIR, { recursive: true });
  await fsp.mkdir(BUILD_DIR, { recursive: true });

  const files = await walkFiles(SRC_DIR);
  let totalBefore = 0;
  let totalAfter = 0;

  console.log('Building minified app into public/ ...');
  for (const file of files) {
    const stat = await processFile(file);
    totalBefore += stat.before;
    totalAfter += stat.after;
    const savedPct = stat.before > 0 ? Math.round(((stat.before - stat.after) / stat.before) * 100) : 0;
    console.log(`  ${stat.relPath.padEnd(28)} ${formatKb(stat.before).padStart(8)} -> ${formatKb(stat.after).padStart(8)} (${savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`})`);
  }

  const zipBytes = await createZip(PUBLIC_DIR, ZIP_PATH);
  const totalSaved = totalBefore > 0 ? Math.round(((totalBefore - totalAfter) / totalBefore) * 100) : 0;

  console.log(`Done: public/ built (${formatKb(totalBefore)} -> ${formatKb(totalAfter)}, -${totalSaved}%).`);
  console.log(`Packaged DHIS2 bundle: build/metadata-push.zip (${formatKb(zipBytes)}).`);
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
