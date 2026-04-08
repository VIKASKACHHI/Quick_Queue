import mongoose from 'mongoose';

const hospitalSchema = new mongoose.Schema({
    hospital_name: { type: String, required: true, unique: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    admin_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    is_accepting_patients: { type: Boolean, default: false },
    created_at: { type: Date, default: Date.now }
});

export default mongoose.model('Hospital', hospitalSchema);
