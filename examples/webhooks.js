const { createHyperdeck } = require('..');

const hyperdeck = createHyperdeck({
    playUrl: 'http://127.0.0.1:3000/play',
    stopUrl: 'http://127.0.0.1:3000/stop',
    clips: [
        'Default',
        { name: 'Intro', playUrl: 'http://127.0.0.1:3000/intro', stopUrl: 'http://127.0.0.1:3000/intro/stop' }
    ]
});

hyperdeck.on('request', ({ action, url, status }) => console.log(`${action} -> ${url} (${status})`));
hyperdeck.on('requestError', ({ action, url, error }) => console.error(`${action} -> ${url} failed: ${error.message}`));

hyperdeck.start();
