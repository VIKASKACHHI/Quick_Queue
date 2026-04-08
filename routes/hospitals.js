import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Hospital from '../models/Hospital.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.get('/', async (req, res) => {
    try {
        const hospitals = await Hospital.find({}, 'hospital_name latitude longitude _id is_accepting_patients');
        res.json(hospitals);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/nuke', async (req, res) => {
    try {
        await User.deleteMany({});
        await Hospital.deleteMany({});
        // Have to import Appointment here dynamically to avoid circular issues or just raw query
        const Appointment = (await import('../models/Appointment.js')).default;
        await Appointment.deleteMany({});
        res.json({ message: "SUCCESS: Entire MongoDB Database has been nuked. You may now return to the app and register via /onboarding cleanly." });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.post('/register', async (req, res) => {
    const { hospital_name, latitude, longitude, admin_name, admin_username, admin_password } = req.body;
    
    try {
        // Validation check
        const existingHospital = await Hospital.findOne({ hospital_name });
        if (existingHospital) return res.status(400).json({ message: 'Hospital already registered' });
        
        const existingUser = await User.findOne({ username: admin_username });
        if (existingUser) return res.status(400).json({ message: 'Admin username already taken' });

        // Phase 1: Create Admin
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(admin_password, salt);
        
        const adminUser = new User({
            name: admin_name,
            username: admin_username,
            password: hashedPassword,
            role: 'admin'
        });
        
        await adminUser.save();

        // Phase 2: Create Hospital
        const hospital = new Hospital({
            hospital_name,
            latitude,
            longitude,
            admin_id: adminUser._id
        });
        
        await hospital.save();

        // Phase 3: Bind Admin to Hospital natively
        adminUser.hospital_id = hospital._id;
        await adminUser.save();

        res.json({ message: 'Hospital environment successfully initialized!', hospital });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

router.patch('/toggle-status', authenticateToken, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Denied' });
    try {
        const hospital = await Hospital.findById(req.user.hospital_id);
        if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
        
        hospital.is_accepting_patients = !hospital.is_accepting_patients;
        await hospital.save();
        
        res.json({ is_accepting_patients: hospital.is_accepting_patients });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/my-status', authenticateToken, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Denied' });
    try {
        const hospital = await Hospital.findById(req.user.hospital_id);
        if (!hospital) return res.status(404).json({ message: 'Hospital not found' });
        
        res.json({ is_accepting_patients: hospital.is_accepting_patients });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

export default router;
