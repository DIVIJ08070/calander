const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middlewares/auth.middleware');
const velidaterefreshToken = require('../middlewares/validateRefreshToken.middleware');

router.post('/login',authController.login);
router.post('/logout', authMiddleware, authController.logout);
router.post('/refresh', velidaterefreshToken, authController.refreshTokens);

const { oauth2Client } = require('../config/google.config');

// Add a route to initiate Google Login
router.get('/google', (req, res) => {
    const scopes = [
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/calendar.events' // <-- ADD THIS SCOPE
    ];

    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline', // Crucial for getting a refresh token
        scope: scopes
    });
    res.redirect(url);
});

// You will also need a callback route to handle the response from Google
router.get('/google/callback', authController.googleCallback);


module.exports = router;

