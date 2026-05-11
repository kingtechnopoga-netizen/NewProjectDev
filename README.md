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

## Deploy to Render

Because this is a pure static site (HTML/CSS/JS + Puter.js from a CDN), the
easiest fit on Render is a **Static Site** on the free tier. A
[`render.yaml`](./render.yaml) blueprint is included.

### Option A - One-click blueprint (recommended)

1. Push this repo to GitHub (already done if you're reading this on GitHub).
2. Go to <https://dashboard.render.com/select-repo?type=blueprint>.
3. Connect your GitHub account and pick the `NewProjectDev` repo.
4. Render detects `render.yaml` and previews the service. Click **Apply**.
5. After ~1 minute you'll get a public URL like
   `https://puter-ai-studio.onrender.com`. Open it and you're done.

PR preview environments are enabled in the blueprint, so every pull request
gets its own temporary URL.

### Option B - Manual static site (no blueprint)

If you'd rather configure it by hand:

1. <https://dashboard.render.com> -> **New +** -> **Static Site**.
2. Connect the `NewProjectDev` GitHub repo.
3. Fill in:
   - **Name:** `puter-ai-studio` (or anything you like)
   - **Branch:** `main`
   - **Build command:** *(leave empty)*
   - **Publish directory:** `.`
4. Click **Create Static Site**. First deploy finishes in under a minute.

### Option C - Deploy without GitHub (Render CLI)

```bash
npm install -g @render-tools/cli     # one-time
render login
render blueprint launch              # reads render.yaml
```

### After deploying

- **Custom domain:** Settings -> Custom Domains. Render issues a free TLS cert.
- **Auto-deploy:** On by default. Every push to `main` redeploys.
- **Rollback:** Deploys tab -> pick a previous deploy -> Rollback.
- **Logs:** Logs tab. Since the site is static there's not much to log beyond
  build output and HTTP access logs.

## Notes

The first time a user generates an image or video, Puter may prompt them to
sign in to their Puter account so usage can be billed to them (not to you).
Text chat with the default models typically works without sign-in.

Puter.js is loaded from `https://js.puter.com/v2/` at runtime. If your Render
service enforces a Content-Security-Policy, make sure that origin is allowed
in `script-src` (and `connect-src` for the AI API calls).
