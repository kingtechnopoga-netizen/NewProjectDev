# Puter AI Studio

A tiny, no-build, browser-only AI chatbot that can:

- **Chat** with LLMs (GPT, Claude, Gemini, Grok, ...)
- **Generate images** from text (GPT Image, DALL-E 3, FLUX, Imagen, Stable Diffusion)
- **Generate videos** from text (Google Veo, OpenAI Sora 2, Kling)

All powered by [Puter.js](https://developer.puter.com/), which means:

- No API keys
- No backend / server
- No sign-up for you, the developer
- Users cover their own AI usage via their Puter account (the "User-Pays" model)

## Project structure

```
.
├── index.html    UI shell + loads Puter.js from the CDN
├── styles.css    Dark, modern chat styling
├── app.js        All logic: chat history, image + video generation, streaming
└── README.md
```

## How to run

No build step, no npm install, nothing to configure. Just serve the folder over HTTP:

### Option 1: Python (built-in)

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

### Option 2: Node `npx serve`

```bash
npx serve .
```

### Option 3: Open `index.html` directly

Most browsers will work fine opening the file directly (`file://...`), but some
Puter.js features prefer an `http://` origin, so serving it is recommended.

## How it works

The entire app is ~300 lines of vanilla JS. It uses three Puter.js calls:

| Mode  | API call                                               |
|-------|--------------------------------------------------------|
| Chat  | `puter.ai.chat(history, { model, stream: true })`      |
| Image | `puter.ai.txt2img(prompt, { model })`                  |
| Video | `puter.ai.txt2vid(prompt, { model })`                  |

Chat streams the response token-by-token. Image and video calls return media
(an `<img>` element or a video URL) which the app drops straight into the chat
bubble with Open / Download actions.

## Customising

- **Add or remove models:** edit the `MODELS` object at the top of `app.js`.
- **Change the theme:** tweak the CSS variables at the top of `styles.css`.
- **Change the default mode:** change the initial `state.mode` in `app.js`.

## Notes

The first time a user generates an image or video, Puter may prompt them to
sign in to their Puter account so usage can be billed to them (not to you).
Text chat with the default models typically works without sign-in.
