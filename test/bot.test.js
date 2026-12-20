// Runs the bot with fake Discord and OpenAI modules, so no account, network or money is needed.
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const Module = require('node:module');
const { test } = require('node:test');

Object.assign(process.env, { BOT_TOKEN: 'x', CLIENT_ID: '1', GUILD_ID: '2', OPENAI_API_KEY: 'x' });

const log = [];
let speechFails = false;
let client;
let player;
let playedFile;

class Client extends EventEmitter {
    constructor() { super(); client = this; }
    async login() {}
}
class REST {
    setToken() { return this; }
    async put(route, { body }) { log.push(`deploy ${body.map(c => c.name)}`); }
}
class OpenAI {
    audio = { speech: { create: async ({ input }) => {
        if (speechFails) throw new Error('no credit');
        log.push(`speech ${input}`);
        return { arrayBuffer: async () => new ArrayBuffer(4) };
    } } };
}
const connection = { state: { status: 'ready' }, subscribe() {}, destroy() { log.push('leave'); } };
const fakes = {
    dotenv: { config() {} },
    openai: { OpenAI },
    'discord.js': { Client, REST, Routes: { applicationGuildCommands: () => '' }, GatewayIntentBits: {}, MessageFlags: { Ephemeral: 64 } },
    '@discordjs/voice': {
        AudioPlayerStatus: { Idle: 'idle' },
        joinVoiceChannel: () => { log.push('join'); return connection; },
        createAudioPlayer: () => (player = Object.assign(new EventEmitter(), { play() { log.push('play'); } })),
        createAudioResource: file => (playedFile = file),
    },
};
const realLoad = Module._load;
Module._load = (name, ...rest) => fakes[name] ?? realLoad(name, ...rest);
require('../main.js');
Module._load = realLoad;

async function run(commandName, { inChannel = true, message } = {}) {
    log.length = 0;
    const interaction = {
        commandName,
        deferred: false,
        isChatInputCommand: () => true,
        member: { voice: { channel: inChannel ? { id: '1', guild: { id: '2' } } : null } },
        options: { getString: () => message },
        async reply(r) { log.push(`reply ${r.content}`); },
        async deferReply() { this.deferred = true; log.push('defer'); },
        async editReply(r) { log.push(`edit ${r.content ?? r}`); },
    };
    await client.listeners('interactionCreate')[0](interaction);
}

test('/speak answers Discord first, then speaks, leaves and deletes the audio', async () => {
    await run('speak', { message: 'hi' });
    assert.deepEqual(log, ['defer', 'speech hi', 'join', 'play', 'edit 🤖 Speaking: "hi"']);
    assert.ok(fs.existsSync(playedFile));
    player.emit('idle');
    assert.equal(log.at(-1), 'leave');
    assert.ok(!fs.existsSync(playedFile));
});

test('/join greets the user', async () => {
    await run('join');
    assert.ok(log.includes('speech Hello sir, Jarvis is at your service!'));
    player.emit('idle');
});

test('a user outside a voice channel is told to join one', async () => {
    await run('speak', { inChannel: false, message: 'hi' });
    assert.deepEqual(log, ['reply ❌ You need to be in a voice channel, sir!']);
});

test('a failed request is reported and the bot never joins', async () => {
    speechFails = true;
    await run('speak', { message: 'hi' });
    speechFails = false;
    assert.deepEqual(log, ['defer', 'edit ❌ Something went wrong, sir. Please try again.']);
});
