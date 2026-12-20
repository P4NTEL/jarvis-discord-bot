# Jarvis Discord Voice Bot

A Discord bot that joins your voice channel and reads your message aloud with AI speech.

| Command | What it does |
|---|---|
| `/join` | Jarvis joins your voice channel and greets you |
| `/speak message` | Jarvis reads your message aloud, then leaves |

## Built with

Node.js, discord.js, @discordjs/voice and the OpenAI text-to-speech API.

## How it works

1. A user sends a slash command, and the bot answers Discord straight away because speech can take a few seconds.
2. OpenAI turns the text into an MP3.
3. The bot joins the user's voice channel and plays it.
4. When playback ends, the bot leaves and deletes the file.

## Run it

You need Node.js 22.12 or newer, [FFmpeg](https://ffmpeg.org) on your PATH, a [Discord application](https://discord.com/developers/applications) with a bot, and an [OpenAI API key](https://platform.openai.com/api-keys). OpenAI charges for speech, so messages are limited to 500 characters.

1. Invite the bot to your server with permission to connect and speak.
2. Copy `.env.example` to `.env` and fill in the four values. Git ignores `.env`, so your keys stay private.
3. Start it:

```bash
npm install
npm start
```

## Tests

```bash
npm test
```

The tests use fake Discord and OpenAI connections, so they need no accounts or keys.
