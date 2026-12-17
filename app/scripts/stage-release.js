'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_DIST_DIR = path.resolve(__dirname, '..', 'dist');
const DEFAULT_SITE_DIR = path.resolve(__dirname, '..', '..', 'site');
const VALID_CHANNELS = new Set(['latest', 'beta']);

function unquoteYaml(val) {
  const s = String(val || '').trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

/**
 * Parse electron-builder latest.yml metadata into normalized release fields.
 */
function parseLatestYml(yamlText) {
  const lines = String(yamlText || '').split(/\r?\n/);
  let version = '';
  let topPath = '';
  let topSha512 = '';
  let topSize = 0;
  let releaseDate = '';
  let fileUrl = '';
  let fileSha512 = '';
  let fileSize = 0;
  let inFiles = false;

  for (const raw of lines) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indent = raw.match(/^(\s*)/)[1].length;

    if (indent === 0) {
      inFiles = false;
      const m = raw.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      const val = unquoteYaml(m[2]);
      if (key === 'files') {
        inFiles = true;
      } else if (key === 'version') {
        version = val;
      } else if (key === 'path') {
        topPath = val;
      } else if (key === 'sha512') {
        topSha512 = val;
      } else if (key === 'size') {
        topSize = Number(val) || 0;
      } else if (key === 'releaseDate') {
        releaseDate = val;
      }
    } else if (inFiles) {
      const m = raw.match(/^\s*-?\s*([A-Za-z0-9_]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      const val = unquoteYaml(m[2]);
      if (key === 'url' && !fileUrl) fileUrl = val;
      else if (key === 'sha512' && !fileSha512) fileSha512 = val;
      else if (key === 'size' && !fileSize) fileSize = Number(val) || 0;
    }
  }

  const file = topPath || fileUrl;
  const sha512 = topSha512 || fileSha512;
  const size = topSize || fileSize;
  return { version, file, sha512, size, releaseDate };
}

function sha512FileSync(filePath) {
  const hash = crypto.createHash('sha512');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(filePath, 'r');
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('base64');
}

function atomicWriteFileSync(destPath, content) {
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch (_) {}
    throw err;
  }
}

function atomicCopyFileSync(srcPath, destPath) {
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.copyFileSync(srcPath, tmpPath);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch (_) {}
    throw err;
  }
}

/**
 * Verify build artifacts in distDir and stage them into site/updates/printsmart-arena/.
 */
function stageRelease(options = {}) {
  const channel = options.channel || 'latest';
  if (!VALID_CHANNELS.has(channel)) {
    throw new Error(`Invalid channel "${channel}". Expected "latest" or "beta".`);
  }

  const distDir = path.resolve(options.distDir || DEFAULT_DIST_DIR);
  const siteDir = path.resolve(options.siteDir || DEFAULT_SITE_DIR);
  const outDir = options.outDir
    ? path.resolve(options.outDir)
    : path.join(siteDir, 'updates', 'printsmart-arena');
  const dryRun = Boolean(options.dryRun);
  const metaOnly = Boolean(options.metaOnly);

  const latestYmlPath = path.join(distDir, 'latest.yml');
  if (!fs.existsSync(latestYmlPath)) {
    throw new Error(`Missing build manifest: ${latestYmlPath}`);
  }

  const rawYml = fs.readFileSync(latestYmlPath, 'utf8');
  const parsed = parseLatestYml(rawYml);
  if (!parsed.version) {
    throw new Error('latest.yml is missing "version"');
  }
  if (!parsed.file) {
    throw new Error('latest.yml is missing installer filename ("path" / "files[0].url")');
  }
  if (path.basename(parsed.file) !== parsed.file || parsed.file.includes('..')) {
    throw new Error(`Unsafe installer filename in latest.yml: ${parsed.file}`);
  }
  const expectedFile = `PrintSmart-Arena-Setup-${parsed.version}.exe`;
  if (parsed.file !== expectedFile) {
    throw new Error(`Installer filename "${parsed.file}" does not match expected "${expectedFile}"`);
  }
  if (!parsed.sha512) {
    throw new Error('latest.yml is missing "sha512"');
  }
  if (!Number.isFinite(parsed.size) || parsed.size <= 0) {
    throw new Error('latest.yml is missing a valid positive "size"');
  }

  const exeSrcPath = path.join(distDir, parsed.file);
  if (!fs.existsSync(exeSrcPath) || !fs.statSync(exeSrcPath).isFile()) {
    throw new Error(`Refusing to stage ${channel}.yml: missing installer ${exeSrcPath}`);
  }

  const blockmapFile = `${parsed.file}.blockmap`;
  const blockmapSrcPath = path.join(distDir, blockmapFile);
  if (!fs.existsSync(blockmapSrcPath) || !fs.statSync(blockmapSrcPath).isFile()) {
    throw new Error(`Refusing to stage ${channel}.yml: missing blockmap ${blockmapSrcPath}`);
  }

  const actualSize = fs.statSync(exeSrcPath).size;
  if (actualSize !== parsed.size) {
    throw new Error(`Size mismatch for ${parsed.file}: latest.yml=${parsed.size}, actual=${actualSize}`);
  }

  const actualSha512 = sha512FileSync(exeSrcPath);
  if (actualSha512 !== parsed.sha512) {
    throw new Error(`SHA-512 mismatch for ${parsed.file}: latest.yml=${parsed.sha512}, actual=${actualSha512}`);
  }

  const stagedAt = new Date().toISOString();
  const releaseInfo = {
    version: parsed.version,
    file: parsed.file,
    size: parsed.size,
    sha512: parsed.sha512,
    releaseDate: parsed.releaseDate || stagedAt,
    channel,
    stagedAt,
  };

  const copiedFiles = [];
  const writtenFiles = [];

  if (!dryRun) {
    fs.mkdirSync(outDir, { recursive: true });

    if (!metaOnly) {
      const exeDest = path.join(outDir, parsed.file);
      const blockmapDest = path.join(outDir, blockmapFile);
      atomicCopyFileSync(exeSrcPath, exeDest);
      copiedFiles.push(exeDest);
      atomicCopyFileSync(blockmapSrcPath, blockmapDest);
      copiedFiles.push(blockmapDest);
    }

    const channelYmlDest = path.join(outDir, `${channel}.yml`);
    const normalizedYml = rawYml.endsWith('\n') ? rawYml : `${rawYml}\n`;
    atomicWriteFileSync(channelYmlDest, normalizedYml);
    writtenFiles.push(channelYmlDest);

    const releaseInfoDest = path.join(outDir, 'release-info.json');
    atomicWriteFileSync(releaseInfoDest, JSON.stringify(releaseInfo, null, 2) + '\n');
    writtenFiles.push(releaseInfoDest);
  }

  return {
    ok: true,
    dryRun,
    metaOnly,
    outDir,
    copiedFiles,
    writtenFiles,
    ...releaseInfo,
  };
}

function parseCliArgs(argv) {
  const opts = {
    channel: 'latest',
    dryRun: false,
    metaOnly: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--meta-only') {
      opts.metaOnly = true;
    } else if (arg === '--channel') {
      opts.channel = argv[++i] || '';
    } else if (arg.startsWith('--channel=')) {
      opts.channel = arg.slice('--channel='.length);
    } else if (arg === '--dist') {
      opts.distDir = argv[++i] || '';
    } else if (arg.startsWith('--dist=')) {
      opts.distDir = arg.slice('--dist='.length);
    } else if (arg === '--site') {
      opts.siteDir = argv[++i] || '';
    } else if (arg.startsWith('--site=')) {
      opts.siteDir = arg.slice('--site='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (require.main === module) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node scripts/stage-release.js [--channel latest|beta] [--dry-run] [--meta-only] [--dist <dir>] [--site <dir>]');
      process.exit(0);
    }
    const result = stageRelease(opts);
    const mode = result.dryRun ? '[dry-run] ' : result.metaOnly ? '[meta-only] ' : '';
    console.log(`${mode}Staged PrintSmart Arena v${result.version} (${result.channel}) -> ${result.outDir}`);
    console.log(`  file: ${result.file} (${result.size} bytes)`);
    console.log(`  sha512: ${result.sha512.slice(0, 24)}...`);
  } catch (err) {
    console.error(`[stage-release] ERROR: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { stageRelease, parseLatestYml };
