const express = require('express');
const router = express.Router();
const db = require('../db');
const multer = require('multer');
const { auth, requireRole } = require('../middleware/auth');
const path = require('path');

// File upload config
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/');
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// IELTS Band Calculation Utility (simple mapping, customize if needed)
function calculateIELTSBand(score, total) {
    const percentage = (score / total) * 100;
    if (percentage >= 90) return 9;
    if (percentage >= 85) return 8.5;
    if (percentage >= 80) return 8;
    if (percentage >= 75) return 7.5;
    if (percentage >= 70) return 7;
    if (percentage >= 65) return 6.5;
    if (percentage >= 60) return 6;
    if (percentage >= 55) return 5.5;
    if (percentage >= 50) return 5;
    if (percentage >= 40) return 4.5;
    return 4;
}

/**
 * Passage Add (Admin/Teacher)
 */
router.post(
    '/reading/passage',
    auth,
    requireRole('admin', 'teacher'),
    upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'image', maxCount: 1 }]),
    (req, res) => {
        const { title, content } = req.body;
        const audio = req.files['audio'] ? req.files['audio'][0].filename : null;
        const image = req.files['image'] ? req.files['image'][0].filename : null;

        db.query(
            'INSERT INTO passages (title, content, audio, image) VALUES (?, ?, ?, ?)',
            [title, content, audio, image],
            (err, result) => {
                if (err) return res.status(500).json({ error: err });
                res.json({ message: 'Passage added', passageId: result.insertId });
            }
        );
    }
);

/**
 * Question Add (Admin/Teacher)
 */
router.post(
    '/reading/question',
    auth,
    requireRole('admin', 'teacher'),
    upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'image', maxCount: 1 }]),
    (req, res) => {
        const { passage_id, question_text, options, answer, type, explanation } = req.body;
        const audio = req.files['audio'] ? req.files['audio'][0].filename : null;
        const image = req.files['image'] ? req.files['image'][0].filename : null;

        db.query(
            'INSERT INTO questions (passage_id, question_text, options, answer, type, audio, image, explanation) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [
                passage_id,
                question_text,
                options || null,
                answer,
                type,
                audio,
                image,
                explanation || null
            ],
            (err, result) => {
                if (err) return res.status(500).json({ error: err });
                res.json({ message: 'Question added', questionId: result.insertId });
            }
        );
    }
);

/**
 * Get All Passages
 */
router.get('/reading/passages', (req, res) => {
    db.query('SELECT * FROM passages', (err, results) => {
        if (err) return res.status(500).json({ error: err });
        res.json(results);
    });
});

/**
 * Get Passage with Questions
 */
router.get('/reading/passage/:id', (req, res) => {
    const passageId = req.params.id;
    db.query('SELECT * FROM passages WHERE id=?', [passageId], (err, passages) => {
        if (err) return res.status(500).json({ error: err });
        if (!passages.length) return res.status(404).json({ error: 'Not found' });
        db.query('SELECT * FROM questions WHERE passage_id=?', [passageId], (err, questions) => {
            if (err) return res.status(500).json({ error: err });
            questions.forEach(q => q.options = q.options ? JSON.parse(q.options) : []);
            res.json({ passage: passages[0], questions });
        });
    });
});

/**
 * Submit Answers (Save Result — with Score, Percentage, Band)
 */
router.post('/reading/submit/:passage_id', auth, (req, res) => {
    const passageId = req.params.passage_id;
    const { answers } = req.body; // answers: { question_id: answer }
    const user_id = req.user.id;

    db.query('SELECT id, answer FROM questions WHERE passage_id=?', [passageId], (err, questions) => {
        if (err) return res.status(500).json({ error: err });
        if (!questions.length) return res.status(400).json({ error: 'No questions for this passage' });

        let score = 0;
        const review = [];

        questions.forEach(q => {
            const userAns = answers[q.id];
            const isCorrect = userAns && userAns.toString().trim().toLowerCase() === q.answer.toString().trim().toLowerCase();
            if (isCorrect) score++;
            review.push({
                question_id: q.id,
                your_answer: userAns || "",
                correct_answer: q.answer,
                correct: !!isCorrect
            });
        });

        const total = questions.length;
        const percentage = Math.round((score / total) * 100);
        const band = calculateIELTSBand(score, total);

        // DB-তে band, percentage ফিল্ড add থাকলে—এগুলোও সেভ করুন:
        db.query(
            'INSERT INTO results (user_id, passage_id, score, answers, percentage, band) VALUES (?, ?, ?, ?, ?, ?)',
            [user_id, passageId, score, JSON.stringify(answers), percentage, band],
            (err2, result) => {
                if (err2) return res.status(500).json({ error: err2 });
                res.json({
                    message: 'Submitted!',
                    score,
                    total,
                    percentage,
                    band,
                    review
                });
            }
        );
    });
});

/**
 * User Result History
 */
router.get('/reading/my-results', auth, (req, res) => {
    const user_id = req.user.id;
    db.query(
        `SELECT r.id, r.passage_id, r.score, r.answers, r.percentage, r.band, r.created_at, p.title 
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

/**
 * Admin: All Results
 */
router.get('/reading/all-results', auth, requireRole('admin'), (req, res) => {
    db.query(
        `SELECT r.id, r.user_id, u.name, u.email, r.passage_id, p.title, r.score, r.percentage, r.band, r.answers, r.created_at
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
