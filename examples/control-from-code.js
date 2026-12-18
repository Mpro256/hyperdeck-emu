const { createHyperdeck } = require('..');

const hyperdeck = createHyperdeck({
    clips: ['Clip 1', 'Clip 2', 'Clip 3']
});

hyperdeck.start().then(() => {
    let next = 1;

    setInterval(() => {
        if (hyperdeck.state.status === 'play') {
            hyperdeck.stop();
        } else {
            hyperdeck.play({ clipId: next });
            next = next % hyperdeck.clips.length + 1;
        }
        console.log(hyperdeck.state);
    }, 3000);
});

setTimeout(() => {
    hyperdeck.setClips(['New Clip A', 'New Clip B']);
    console.log('Clips replaced:', hyperdeck.clips.map(clip => clip.name));
}, 10000);
