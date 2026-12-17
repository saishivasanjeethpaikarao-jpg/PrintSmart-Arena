// P4 Packaging, Auto-Update, Download Portal & Release Staging tests.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const { stageRelease } = require('../scripts/stage-release.js');
const { parseFeedYaml, fmtSize } = require('../../site/app.js');

function collectUniqueIds(html, label) {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  const dups = [];
  for (const id of ids) {
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  assert.deepStrictEqual(dups, [], `duplicate HTML IDs in ${label}: ${dups.join(', ')}`);
  return ids;
}

function makeFakeReleaseDist(distDir, version = '1.4.0') {
  const exeName = `PrintSmart-Arena-Setup-${version}.exe`;
  const blockmapName = `${exeName}.blockmap`;
  const exeBytes = Buffer.from(`MZ-FAKE-NSIS-INSTALLER-${version}-${'x'.repeat(256)}`);
  const sha512 = crypto.createHash('sha512').update(exeBytes).digest('base64');
  const releaseDate = '2026-12-15T12:00:00.000Z';
  const yml = [
    `version: ${version}`,
    'files:',
    `  - url: ${exeName}`,
    `    sha512: ${sha512}`,
    `    size: ${exeBytes.length}`,
    `path: ${exeName}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    '',
  ].join('\n');

  fs.writeFileSync(path.join(distDir, exeName), exeBytes);
  fs.writeFileSync(path.join(distDir, blockmapName), Buffer.from('fake-blockmap-data'));
  fs.writeFileSync(path.join(distDir, 'latest.yml'), yml, 'utf8');
  return { exeName, blockmapName, exeBytes, sha512, releaseDate, yml };
}

async function runP4Tests(ok) {
  const appRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(appRoot, '..');
  const siteRoot = path.join(repoRoot, 'site');

  // 1. app/package.json P4 NSIS/build invariants
  {
    const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    const verParts = String(pkg.version || '').split('.').map(Number);
    assert.ok(
      verParts.length === 3 && verParts[0] >= 1 && (verParts[0] > 1 || verParts[1] >= 4),
      `app/package.json version must be >= 1.4.0 (got ${pkg.version})`,
    );
    assert.strictEqual(pkg.scripts && pkg.scripts['stage:release'], 'node scripts/stage-release.js');
    assert.strictEqual(pkg.scripts && pkg.scripts['dist:win'], 'electron-builder --win nsis');
    assert.strictEqual(pkg.build && pkg.build.appId, 'in.arenaai.printsmartarena');
    assert.strictEqual(pkg.build && pkg.build.productName, 'PrintSmart Arena');

    const nsis = pkg.build && pkg.build.nsis;
    assert.ok(nsis, 'build.nsis must exist');
    assert.strictEqual(nsis.oneClick, true);
    assert.strictEqual(nsis.perMachine, false);
    assert.strictEqual(nsis.deleteAppDataOnUninstall, false);
    assert.strictEqual(nsis.createDesktopShortcut, true);
    assert.strictEqual(nsis.createStartMenuShortcut, true);
    assert.strictEqual(nsis.shortcutName, 'PrintSmart Arena');
    assert.strictEqual(nsis.artifactName, 'PrintSmart-Arena-Setup-${version}.exe');
    assert.strictEqual(nsis.runAfterFinish, true);

    const publish = pkg.build && pkg.build.publish;
    assert.ok(Array.isArray(publish) && publish.length > 0, 'build.publish must be configured');
    assert.strictEqual(publish[0].provider, 'generic');
    assert.strictEqual(publish[0].url, 'https://print.arenaai.in/updates/printsmart-arena');
    ok('P4 app/package.json >=1.4.0 NSIS, deleteAppDataOnUninstall:false, generic feed & stage:release');
  }

  // 2. site/vercel.json + site/_redirects rewrites
  {
    const vercel = JSON.parse(fs.readFileSync(path.join(siteRoot, 'vercel.json'), 'utf8'));
    assert.ok(Array.isArray(vercel.rewrites), 'site/vercel.json must define rewrites');
    const hasRewrite = (src, dest) => vercel.rewrites.some((r) => r.source === src && r.destination === dest);
    assert.ok(hasRewrite('/s', '/s/index.html'), 'vercel.json missing /s rewrite');
    assert.ok(hasRewrite('/s/:path*', '/s/index.html'), 'vercel.json missing /s/:path* rewrite');
    assert.ok(
      hasRewrite('/desktop/x64/:file*', '/updates/printsmart-arena/:file*'),
      'vercel.json missing /desktop/x64/:file* -> /updates/printsmart-arena/:file*',
    );

    const redirectsRaw = fs.readFileSync(path.join(siteRoot, '_redirects'), 'utf8');
    const redirectLines = redirectsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/\s+/));
    const hasRedirect = (src, dest) => redirectLines.some((cols) => cols[0] === src && cols[1] === dest && cols[2] === '200');
    assert.ok(hasRedirect('/s', '/s/index.html'), '_redirects missing /s -> /s/index.html 200');
    assert.ok(hasRedirect('/s/*', '/s/index.html'), '_redirects missing /s/* -> /s/index.html 200');
    assert.ok(
      hasRedirect('/desktop/x64/*', '/updates/printsmart-arena/:splat'),
      '_redirects missing /desktop/x64/* -> /updates/printsmart-arena/:splat 200',
    );
    ok('P4 site/vercel.json & site/_redirects (/s/* and /desktop/x64/* -> /updates/printsmart-arena/*)');
  }

  // 3. site/app.js parseFeedYaml & fmtSize
  {
    assert.strictEqual(fmtSize(0), '—');
    assert.strictEqual(fmtSize(-50), '—');
    assert.strictEqual(fmtSize('bad'), '—');
    assert.strictEqual(fmtSize(1048576), '1.0 MB');
    assert.strictEqual(fmtSize(100299714), '95.7 MB');

    const latestYml = [
      'version: 1.4.0',
      'files:',
      '  - url: PrintSmart-Arena-Setup-1.4.0.exe',
      '    sha512: AbCdEf123456==',
      '    size: 100300000',
      'path: PrintSmart-Arena-Setup-1.4.0.exe',
      'sha512: AbCdEf123456==',
      "releaseDate: '2026-12-15T12:00:00.000Z'",
    ].join('\n');
    const parsedLatest = parseFeedYaml(latestYml);
    assert.deepStrictEqual(parsedLatest, {
      version: '1.4.0',
      file: 'PrintSmart-Arena-Setup-1.4.0.exe',
      size: 100300000,
      sha512: 'AbCdEf123456==',
      releaseDate: '2026-12-15T12:00:00.000Z',
    });

    const betaYml = [
      'version: "1.4.1-beta.1"',
      'path: PrintSmart-Arena-Setup-1.4.1-beta.1.exe',
      'size: 101000000',
      'sha512: BetaSha512==',
      'releaseDate: 2026-12-20T09:30:00.000Z',
    ].join('\n');
    const parsedBeta = parseFeedYaml(betaYml);
    assert.strictEqual(parsedBeta.version, '1.4.1-beta.1');
    assert.strictEqual(parsedBeta.file, 'PrintSmart-Arena-Setup-1.4.1-beta.1.exe');
    assert.strictEqual(parsedBeta.size, 101000000);

    assert.strictEqual(parseFeedYaml(''), null);
    assert.strictEqual(parseFeedYaml(null), null);
    assert.strictEqual(parseFeedYaml('path: PrintSmart-Arena-Setup-1.4.0.exe'), null, 'missing version must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\nsize: 123'), null, 'missing file must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\npath: ..'), null, '.. must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\npath: .'), null, '. must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\npath: ../evil.exe'), null, '../ traversal must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\nfiles:\n  - url: ../../secret.exe'), null, '../../ traversal must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\npath: ..\\evil.exe'), null, '..\\ traversal must fail');
    assert.strictEqual(parseFeedYaml('version: 1.4.0\npath: sub/evil.exe'), null, 'subdir slash must fail');
    ok('P4 site/app.js parseFeedYaml (latest/beta, missing fields & traversal rejection) & fmtSize');
  }

  // 4. site/download.html, site/index.html, app/public/download.html & site/app.js i18n parity
  {
    const siteDownloadHtml = fs.readFileSync(path.join(siteRoot, 'download.html'), 'utf8');
    const siteIndexHtml = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf8');
    const appDownloadHtml = fs.readFileSync(path.join(appRoot, 'public', 'download.html'), 'utf8');

    const dlIds = collectUniqueIds(siteDownloadHtml, 'site/download.html');
    collectUniqueIds(siteIndexHtml, 'site/index.html');
    collectUniqueIds(appDownloadHtml, 'app/public/download.html');
    assert.ok(dlIds.length >= 15, 'site/download.html must expose interactive element IDs');

    for (const [label, html] of [
      ['site/download.html', siteDownloadHtml],
      ['site/index.html', siteIndexHtml],
      ['app/public/download.html', appDownloadHtml],
    ]) {
      assert.ok(!/aanewala/i.test(html), `${label} must have zero stale "aanewala" badges`);
    }

    // Channel selector, security SVGs, video slot, checklist, language switcher
    assert.ok(siteDownloadHtml.includes('id="channelSwitch"'), 'missing #channelSwitch');
    assert.ok(siteDownloadHtml.includes('data-channel="stable"') && siteDownloadHtml.includes('data-channel="beta"'), 'missing stable/beta channel buttons');
    assert.ok(siteDownloadHtml.includes('id="dlBtn"') && siteDownloadHtml.includes('id="dlSha"'), 'missing #dlBtn / #dlSha');
    assert.ok(siteDownloadHtml.includes('id="setupVideo"') && siteDownloadHtml.includes('data-video-url='), 'missing #setupVideo placeholder');
    assert.ok(siteDownloadHtml.includes('id="installChecklist"'), 'missing #installChecklist');
    assert.strictEqual((siteDownloadHtml.match(/data-check-id="/g) || []).length, 5, 'expected 5 checklist items');

    const secSectionMatch = /<section[^>]*id="smartscreen"[\s\S]*?<\/section>/.exec(siteDownloadHtml);
    assert.ok(secSectionMatch, 'missing #smartscreen section');
    const secHtml = secSectionMatch[0];
    assert.ok((secHtml.match(/<svg\b/g) || []).length >= 4, 'expected 4 SmartScreen/Defender/Firewall SVG mockups');
    assert.ok(secHtml.includes('More info') && secHtml.includes('Run anyway'), 'SmartScreen SVG mockups missing More info / Run anyway');
    assert.ok(secHtml.includes('Protection history') && secHtml.includes('Allow / Restore'), 'Defender SVG mockup missing Protection history / Allow / Restore');
    assert.ok(secHtml.includes('Windows Defender Firewall') && secHtml.includes('Allow access') && secHtml.includes('Private networks'), 'Firewall SVG mockup missing Private networks / Allow access');

    assert.ok(/v1\.[4-9]\.\d+/.test(appDownloadHtml), 'app/public/download.html must mention >= v1.4.0');
    assert.ok(appDownloadHtml.includes('print.arenaai.in/download.html'), 'app/public/download.html must link to print.arenaai.in/download.html');

    // site/app.js i18n parity (PORTAL_I18N.hi/en/te + VIDEO_CHAPTERS + data-i18n coverage)
    const siteAppSrc = fs.readFileSync(path.join(siteRoot, 'app.js'), 'utf8');
    const portalMatch = /const PORTAL_I18N = (\{[\s\S]*?\n\});/.exec(siteAppSrc);
    assert.ok(portalMatch, 'PORTAL_I18N must exist in site/app.js');
    const chapMatch = /const VIDEO_CHAPTERS = (\{[\s\S]*?\n\});/.exec(siteAppSrc);
    assert.ok(chapMatch, 'VIDEO_CHAPTERS must exist in site/app.js');
    const ctx = {};
    vm.runInNewContext(`this.PORTAL_I18N = ${portalMatch[1]}; this.VIDEO_CHAPTERS = ${chapMatch[1]};`, ctx);

    const { PORTAL_I18N, VIDEO_CHAPTERS } = ctx;
    assert.ok(PORTAL_I18N.en && PORTAL_I18N.hi && PORTAL_I18N.te, 'PORTAL_I18N must define en, hi, and te');
    const enKeys = Object.keys(PORTAL_I18N.en).sort();
    const hiKeys = Object.keys(PORTAL_I18N.hi).sort();
    const teKeys = Object.keys(PORTAL_I18N.te).sort();
    assert.deepStrictEqual(hiKeys, enKeys, 'site/app.js PORTAL_I18N.hi keys must match en');
    assert.deepStrictEqual(teKeys, enKeys, 'site/app.js PORTAL_I18N.te keys must match en');
    for (const lang of ['en', 'hi', 'te']) {
      for (const k of enKeys) {
        assert.ok(typeof PORTAL_I18N[lang][k] === 'string' && PORTAL_I18N[lang][k].trim().length > 0, `PORTAL_I18N.${lang}.${k} empty`);
      }
    }

    const htmlI18nKeys = [...siteDownloadHtml.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(htmlI18nKeys.length > 0, 'site/download.html must have data-i18n attributes');
    for (const key of htmlI18nKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(PORTAL_I18N.en, key), `data-i18n="${key}" missing from PORTAL_I18N`);
    }

    for (const [ts, labels] of Object.entries(VIDEO_CHAPTERS)) {
      assert.ok(labels.en && labels.hi && labels.te, `VIDEO_CHAPTERS[${ts}] must define en, hi, te`);
    }
    ok(`P4 HTML checks (zero aanewala, 4 security SVGs, #setupVideo, #installChecklist) & site/app.js i18n parity (${enKeys.length} keys × 3 langs)`);
  }

  // 5. app/scripts/stage-release.js on temp dirs
  {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p4-stage-'));
    try {
      const distDir = path.join(tmpRoot, 'dist');
      const siteDir = path.join(tmpRoot, 'site-latest');
      fs.mkdirSync(distDir, { recursive: true });
      const fake = makeFakeReleaseDist(distDir, '1.4.0');

      // Full stage (latest)
      const resFull = stageRelease({ distDir, siteDir, channel: 'latest' });
      const outLatest = path.join(siteDir, 'updates', 'printsmart-arena');
      assert.strictEqual(resFull.ok, true);
      assert.strictEqual(resFull.version, '1.4.0');
      assert.strictEqual(resFull.channel, 'latest');
      assert.ok(fs.existsSync(path.join(outLatest, fake.exeName)), 'staged .exe missing');
      assert.ok(fs.existsSync(path.join(outLatest, fake.blockmapName)), 'staged .blockmap missing');
      assert.ok(fs.existsSync(path.join(outLatest, 'latest.yml')), 'staged latest.yml missing');
      assert.ok(fs.existsSync(path.join(outLatest, 'release-info.json')), 'staged release-info.json missing');
      const info = JSON.parse(fs.readFileSync(path.join(outLatest, 'release-info.json'), 'utf8'));
      assert.strictEqual(info.version, '1.4.0');
      assert.strictEqual(info.sha512, fake.sha512);
      assert.strictEqual(info.size, fake.exeBytes.length);

      // Beta + --meta-only
      const siteBeta = path.join(tmpRoot, 'site-beta');
      const resBeta = stageRelease({ distDir, siteDir: siteBeta, channel: 'beta', metaOnly: true });
      const outBeta = path.join(siteBeta, 'updates', 'printsmart-arena');
      assert.strictEqual(resBeta.ok, true);
      assert.strictEqual(resBeta.channel, 'beta');
      assert.strictEqual(resBeta.copiedFiles.length, 0);
      assert.ok(fs.existsSync(path.join(outBeta, 'beta.yml')), 'beta.yml must exist');
      assert.ok(fs.existsSync(path.join(outBeta, 'release-info.json')), 'beta release-info.json must exist');
      assert.ok(!fs.existsSync(path.join(outBeta, fake.exeName)), 'metaOnly must not copy .exe');
      assert.ok(!fs.existsSync(path.join(outBeta, fake.blockmapName)), 'metaOnly must not copy .blockmap');

      // --dry-run
      const siteDry = path.join(tmpRoot, 'site-dry');
      const resDry = stageRelease({ distDir, siteDir: siteDry, dryRun: true });
      assert.strictEqual(resDry.ok, true);
      assert.strictEqual(resDry.dryRun, true);
      assert.ok(!fs.existsSync(siteDry), 'dryRun must not create siteDir');

      // Refuses missing .blockmap
      const noBlockDir = path.join(tmpRoot, 'dist-noblock');
      fs.mkdirSync(noBlockDir, { recursive: true });
      makeFakeReleaseDist(noBlockDir, '1.4.0');
      fs.unlinkSync(path.join(noBlockDir, fake.blockmapName));
      assert.throws(() => stageRelease({ distDir: noBlockDir, siteDir: siteDry }), /missing blockmap/i);

      // Refuses missing .exe
      const noExeDir = path.join(tmpRoot, 'dist-noexe');
      fs.mkdirSync(noExeDir, { recursive: true });
      makeFakeReleaseDist(noExeDir, '1.4.0');
      fs.unlinkSync(path.join(noExeDir, fake.exeName));
      assert.throws(() => stageRelease({ distDir: noExeDir, siteDir: siteDry }), /missing installer/i);

      // Refuses tampered .exe (same size, wrong sha512)
      const badShaDir = path.join(tmpRoot, 'dist-badsha');
      fs.mkdirSync(badShaDir, { recursive: true });
      makeFakeReleaseDist(badShaDir, '1.4.0');
      const tampered = Buffer.from(fake.exeBytes);
      tampered[tampered.length - 1] ^= 0xff;
      fs.writeFileSync(path.join(badShaDir, fake.exeName), tampered);
      assert.throws(() => stageRelease({ distDir: badShaDir, siteDir: siteDry }), /SHA-512 mismatch/i);

      // Refuses tampered .exe (size mismatch)
      const badSizeDir = path.join(tmpRoot, 'dist-badsize');
      fs.mkdirSync(badSizeDir, { recursive: true });
      makeFakeReleaseDist(badSizeDir, '1.4.0');
      fs.writeFileSync(path.join(badSizeDir, fake.exeName), Buffer.from('short'));
      assert.throws(() => stageRelease({ distDir: badSizeDir, siteDir: siteDry }), /Size mismatch/i);

      ok('P4 stage-release.js temp-dir tests (full, beta+--meta-only, --dry-run, missing/tampered guards)');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
}

module.exports = { runP4Tests };

if (require.main === module) {
  runP4Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P4 TEST FAILED:', err);
    process.exit(1);
  });
}
