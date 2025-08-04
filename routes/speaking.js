const express = require('express');
const router = express.Router();
const db = require('../db');
const multer = require('multer');
const { auth, requireRole } = require('../middleware/auth');
const path = require('path');

// File upload config (speaking: question or audio prompt)
const storage = multer.diskStorage({
    destination: function (req, file, cb) { cb(null, 'uploads/'); },
    filename: function (req, file, cb) { cb(null, Date.now() + path.extname(file.originalname)); }
});
const upload = multer({ storage: storage });

/** Add Speaking Question (Admin/Teacher) **/
router.post(
    '/speaking/question',
    auth,
    requireRole('admin', 'teacher'),
    upload.fields([{ name: 'audio', maxCount: 1 }]),
    (req, res) => {
        const { passage_id, question_text, type } = req.body;
        const audio = req.files['audio'] ? req.files['audio'][0].filename : null;

        db.query(
            'INSERT INTO questions (passage_id, question_text, type, audio) VALUES (?, ?, ?, ?)',
            [passage_id, question_text, type || 'TASK', audio],
            (err, result) => {
                if (err) return res.status(500).json({ error: err });
                res.json({ message: 'Speaking question added', questionId: result.insertId });
            }
        );
    }
);

/** Get Speaking Questions **/
router.get('/speaking/questions/:passage_id', (req, res) => {
    const passageId = req.params.passage_id;
    db.query('SELECT * FROM questions WHERE passage_id=? AND type="TASK"', [passageId], (err, questions) => {
        if (err) return res.status(500).json({ error: err });
        res.json(questions);
    });
});

/** Submit Speaking Answer (audio upload, always status: pending) **/
router.post(
    '/speaking/submit/:question_id',
    auth,
    upload.fields([{ name: 'audio', maxCount: 1 }]),
    (req, res) => {
        const questionId = req.params.question_id;
        const user_id = req.user.id;
        const audio = req.files['audio'] ? req.files['audio'][0].filename : null;

        db.query(
            'INSERT INTO results (user_id, passage_id, answers, status) VALUES (?, ?, ?, ?)',
            [user_id, questionId, JSON.stringify({ audio }), 'pending'],
            (err, result) => {
                if (err) return res.status(500).json({ error: err });
                res.json({ message: 'Speaking answer submitted! Awaiting review.', resultId: result.insertId });
            }
        );
    }
);

/** My Speaking Results (status/manual_score/feedback) **/
router.get('/speaking/my-results', auth, (req, res) => {
    const user_id = req.user.id;
    db.query(
        `SELECT r.id, r.passage_id, r.answers, r.created_at, r.status, r.manual_score, r.feedback, q.question_text 
         FROM results r 
         JOIN questions q ON r.passage_id = q.id 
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

/** Admin: All Speaking Results (see status/manual_score/feedback) **/
router.get('/speaking/all-results', auth, requireRole('admin'), (req, res) => {
    db.query(
        `SELECT r.id, r.user_id, u.name, u.email, r.passage_id, q.question_text, r.answers, r.created_at, r.status, r.manual_score, r.feedback
         FROM results r
         JOIN users u ON r.user_id = u.id
         JOIN questions q ON r.passage_id = q.id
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
