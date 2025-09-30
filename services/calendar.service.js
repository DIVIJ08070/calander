const { google } = require('googleapis');
const { oauth2Client } = require('../config/google.config');
const ApiError = require('../utils/response/ApiError.util');

const createEventForStudent = async (student, eventDetails) => {
  if (!student.refresh_token) {
    // This student hasn't granted calendar access or the token is missing.
    // We can't proceed, so we'll just log this and return.
    console.log(`No refresh token for student ${student.email}. Skipping calendar event.`);
    return;
  }

  // Set the credentials from the stored refresh token
  oauth2Client.setCredentials({
    refresh_token: student.refresh_token,
  });

  const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

  const event = {
    summary: eventDetails.summary,
    description: eventDetails.description,
    start: {
      dateTime: eventDetails.startDateTime,
      timeZone: 'Asia/Kolkata',
    },
    end: {
      dateTime: eventDetails.endDateTime,
      timeZone: 'Asia/Kolkata',
    },
    attendees: [{ email: student.email }],
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'email', minutes: 24 * 60 },
        { method: 'popup', minutes: 30 },
      ],
    },
  };

  try {
    const response = await calendar.events.insert({
      calendarId: 'primary', // 'primary' always refers to the user's main calendar
      resource: event,
    });
    console.log('Calendar event created:', response.data.htmlLink);
    return response.data;
  } catch (error) {
    console.error('Failed to create calendar event:', error.message);
    // Do not throw an error that stops the whole process.
    // The application should succeed even if the calendar event fails.
  }
};

module.exports = { createEventForStudent };