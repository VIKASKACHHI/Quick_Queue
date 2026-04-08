import User from './models/User.js';
import Department from './models/Department.js';
import Appointment from './models/Appointment.js';
import bcrypt from 'bcryptjs';

export const seedInitialData = async () => {
    try {
        const adminExists = await User.findOne({ username: 'admin' });
        if (!adminExists) {
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash('SuperSecureP@ssw0rd!', salt);
            await User.create({
                name: 'System Super Admin',
                username: 'admin',
                password: hashedPassword,
                role: 'admin'
            });
            console.log('Seed: Super Admin user created (username: admin, password: SuperSecureP@ssw0rd!)');
        }

        const deptCount = await Department.countDocuments();
        if (deptCount === 0) {
            await Department.insertMany([
                { department_name: 'Cardiology', department_code: 101, avg_service_time_ward: 15, active_counters: 2 },
                { department_name: 'Neurology', department_code: 102, avg_service_time_ward: 20, active_counters: 1 },
                { department_name: 'Orthopedics', department_code: 103, avg_service_time_ward: 12, active_counters: 3 },
                { department_name: 'General Medicine', department_code: 104, avg_service_time_ward: 10, active_counters: 4 }
            ]);
            console.log('Seed: Departments populated');
        }

        // Seed mock patients/appointments for the Staff Dashboard if the queue is empty
        const apptCount = await Appointment.countDocuments();
        if (apptCount === 0) {
            // Wait for departments to be accessible
            const depts = await Department.find();
            if (depts.length > 0) {
                const now = new Date();
                
                await Appointment.insertMany([
                    {
                        patient_name: 'Emma Watson',
                        department_name: 'Cardiology',
                        department_code: 101,
                        queue_position_at_booking: 1,
                        priority: false,
                        predicted_wait_time_min: 15,
                        travel_time: 10,
                        recommended_leave_time: new Date(now.getTime() - 1000 * 60 * 15), // left 15 mins ago
                        status: 'in_progress',
                        booking_time: new Date(now.getTime() - 1000 * 60 * 30),
                        service_start_time: new Date(now.getTime() - 1000 * 60 * 5)
                    },
                    {
                        patient_name: 'John Smith',
                        department_name: 'Cardiology',
                        department_code: 101,
                        queue_position_at_booking: 2,
                        priority: true,
                        predicted_wait_time_min: 25,
                        travel_time: 20,
                        recommended_leave_time: new Date(now.getTime() + 1000 * 60 * 5),
                        status: 'waiting',
                        booking_time: new Date(now.getTime() - 1000 * 60 * 10)
                    },
                    {
                        patient_name: 'David Lee',
                        department_name: 'General Medicine',
                        department_code: 104,
                        queue_position_at_booking: 1,
                        priority: false,
                        predicted_wait_time_min: 5,
                        travel_time: 5,
                        recommended_leave_time: new Date(now.getTime() - 1000 * 60 * 20),
                        status: 'completed',
                        booking_time: new Date(now.getTime() - 1000 * 60 * 60),
                        service_end_time: new Date(now.getTime() - 1000 * 60 * 10)
                    },
                    {
                        patient_name: 'Sarah Connor',
                        department_name: 'Neurology',
                        department_code: 102,
                        queue_position_at_booking: 1,
                        priority: false,
                        predicted_wait_time_min: 45,
                        travel_time: 30,
                        recommended_leave_time: new Date(now.getTime() + 1000 * 60 * 10),
                        status: 'waiting',
                        booking_time: new Date(now.getTime() - 1000 * 60 * 5)
                    }
                ]);
                console.log('Seed: Demo appointments populated');
            }
        }
    } catch (error) {
        console.error('Seed Error:', error);
    }
};
