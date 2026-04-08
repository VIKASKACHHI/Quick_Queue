import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['staff', 'admin', 'patient'], default: 'patient' },
    designation: { type: String }, // e.g. "Head Doctor"
    department_name: { type: String },
    department_code: { type: Number }, // Optional, if staff is restricted to one department
    hospital_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital' }
});

export default mongoose.model('User', userSchema);
