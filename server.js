const path = require('path');
const express = require('express');
const { securityHeaders } = require('./src/middleware/security');
const treeRoutes = require('./src/routes/treeRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(securityHeaders);
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', treeRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Central error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`TreeProof server running at http://localhost:${PORT}`);
});