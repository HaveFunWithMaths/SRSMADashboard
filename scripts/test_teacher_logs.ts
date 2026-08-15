import fs from 'fs';
import path from 'path';

// Manually parse .env.local
const envPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
            const idx = trimmed.indexOf('=');
            const key = trimmed.substring(0, idx).trim();
            const val = trimmed.substring(idx + 1).trim().replace(/^["']|["']$/g, '');
            process.env[key] = val;
        }
    }
}

import { initializeDatabase, addTeacherLog, getTeacherLogs } from '../src/lib/db';

async function testTeacherLogs() {
    console.log('1. Initializing DB...');
    await initializeDatabase();
    console.log('✅ DB initialized.');

    console.log('2. Adding sample teacher logs...');
    await addTeacherLog({
        teacherUsername: 'manoj_teacher',
        teacherName: 'Manoj Sharma',
        actionType: 'ADD_CLASS',
        description: 'Manoj Sharma Added class 11_A',
        className: 'Class_11_A'
    });

    await addTeacherLog({
        teacherUsername: 'manoj_teacher',
        teacherName: 'Manoj Sharma',
        actionType: 'ADD_STUDENT',
        description: 'Aarav Gupta Added in Class 11_A',
        className: 'Class_11_A',
        studentName: 'Aarav Gupta',
        details: { rollNo: '261101' }
    });

    await addTeacherLog({
        teacherUsername: 'manoj_teacher',
        teacherName: 'Manoj Sharma',
        actionType: 'ADD_MARKS',
        description: 'Manoj Sharma Added Marks for Mechanics for Class 11_A Physics',
        className: 'Class_11_A',
        subject: 'Physics',
        topic: 'Mechanics',
        details: { totalMarks: 50, studentCount: 25 }
    });
    console.log('✅ Logs added.');

    console.log('3. Fetching teacher logs...');
    const result = await getTeacherLogs({ days: 30 });
    console.log(`Fetched ${result.logs.length} logs (total: ${result.total}, today: ${result.todayCount}):`);
    for (const log of result.logs.slice(0, 5)) {
        console.log(` - [${log.action_type}] (${log.teacher_name}): ${log.description} [${log.created_at}]`);
    }
    console.log('✅ Test complete!');
}

testTeacherLogs().catch(err => {
    console.error('❌ Test failed:', err);
    process.exit(1);
});
