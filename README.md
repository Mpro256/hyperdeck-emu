# hyperdeck-emu

A Blackmagic HyperDeck emulator for Node.js. It emulates the HyperDeck protocol natively, so ATEM switchers, Bitfocus Companion and all things that use Blackmagick HyperDecks will be able to interact with it. Full control is given over all commands (push custom clips, run scripts, whatever you want!~)

Common uses:

- Trigger Bitfocus Companion buttons or other Graphics controls from a single macro on the ATEM
- Run custom scripts from an ATEM by making a macro with a play command on a trigger clip (**what I have done in the past before this module**)


Requires Node 18 or newer.

## Install

```sh
npm install hyperdeck-emu
```

## Quick start script

```js
const { createHyperdeck } = require('hyperdeck-emu');

const hyperdeck = createHyperdeck({
    model: 'My Deck',
    clips: ['Scorebug', 'Lower Third', 'Replay']
});

hyperdeck.on('play', ({ clip }) => {
    console.log(`Play ${clip.name}`);
});

hyperdeck.on('stop', ({ clip }) => {
    console.log(`Stop ${clip.name}`);
});

hyperdeck.start();
```
Then, type in the IP address of your computer in your choosen software (Companion, ATEM Software Control) and observe it connect.

## Command line tools

```sh
npx hyperdeck-emu --model "My Deck" --clips "Test Clip, Test Clip 2" --play-url http://127.0.0.1:3000/play --stop-url http://127.0.0.1:3000/stop
```

| CLI Flag | Default | Description |
| --- | --- | --- |
| `--port <n>` | `9993` | TCP port to listen on (recommended you DO NOT change) |
| `--host <addr>` | `0.0.0.0` | The IP address to put the HyperDeck on |
| `--model <name>` | `My Emulated Hyperdeck` | Model name reported |
| `--clips <a,b,c>` | `Clip 1` | Clip names (seperate by a comma) |
| `--video-format <fmt>` | `1080p2997` | Video format reported |
| `--play-url <url>` | none | URL requested on play command |
| `--play-method <m>` | `POST` | HTTP method for play |
| `--stop-url <url>` | none | URL requested on stop command |
| `--stop-method <m>` | `POST` | HTTP method for stop |
| `--quiet` | off | Do not log events|

## Options

Use to run the function `createHyperdeck(options)`.

| Option | Default | Description |
| --- | --- | --- |
| `port` | `9993` | TCP port to listen on (recommended you DO NOT change) |
| `host` | `'0.0.0.0'` | The IP address to put the HyperDeck on |
| `model` | `My Emulated Hyperdeck` | Model name reported |
| `protocolVersion` | `'1.11'` | Protocol version reported (recommended you DO NOT change) |
| `uniqueId` | `'123456789'` | Unique ID reported in `device info` |
| `softwareVersion` | `'8.0'` | Software version reported in `device info` |
| `slotCount` | `2` | Number of slots reported |
| `volumeName` | `'HyperDeck'` | Volume name of slot 1 |
| `videoFormat` | `'1080p2997'` | Video format reported (timecode rate) |
| `fileFormat` | `'QuickTimeProRes'` | File format reported |
| `videoInput` | `'SDI'` | Video input reported in `configuration` |
| `audioInput` | `'embedded'` | Audio input reported in `configuration` |
| `clips` | `['Clip 1']` | List of clips, See [Clips](#clips) |
| `playUrl` | `null` | URL requested on play command |
| `playMethod` | `'POST'` | HTTP method for `playUrl` |
| `stopUrl` | `null` | URL requested on stop command |
| `stopMethod` | `'POST'` | HTTP method for `stopUrl` |
| `commands` | `{}` | Custom command handlers. See [Custom commands](#custom-commands) |

## Clips

Clips can be either plain string names or objects. All the IDs start at 1 by default.

```js
createHyperdeck({
    clips: [
        'Scorebug',
        { name: 'Replay Graphic', duration: 75.5 },
        { name: 'Video 1', playUrl: 'http://127.0.0.1:3000/intro', stopUrl: 'http://127.0.0.1:3000/intro/stop' }
    ]
});
```

| Field | Default | Description |
| --- | --- | --- |
| `name` | `Clip <id>` | Name shown on the switcher |
| `duration` | `10` | Length in seconds |
| `playUrl` / `playMethod` | | Overrides the global play request for this clip |
| `stopUrl` / `stopMethod` | | Overrides the global stop request for this clip |


You are able to add any other data and it will be kept on the clip obeject and therefore passed along to even handlers -

```js
const hyperdeck = createHyperdeck({
    clips: [
        { name: 'Home Score', graphic: 'score-home' },
        { name: 'Away Score', graphic: 'score-away' }
    ]
});

hyperdeck.on('play', ({ clip }) => showGraphic(clip.graphic));
hyperdeck.on('stop', ({ clip }) => hideGraphic(clip.graphic));
```

Clips list can be changedn with `hyperdeck.setClips([...])`.

## Events

`hyperdeck` is an 'EventEmitter'. `client` is the ip:port format of the client that sent the command, or NULL when you call the method from your own code.

| Event | Payload | When |
| --- | --- | --- |
| `listening` | `{ host, port }` | Server started |
| `connection` | `{ address }` | A client connected |
| `disconnect` | `{ address }` | A client disconnected |
| `play` | `{ clip, speed, loop, singleClip, client }` | Play |
| `stop` | `{ clip, client }` | Stop |
| `goto` | `{ clip, client }` | Current clip changed |
| `record` | `{ client }` | Record |
| `clips` | `clips` | Clip list changed with `setClips` |
| `command` | `{ name, params, raw, client }` | Command received (EVENT PLAYS BEFORE COMMAND HANDLING) |
| `unknown` | `{ name, params, raw, client }` | Unsupported command received |
| `request` | `{ action, url, method, status }` | A play/stop URL request finished |
| `requestError` | `{ action, url, method, error }` | A play/stop URL request failed |
| `clientError` | `{ address, error }` | A client socket had an error |
| `error` | `Error` | Server error after starting (only sent if you are actively listening for it) |

## Methods

| Method | Description |
| --- | --- |
| `start()` | Start listening |
| `close()` | Disconnect all clients and stop the server |
| `play({ clipId, speed, loop, singleClip })` | Play a clip |
| `stop()` | Stop a clip |
| `goto(clipId)` | Change the current clip (boolean false if it doenst exist) |
| `record()` | Set status to recording |
| `setClips(clips)` | Replace the clip list |


## Properties

| Property | Description |
| --- | --- |
| `state` | `{ status, clipId, slotId, speed, loop, singleClip, remote }` |
| `clips` | Current clip list |
| `currentClip` | The current clip object, or `null` |
| `clients` | Map of connected sockets to client info |
| `server` | The underlying net.Server |
| `options` | Options in use |

## Custom commands

My favorite and the one I actually use. You can handle a command yourself allowing for FULLY CUSTOM SCRIPTS running from an Atem macro!


```js
createHyperdeck({
    commands: {
        'hello': ({ reply }) => {
            reply(200, 'ok');
        },
        'device info': ({ reply, hyperdeck }) => {
            reply(204, 'device info', {
                'protocol version': '1.11',
                model: hyperdeck.options.model,
                'slot count': 1
            });
        }
    }
});
```

The handler gets `{ name, params, raw, client, reply, hyperdeck }`. reply(code, name, fields) sends a response. the `fields` value can be an object or an array of [key, value] pairs (order matters here).

## Supported commands

| Command | Response |
| --- | --- |
| `ping` | `200` ok |
| `device info` | `204` with model, protocol version, unique ID, slot count |
| `transport info` | `208` with current transport state |
| `remote` / `remote: enable: true\|false` | `210` remote info / `200` ok |
| `slot info` | `202` slot info |
| `slot select: slot id: <n>` | `200` ok |
| `clips count` | `214` clip count |
| `clips get` / `clips get: clip id: <n> count: <n>` | `205` clip list |
| `disk list` | `206` clip list with formats |
| `configuration` | `211` configuration / `200 ok` when setting |
| `notify` / `notify: transport: true ...` | `209` notify settings / `200` ok |
| `goto: clip id: <n\|+n\|-n\|start\|end>` | `200 ok` or `109` out of range |
| `play` (with optional `speed`, `loop`, `single clip`) | `200` ok |
| `stop` | `200` ok |
| `record` | `200` ok |
| `preview`, `playrange`, `play option`, `play on startup`, `watchdog` | `200` ok (accepted, no effect) |
| `quit` | Closes the connection |
| Others | `103 unsupported` |


## Examples

Example scripts are in `examples/`.

| File | Shows |
| --- | --- |
| `basic.js` | Logging connections as well as play and stop |
| `webhooks.js` | Global and per-clip play/stop csutom URLs |
| `multi-clip.js` | Several clips with custom fields |
| `custom-command.js` | Adding and running scripts from play and pauses |
| `control-from-code.js` | Run the HyperDeck from your own code |

## Limitations

- No real video can be sent as we cant emulate a SDI connection. Therefore, Timecode will always read `00:00:00:00`.
- Settings sent with `configuration` are accepted but not stored because they are not relevant.
- Only slot 1 is mounted and cannot be changed.

## License

MIT License. Review the LICENSE file.
