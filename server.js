require('dotenv').config();

const express  = require('express');
const path     = require('path');
const chat     = require('./api/chat');
const proposal = require('./api/generate-proposal');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Serve all static files (index.html, styles.css, etc.) from this directory
app.use(express.static(path.join(__dirname)));

// API routes — key stays server-side
app.post('/api/chat',              chat);
app.post('/api/generate-proposal', proposal);

app.listen(PORT, () => {
  console.log('\n  Smart Exits — local dev server');
  console.log(`  http://localhost:${PORT}\n`);
});
