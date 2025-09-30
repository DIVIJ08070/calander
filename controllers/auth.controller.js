const studentService = require('../services/student.service');
const ApiSuccess = require('../utils/response/ApiSuccess.util');
const ApiError = require('../utils/response/ApiError.util');

const login = async (req, res) => {

    const {googleId} = req.body;

    const ValidationRes = await studentService.validateStudent(googleId);

    return res.status(200).json(new ApiSuccess(200, "Login Successfull.", ValidationRes.data));
}

const logout = async (req, res) => {

    const user = req.user;

    await studentService.removeToken(user._id);

    return res.status(200).json(new ApiSuccess(200, 'User loged out successfully', {}));
}

const refreshTokens = async (req, res) => {

    const  {refreshToken} = req.body;
    const user = req.user;

    const studentRes = await studentService.refreshTokens(refreshToken, user);

    return res.status(200).json(new ApiSuccess(200, 'Yokens refreshed successfully', studentRes.data));


}

const { oauth2Client } = require('../config/google.config');

const googleCallback = async (req, res) => {
    const { code } = req.query;
    try {
        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);

        // Get user profile information
        const { data } = await google.oauth2('v2').userinfo.get({ auth: oauth2Client });

        // Find the student by email and save the refresh token
        const studentRes = await studentService.retriveStudentByEmail(data.email);
        const student = studentRes.data.student;

        if (tokens.refresh_token) {
            student.refresh_token = tokens.refresh_token;
            await student.save();
        }

        // Generate your app's own JWT tokens for the session
        const appTokens = await student.generateTokens();

        // Redirect user to the frontend with tokens, or handle as needed
        // For example: res.redirect(`http://your-frontend.com/dashboard?token=${appTokens.accessToken}`);
        res.status(200).json(new ApiSuccess(200, "Login successful", { tokens: appTokens }));

    } catch (error) {
        console.error('Google callback error:', error);
        res.status(500).json(new ApiError(500, "Authentication failed"));
    }
};

module.exports = { login, logout, refreshTokens, googleCallback }; // Add googleCallback