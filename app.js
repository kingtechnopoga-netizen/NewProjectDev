/* Puter AI Studio
 * Chat + Image + Video, plus vision chat (image upload), voice input,
 * and conversation history persisted in localStorage.
 * All AI is done client-side via Puter.js - no API keys required.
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
            { id: 'dall-e-3',             label: 'DALL-E 3' },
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
        chat:  "Ask anything, attach an image, or tap the mic to speak.",
        image: "Describe the image you want. Tip: include style, lighting, mood.",
        video: "Describe a short scene. Video generation takes 30s - 2 min.",
    };

    const TITLES = {
        chat:  { title: 'Chat',             subtitle: 'Talk to an AI assistant' },
        image: { title: 'Image Generation', subtitle: 'Generate images from text prompts' },
        video: { title: 'Video Generation', subtitle: 'Generate short video clips from text' },
    };

    const STORAGE_KEY = 'puter-ai-studio:conversations:v1';
    const MAX_CONVERSATIONS = 50;

    // ---------- State ----------
    const state = {
        mode: 'chat',
        model: MODELS.chat[0].id,
        busy: false,
        attachment: null,   // { dataUrl, name, mime } for vision chat
        listening: false,
        recognition: null,  // SpeechRecognition instance

        conversations: [],  // [{ id, title, mode, createdAt, updatedAt, messages: [...] }]
        activeId: null,     // id of currently open conversation
    };

    // ---------- DOM refs ----------
    const $ = (sel) => document.querySelector(sel);
    const messagesEl    = $('#messages');
    const form          = $('#composer');
    const promptEl      = $('#prompt');
    const sendBtn       = $('#send-btn');
    const statusEl      = $('#status');
    const modelSelect   = $('#model-select');
    const modeBtns      = document.querySelectorAll('.mode-btn');
    const hintEl        = $('#mode-hint');
    const titleEl       = $('#chat-title');
    const subtitleEl    = $('#chat-subtitle');
    const newChatBtn    = $('#new-chat');
    const historyList   = $('#history-list');
    const fileInput     = $('#file-input');
    const attachBtn     = $('#attach-btn');
    const attachPreview = $('#attachment-preview');
    const attachImg     = $('#attachment-img');
    const attachRemove  = $('#attachment-remove');
    const micBtn        = $('#mic-btn');

    // ---------- Small utilities ----------
    function uuid() {
        return (crypto.randomUUID && crypto.randomUUID()) ||
            Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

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
        html = html.replace(/```(\w+)?\n([\s\S]*?)```/g,
            (_, lang, code) => `<pre><code>${code}</code></pre>`);
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>');
        return html.split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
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

    // ---------- Persistence (localStorage) ----------
    function loadConversations() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            state.conversations = raw ? JSON.parse(raw) : [];
        } catch (e) {
            console.warn('Could not load conversations:', e);
            state.conversations = [];
        }
    }

    function saveConversations() {
        try {
            // Keep the list bounded so localStorage stays small
            if (state.conversations.length > MAX_CONVERSATIONS) {
                state.conversations = state.conversations
                    .sort((a, b) => b.updatedAt - a.updatedAt)
                    .slice(0, MAX_CONVERSATIONS);
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conversations));
        } catch (e) {
            console.warn('Could not save conversations (storage full?):', e);
        }
    }

    function activeConversation() {
        return state.conversations.find(c => c.id === state.activeId) || null;
    }

    function newConversation(mode = 'chat') {
        const convo = {
            id: uuid(),
            title: 'New conversation',
            mode,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: [],   // [{ role, content, html?, attachment?, mediaUrl?, mediaKind? }]
        };
        state.conversations.unshift(convo);
        state.activeId = convo.id;
        saveConversations();
        renderHistoryList();
        return convo;
    }

    function deleteConversation(id) {
        state.conversations = state.conversations.filter(c => c.id !== id);
        if (state.activeId === id) {
            if (state.conversations.length) {
                openConversation(state.conversations[0].id);
            } else {
                const convo = newConversation(state.mode);
                renderConversation(convo);
            }
        }
        saveConversations();
        renderHistoryList();
    }

    function openConversation(id) {
        const convo = state.conversations.find(c => c.id === id);
        if (!convo) return;
        state.activeId = convo.id;
        setMode(convo.mode || 'chat', /*skipNewConvo*/ true);
        renderConversation(convo);
        renderHistoryList();
    }

    function updateConversationTitleIfNeeded(convo) {
        if (convo.title !== 'New conversation') return;
        const firstUser = convo.messages.find(m => m.role === 'user');
        if (!firstUser) return;
        const txt = typeof firstUser.content === 'string'
            ? firstUser.content
            : (firstUser.content.text || '');
        convo.title = txt.trim().slice(0, 50) || 'New conversation';
    }

    // ---------- Rendering ----------
    function renderHistoryList() {
        historyList.innerHTML = '';
        if (!state.conversations.length) {
            const li = document.createElement('li');
            li.className = 'history-empty';
            li.textContent = 'No past chats yet';
            historyList.appendChild(li);
            return;
        }

        const sorted = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt);
        for (const c of sorted) {
            const li = document.createElement('li');
            li.className = 'history-item' + (c.id === state.activeId ? ' active' : '');
            li.dataset.id = c.id;
            const icon = c.mode === 'image' ? '🎨' : c.mode === 'video' ? '🎬' : '💬';
            li.innerHTML = `
                <span class="history-icon">${icon}</span>
                <span class="history-title" title="${escapeHtml(c.title)}">${escapeHtml(c.title)}</span>
                <button class="history-delete" aria-label="Delete conversation" title="Delete">&times;</button>
            `;
            historyList.appendChild(li);
        }
    }

    function renderConversation(convo) {
        messagesEl.innerHTML = '';
        if (!convo || !convo.messages.length) {
            renderWelcome();
            return;
        }
        for (const m of convo.messages) {
            renderMessage(m);
        }
        scrollToBottom();
    }

    function renderWelcome() {
        messagesEl.innerHTML = `
            <div class="welcome">
                <h2>Hi, I'm your Puter AI assistant.</h2>
                <p>Switch modes in the sidebar to generate <strong>text</strong>, <strong>images</strong>, or <strong>videos</strong>. In chat mode you can also <strong>attach an image</strong> or <strong>use voice input</strong>.</p>
                <div class="suggestions">
                    <button class="suggestion" data-mode="chat"  data-prompt="Explain quantum entanglement like I'm 12.">Explain quantum entanglement</button>
                    <button class="suggestion" data-mode="image" data-prompt="A cozy cabin in a snowy forest at golden hour, cinematic lighting">Generate a snowy cabin</button>
                    <button class="suggestion" data-mode="video" data-prompt="A timelapse of a flower blooming in a sunlit meadow">Generate a flower video</button>
                    <button class="suggestion" data-mode="chat"  data-prompt="Give me 5 creative business ideas that use AI.">AI business ideas</button>
                </div>
            </div>
        `;
    }

    function removeWelcome() {
        const w = messagesEl.querySelector('.welcome');
        if (w) w.remove();
    }

    // Render a stored message object into the DOM. Returns the bubble element.
    function renderMessage(m) {
        removeWelcome();
        const wrap = document.createElement('div');
        wrap.className = `message ${m.role}`;

        let inner = '';
        if (m.role === 'user') {
            if (m.attachment) {
                inner += `<img src="${m.attachment}" class="attached-image" alt="attached image" />`;
            }
            const txt = typeof m.content === 'string' ? m.content : (m.content.text || '');
            if (txt) inner += `<p>${escapeHtml(txt).replace(/\n/g, '<br>')}</p>`;
        } else {
            // assistant
            if (m.mediaKind === 'image' && m.mediaUrl) {
                inner += `
                    <p><strong>Prompt:</strong> ${escapeHtml(m.promptSnapshot || '')}</p>
                    <img src="${m.mediaUrl}" alt="${escapeHtml(m.promptSnapshot || 'generated image')}" loading="lazy" />
                    <div class="media-actions">
                        <a href="${m.mediaUrl}" target="_blank" rel="noopener">Open</a>
                        <a href="${m.mediaUrl}" download="puter-ai-image.png">Download</a>
                    </div>
                `;
            } else if (m.mediaKind === 'video' && m.mediaUrl) {
                inner += `
                    <p><strong>Prompt:</strong> ${escapeHtml(m.promptSnapshot || '')}</p>
                    <video src="${m.mediaUrl}" controls playsinline></video>
                    <div class="media-actions">
                        <a href="${m.mediaUrl}" target="_blank" rel="noopener">Open</a>
                        <a href="${m.mediaUrl}" download="puter-ai-video.mp4">Download</a>
                    </div>
                `;
            } else {
                inner += m.html || formatText(m.content || '');
            }
        }

        wrap.innerHTML = `
            <div class="avatar">${m.role === 'user' ? 'U' : 'AI'}</div>
            <div class="bubble">${inner}</div>
        `;
        messagesEl.appendChild(wrap);
        return wrap.querySelector('.bubble');
    }

    function addAssistantPlaceholder() {
        removeWelcome();
        const wrap = document.createElement('div');
        wrap.className = 'message assistant';
        wrap.innerHTML = `
            <div class="avatar">AI</div>
            <div class="bubble"><div class="typing"><span></span><span></span><span></span></div></div>
        `;
        messagesEl.appendChild(wrap);
        scrollToBottom();
        return wrap.querySelector('.bubble');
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

    function setMode(mode, skipNewConvo = false) {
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

        // Hide attach/mic buttons outside chat mode (vision + voice only make sense there)
        const showChatTools = mode === 'chat';
        attachBtn.classList.toggle('hidden', !showChatTools);
        micBtn.classList.toggle('hidden', !showChatTools);
        if (!showChatTools) clearAttachment();

        // Starting a new mode on an empty chat just updates the active convo;
        // otherwise we leave the existing convo alone.
        const convo = activeConversation();
        if (!skipNewConvo && convo && convo.messages.length === 0) {
            convo.mode = mode;
            saveConversations();
            renderHistoryList();
        }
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

    // ---------- Attachment (vision chat) ----------
    function fileToDataUrl(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = () => reject(r.error);
            r.readAsDataURL(file);
        });
    }

    async function handleFileSelected(file) {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setStatus('Only image files are supported', 'error');
            return;
        }
        // Cap at ~8 MB to keep requests sane
        if (file.size > 8 * 1024 * 1024) {
            setStatus('Image too large (max 8 MB)', 'error');
            return;
        }
        const dataUrl = await fileToDataUrl(file);
        state.attachment = { dataUrl, name: file.name, mime: file.type };
        attachImg.src = dataUrl;
        attachPreview.classList.remove('hidden');
        setStatus('Image attached', '');
    }

    function clearAttachment() {
        state.attachment = null;
        attachImg.removeAttribute('src');
        attachPreview.classList.add('hidden');
        fileInput.value = '';
    }

    // ---------- Voice input (Web Speech API) ----------
    function setupSpeechRecognition() {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
            micBtn.classList.add('disabled');
            micBtn.title = 'Voice input not supported in this browser';
            return;
        }
        const rec = new SR();
        rec.lang = navigator.language || 'en-US';
        rec.interimResults = true;
        rec.continuous = false;

        let baseText = '';

        rec.onstart = () => {
            state.listening = true;
            micBtn.classList.add('recording');
            setStatus('Listening...', 'working');
            baseText = promptEl.value;
            if (baseText && !baseText.endsWith(' ')) baseText += ' ';
        };
        rec.onresult = (e) => {
            let transcript = '';
            for (let i = e.resultIndex; i < e.results.length; i++) {
                transcript += e.results[i][0].transcript;
            }
            promptEl.value = baseText + transcript;
            autoResizeTextarea();
        };
        rec.onerror = (e) => {
            console.warn('Speech recognition error:', e.error);
            setStatus('Voice input: ' + (e.error || 'error'), 'error');
        };
        rec.onend = () => {
            state.listening = false;
            micBtn.classList.remove('recording');
            if (statusEl.textContent === 'Listening...') setStatus('Ready');
        };

        state.recognition = rec;
    }

    function toggleVoiceInput() {
        if (!state.recognition) {
            alert('Voice input is not supported in this browser. Try Chrome or Edge.');
            return;
        }
        if (state.listening) {
            state.recognition.stop();
        } else {
            try { state.recognition.start(); } catch (e) { /* already running */ }
        }
    }

    // ---------- Handlers ----------

    // Build the message list Puter.ai.chat expects, including a vision turn
    // when the user has attached an image.
    function buildChatMessages(convo, userText, attachmentDataUrl) {
        const msgs = [];
        for (const m of convo.messages) {
            if (m.role === 'user') {
                const txt = typeof m.content === 'string' ? m.content : (m.content.text || '');
                if (m.attachment) {
                    msgs.push({
                        role: 'user',
                        content: [
                            { type: 'text', text: txt || 'What is in this image?' },
                            { type: 'image_url', image_url: { url: m.attachment } },
                        ],
                    });
                } else {
                    msgs.push({ role: 'user', content: txt });
                }
            } else {
                msgs.push({ role: 'assistant', content: m.content || '' });
            }
        }
        // Append the new turn
        if (attachmentDataUrl) {
            msgs.push({
                role: 'user',
                content: [
                    { type: 'text', text: userText || 'What is in this image?' },
                    { type: 'image_url', image_url: { url: attachmentDataUrl } },
                ],
            });
        } else {
            msgs.push({ role: 'user', content: userText });
        }
        return msgs;
    }

    // CHAT mode - text-only or vision (if attachment present)
    async function handleChat(userText, bubble, convo) {
        ensurePuter();

        const attachmentDataUrl = state.attachment ? state.attachment.dataUrl : null;
        const chatMessages = buildChatMessages(convo, userText, attachmentDataUrl);

        const response = await puter.ai.chat(chatMessages, {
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
            if (typeof response === 'string' && !full) {
                full = response;
                bubble.innerHTML = formatText(full);
            } else {
                throw e;
            }
        }

        if (!full) {
            full = typeof response === 'string' ? response : '(no response)';
            bubble.innerHTML = formatText(full);
        }

        return full;
    }

    // IMAGE mode - puter.ai.txt2img
    async function handleImage(prompt, bubble) {
        ensurePuter();
        bubble.innerHTML = `<p class="muted">Generating image...</p>
            <div class="typing"><span></span><span></span><span></span></div>`;

        const result = await puter.ai.txt2img(prompt, { model: state.model });

        let src;
        if (result instanceof HTMLImageElement) src = result.src;
        else if (typeof result === 'string')    src = result;
        else if (result && result.url)          src = result.url;
        else throw new Error('Image generator returned an unexpected result.');

        bubble.innerHTML = `
            <p><strong>Prompt:</strong> ${escapeHtml(prompt)}</p>
            <img src="${src}" alt="${escapeHtml(prompt)}" loading="lazy" />
            <div class="media-actions">
                <a href="${src}" target="_blank" rel="noopener">Open</a>
                <a href="${src}" download="puter-ai-image.png">Download</a>
            </div>
        `;
        return src;
    }

    // VIDEO mode - puter.ai.txt2vid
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

        let src;
        if (result instanceof HTMLVideoElement) {
            src = result.src || (result.querySelector && result.querySelector('source')?.src);
        } else if (typeof result === 'string') {
            src = result;
        } else if (result && (result.url || result.video_url)) {
            src = result.url || result.video_url;
        }
        if (!src) throw new Error('Video generator returned an unexpected result.');

        bubble.innerHTML = `
            <p><strong>Prompt:</strong> ${escapeHtml(prompt)}</p>
            <video src="${src}" controls autoplay muted loop playsinline></video>
            <div class="media-actions">
                <a href="${src}" target="_blank" rel="noopener">Open</a>
                <a href="${src}" download="puter-ai-video.mp4">Download</a>
            </div>
        `;
        return src;
    }

    // ---------- Submit ----------
    async function onSubmit(e) {
        e.preventDefault();
        if (state.busy) return;

        const prompt = promptEl.value.trim();
        if (!prompt && !state.attachment) return;

        // Ensure we have an active conversation
        let convo = activeConversation();
        if (!convo) convo = newConversation(state.mode);

        // Snapshot of the attachment for THIS turn (we clear state.attachment
        // right away so the next message doesn't accidentally include it)
        const turnAttachment = state.attachment ? state.attachment.dataUrl : null;

        // Record user message in conversation
        const userMsg = {
            role: 'user',
            content: prompt,
            attachment: turnAttachment,
        };
        convo.messages.push(userMsg);
        renderMessage(userMsg);

        promptEl.value = '';
        clearAttachment();
        autoResizeTextarea();

        const bubble = addAssistantPlaceholder();
        setBusy(true);
        setStatus(
            state.mode === 'chat'  ? (turnAttachment ? 'Analyzing image...' : 'Thinking...') :
            state.mode === 'image' ? 'Generating image...' :
                                     'Generating video...',
            'working'
        );

        try {
            if (state.mode === 'chat') {
                const reply = await handleChat(prompt, bubble, convo);
                convo.messages.push({ role: 'assistant', content: reply });
            } else if (state.mode === 'image') {
                const src = await handleImage(prompt, bubble);
                convo.messages.push({
                    role: 'assistant',
                    mediaKind: 'image',
                    mediaUrl: src,
                    promptSnapshot: prompt,
                });
            } else if (state.mode === 'video') {
                const src = await handleVideo(prompt, bubble);
                convo.messages.push({
                    role: 'assistant',
                    mediaKind: 'video',
                    mediaUrl: src,
                    promptSnapshot: prompt,
                });
            }
            convo.updatedAt = Date.now();
            updateConversationTitleIfNeeded(convo);
            saveConversations();
            renderHistoryList();
            setStatus('Ready');
        } catch (err) {
            console.error(err);
            bubble.innerHTML = `<p style="color:var(--danger)"><strong>Error:</strong> ${escapeHtml(err.message || String(err))}</p>`;
            setStatus('Error', 'error');
        } finally {
            setBusy(false);
            promptEl.focus();
            scrollToBottom();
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
            const convo = newConversation(state.mode);
            renderConversation(convo);
            setStatus('Ready');
            promptEl.focus();
        });

        // History clicks (delegated)
        historyList.addEventListener('click', (e) => {
            const del = e.target.closest('.history-delete');
            const item = e.target.closest('.history-item');
            if (!item) return;
            const id = item.dataset.id;
            if (del) {
                if (confirm('Delete this conversation?')) deleteConversation(id);
            } else {
                openConversation(id);
            }
        });

        // Attachment
        attachBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) handleFileSelected(file);
        });
        attachRemove.addEventListener('click', clearAttachment);

        // Drag-and-drop images onto the composer
        form.addEventListener('dragover', (e) => {
            if (state.mode !== 'chat') return;
            e.preventDefault();
            form.classList.add('drop-target');
        });
        form.addEventListener('dragleave', () => form.classList.remove('drop-target'));
        form.addEventListener('drop', (e) => {
            form.classList.remove('drop-target');
            if (state.mode !== 'chat') return;
            e.preventDefault();
            const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (file) handleFileSelected(file);
        });

        // Paste an image from the clipboard
        document.addEventListener('paste', (e) => {
            if (state.mode !== 'chat') return;
            const items = e.clipboardData && e.clipboardData.items;
            if (!items) return;
            for (const it of items) {
                if (it.type && it.type.startsWith('image/')) {
                    const file = it.getAsFile();
                    if (file) handleFileSelected(file);
                    break;
                }
            }
        });

        // Voice
        micBtn.addEventListener('click', toggleVoiceInput);

        // Welcome-screen suggestion buttons (delegated)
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
        loadConversations();

        // Open the most recent conversation, or start a fresh one
        if (state.conversations.length) {
            const latest = [...state.conversations].sort((a, b) => b.updatedAt - a.updatedAt)[0];
            state.activeId = latest.id;
            setMode(latest.mode || 'chat', /*skipNewConvo*/ true);
            renderConversation(latest);
        } else {
            const convo = newConversation('chat');
            populateModelSelect();
            setMode('chat', /*skipNewConvo*/ true);
            renderConversation(convo);
        }

        renderHistoryList();
        setupSpeechRecognition();
        bindEvents();
        promptEl.focus();
    }

    document.addEventListener('DOMContentLoaded', init);
})();
