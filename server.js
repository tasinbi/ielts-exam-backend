// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const chalk = require('chalk');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Static for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Database connect (just to ensure on start)
require('./db');

// Logging middleware: each API call (optional, already discussed)
app.use((req, res, next) => {
    let userInfo = '';
    if (req.headers.authorization) {
        const token = req.headers.authorization.split(' ')[1];
        if (token) {
            try {
                const jwt = require('jsonwebtoken');
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                userInfo = ` | User: ${decoded.name} (${decoded.role})`;
            } catch {}
        }
    }
    console.log(
        `[${new Date().toLocaleTimeString()}]`
        + ` ${req.method}`
        + ` ${req.originalUrl}`
        + userInfo
    );
    next();
});

// Routes
app.use('/api', require('./routes/auth'));
app.use('/api', require('./routes/reading'));
app.use('/api', require('./routes/listening'));
app.use('/api', require('./routes/writing'));
app.use('/api', require('./routes/speaking'));
app.use('/api', require('./routes/admin'));

app.get('/', (req, res) => res.send('IELTS Exam Backend Running!'));

const PORT = process.env.PORT || 3001;

// Show all available API endpoints on startup:
function printApiRoutes() {
    const routes = [
        { method: 'POST', url: '/api/register', desc: 'User Registration' },
        { method: 'POST', url: '/api/login', desc: 'User Login' },
        { method: 'GET', url: '/api/me', desc: 'User Info (protected)' },
        { method: 'POST', url: '/api/reading/passage', desc: 'Add Passage (admin/teacher)' },
        { method: 'POST', url: '/api/reading/question', desc: 'Add Question (admin/teacher)' },
        { method: 'GET', url: '/api/reading/passages', desc: 'Get All Passages' },
        { method: 'GET', url: '/api/reading/passage/:id', desc: 'Get Passage + Questions' },
        { method: 'POST', url: '/api/reading/submit/:passage_id', desc: 'Submit Answers (protected)' },
        { method: 'GET', url: '/api/reading/my-results', desc: 'My Results (protected)' },
        { method: 'GET', url: '/api/reading/all-results', desc: 'All Results (admin)' },
        { method: 'POST', url: '/api/listening/question', desc: 'Add Listening Question (admin/teacher)' },
        { method: 'GET', url: '/api/listening/passages', desc: 'Get All Listening Passages' },
        { method: 'GET', url: '/api/listening/passage/:id', desc: 'Get Listening Passage + Questions' },        
        { method: 'POST', url: '/api/listening/submit/:passage_id', desc: 'Submit Listening Answers (protected)' },        
        { method: 'GET', url: '/api/listening/my-results', desc: 'My Listening Results (protected)' },        
        { method: 'GET', url: '/api/listening/all-results', desc: 'All Listening Results (admin)' },        
        { method: 'POST', url: '/api/writing/question', desc: 'Add Writing Question (admin/teacher)' },        
        { method: 'GET', url: '/api/writing/tasks', desc: 'Get All Writing Tasks' },        
        { method: 'POST', url: '/api/writing/task', desc: 'Add Writing Task (admin/teacher)' },        
        { method: 'POST', url: '/api/writing/submit/:task_id', desc: 'Submit Writing Answers (protected)' },        
        { method: 'GET', url: '/api/writing/my-results', desc: 'My Writing Results (protected)' },        
        { method: 'GET', url: '/api/writing/all-results', desc: 'All Writing Results (admin)' },        
        { method: 'POST', url: '/api/speaking/question', desc: 'Add Speaking Question (admin/teacher)' },        
        { method: 'GET', url: '/api/speaking/questions/:passage_id', desc: 'Get Speaking Questions' },        
        { method: 'POST', url: '/api/speaking/submit/:question_id', desc: 'Submit Speaking Answer (protected)' },        
        { method: 'GET', url: '/api/speaking/my-results', desc: 'My Speaking Results (protected)' },        
        { method: 'GET', url: '/api/speaking/all-results', desc: 'All Speaking Results (admin)' },
        // Add more as you expand...
    ];

    console.log('\n======== Available API Routes ========');
    routes.forEach(r => {
        console.log(
            `${r.method.padEnd(6)} ${r.url.padEnd(30)} — ${r.desc}`
        );
    });
    console.log('======================================\n');
}

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    printApiRoutes();
})