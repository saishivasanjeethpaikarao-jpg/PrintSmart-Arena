// Standalone entry for the local PrintSmart Arena server (development / LAN testing).
// In the packaged desktop app the same server is started by electron/main.js.
'use strict';

const path = require('path');
const { PrintServer } = require('./server/index.js');

const instance = new PrintServer({
  dataDir: process.env.ARENA_DATA_DIR || path.join(__dirname, 'data'),
  publicDir: path.join(__dirname, 'public'),
});

if (require.main === module) {
  instance
    .start()
    .then((port) => {
      console.log(`PrintSmart Arena running at ${instance.baseUrl()} (port ${port})`);
      console.log('Open the customer page from a phone on the same Wi-Fi using that address.');
    })
    .catch((err) => {
      console.error('Failed to start:', err.message);
      process.exit(1);
    });
  process.on('SIGINT', () => instance.stop().then(() => process.exit(0)));
} else {
  module.exports = { PrintServer };
}
