const { createHyperdeck } = require('..');

const hyperdeck = createHyperdeck({
    commands: {
        'hello': ({ reply, client }) => {
            console.log(`${client} said hello`);
            reply(200, 'ok');
        },
        'record': ({ reply }) => {
            reply(103, 'unsupported');
        }
    }
});

hyperdeck.on('unknown', ({ raw, client }) => console.log(`Unknown command from ${client}: ${raw}`));

hyperdeck.start();
