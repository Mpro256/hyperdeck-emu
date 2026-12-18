#!/usr/bin/env node

const { createHyperdeck } = require('../index.js');

const args = process.argv.slice(2);
const options = {};
let quiet = false;

for (let i = 0; i < args.length; i++) {
    const key = args[i];
    const value = args[i + 1];

    switch (key) {
        case '--port': options.port = Number(value); i++; break;
        case '--host': options.host = value; i++; break;
        case '--model': options.model = value; i++; break;
        case '--clips': options.clips = value.split(',').map(name => name.trim()).filter(Boolean); i++; break;
        case '--video-format': options.videoFormat = value; i++; break;
        case '--play-url': options.playUrl = value; i++; break;
        case '--play-method': options.playMethod = value.toUpperCase(); i++; break;
        case '--stop-url': options.stopUrl = value; i++; break;
        case '--stop-method': options.stopMethod = value.toUpperCase(); i++; break;
        case '--quiet': quiet = true; break;
        case '--help':
        case '-h':
            console.log(`Usage: hyperdeck-emu [options]

  --port <n>            TCP port to listen on (default 9993) (DO NOT CHANGE)
  --host <addr>         Address to bind (default 0.0.0.0)
  --model <name>        Model name reported to clients (default "My Emulated Hyperdeck")
  --clips <a,b,c>       Comma-separated clip names (default "Clip 1")
  --video-format <fmt>  Video format reported to clients (default 1080p2997)
  --play-url <url>      URL requested on PLAY
  --play-method <m>     HTTP method for PLAY (default POST)
  --stop-url <url>      URL requested on STOP
  --stop-method <m>     HTTP method for STOP (default POST)
  --quiet               Don't log events`);
            process.exit(0);
        default:
            console.error(`Unknown option: ${key}`);
            process.exit(1);
    }
}

const hyperdeck = createHyperdeck(options);

if (!quiet) {
    hyperdeck.on('listening', ({ host, port }) => console.log(`Listening on ${host}:${port}`));
    hyperdeck.on('connection', ({ address }) => console.log(`Connected: ${address}`));
    hyperdeck.on('disconnect', ({ address }) => console.log(`Disconnected: ${address}`));
    hyperdeck.on('play', ({ clip }) => console.log(`Play: ${clip ? `${clip.id} ${clip.name}` : 'no clip'}`));
    hyperdeck.on('stop', () => console.log('Stop'));
    hyperdeck.on('goto', ({ clip }) => console.log(`Goto: ${clip.id} ${clip.name}`));
    hyperdeck.on('request', ({ action, url, status }) => console.log(`${action} -> ${url} (${status})`));
    hyperdeck.on('requestError', ({ action, url, error }) => console.error(`${action} -> ${url} failed: ${error.message}`));
}

hyperdeck.on('error', err => {
    console.error(err.message);
    process.exit(1);
});

hyperdeck.start().catch(() => {});

process.on('SIGINT', () => hyperdeck.close().then(() => process.exit(0)));
