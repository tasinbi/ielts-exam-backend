const express = require('express');
const router = express.Router();
const db = require('../db');
const { auth, requireRole } = require('../middleware/auth');

/** ---------- Admin Dashboard Stats ---------- **/
router.get('/admin/stats', auth, requireRole('admin'), async (req, res) => {
    try {
        const dbCount = (sql) => new Promise((resolve, reject) => {
            db.query(sql, (err, result) => {
                if (err) reject(err);
                else resolve(result[0].count);
            });
        });
        const [
            userCount,
            passageCount,
            questionCount,
            resultCount,
            readingPassages,
            listeningPassages,
            writingTasks,
            speakingQuestions
        ] = await Promise.all([
            dbCount('SELECT COUNT(*) as count FROM users'),
            dbCount('SELECT COUNT(*) as count FROM passages'),
            dbCount('SELECT COUNT(*) as count FROM questions'),
            dbCount('SELECT COUNT(*) as count FROM results'),
            dbCount('SELECT COUNT(*) as count FROM passages WHERE audio IS NULL'),  // Reading
            dbCount('SELECT COUNT(*) as count FROM passages WHERE audio IS NOT NULL'), // Listening
            dbCount('SELECT COUNT(*) as count FROM passages WHERE content IS NOT NULL AND audio IS NULL'), // Writing
            dbCount('SELECT COUNT(*) as count FROM questions WHERE type="TASK"') // Speaking
        ]);

        res.json({
            users: userCount,
            passages: passageCount,
            questions: questionCount,
            results: resultCount,
            reading_passages: readingPassages,
            listening_passages: listeningPassages,
            writing_tasks: writingTasks,
            speaking_questions: speakingQuestions
        });
    } catch (err) {
        res.status(500).json({ error: err.toString() });
    }
});

/** ---------- User Management ---------- **/
router.get('/admin/users', auth, requireRole('admin'), (req, res) => {
    db.query('SELECT id, name, email, role FROM users ORDER BY id DESC', [], (err, users) => {
        if (err) return res.status(500).json({ error: err });
        res.json(users);
    });
});

router.put('/admin/users/:id/role', auth, requireRole('admin'), (req, res) => {
    const userId = req.params.id;
    const { role } = req.body;
    db.query('UPDATE users SET role=? WHERE id=?', [role, userId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'User role updated!' });
    });
});

router.delete('/admin/users/:id', auth, requireRole('admin'), (req, res) => {
    const userId = req.params.id;
    db.query('DELETE FROM users WHERE id=?', [userId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'User deleted!' });
    });
});

/** ---------- Passage & Question Management ---------- **/
router.get('/admin/passages', auth, requireRole('admin'), (req, res) => {
    db.query('SELECT * FROM passages ORDER BY id DESC', [], (err, results) => {
        if (err) return res.status(500).json({ error: err });
        res.json(results);
    });
});

router.put('/admin/passages/:id', auth, requireRole('admin'), (req, res) => {
    const passageId = req.params.id;
    const { title, content } = req.body;
    db.query('UPDATE passages SET title=?, content=? WHERE id=?', [title, content, passageId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'Passage updated!' });
    });
});

router.delete('/admin/passages/:id', auth, requireRole('admin'), (req, res) => {
    const passageId = req.params.id;
    db.query('DELETE FROM passages WHERE id=?', [passageId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'Passage deleted!' });
    });
});

router.get('/admin/questions', auth, requireRole('admin'), (req, res) => {
    const { passage_id } = req.query;
    let sql = 'SELECT * FROM questions';
    const params = [];
    if (passage_id) {
        sql += ' WHERE passage_id=?';
        params.push(passage_id);
    }
    sql += ' ORDER BY id DESC';
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err });
        res.json(results);
    });
});

router.put('/admin/questions/:id', auth, requireRole('admin'), (req, res) => {
    const qId = req.params.id;
    const { question_text, options, answer, type, explanation } = req.body;
    db.query('UPDATE questions SET question_text=?, options=?, answer=?, type=?, explanation=? WHERE id=?',
        [question_text, options, answer, type, explanation, qId],
        (err, result) => {
            if (err) return res.status(500).json({ error: err });
            res.json({ message: 'Question updated!' });
        }
    );
});

router.delete('/admin/questions/:id', auth, requireRole('admin'), (req, res) => {
    const qId = req.params.id;
    db.query('DELETE FROM questions WHERE id=?', [qId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'Question deleted!' });
    });
});

/** ---------- Results Management ---------- **/
router.delete('/admin/results/:id', auth, requireRole('admin'), (req, res) => {
    const resultId = req.params.id;
    db.query('DELETE FROM results WHERE id=?', [resultId], (err, result) => {
        if (err) return res.status(500).json({ error: err });
        res.json({ message: 'Result deleted!' });
    });
});

/** ---------- Manual Review System (Writing/Speaking) ---------- **/
// Pending list (Writing/Speaking)
router.get('/admin/pending-results', auth, requireRole('admin', 'teacher'), (req, res) => {
    db.query(
        `SELECT r.id, r.user_id, u.name, u.email, r.passage_id, r.answers, r.created_at, r.status
         FROM results r
         JOIN users u ON r.user_id = u.id
         WHERE r.status='pending'
         ORDER BY r.created_at ASC`,
        [],
        (err, results) => {
            if (err) return res.status(500).json({ error: err });
            results.forEach(r => r.answers = r.answers ? JSON.parse(r.answers) : {});
            res.json(results);
        }
    );
});

// Review/Score update
router.put('/admin/review-result/:id', auth, requireRole('admin', 'teacher'), (req, res) => {
    const resultId = req.params.id;
    const { manual_score, feedback } = req.body;
    db.query(
        `UPDATE results 
         SET status='reviewed', manual_score=?, feedback=?
         WHERE id=?`,
        [manual_score, feedback, resultId],
        (err, result) => {
            if (err) return res.status(500).json({ error: err });
            res.json({ message: 'Result reviewed & scored!' });
        }
    );
});

module.exports = router;
