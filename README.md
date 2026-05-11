# Puter AI Studio

A tiny AI chatbot that can:

- **Chat** with LLMs (GPT, Claude, Gemini, Grok, ...)
- **Generate images** from text (GPT Image, DALL-E 3, FLUX, Imagen, Stable Diffusion)
- **Generate videos** from text (Google Veo, OpenAI Sora 2, Kling)

All powered by [Puter.js](https://developer.puter.com/), which means:

- No API keys
- No backend AI logic
- Users cover their own AI usage via their Puter account (the "User-Pays" model)

The frontend is plain HTML/CSS/JS. A tiny Express server serves those files so
the whole thing can be deployed as a standard Node web service (e.g. Render).

## Project structure

```
.
├── index.html      UI shell + loads Puter.js from the CDN
├── styles.css      Dark, modern chat styling
├── app.js          Frontend logic: chat history, image + video, streaming
├── server.js       Tiny Express static-file server (used in production)
├── package.json    npm metadata + "npm start" script
├── render.yaml     Render Web Service blueprint
└── README.md
```

## Run locally

```bash
npm install
npm start
```

Then open <http://localhost:3000> in your browser.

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

## Deploy to Render (Web Service)

A [`render.yaml`](./render.yaml) blueprint is included that deploys this as a
free Render **Web Service** running Node 20.

### Option A - One-click blueprint (recommended)

1. Make sure the repo is on GitHub and up to date (it already is).
2. Go to <https://dashboard.render.com> -> **New +** -> **Blueprint**.
3. Connect GitHub if you haven't, and pick the `NewProjectDev` repo.
4. Render reads `render.yaml` and shows one service: `puter-ai-studio`
   (Web Service, Node, Free plan). Click **Apply**.
5. After ~2 minutes you'll get a public URL like
   `https://puter-ai-studio.onrender.com`.

PR preview environments are enabled, so every pull request gets its own
temporary URL.

### Option B - Manual web service (no blueprint)

1. <https://dashboard.render.com> -> **New +** -> **Web Service**.
2. Connect the `NewProjectDev` GitHub repo.
3. Fill in:
   - **Name:** `puter-ai-studio`
   - **Region:** Oregon (or closest to you)
   - **Branch:** `main`
   - **Runtime:** `Node`
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Plan:** Free
4. Click **Create Web Service**.

### After deploying

- **Health check:** the server exposes `GET /healthz` which Render uses.
- **Custom domain:** Settings -> Custom Domains. Render issues a free TLS cert.
- **Auto-deploy:** on by default. Every push to `main` redeploys.
- **Free plan spin-down:** Render's free web services sleep after ~15 minutes
  of inactivity and take ~30 seconds to wake on the next request. This repo
  includes a [GitHub Actions keep-alive workflow](./.github/workflows/keepalive.yml)
  that pings `/healthz` every 10 minutes. To enable it, set a repository
  **variable** (not secret) named `RENDER_URL` to your Render URL under
  Settings -> Secrets and variables -> Actions -> Variables.
- **Logs:** Dashboard -> service -> Logs tab.

## Notes

The first time a user generates an image or video, Puter may prompt them to
sign in to their Puter account so usage can be billed to them (not to you).
Text chat with the default models typically works without sign-in.

Puter.js is loaded from `https://js.puter.com/v2/` at runtime. If your Render
service enforces a Content-Security-Policy, make sure that origin is allowed
in `script-src` (and `connect-src` for the AI API calls).
