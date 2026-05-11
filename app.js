/* Puter AI Studio
 * Simple chatbot that can generate text replies, images, and videos
 * using Puter.js - all from the browser, no API keys required.
 */

(() => {
    'use strict';

    // ---------- Model catalogue per mode ----------
    const MODELS = {
        chat: [
            { id: 'gpt-5.3-chat',         label: 'GPT-5.3 Chat (default)' },
            { id: 'gpt-5.4',              label: 'GPT-5.4' },
            { id: 'gpt-5.5',              label: 'GPT-5.5' },
            { id: 'claude-sonnet-4',      label: 'Claude Sonnet 4' },
            { id: 'gemini-2.5-flash',     label: 'Gemini 2.5 Flash' },
            { id: 'grok-beta',            label: 'Grok' },
        ],
        image: [
            { id: 'gpt-image-1',          label: 'GPT Image 1 (default)' },
            { id: 'gpt-image-2',          label: 'GPT Image 2' },
            { id: 'dall-e-3',             label: 'DALL·E 3' },
            { id: 'flux',                 label: 'FLUX' },
            { id: 'imagen-4',             label: 'Imagen 4' },
            { id: 'stable-diffusion',     label: 'Stable Diffusion' },
        ],
        video: [
            { id: 'veo-3',                label: 'Google Veo 3 (default)' },
            { id: 'veo-3.1',              label: 'Google Veo 3.1' },
            { id: 'sora-2',               label: 'OpenAI Sora 2' },
            { id: 'kling-2.1-standard',   label: 'Kling 2.1 Standard' },
        ],
    };

    const HINTS = {
        chat:  "Ask anything. I'll answer in natural language.",
        image: "Describe the image you want. Tip: include style, lighting, mood.",
        video: "Describe a short scene. Video generation takes 30s - 2 min.",
    };

    const TITLES = {
        chat:  { title: 'Chat',             subtitle: 'Talk to an AI assistant' },
        image: { title: 'Image Generation', subtitle: 'Generate images from text prompts' },
        video: { title: 'Video Generation', subtitle: 'Generate short video clips from text' },
    };

    // ---------- State ----------
    const state = {
        mode: 'chat',
        model: MODELS.chat[0].id,
        history: [],        // conversation history for chat mode
        busy: false,
    };

    // ---------- DOM refs ----------
    const $ = (sel) => document.querySelector(sel);
    const messagesEl  = $('#messages');
    const form        = $('#composer');
    const promptEl    = $('#prompt');
    const sendBtn     = $('#send-btn');
    const statusEl    = $('#status');
    const modelSelect = $('#model-select');
    const modeBtns    = document.querySelectorAll('.mode-btn');
    const hintEl      = $('#mode-hint');
    const titleEl     = $('#chat-title');
    const subtitleEl  = $('#chat-subtitle');
    const newChatBtn  = $('#new-chat');

    // ---------- Helpers ----------
    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Very small Markdown-ish formatter for chat replies
    function formatText(text) {
        let html = escapeHtml(text);
        // fenced code blocks
        html = html.replace(/```(\w+)?\n([\s\S]*?)```/g,
            (_, lang, code) => `<pre><code>${code}</code></pre>`);
        // inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
        // bold
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        // italics
        html = html.replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>');
        // paragraphs
        return html.split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
    }

    function removeWelcome() {
        const w = messagesEl.querySelector('.welcome');
        if (w) w.remove();
    }

    function scrollToBottom() {
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function setStatus(text, kind = '') {
        statusEl.textContent = text;
        statusEl.className = 'status' + (kind ? ' ' + kind : '');
    }

    function setBusy(busy) {
        state.busy = busy;
        sendBtn.disabled = busy;
        promptEl.disabled = busy;
    }

    function addMessage(role, contentHtml) {
        removeWelcome();
        const wrap = document.createElement('div');
        wrap.className = `message ${role}`;
        wrap.innerHTML = `
            <div class="avatar">${role === 'user' ? 'U' : 'AI'}</div>
            <div class="bubble">${contentHtml}</div>
        `;
        messagesEl.appendChild(wrap);
        scrollToBottom();
        return wrap;
    }

    function addTypingIndicator() {
        return addMessage('assistant',
            '<div class="typing"><span></span><span></span><span></span></div>');
    }

    // ---------- Mode / model UI ----------
    function populateModelSelect() {
        modelSelect.innerHTML = '';
        for (const m of MODELS[state.mode]) {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.label;
            modelSelect.appendChild(opt);
        }
        state.model = MODELS[state.mode][0].id;
        modelSelect.value = state.model;
    }

    function setMode(mode) {
        if (!MODELS[mode]) return;
        state.mode = mode;
        modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
        hintEl.textContent = HINTS[mode];
        titleEl.textContent = TITLES[mode].title;
        subtitleEl.textContent = TITLES[mode].subtitle;
        populateModelSelect();
        promptEl.placeholder = {
            chat:  'Send a message... (Shift+Enter for newline)',
            image: 'Describe an image...',
            video: 'Describe a short video scene...',
        }[mode];
    }

    // ---------- Puter.js availability check ----------
    function ensurePuter() {
        if (typeof puter === 'undefined' || !puter.ai) {
            throw new Error(
                'Puter.js is not loaded. Check your internet connection or ' +
                'that https://js.puter.com/v2/ is reachable.'
            );
        }
    }

    // ---------- Handlers ----------

    // CHAT mode - uses puter.ai.chat with streaming so text appears as it arrives
    async function handleChat(prompt, bubble) {
        ensurePuter();

        // Remember the user's message in history
        state.history.push({ role: 'user', content: prompt });

        // Pass the full conversation so the model has context
        const response = await puter.ai.chat(state.history, {
            model: state.model,
            stream: true,
        });

        bubble.innerHTML = '';
        let full = '';

        try {
            for await (const part of response) {
                const chunk = (part && (part.text || part.content)) || '';
                if (!chunk) continue;
                full += chunk;
                bubble.innerHTML = formatText(full);
                scrollToBottom();
            }
        } catch (e) {
            // Some models may return a plain string (non-streaming fallback)
            if (typeof response === 'string' && !full) {
                full = response;
                bubble.innerHTML = formatText(full);
            } else {
                throw e;
            }
        }

        if (!full) {
            // fallback if the stream was empty
            full = typeof response === 'string' ? response : '(no response)';
            bubble.innerHTML = formatText(full);
        }

        state.history.push({ role: 'assistant', content: full });
    }

    // IMAGE mode - uses puter.ai.txt2img which resolves to an <img> element
    async function handleImage(prompt, bubble) {
        ensurePuter();
        bubble.innerHTML = `<p class="muted">Generating image...</p>
            <div class="typing"><span></span><span></span><span></span></div>`;

        const result = await puter.ai.txt2img(prompt, { model: state.model });

        // result is usually an HTMLImageElement; sometimes a URL string
        let src;
        if (result instanceof HTMLImageElement) {
            src = result.src;
        } else if (typeof result === 'string') {
            src = result;
        } else if (result && result.url) {
            src = result.url;
        } else {
            throw new Error('Image generator returned an unexpected result.');
        }

        bubble.innerHTML = `
            <p><strong>Prompt:</strong> ${escapeHtml(prompt)}</p>
            <img src="${src}" alt="${escapeHtml(prompt)}" loading="lazy" />
            <div class="media-actions">
                <a href="${src}" target="_blank" rel="noopener">Open</a>
                <a href="${src}" download="puter-ai-image.png">Download</a>
            </div>
        `;
        scrollToBottom();
    }

    // VIDEO mode - uses puter.ai.txt2vid
    async function handleVideo(prompt, bubble) {
        ensurePuter();
        if (typeof puter.ai.txt2vid !== 'function') {
            throw new Error(
                'Video generation (puter.ai.txt2vid) is not available in this version of Puter.js.'
            );
        }

        bubble.innerHTML = `<p class="muted">Generating video. This can take 30 seconds to a couple of minutes...</p>
            <div class="typing"><span></span><span></span><span></span></div>`;

        const result = await puter.ai.txt2vid(prompt, { model: state.model });

        // result could be a video element, a URL string, or an object with url
        let src;
        if (result instanceof HTMLVideoElement) {
            src = result.src || (result.querySelector && result.querySelector('source')?.src);
        } else if (typeof result === 'string') {
            src = result;
        } else if (result && (result.url || result.video_url)) {
            src = result.url || result.video_url;
        }

        if (!src) {
            throw new Error('Video generator returned an unexpected result.');
        }

        bubble.innerHTML = `
            <p><strong>Prompt:</strong> ${escapeHtml(prompt)}</p>
            <video src="${src}" controls autoplay muted loop playsinline></video>
            <div class="media-actions">
                <a href="${src}" target="_blank" rel="noopener">Open</a>
                <a href="${src}" download="puter-ai-video.mp4">Download</a>
            </div>
        `;
        scrollToBottom();
    }

    // ---------- Submit ----------
    async function onSubmit(e) {
        e.preventDefault();
        if (state.busy) return;

        const prompt = promptEl.value.trim();
        if (!prompt) return;

        addMessage('user', `<p>${escapeHtml(prompt).replace(/\n/g, '<br>')}</p>`);
        promptEl.value = '';
        autoResizeTextarea();

        const typing = addTypingIndicator();
        const bubble = typing.querySelector('.bubble');

        setBusy(true);
        setStatus(
            state.mode === 'chat'  ? 'Thinking...' :
            state.mode === 'image' ? 'Generating image...' :
                                     'Generating video...',
            'working'
        );

        try {
            if (state.mode === 'chat')  await handleChat(prompt, bubble);
            if (state.mode === 'image') await handleImage(prompt, bubble);
            if (state.mode === 'video') await handleVideo(prompt, bubble);
            setStatus('Ready');
        } catch (err) {
            console.error(err);
            bubble.innerHTML = `<p style="color:var(--danger)"><strong>Error:</strong> ${escapeHtml(err.message || String(err))}</p>`;
            setStatus('Error', 'error');
        } finally {
            setBusy(false);
            promptEl.focus();
        }
    }

    // ---------- Misc UI behaviour ----------
    function autoResizeTextarea() {
        promptEl.style.height = 'auto';
        promptEl.style.height = Math.min(promptEl.scrollHeight, 180) + 'px';
    }

    function bindEvents() {
        form.addEventListener('submit', onSubmit);

        promptEl.addEventListener('input', autoResizeTextarea);
        promptEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                form.requestSubmit();
            }
        });

        modeBtns.forEach(btn => {
            btn.addEventListener('click', () => setMode(btn.dataset.mode));
        });

        modelSelect.addEventListener('change', () => {
            state.model = modelSelect.value;
        });

        newChatBtn.addEventListener('click', () => {
            state.history = [];
            messagesEl.innerHTML = `
                <div class="welcome">
                    <h2>New conversation started.</h2>
                    <p>Ask me anything, or switch modes to generate images or videos.</p>
                </div>
            `;
            setStatus('Ready');
            promptEl.focus();
        });

        // Delegate the suggestion buttons (they only exist in the welcome screen)
        messagesEl.addEventListener('click', (e) => {
            const s = e.target.closest('.suggestion');
            if (!s) return;
            if (s.dataset.mode) setMode(s.dataset.mode);
            promptEl.value = s.dataset.prompt || '';
            autoResizeTextarea();
            promptEl.focus();
        });
    }

    // ---------- Init ----------
    function init() {
        populateModelSelect();
        setMode('chat');
        bindEvents();
        promptEl.focus();
    }

    document.addEventListener('DOMContentLoaded', init);
})();
