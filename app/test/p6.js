// P6 Auto-Update Recommendation UX, Arena Branding/Favicons, Trilingual /display, Legacy Win7 Config & 1366x768 Polish tests.
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { buildPosterHtml } = require('../electron/poster.js');

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-win7' || entry.name === 'vendor') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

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

function extractObjectLiteral(filePath, varName) {
  const src = fs.readFileSync(filePath, 'utf8');
  const re = new RegExp(`const ${varName} = (\\{[\\s\\S]*?\\n\\s*\\});`);
  const m = re.exec(src);
  assert.ok(m, `const ${varName} = {...} must exist in ${filePath}`);
  const ctx = {};
  vm.runInNewContext(`this.${varName} = ${m[1]}`, ctx);
  return ctx[varName];
}

async function runP6Tests(ok) {
  const appRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(appRoot, '..');
  const siteRoot = path.join(repoRoot, 'site');

  // 1. Legacy Windows 7 build config (package.legacy.json) & package.json v1.8.0 / dist:win7
  {
    const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    const verParts = String(pkg.version || '').split('.').map(Number);
    assert.ok(
      verParts.length === 3 && verParts[0] >= 1 && (verParts[0] > 1 || verParts[1] >= 6),
      `app/package.json version must be >= 1.6.0 (got ${pkg.version})`,
    );
    assert.strictEqual(pkg.scripts && pkg.scripts['dist:win7'], 'electron-builder --win nsis --config package.legacy.json');
    assert.ok(pkg.devDependencies && /^\^?33\./.test(pkg.devDependencies.electron), 'primary Electron 33 dependency must stay intact');

    const legacyPath = path.join(appRoot, 'package.legacy.json');
    assert.ok(fs.existsSync(legacyPath), 'app/package.legacy.json must exist');
    const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
    assert.strictEqual(legacy.appId, 'in.arenaai.printsmartarena');
    assert.strictEqual(legacy.productName, 'PrintSmart Arena');
    assert.strictEqual(legacy.electronVersion, '22.3.27');
    assert.strictEqual(legacy.afterPack, 'electron/afterPack.js');
    assert.strictEqual(legacy.directories && legacy.directories.output, 'dist-win7');
    const winTarget = legacy.win && Array.isArray(legacy.win.target) ? legacy.win.target[0] : null;
    assert.ok(winTarget && winTarget.target === 'nsis', 'legacy win target must be nsis');
    assert.deepStrictEqual(winTarget.arch, ['x64', 'ia32'], 'legacy NSIS must target x64 + ia32');
    assert.strictEqual(legacy.nsis && legacy.nsis.oneClick, true);
    assert.strictEqual(legacy.nsis && legacy.nsis.deleteAppDataOnUninstall, false);
    assert.strictEqual(legacy.nsis && legacy.nsis.artifactName, 'PrintSmart-Arena-Legacy-Setup-${version}.exe');

    ok('P6 package.legacy.json (Electron 22.3.27, x64+ia32 NSIS, deleteAppDataOnUninstall:false, afterPack) & v1.8.0 dist:win7');
  }

  // 2. main.js, preload.js & renderer/ auto-update recommendation hooks + isNewerVersion + openArena + 1366x768 audit hook
  {
    const mainSrc = fs.readFileSync(path.join(appRoot, 'electron', 'main.js'), 'utf8');
    const preloadSrc = fs.readFileSync(path.join(appRoot, 'electron', 'preload.js'), 'utf8');
    const rendererHtml = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'index.html'), 'utf8');
    const rendererJs = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'app.js'), 'utf8');

    for (const channel of [
      'update:checking',
      'update:available',
      'update:progress',
      'update:none',
      'update:ready',
      'update:ready-meta',
      'update:error',
    ]) {
      assert.ok(mainSrc.includes(`'${channel}'`), `main.js missing update channel ${channel}`);
      assert.ok(preloadSrc.includes(`'${channel}'`), `preload.js missing update channel ${channel}`);
    }
    assert.ok(mainSrc.includes("ipcMain.handle('app:open-arena'") && mainSrc.includes('https://arenaai.in'), 'main.js missing app:open-arena');
    assert.ok(mainSrc.includes('win.setSize(1366, 768)') && mainSrc.includes('AUDIT_SCREENS_OK'), 'main.js missing 1366x768 AUDIT_SCREENS_OK hook');
    assert.ok(preloadSrc.includes("openArena: () => ipcRenderer.invoke('app:open-arena')"), 'preload.js missing openArena');
    for (const method of ['check', 'install', 'onChecking', 'onAvailable', 'onProgress', 'onNone', 'onReady', 'onReadyMeta', 'onError']) {
      assert.ok(preloadSrc.includes(`${method}:`), `preload.js missing update.${method}`);
    }

    // Evaluate parseSemver / isNewerVersion directly from main.js
    const semverMatch = /function parseSemver[\s\S]*?function isNewerVersion[\s\S]*?\n\}/.exec(mainSrc);
    assert.ok(semverMatch, 'main.js must define parseSemver & isNewerVersion');
    const ctx = {};
    vm.runInNewContext(`${semverMatch[0]}; this.isNewerVersion = isNewerVersion;`, ctx);
    assert.strictEqual(ctx.isNewerVersion('1.6.0', '1.5.0'), true);
    assert.strictEqual(ctx.isNewerVersion('v1.6.1', '1.6.0'), true);
    assert.strictEqual(ctx.isNewerVersion('1.6.0', '1.6.0'), false);
    assert.strictEqual(ctx.isNewerVersion('1.5.0', '1.6.0'), false);
    assert.strictEqual(ctx.isNewerVersion('1.6.0', '1.6.0-beta.1'), true);
    assert.strictEqual(ctx.isNewerVersion('1.6.0-beta.1', '1.6.0'), false);

    for (const id of ['updatePill', 'updateCard', 'updateProgressFill', 'updateInstallBtn', 'updateLaterBtn', 'checkUpdate']) {
      assert.ok(rendererHtml.includes(`id="${id}"`), `renderer/index.html missing #${id}`);
    }
    for (const hook of ['onChecking', 'onAvailable', 'onProgress', 'onNone', 'onReady', 'onReadyMeta', 'onError', 'openArena']) {
      assert.ok(rendererJs.includes(hook), `renderer/app.js missing ${hook} hook`);
    }

    ok('P6 auto-update recommendation IPCs (7 events, isNewerVersion, preload, #updatePill/#updateCard/#updateProgressFill, openArena)');
  }

  // 3. Arena (arenaai.in) brand mark, poster ARENA_BADGE_SVG across 9 templates & favicons across app/public + site/
  {
    const posterSrc = fs.readFileSync(path.join(appRoot, 'electron', 'poster.js'), 'utf8');
    assert.ok(posterSrc.includes('ARENA_BADGE_SVG') && posterSrc.includes('renderFooterBrand'), 'poster.js missing ARENA_BADGE_SVG');

    const templates = ['neon', 'brutal', 'campus', 'hologram', 'standee', 'inksaver', 'bold', 'split', 'minimal'];
    const sampleQr = 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E';
    for (const template of templates) {
      const htmlWithBrand = buildPosterHtml({
        shopName: 'Sharma Xerox & Print',
        shopQr: sampleQr,
        upiQr: sampleQr,
        upiId: 'sharma@okaxis',
        bw: 2,
        colour: 10,
        lang: 'en',
        template,
        showRates: true,
        showBrand: true,
        size: 'A4',
      });
      assert.ok(htmlWithBrand.includes('<svg class="arena-badge"'), `poster template "${template}" missing ARENA_BADGE_SVG`);
      assert.ok(htmlWithBrand.includes('arenaai.in') && htmlWithBrand.includes('print.arenaai.in'), `poster template "${template}" missing arenaai.in brand footer`);

      const htmlNoBrand = buildPosterHtml({
        shopName: 'Sharma Xerox & Print',
        shopQr: sampleQr,
        template,
        showBrand: false,
      });
      assert.ok(!htmlNoBrand.includes('class="arena-badge"'), `poster template "${template}" should omit arena badge when showBrand:false`);
    }

    const rendererHtml = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'index.html'), 'utf8');
    assert.ok(rendererHtml.includes('id="helpArenaCard"') && rendererHtml.includes('id="helpArenaBtn"'), 'renderer/index.html missing #helpArenaCard/#helpArenaBtn');
    assert.ok(rendererHtml.includes('id="railArenaChip"'), 'renderer/index.html missing #railArenaChip');

    for (const rel of ['public/index.html', 'public/status.html', 'public/display.html', 'public/download.html']) {
      const html = fs.readFileSync(path.join(appRoot, rel), 'utf8');
      assert.ok(/<link\s+rel="icon"[^>]+href="\/logo\.png"/.test(html), `app/${rel} missing /logo.png favicon`);
      collectUniqueIds(html, `app/${rel}`);
    }

    for (const [rel, expectedHref] of [
      ['index.html', 'assets/logo.png'],
      ['download.html', 'assets/logo.png'],
      ['s/index.html', '../assets/logo.png'],
    ]) {
      const html = fs.readFileSync(path.join(siteRoot, rel), 'utf8');
      assert.ok(html.includes('<link rel="icon"') && html.includes(expectedHref), `site/${rel} missing ${expectedHref} favicon`);
      collectUniqueIds(html, `site/${rel}`);
      if (rel !== 's/index.html') {
        assert.ok(html.includes('https://arenaai.in') && html.includes('by Arena'), `site/${rel} missing "by Arena" arenaai.in link`);
      }
    }

    ok('P6 Arena (arenaai.in) brand mark (9 poster templates ARENA_BADGE_SVG, #helpArenaCard/#railArenaChip, favicons & site links)');
  }

  // 4. Trilingual /display (DISPLAY_T en/hi/te parity + 1366x768 CSS rules)
  {
    const displayHtml = fs.readFileSync(path.join(appRoot, 'public', 'display.html'), 'utf8');
    const displayJsPath = path.join(appRoot, 'public', 'display.js');
    const rendererCss = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'style.css'), 'utf8');

    const DISPLAY_T = extractObjectLiteral(displayJsPath, 'DISPLAY_T');
    assert.ok(DISPLAY_T.en && DISPLAY_T.hi && DISPLAY_T.te, 'DISPLAY_T must define en, hi, te');
    const enKeys = Object.keys(DISPLAY_T.en).sort();
    const hiKeys = Object.keys(DISPLAY_T.hi).sort();
    const teKeys = Object.keys(DISPLAY_T.te).sort();
    assert.deepStrictEqual(hiKeys, enKeys, 'display.js DISPLAY_T.hi keys must match en');
    assert.deepStrictEqual(teKeys, enKeys, 'display.js DISPLAY_T.te keys must match en');
    for (const lang of ['en', 'hi', 'te']) {
      for (const k of enKeys) {
        assert.ok(typeof DISPLAY_T[lang][k] === 'string' && DISPLAY_T[lang][k].trim().length > 0, `DISPLAY_T.${lang}.${k} empty`);
      }
    }

    assert.ok(displayHtml.includes('id="displayLangSwitch"'), 'display.html missing #displayLangSwitch');
    for (const lang of ['en', 'hi', 'te']) {
      assert.ok(displayHtml.includes(`data-lang="${lang}"`), `display.html missing data-lang="${lang}"`);
    }
    const displayI18nKeys = [...displayHtml.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(displayI18nKeys.length >= 10, 'display.html must wire data-i18n keys');
    for (const k of displayI18nKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(DISPLAY_T.en, k), `display.html data-i18n="${k}" missing in DISPLAY_T.en`);
    }

    assert.ok(displayHtml.includes('@media (max-height: 820px), (max-width: 1400px)'), 'display.html missing 1366x768 media query');
    assert.ok(rendererCss.includes('@media (max-width: 1400px)') && rendererCss.includes('@media (max-height: 790px)'), 'renderer/style.css missing 1366x768 media queries');

    ok(`P6 trilingual /display (DISPLAY_T ${enKeys.length} keys × 3 langs) & 1366x768 CSS rules`);
  }

  // 5. T.en/T.hi/T.te 521-key parity in renderer/app.js, unique IDs, and node --check on all JS files
  {
    const rendererHtmlPath = path.join(appRoot, 'electron', 'renderer', 'index.html');
    const rendererJsPath = path.join(appRoot, 'electron', 'renderer', 'app.js');
    const rendererHtml = fs.readFileSync(rendererHtmlPath, 'utf8');
    const rendererIds = collectUniqueIds(rendererHtml, 'app/electron/renderer/index.html');

    const T = extractObjectLiteral(rendererJsPath, 'T');
    assert.ok(T.en && T.hi && T.te);
    const enKeys = Object.keys(T.en).sort();
    const hiKeys = Object.keys(T.hi).sort();
    const teKeys = Object.keys(T.te).sort();
    assert.strictEqual(enKeys.length, 521, `renderer/app.js T.en expected 521 keys, got ${enKeys.length}`);
    assert.deepStrictEqual(hiKeys, enKeys, 'renderer/app.js T.hi keys must match T.en');
    assert.deepStrictEqual(teKeys, enKeys, 'renderer/app.js T.te keys must match T.en');
    for (const lang of ['en', 'hi', 'te']) {
      for (const k of enKeys) {
        assert.ok(typeof T[lang][k] === 'string' && T[lang][k].trim().length > 0, `T.${lang}.${k} empty`);
      }
    }
    const htmlI18nKeys = [...rendererHtml.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    for (const k of htmlI18nKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(T.en, k), `renderer/index.html data-i18n="${k}" missing in T.en`);
    }

    const jsFiles = [
      ...collectJsFiles(appRoot),
      ...collectJsFiles(siteRoot),
    ];
    for (const jsFile of jsFiles) {
      execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
    }

    ok(`P6 renderer T.en/hi/te ${enKeys.length}-key parity, ${rendererIds.length} unique IDs & node --check (${jsFiles.length} JS files)`);
  }
}

module.exports = { runP6Tests };

if (require.main === module) {
  runP6Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P6 TEST FAILED:', err);
    process.exit(1);
  });
}
