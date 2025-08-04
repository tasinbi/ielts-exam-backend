const express = require('express');
const router = express.Router();
const db = require('../db');
const multer = require('multer');
const { auth, requireRole } = require('../middleware/auth');
const path = require('path');

// File upload config (writing tasks may have image)
const storage = multer.diskStorage({
    destination: function (req, file, cb) { cb(null, 'uploads/'); },
    filename: function (req, file, cb) { cb(null, Date.now() + path.extname(file.originalname)); }
});
const upload = multer({ storage: storage });

/** Add Writing Task (Admin/Teacher) **/
router.post(
    '/writing/task',
    auth,
    requireRole('admin', 'teacher'),
    upload.fields([{ name: 'image', maxCount: 1 }]),
    (req, res) => {
        const { title, content } = req.body;
        const image = req.files['image'] ? req.files['image'][0].filename : null;
        db.query(
            'INSERT INTO passages (title, content, image) VALUES (?, ?, ?)',
            [title, content, image],
            (err, result) => {
                if (err) return res.status(500).json({ error: err });
                res.json({ message: 'Writing task added', taskId: result.insertId });
            }
        );
    }
);

/** Get All Writing Tasks **/
router.get('/writing/tasks', (req, res) => {
    db.query('SELECT * FROM passages WHERE content IS NOT NULL', (err, results) => {
        if (err) return res.status(500).json({ error: err });
        res.json(results);
    });
});

/** Submit Writing Answer (always status: pending) **/
router.post('/writing/submit/:task_id', auth, (req, res) => {
    const taskId = req.params.task_id;
    const { answer } = req.body;
    const user_id = req.user.id;

    db.query(
        'INSERT INTO results (user_id, passage_id, answers, status) VALUES (?, ?, ?, ?)',
        [user_id, taskId, JSON.stringify({ answer }), 'pending'],
        (err, result) => {
            if (err) return res.status(500).json({ error: err });
            res.json({ message: 'Writing answer submitted! Awaiting review.', resultId: result.insertId });
        }
    );
});

/** My Writing Results (status/manual_score/feedback দেখান) **/
router.get('/writing/my-results', auth, (req, res) => {
    const user_id = req.user.id;
    db.query(
        `SELECT r.id, r.passage_id, r.answers, r.created_at, r.status, r.manual_score, r.feedback, p.title 
         FROM results r 
         JOIN passages p ON r.passage_id = p.id 
         WHERE r.user_id=? 
         ORDER BY r.created_at DESC`,
        [user_id],
        (err, results) => {
            if (err) return res.status(500).json({ error: err });
            results.forEach(r => r.answers = r.answers ? JSON.parse(r.answers) : {});
            res.json(results);
        }
    );
});

/** Admin: All Writing Submissions (see status/manual_score/feedback) **/
router.get('/writing/all-results', auth, requireRole('admin'), (req, res) => {
    db.query(
        `SELECT r.id, r.user_id, u.name, u.email, r.passage_id, p.title, r.answers, r.created_at, r.status, r.manual_score, r.feedback
         FROM results r
         JOIN users u ON r.user_id = u.id
         JOIN passages p ON r.passage_id = p.id
         ORDER BY r.created_at DESC`,
        [],
        (err, results) => {
            if (err) return res.status(500).json({ error: err });
            results.forEach(r => r.answers = r.answers ? JSON.parse(r.answers) : {});
            res.json(results);
        }
    );
});

module.exports = router;
