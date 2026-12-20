require('dotenv').config();
const { randomUUID } = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Client, GatewayIntentBits, MessageFlags, REST, Routes } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');
const { OpenAI } = require('openai');

const { BOT_TOKEN, CLIENT_ID, GUILD_ID, OPENAI_API_KEY } = process.env;
for (const [name, value] of Object.entries({ BOT_TOKEN, CLIENT_ID, GUILD_ID, OPENAI_API_KEY })) {
    if (!value) {
        console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
        process.exit(1);
    }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

const commands = [
    {
        name: 'join',
        description: 'Jarvis joins the voice channel and greets you'
    },
    {
        name: 'speak',
        description: 'Jarvis says something via TTS',
        options: [
            {
                name: 'message',
                type: 3, // STRING
                description: 'Message for Jarvis to speak',
                required: true,
                max_length: 500 // Keeps the cost of one command small
            }
        ]
    }
];

async function deployCommands() {
    const rest = new REST({ version: '10' }).setToken(BOT_TOKEN);
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log('Jarvis commands deployed.');
}

// Turns the text into speech, plays it in the voice channel, then leaves.
async function joinAndSpeak(channel, text) {
    const ttsResponse = await openai.audio.speech.create({
        model: 'gpt-4o-mini-tts',
        voice: 'alloy',
        input: text
    });

    // A unique name, so two commands at once cannot overwrite each other.
    const tempFile = path.join(os.tmpdir(), `jarvis-${randomUUID()}.mp3`);
    fs.writeFileSync(tempFile, Buffer.from(await ttsResponse.arrayBuffer()));

    const connection = joinVoiceChannel({
        channelId: channel.id,
        guildId: channel.guild.id,
        adapterCreator: channel.guild.voiceAdapterCreator,
    });
    const player = createAudioPlayer();

    player.on('error', error => console.error('Playback failed:', error.message));
    player.once(AudioPlayerStatus.Idle, () => {
        if (connection.state.status !== 'destroyed') connection.destroy(); // Leave after speaking
        fs.rmSync(tempFile, { force: true });
    });

    connection.subscribe(player);
    player.play(createAudioResource(tempFile));
}

client.once('clientReady', () => {
    console.log('Jarvis is online and ready, sir!');
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const isSpeak = interaction.commandName === 'speak';
    if (!isSpeak && interaction.commandName !== 'join') return;

    try {
        const channel = interaction.member.voice.channel;
        if (!channel) {
            await interaction.reply({
                content: '❌ You need to be in a voice channel, sir!',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        // Discord drops a command that gets no answer within 3 seconds, and making speech can take longer.
        await interaction.deferReply();
        const message = isSpeak ? interaction.options.getString('message') : 'Hello sir, Jarvis is at your service!';
        await joinAndSpeak(channel, message);
        await interaction.editReply({
            content: isSpeak ? `🤖 Speaking: "${message}"` : '🤖 Joining voice channel...',
            allowedMentions: { parse: [] } // Repeating a message must not ping anyone
        });
    } catch (error) {
        console.error('Command failed:', error.message);
        if (interaction.deferred) {
            await interaction.editReply('❌ Something went wrong, sir. Please try again.').catch(() => {});
        }
    }
});

async function start() {
    await deployCommands();
    await client.login(BOT_TOKEN);
}

start().catch(error => {
    console.error('Jarvis could not start:', error.message);
    process.exit(1);
});
