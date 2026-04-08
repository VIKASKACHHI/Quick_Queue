import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import dotenv from 'dotenv';

dotenv.config();
const router = express.Router();

router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await User.findOne({ username });
        if (!user) return res.status(400).json({ message: 'User not found' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

        const payload = {
            id: user._id,
            username: user.username,
            name: user.name,
            role: user.role,
            designation: user.designation,
            department_name: user.department_name,
            department_code: user.department_code,
            hospital_id: user.hospital_id
        };

        const token = jwt.sign(payload, process.env.JWT_SECRET_KEY, { expiresIn: '1d' });
        res.json({ token, role: user.role });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

router.post('/register', async (req, res) => {
    const { name, username, password } = req.body;
    try {
        const existing = await User.findOne({ username });
        if (existing) return res.status(400).json({ message: 'Username already taken' });
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        const newUser = new User({
            name,
            username,
            password: hashedPassword,
            role: 'patient'
        });
        await newUser.save();
        
        const payload = {
            id: newUser._id,
            username: newUser.username,
            name: newUser.name,
            role: newUser.role
        };
        const token = jwt.sign(payload, process.env.JWT_SECRET_KEY, { expiresIn: '1d' });
        res.json({ token, role: newUser.role });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

router.post('/register-staff', authenticateToken, async (req, res) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only SuperAdmin can register active staff.' });
    }
    const { name, username, password, department_code, department_name, designation } = req.body;
    try {
        const existing = await User.findOne({ username });
        if (existing) return res.status(400).json({ message: 'Username already taken' });
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        const newStaff = new User({
            name,
            username,
            password: hashedPassword,
            role: 'staff',
            department_code,
            department_name,
            designation,
            hospital_id: req.user.hospital_id
        });
        await newStaff.save();
        res.json({ message: 'Staff generated successfully!', staff: newStaff });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

export default router;
