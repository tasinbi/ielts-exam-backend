const express = require('express');
const router = express.Router();
const db = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { sendMail } = require('../utils/mailer');
const { auth } = require('../middleware/auth');
require('dotenv').config();
const { body, validationResult } = require('express-validator');

/** ========= User Registration ========= **/
router.post('/register',
    [
        body('name').notEmpty().withMessage('Name is required'),
        body('email').isEmail().withMessage('Valid email is required'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 chars')
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { name, email, password, role } = req.body;
        db.query('SELECT * FROM users WHERE email = ?', [email], async (err, users) => {
            if (err) return res.status(500).json({ error: err });
            if (users.length > 0) return res.status(400).json({ error: 'Email already exists' });
            const hash = await bcrypt.hash(password, 10);
            // Generate verification token
            const token = crypto.randomBytes(32).toString('hex');
            db.query(
                'INSERT INTO users (name, email, password, role, is_verified, reset_token) VALUES (?, ?, ?, ?, ?, ?)',
                [name, email, hash, role || 'user', 0, token],
                async (err2, result) => {
                    if (err2) return res.status(500).json({ error: err2 });
                    // Send verification email
                    const link = `${process.env.APP_URL}/verify-email?token=${token}&email=${email}`;
                    await sendMail(email, "Verify your email", `
                        <p>Hello ${name},<br>
                        Please verify your account by clicking below:</p>
                        <a href="${link}">${link}</a>
                    `);
                    res.json({ message: 'Registration successful! Please check your email to verify.' });
                }
            );
        });
    }
);

/** ========= Email Verification ========= **/
router.get('/verify-email', (req, res) => {
    const { email, token } = req.query;
    db.query('SELECT * FROM users WHERE email=? AND reset_token=?', [email, token], (err, users) => {
        if (err || !users.length) return res.status(400).send('Invalid or expired link!');
        db.query('UPDATE users SET is_verified=1, reset_token=NULL WHERE email=?', [email], (err2, result) => {
            if (err2) return res.status(500).send('Server error!');
            res.send('Email verified! You can now login.');
        });
    });
});

/** ========= User Login ========= **/
router.post('/login',
    [
        body('email').isEmail().withMessage('Valid email is required'),
        body('password').notEmpty().withMessage('Password required')
    ],
    (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { email, password } = req.body;
        db.query('SELECT * FROM users WHERE email = ?', [email], async (err, users) => {
            if (err) return res.status(500).json({ error: err });
            if (!users.length) return res.status(400).json({ error: 'Invalid email or password' });
            const user = users[0];
            if (!user.is_verified) return res.status(401).json({ error: 'Please verify your email.' });
            const valid = await bcrypt.compare(password, user.password);
            if (!valid) return res.status(400).json({ error: 'Invalid email or password' });
            const token = jwt.sign(
                { id: user.id, name: user.name, email: user.email, role: user.role },
                process.env.JWT_SECRET,
                { expiresIn: '7d' }
            );
            res.json({
                message: "Login successful!",
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role }
            });
        });
    }
);

/** ========= Forgot Password (Send reset link) ========= **/
router.post('/forgot-password',
    [
        body('email').isEmail().withMessage('Valid email is required')
    ],
    (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { email } = req.body;
        db.query('SELECT * FROM users WHERE email=?', [email], async (err, users) => {
            if (!users.length) return res.json({ message: 'If this email exists, a reset link was sent.' });
            const token = crypto.randomBytes(32).toString('hex');
            db.query('UPDATE users SET reset_token=? WHERE email=?', [token, email], async (err2, result) => {
                if (err2) return res.json({ message: 'If this email exists, a reset link was sent.' });
                const link = `${process.env.APP_URL}/reset-password?token=${token}&email=${email}`;
                await sendMail(email, "Reset your password", `
                    <p>Click below to reset your password:</p>
                    <a href="${link}">${link}</a>
                `);
                res.json({ message: 'If this email exists, a reset link was sent.' });
            });
        });
    }
);

/** ========= Reset Password (With Token) ========= **/
router.post('/reset-password',
    [
        body('email').isEmail().withMessage('Valid email is required'),
        body('token').notEmpty().withMessage('Token is required'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 chars')
    ],
    async (req, res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { email, token, password } = req.body;
        db.query('SELECT * FROM users WHERE email=? AND reset_token=?', [email, token], async (err, users) => {
            if (!users.length) return res.status(400).json({ error: 'Invalid or expired link!' });
            const hash = await bcrypt.hash(password, 10);
            db.query('UPDATE users SET password=?, reset_token=NULL WHERE email=?', [hash, email], (err2, result) => {
                if (err2) return res.status(500).json({ error: err2 });
                res.json({ message: 'Password reset successful! You can now login.' });
            });
        });
    }
);

/** ========= User Info (protected) ========= **/
router.get('/me', auth, (req, res) => {
    res.json({ user: req.user });
});

module.exports = router;
