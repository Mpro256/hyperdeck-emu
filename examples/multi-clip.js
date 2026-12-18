const { createHyperdeck } = require('..');

const hyperdeck = createHyperdeck({
    clips: [
        { name: 'Home Score', graphic: 'score-home' },
        { name: 'Away Score', graphic: 'score-away' },
        { name: 'Replay', duration: 75.5, graphic: 'replay' }
    ]
});

hyperdeck.on('goto', ({ clip }) => console.log(`Selected ${clip.id}: ${clip.name}`));
hyperdeck.on('play', ({ clip }) => console.log(`Show graphic ${clip.graphic}`));
hyperdeck.on('stop', ({ clip }) => console.log(`Hide graphic ${clip.graphic}`));

hyperdeck.start();
