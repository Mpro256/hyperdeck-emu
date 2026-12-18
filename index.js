/*
Blackmagic Hyperdeck Emulator for running scripts and stuff by Ben Kim (czcx)
*/

const net = require('net');
const { EventEmitter } = require('events');

const MAX_BUFFER = 65536; //preset max buffer


//convert to an actual rate
function frameRate(videoFormat) {
    const match = String(videoFormat).match(/\d+[pi](\d+)/i);
    if (!match) return 30;
    const rate = Number(match[1]);
    return Math.round(rate >= 100 ? rate / 100 : rate);
}

function toTimecode(seconds, fps) {
    const totalFrames = Math.max(0, Math.round(seconds * fps));
    const frames = totalFrames % fps;
    const totalSeconds = Math.floor(totalFrames / fps);
    const s = totalSeconds % 60;
    const m = Math.floor(totalSeconds / 60) % 60;
    const h = Math.floor(totalSeconds / 3600);
    return [h, m, s, frames].map(n => String(n).padStart(2, '0')).join(':');
} //DEF not the most efficent way to do this but its bascially an updowncross

function normalizeClips(clips) {
    return (clips || []).map((clip, index) => {
        const data = typeof clip === 'string' ? { name: clip } : { ...clip };
        return {
            ...data,
            id: index + 1,
            name: data.name ?? `Clip ${index + 1}`,
            duration: Number(data.duration ?? 10)
        };
    });
} //hyperdeck format

function parseCommand(command) {
    const colon = command.indexOf(':');
    const name = (colon === -1 ? command : command.slice(0, colon)).trim().toLowerCase();
    const rest = colon === -1 ? '' : command.slice(colon + 1);
    const params = {};

    for (const match of rest.matchAll(/([a-zA-Z][a-zA-Z ]*?):\s*(\S+)/g)) {
        params[match[1].trim().toLowerCase()] = match[2];
    }

    return { name, params };
}

//java reminisant
class Hyperdeck extends EventEmitter {
    constructor(options = {}) {
        super();

        this.options = {
            port: 9993,
            host: '0.0.0.0', //obvisouly resolve to nothing
            model: 'Emulated Hyperdeck by czcx', //just a deafult value
            protocolVersion: '1.11',
            uniqueId: '123456789',
            softwareVersion: '8.0',
            slotCount: 2,
            volumeName: 'HyperDeck',
            videoFormat: '1080p2997',
            fileFormat: 'QuickTimeProRes',//ew
            videoInput: 'SDI',
            audioInput: 'embedded',
            playUrl: null,
            playMethod: 'POST',
            stopUrl: null,
            stopMethod: 'POST',
            commands: {},
            ...options
        };

        this.clips = normalizeClips(this.options.clips ?? ['Clip 1']);

        this.state = {
            status: 'stopped',
            clipId: this.clips.length ? 1 : null,
            slotId: 1,
            speed: 0,
            loop: false,
            singleClip: false,
            remote: true
        };

        this.clients = new Map();
        this.server = net.createServer(socket => this._handleConnection(socket));
        this.server.on('error', err => {
            if (this.listenerCount('error')) this.emit('error', err);
        });
    }

    get fps() {
        return frameRate(this.options.videoFormat);
    }

    get currentClip() {
        return this.clips.find(clip => clip.id === this.state.clipId) ?? null;
    }

    start() {
        return new Promise((resolve, reject) => {
            const onError = err => reject(err);
            this.server.once('error', onError);
            this.server.listen(this.options.port, this.options.host, () => {
                this.server.off('error', onError);
                this.emit('listening', { port: this.options.port, host: this.options.host });
                resolve(this);
            });
        });
    }

    close() {
        for (const socket of this.clients.keys()) {
            socket.destroy();
        }
        return new Promise(resolve => this.server.close(() => resolve()));
    }

    setClips(clips) {
        this.clips = normalizeClips(clips);

        if (!this.clips.length) {
            this.state.clipId = null;
        } else if (!this.currentClip) {
            this.state.clipId = 1;
        }

        this._notifyTransport();
        this._notifySlot();
        this.emit('clips', this.clips);
    }

    goto(clipId, client = null) {
        const id = Number(clipId);
        if (!this.clips.some(clip => clip.id === id)) return false;

        this.state.clipId = id;
        this._notifyTransport();
        this.emit('goto', { clip: this.currentClip, client });
        return true;
    }

    play(settings = {}, client = null) {
        if (settings.clipId != null) this.goto(settings.clipId, client);
        if (settings.speed != null) this.state.speed = Number(settings.speed);
        else this.state.speed = 100;

        if (settings.loop != null) this.state.loop = Boolean(settings.loop);
        if (settings.singleClip != null) this.state.singleClip = Boolean(settings.singleClip);

        this.state.status = 'play';
        this._notifyTransport();

        const clip = this.currentClip;
        const url = clip?.playUrl ?? this.options.playUrl;
        const method = clip?.playMethod ?? this.options.playMethod;
        if (url) this._request(url, method, 'play');

        this.emit('play', {
            clip,
            speed: this.state.speed,
            loop: this.state.loop,
            singleClip: this.state.singleClip,
            client
        });
    }

    stop(client = null) {
        this.state.status = 'stopped';
        this.state.speed = 0;
        this._notifyTransport();

        const clip = this.currentClip;
        const url = clip?.stopUrl ?? this.options.stopUrl;
        const method = clip?.stopMethod ?? this.options.stopMethod;
        if (url) this._request(url, method, 'stop');

        this.emit('stop', { clip, client });
    }

    record(client = null) {
        this.state.status = 'record';
        this._notifyTransport();
        this.emit('record', { client });
    }

    async _request(url, method, action) {
        try {
            const res = await fetch(url, { method: method });
            this.emit('request', { action, url, method, status: res.status });
        } catch (err) {
            this.emit('requestError', { action, url, method, error: err });
        }
    } //rewrote as await/async for compatibility reasons i think

    _send(socket, code, name, fields) {
        let message = `${code} ${name}`;

        if (fields) {
            message += ':\r\n';
            const entries = Array.isArray(fields) ? fields : Object.entries(fields);
            for (const [key, value] of entries) {
                message += `${key}: ${value}\r\n`;
            }
        }

        message += '\r\n';

        if (!socket.destroyed) socket.write(message);
    }

    _transportFields() {
        return {
            status: this.state.status,
            speed: this.state.speed,
            'slot id': this.state.slotId,
            'clip id': this.state.clipId ?? 'none',
            'display timecode': '00:00:00:00',
            timecode: '00:00:00:00',
            'video format': this.options.videoFormat,
            loop: this.state.loop,
            'single clip': this.state.singleClip
        };
    }

    _slotFields(slotId) {
        return {
            'slot id': slotId,
            status: slotId === 1 ? 'mounted' : 'empty',
            'volume name': slotId === 1 ? this.options.volumeName : '',
            'recording time': 3600,
            'video format': this.options.videoFormat
        };
    }

    _notifyTransport() {
        for (const [socket, client] of this.clients) {
            if (client.notifications.transport) {
                this._send(socket, 508, 'transport info', this._transportFields());
            }
        }
    }

    _notifySlot() {
        for (const [socket, client] of this.clients) {
            if (client.notifications.slot) {
                this._send(socket, 502, 'slot info', this._slotFields(this.state.slotId));
            }
        }
    }

    _clipLines(clips) {
        const fps = this.fps;
        const lines = [];
        let start = 0;

        for (const clip of this.clips) {
            if (clips.includes(clip)) {
                lines.push([clip.id, `${clip.name} ${toTimecode(start, fps)} ${toTimecode(clip.duration, fps)}`]);
            }
            start += clip.duration;
        }

        return lines;
    }

    _handleConnection(socket) {
        const client = {
            address: `${socket.remoteAddress}:${socket.remotePort}`,
            notifications: {
                transport: false,
                slot: false,
                remote: false,
                configuration: false
            }
        };

        this.clients.set(socket, client);
        this.emit('connection', { address: client.address });

        socket.setEncoding('utf8');
        socket.setNoDelay(true);

        this._send(socket, 500, 'connection info', {
            'protocol version': this.options.protocolVersion,
            model: this.options.model
        });

        let buffer = '';
        let pending = '';

        socket.on('data', data => {
            buffer += data;

            if (buffer.length > MAX_BUFFER) {
                socket.destroy();
                return;
            }

            while (buffer.includes('\n')) {
                const index = buffer.indexOf('\n');
                const line = buffer.slice(0, index).trim();
                buffer = buffer.slice(index + 1);

                if (pending) {
                    if (!line) {
                        this._execute(socket, client, pending);
                        pending = '';
                    } else {
                        pending += ' ' + line;
                    }
                    continue;
                }

                if (!line) continue;

                if (line.endsWith(':')) {
                    pending = line;
                } else {
                    this._execute(socket, client, line);
                }
            }
        });

        socket.on('close', () => {
            this.clients.delete(socket);
            this.emit('disconnect', { address: client.address });
        });

        socket.on('error', err => {
            this.emit('clientError', { address: client.address, error: err });
        });
    }

    _execute(socket, client, command) {
        const { name, params } = parseCommand(command);
        const reply = (code, replyName, fields) => this._send(socket, code, replyName, fields);

        this.emit('command', { name, params, raw: command, client: client.address });

        const custom = this.options.commands[name];
        if (custom) {
            custom({ name, params, raw: command, client: client.address, reply, hyperdeck: this });
            return;
        }

        switch (name) {
            case 'ping':
                reply(200, 'ok');
                break;

            case 'device info':
                reply(204, 'device info', {
                    'protocol version': this.options.protocolVersion,
                    model: this.options.model,
                    'unique id': this.options.uniqueId,
                    'slot count': this.options.slotCount,
                    'software version': this.options.softwareVersion
                });
                break;

            case 'transport info':
                reply(208, 'transport info', this._transportFields());
                break;

            case 'remote':
                if (params.enable) {
                    this.state.remote = params.enable === 'true';
                    reply(200, 'ok');
                } else {
                    reply(210, 'remote info', {
                        enabled: this.state.remote,
                        override: false
                    });
                }
                break;

            case 'slot info':
                reply(202, 'slot info', this._slotFields(Number(params['slot id'] ?? this.state.slotId)));
                break;

            case 'slot select':
                if (params['slot id']) this.state.slotId = Number(params['slot id']);
                reply(200, 'ok');
                break;

            case 'clips count':
                reply(214, 'clips count', { 'clip count': this.clips.length });
                break;

            case 'clips get': {
                let selected = this.clips;

                if (params['clip id']) {
                    const from = Number(params['clip id']);
                    const count = Number(params.count ?? this.clips.length);
                    selected = this.clips.filter(clip => clip.id >= from && clip.id < from + count);
                }

                reply(205, 'clips info', [
                    ['clip count', selected.length],
                    ...this._clipLines(selected)
                ]);
                break;
            }

            case 'disk list': {
                const fields = [['slot id', this.state.slotId]];
                for (const clip of this.clips) {
                    fields.push([clip.id, `${clip.name} ${this.options.fileFormat} ${this.options.videoFormat} ${toTimecode(clip.duration, this.fps)}`]);
                }
                reply(206, 'disk list', fields);
                break;
            }

            case 'configuration':
                if (Object.keys(params).length) {
                    reply(200, 'ok');
                } else {
                    reply(211, 'configuration', {
                        'video input': this.options.videoInput,
                        'audio input': this.options.audioInput,
                        'file format': this.options.fileFormat
                    });
                }
                break;

            case 'notify':
                if (Object.keys(params).length) {
                    for (const key of Object.keys(client.notifications)) {
                        if (params[key]) client.notifications[key] = params[key] === 'true';
                    }
                    reply(200, 'ok');
                } else {
                    reply(209, 'notify', client.notifications);
                }
                break;

            case 'goto': {
                const value = params['clip id'];

                if (value == null) {
                    reply(200, 'ok');
                    break;
                }

                let target;
                if (value === 'start') target = 1;
                else if (value === 'end') target = this.clips.length;
                else if (value.startsWith('+') || value.startsWith('-')) target = (this.state.clipId ?? 1) + Number(value);
                else target = Number(value);

                if (this.goto(target, client.address)) {
                    reply(200, 'ok');
                } else {
                    reply(109, 'out of range');
                }
                break;
            }

            case 'play':
                this.play({
                    speed: params.speed,
                    loop: params.loop != null ? params.loop === 'true' : undefined,
                    singleClip: params['single clip'] != null ? params['single clip'] === 'true' : undefined
                }, client.address);
                reply(200, 'ok');
                break;

            case 'stop':
                this.stop(client.address);
                reply(200, 'ok');
                break;

            case 'record':
                this.record(client.address);
                reply(200, 'ok');
                break;

            case 'preview':
            case 'playrange':
            case 'play option':
            case 'play on startup':
            case 'watchdog':
                reply(200, 'ok');
                break;

            case 'quit':
                socket.end();
                break;

            default:
                reply(103, 'unsupported');
                this.emit('unknown', { name, params, raw: command, client: client.address });
        }
    }
}

function createHyperdeck(options) {
    return new Hyperdeck(options);
}

module.exports = { createHyperdeck, Hyperdeck };
