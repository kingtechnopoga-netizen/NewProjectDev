/*
 * Puter AI Studio - minimal Express server.
 *
 * The app itself is a static bundle (index.html, styles.css, app.js) that
 * talks directly to Puter.js from the browser. This server just serves those
 * files, so it runs happily on any host that supports Node - including
 * Render Web Services.
 */

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Basic security + caching headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
});

// Serve every static file in the repo root
app.use(express.static(__dirname, {
    extensions: ['html'],
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
        }
    },
}));

// Health check for Render
app.get('/healthz', (_req, res) => res.status(200).send('ok'));

// SPA fallback - serve index.html for anything we don't recognize
app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Puter AI Studio running on http://localhost:${PORT}`);
});
