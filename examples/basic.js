const { createHyperdeck } = require('..');

const hyperdeck = createHyperdeck({
    model: 'My Emulated HyperDeck',
    clips: ['Clip 1']
});

hyperdeck.on('listening', ({ port }) => console.log(`Listening on port ${port}`));
hyperdeck.on('connection', ({ address }) => console.log(`Connected: ${address}`));
hyperdeck.on('play', ({ clip }) => console.log(`Play ${clip.name}`));
hyperdeck.on('stop', ({ clip }) => console.log(`Stop ${clip.name}`));

hyperdeck.start();
