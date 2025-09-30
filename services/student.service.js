const {Student, studentJoiSchema, embeddedStudentJoiSchema} = require('../models/Student.model');
const academiDetailsService = require('../services/academicDetails.service');
const addressService = require('../services/address.service');
const ApiSuccess = require('../utils/response/ApiSuccess.util');
const ApiError = require('../utils/response/ApiError.util');
const {verifyGoogleToken} = require('../utils/authentication/verifyLoginToken.auth');
const offerService = require('./offer.service');
const calendarService = require('./calendar.service'); // Import the calendar service

// CREATE a new student
const addNewStudent = async (_studentData) => {

    //validate embedded student schema
    const { error:embeddedError } = embeddedStudentJoiSchema.validate(_studentData);
    if (embeddedError) {
        console.log(embeddedError);
        throw new ApiError(400, 'Invalid student data', embeddedError.details[0].message);
    }


    //add academic details if provided
    const academic_details = _studentData.academic_details;
    const academicDetailsRes = await academiDetailsService.addAcademicDetails(academic_details);
    if (academicDetailsRes.statusCode === 200) {
        _studentData.academic_details = academicDetailsRes.data.academicDetails._id.toString();
    }

    //add address if provided
    const address = _studentData.address;
    const addressRes = await addressService.createAddress(address);
    if (addressRes.statusCode === 200) {
        _studentData.address = addressRes.data.address._id.toString();
    }

    // validate idToken
    const idToken = _studentData.googleId;
    if (!idToken) {
        throw new ApiError(400, 'Google ID token is required', 'googleId is missing');
    }


    const payloadRes = await verifyGoogleToken(idToken);
    _studentData.googleId = payloadRes.data.payload.sub;


    // Validate student data using Joi schema
    const { error } = studentJoiSchema.validate(_studentData);
    if (error) {
        console.log(error)
        throw new ApiError(400, 'Invalid student data', error.details[0].message);
    }

    // Create a new student instance
    const newStudent = new Student(_studentData);

    // Save the student instance to the database
    await newStudent.save();
    
    const ValidationRes = await validateStudent(idToken); 

    // Return success response
    return new ApiSuccess(200, 'New Student Added Successfully', { student: newStudent , tokens: ValidationRes.data.tokens});

};

//retrive all students
const retriveAllStudents = async () => {
    const students = await Student.find();

    return new ApiSuccess(200, 'All student retrived successfully', {student: students});
}

//retrive student
const retriveStudent = async (_id) => {
        
    const student = await Student.findById(_id);

    if(!student){
        throw new ApiError(400, 'student not found', 'invalid Id');
    }

    return new ApiSuccess(200, 'student Retrived Successfully', {student: student});

        
}

const updateStudent = async (_id, _studentData) => {

    //validate embedded student schema
    const { error:embeddedError } = embeddedStudentJoiSchema.validate(_studentData);
    if (embeddedError) {
        throw new ApiError(400, 'Invalid student data', embeddedError.details[0].message);
    }

    //validate student
    const studentRes = await retriveStudent(_id);

    //add academic details if provided
    const academic_details = _studentData.academic_details;
    const academicDetailsRes = await academiDetailsService.updateAcademicDetails(studentRes.data.student.academic_details._id, academic_details);
    if (academicDetailsRes.statusCode === 200) {
        _studentData.academic_details = academicDetailsRes.data.academicDetails._id.toString();
    }

    //add address if provided
    const address = _studentData.address;
    const addressRes = await addressService.updateAddress(studentRes.data.student.address._id, address);
    if (addressRes.statusCode === 200) {
        _studentData.address = addressRes.data.address._id.toString();
    }

    // validate idToken
    const idToken = _studentData.googleId;
    if (!idToken) {
        throw new ApiError(400, 'Google ID token is required', 'googleId is missing');
    }
    const payloadRes = await verifyGoogleToken(idToken);
    _studentData.googleId = payloadRes.data.payload.sub;


    // Validate student data using Joi schema
    const { error } = studentJoiSchema.validate(_studentData);
    if (error) {
        console.log(error)
        throw new ApiError(400, 'Invalid student data', error.details[0].message);
    }

    // Create a new student instance
    const updatedStudent = await Student.findByIdAndUpdate(_id, _studentData, {new:true});

    // Return success response
    return new ApiSuccess(200, 'New Student Added Successfully', { student: updatedStudent });

};

const retriveStudentByEmail = async (_email) => {

    if(!_email){
        throw new ApiError(400, "Empty credentials", "credentails are empty");
    }

    const student = await Student.findOne({email: _email});

    if(!student){
        throw new ApiError(400, "Invalid Email", "Student not found");
    }

    return new ApiSuccess(200, "student Retrived Successfully", {student: student});
}

const validateStudent = async (_idToken) => {

    const payloadRes = await verifyGoogleToken(_idToken);  

    const googleId = payloadRes.data.payload.sub;
    const email = payloadRes.data.payload.email;

    console.log(email);

    const studentRes = await retriveStudentByEmail(email);
    const student = studentRes.data.student;

    const isMatch = await student.compareGoogleId(googleId);
    if(!isMatch){
        throw new ApiError(400, "Invalid credentials", "GoogleId is Invalid");
    }

    const tokens = await student.generateTokens();
    return new ApiSuccess(200, "Student validation successful", {tokens: tokens});
}

const removeToken = async (_id) => {

    const studentRes = await retriveStudent(_id);

    let student = studentRes.data.student;
    
    student = await student.removeToken();

    return new ApiSuccess(200, 'Token removed successfully', {student: student});
}

const refreshTokens = async (_refreshToken, _student) => {

    const tokens = await _student.refreshTokens(_refreshToken);

    return new ApiSuccess(200, 'Tokens refreshed successfully', {tokens: tokens});
}

const applyForOffer = async (_studentId, _offerId) => {

    const studentRes = await retriveStudent(_studentId);
    let student = studentRes.data.student;

    // Corrected: Check academic_details.applied for existing applications
    const alreadyApplied = student.academic_details.applied.some(offerId => offerId.toString() === _offerId);
    if(alreadyApplied){
        throw new ApiError(400, 'Already applied for this offer', 'Duplicate application');
    }

    const offerRes = await offerService.retriveOffer(_offerId);
    let offer = offerRes.data.offer;

    // Update student's academic details with the new applied offer
    student.academic_details.applied.push(_offerId);
    await student.academic_details.save();
    
    // --- START: GOOGLE CALENDAR INTEGRATION ---
    try {
        // Recommendation: Add a `driveDate` field to your Offer model for the actual event date.
        // Using a placeholder date for now (e.g., 7 days from application).
        const driveDate = offer.driveDate || new Date(new Date().setDate(new Date().getDate() + 7));

        const eventDetails = {
            summary: `Application Submitted: ${offer.company.name}`,
            description: `Your application for the ${offer.role} position has been received. The placement drive is scheduled for the date of this event. You will be notified of any changes.`,
            startDateTime: driveDate.toISOString(),
            endDateTime: new Date(driveDate.getTime() + 60 * 60 * 1000).toISOString(), // Assumes a 1-hour event
        };
        
        // Asynchronously create the calendar event. We don't wait for it to complete
        // to ensure the application process isn't blocked by a calendar API failure.
        calendarService.createEventForStudent(student, eventDetails);

    } catch (error) {
        // Log the error but do not throw, so the main operation can succeed.
        console.error(`[Calendar Service] Failed to create event for student ${_studentId} and offer ${_offerId}:`, error.message);
    }
    // --- END: GOOGLE CALENDAR INTEGRATION ---

    // Return success response
    return new ApiSuccess(200, 'Applied for offer successfully', {student: student, offer: offer});
}

module.exports = {addNewStudent, retriveStudent, retriveAllStudents, updateStudent, validateStudent, removeToken, refreshTokens, applyForOffer, retriveStudentByEmail};