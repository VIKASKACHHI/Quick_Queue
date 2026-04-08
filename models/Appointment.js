import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema({
    hospital_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    patient_name: { type: String, required: true },
    department_name: { type: String, required: true },
    department_code: { type: Number, required: true },
    queue_position_at_booking: { type: Number, required: true },
    priority: { type: Boolean, default: false },
    priority_count_ahead: { type: Number, default: 0 },
    predicted_wait_time_min: { type: Number, required: true },
    travel_time: { type: Number, required: true },
    recommended_leave_time: { type: Date, required: true },
    status: { type: String, enum: ['waiting', 'in_progress', 'completed'], default: 'waiting' },
    booking_time: { type: Date, default: Date.now },
    service_start_time: { type: Date },
    service_end_time: { type: Date }
});

export default mongoose.model('Appointment', appointmentSchema);
