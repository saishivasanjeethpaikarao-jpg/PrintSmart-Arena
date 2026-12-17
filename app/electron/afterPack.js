// Electron Builder afterPack hook: flips @electron/fuses on Windows builds.
'use strict';

const fs = require('fs');
const path = require('path');

async function afterPack(context) {
  if (!context || context.electronPlatformName !== 'win32') return;
  const productFilename = context.packager?.appInfo?.productFilename || 'PrintSmart Arena';
  const exePath = context.exePath || path.join(context.appOutDir, `${productFilename}.exe`);
  if (!fs.existsSync(exePath)) {
    throw new Error(`[afterPack] Electron executable not found at ${exePath}`);
  }
  const { flipFuses, FuseVersion, FuseV1Options } = await import('@electron/fuses');
  await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  });
  console.log('[afterPack] Electron fuses applied:', exePath);
}

module.exports = afterPack;
module.exports.default = afterPack;
