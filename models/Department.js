import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema({
    department_name: { type: String, required: true },
    department_code: { type: Number, required: true, unique: true },
    avg_service_time_ward: { type: Number, required: true },
    active_counters: { type: Number, default: 1 }
});

export default mongoose.model('Department', departmentSchema);
