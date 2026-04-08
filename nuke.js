import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';
import Appointment from './models/Appointment.js';
import Hospital from './models/Hospital.js';
import Department from './models/Department.js';

dotenv.config();

const wipeData = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to target MongoDB instance.');
        
        await User.deleteMany({});
        console.log('Destroyed all User structures (including legacy Admins and Staff).');

        await Appointment.deleteMany({});
        console.log('Destroyed all disjointed queue Appointments.');

        await Hospital.deleteMany({});
        console.log('Dropped hospital metadata logic.');

        console.log('Clean complete. Environment is now pristine for SaaS operations.');
        process.exit();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
};

wipeData();
