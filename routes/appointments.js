import express from 'express';
import axios from 'axios';
import Appointment from '../models/Appointment.js';
import Department from '../models/Department.js';
import User from '../models/User.js';
import Hospital from '../models/Hospital.js';
import { authenticateToken } from '../middleware/auth.js';
import dotenv from 'dotenv';
dotenv.config();

const router = express.Router();

// Get queue state dynamically explicitly within a hospital bound
const getQueueState = async (department_code, hospital_id) => {
    const queue = await Appointment.find({ department_code, hospital_id, status: { $in: ['waiting', 'in_progress'] } }).sort('booking_time');
    return queue;
};

router.post('/book', authenticateToken, async (req, res) => {
    try {
        const { hospital_id, department_code, priority, travel_time } = req.body;
        const patient_name = req.user.name; // extracted from token
        const patient_id = req.user.id;
        
        if (!hospital_id) return res.status(400).json({ message: 'Hospital selection is mandatory.' });

        const hospitalDoc = await Hospital.findById(hospital_id);
        if (!hospitalDoc || !hospitalDoc.is_accepting_patients) {
            return res.status(400).json({ message: 'Hospital is currently not taking digital appointments.' });
        }

        const department = await Department.findOne({ department_code });
        if (!department) return res.status(404).json({ message: 'Department not found' });
        
        const queue = await getQueueState(department_code, hospital_id);
        const queue_position_at_booking = queue.length + 1;
        const priority_count_ahead = queue.filter(app => app.priority).length + (priority ? 1 : 0);
        
        const now = new Date();
        const hour_of_day = now.getHours();
        const day_of_week = now.getDay() === 0 ? 7 : now.getDay();
        
        // ML Prediction Payload
        const mlPayload = {
            queue_position_at_booking,
            Department: department_code, // Model explicitly expects capital 'D'
            hour_of_day,
            day_of_week,
            avg_service_time_ward: department.avg_service_time_ward,
            priority_count_ahead
        };
        
        let predicted_wait_time_min = 15; // default fallback
        try {
           const mlRes = await axios.post(process.env.ML_URL, mlPayload);
           
           // Extract specific float returned by Python Model
           if(mlRes.data && mlRes.data.predicted_wait_time_minutes !== undefined) {
               predicted_wait_time_min = mlRes.data.predicted_wait_time_minutes;
           } else if (mlRes.data && typeof mlRes.data === 'number') {
               predicted_wait_time_min = mlRes.data;
           } else if (mlRes.data && mlRes.data.prediction) {
               predicted_wait_time_min = mlRes.data.prediction;
           }
        } catch (mlErr) {
            console.error("ML Prediction Error, using default wait time:", mlErr.message);
        }
        
        // Calculate recommended_leave_time
        // leave_time = now + (predicted_wait - travel_time - buffer)
        // Ensure wait is not smaller than travel + buffer, else leave immediately
        const buffer = 5; 
        const waitMs = predicted_wait_time_min * 60 * 1000;
        const travelAndBufferMs = (travel_time + buffer) * 60 * 1000;
        
        let leave_time_ms = now.getTime() + (waitMs - travelAndBufferMs);
        if (leave_time_ms < now.getTime()) leave_time_ms = now.getTime(); // Leave immediately
        
        const recommended_leave_time = new Date(leave_time_ms);
        
        const appointment = new Appointment({
            hospital_id,
            patient_id,
            patient_name,
            department_name: department.department_name,
            department_code,
            queue_position_at_booking,
            priority: priority || false,
            priority_count_ahead,
            predicted_wait_time_min,
            travel_time,
            recommended_leave_time
        });
        
        await appointment.save();
        res.status(201).json(appointment);
        
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

router.get('/all', authenticateToken, async (req, res) => {
    try {
        // Only return appointments for the staff's specific hospital
        const appointments = await Appointment.find({ hospital_id: req.user.hospital_id }).sort({ booking_time: -1 });
        res.json(appointments);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/me', authenticateToken, async (req, res) => {
    try {
        const appointments = await Appointment.find({ patient_id: req.user.id }).sort({ booking_time: -1 });
        res.json(appointments);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/analytics/today', async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const appointments = await Appointment.find({ booking_time: { $gte: today } });
        
        const total = appointments.length;
        const completed = appointments.filter(a => a.status === 'completed').length;
        const avgWait = total > 0 ? Math.round(appointments.reduce((acc, a) => acc + a.predicted_wait_time_min, 0) / total) : 0;
        const popularDept = 'Cardiology'; // Mock or calculate mode
        
        res.json({ total, completed, avgWait, popularDept });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/admin-stats', authenticateToken, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Denied' });
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const departments = await Department.find();
        
        let deptStats = [];
        for (let dept of departments) {
            const deptsAppts = await Appointment.find({ hospital_id: req.user.hospital_id, department_code: dept.department_code, booking_time: { $gte: today } });
            
            const waiting = deptsAppts.filter(a => a.status === 'waiting');
            const in_progress = deptsAppts.filter(a => a.status === 'in_progress');
            
            const totalActive = waiting.length + in_progress.length;
            const avgWait = waiting.length > 0 ? Math.round(waiting.reduce((acc, a) => acc + a.predicted_wait_time_min, 0) / waiting.length) : 0;
            
            let posServed = '-';
            if (in_progress.length > 0) {
                 posServed = Math.min(...in_progress.map(a => a.queue_position_at_booking));
            } else if (waiting.length > 0) {
                 posServed = Math.min(...waiting.map(a => a.queue_position_at_booking)) + " (Next up)";
            }

            const staffList = await User.find({ role: 'staff', department_code: dept.department_code, hospital_id: req.user.hospital_id });
            const staffNames = staffList.map(s => `${s.name} (${s.designation})`);

            deptStats.push({
                department_name: dept.department_name,
                department_code: dept.department_code,
                staff_assigned: staffNames.length > 0 ? staffNames.join(', ') : 'None',
                total_active: totalActive,
                avg_wait: avgWait,
                current_position_served: posServed
            });
        }
        
        res.json(deptStats);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const appointment = await Appointment.findById(req.params.id);
        if(!appointment) return res.status(404).json({message: 'Not found'});
        res.json(appointment);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.get('/queue-position/:id', async (req, res) => {
    try {
        const appointment = await Appointment.findById(req.params.id);
        if(!appointment) return res.status(404).json({message: 'Not found'});
        
        if (appointment.status === 'completed') {
             return res.json({ position: 0, people_ahead: 0, status: 'completed' });
        }
        
        if (appointment.status === 'in_progress') {
             return res.json({ position: 0, people_ahead: 0, status: 'in_progress' });
        }
        
        // Find how many people are ahead in the waiting state within THAT specific hospital
        const ahead = await Appointment.countDocuments({
            hospital_id: appointment.hospital_id,
            department_code: appointment.department_code,
            status: { $in: ['waiting', 'in_progress'] },
            booking_time: { $lt: appointment.booking_time }
        });
        
        res.json({
            position: ahead + 1,
            people_ahead: ahead,
            status: appointment.status,
            predicted_wait_time_min: appointment.predicted_wait_time_min,
            recommended_leave_time: appointment.recommended_leave_time
        });
        
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Staff APIs
router.patch('/next/:department_code', authenticateToken, async (req, res) => {
    try {
        const { department_code } = req.params;
        
        // Use hospital_id if available on the user, else omit to allow testing on legacy databases
        const query = { department_code, status: 'waiting' };
        if (req.user.hospital_id) query.hospital_id = req.user.hospital_id;

        const nextAppt = await Appointment.findOneAndUpdate(
            query,
            { status: 'in_progress', service_start_time: new Date() },
            { sort: { booking_time: 1 }, new: true }
        );
        
        if (!nextAppt) return res.status(404).json({ message: 'No waiting patients' });
        
        res.json(nextAppt);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.patch('/:id/complete', authenticateToken, async (req, res) => {
    try {
        const appointment = await Appointment.findByIdAndUpdate(
            req.params.id,
            { status: 'completed', service_end_time: new Date() },
            { new: true }
        );
        
        if (!appointment) return res.status(404).json({ message: 'Not found' });
        
        res.json(appointment);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

export default router;
