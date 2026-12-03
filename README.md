# NOVA AI

A small multi-provider AI chat app with a browser frontend and a Node.js backend.

## Features
- Chat through OpenAI, Anthropic Claude, Google Gemini, or OpenRouter
- Add/remove model IDs in Settings; model choices are saved in this browser
- Backend connection and configured-provider status check
- Conversation export
- API keys stay on the server in environment variables

## Run locally
1. Install Node.js 18.18 or newer.
2. In this repository, copy `.env.example` to `.env`.
3. Add at least one provider API key to `.env`.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Provider keys
- `OPENAI_API_KEY` for OpenAI
- `ANTHROPIC_API_KEY` for Claude
- `GEMINI_API_KEY` for Gemini
- `OPENROUTER_API_KEY` for OpenRouter

A model ID in the UI selects a model; it does not grant access or provide API credits. The selected provider must have a valid key and access to that model.

## Deploy
Deploy the Node server to a host that supports persistent Node.js processes. Set the environment variables in the host's secret/environment settings. Do not commit your real `.env` file. For public deployments, add authentication and rate limiting before sharing the app; this starter is intended for personal development.
