// printsmart.arenaai.in download page: read the latest.yml feed and show real version/size.
'use strict';

const FEED = 'updates/printsmart-arena/latest.yml';

function fmtSize(bytes) {
  if (!bytes) return '—';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

async function loadRelease() {
  const versionEl = document.getElementById('dlVersion');
  const sizeEl = document.getElementById('dlSize');
  const dateEl = document.getElementById('dlDate');
  const btn = document.getElementById('dlBtn');
  const note = document.getElementById('dlNote');
  const relVersion = document.getElementById('relVersion');

  try {
    const res = await fetch(FEED, { cache: 'no-store' });
    if (!res.ok) throw new Error('no feed');
    const text = await res.text();
    const version = (/^version:\s*(\S+)/m.exec(text) || [])[1];
    const file = (/^\s*-\s*url:\s*(\S+)/m.exec(text) || [])[1];
    const size = (/^\s*size:\s*(\d+)/m.exec(text) || [])[1];
    const date = (/^releaseDate:\s*'?([^'\n]+)'?/m.exec(text) || [])[1];
    if (!version || !file) throw new Error('incomplete feed');

    versionEl.textContent = version;
    sizeEl.textContent = fmtSize(Number(size));
    dateEl.textContent = date ? new Date(date).toLocaleDateString('en-IN') : '—';
    relVersion.textContent = 'v' + version;
    btn.href = 'updates/printsmart-arena/' + file;
    btn.removeAttribute('aria-disabled');
    note.textContent = 'Download ready. Install karke wizard poora karo.';
  } catch {
    versionEl.textContent = 'coming soon';
    relVersion.textContent = 'coming soon';
    btn.setAttribute('aria-disabled', 'true');
    btn.href = '#';
    note.textContent = 'Installer abhi publish nahi hua. Trial ke liye shop par contact karo ya printsmart.arenaai.in check karte raho.';
  }
}

loadRelease();
