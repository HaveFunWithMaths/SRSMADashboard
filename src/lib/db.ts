import { neon } from '@neondatabase/serverless';

/**
 * Get a SQL query function connected to the Neon PostgreSQL database.
 * Uses the DATABASE_URL environment variable.
 */
function getSQL() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        throw new Error('DATABASE_URL environment variable is not set. Please configure your Neon database.');
    }
    return neon(databaseUrl);
}

// ---------- Types ----------

export interface DBUser {
    id: number;
    name: string;
    password: string;
    class: string | null;
    role: string;
    username: string | null;
    status: string;
    email: string | null;
}

// ---------- Schema ----------

export async function initializeDatabase(): Promise<void> {
    const sql = getSQL();
    await sql`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            password VARCHAR(255) NOT NULL DEFAULT 'srsma',
            class VARCHAR(50),
            role VARCHAR(20) NOT NULL DEFAULT 'Student',
            username VARCHAR(50),
            status VARCHAR(20) NOT NULL DEFAULT 'Active',
            email VARCHAR(255),
            created_at TIMESTAMP DEFAULT NOW(),
            UNIQUE(name, class)
        )
    `;
    await sql`
        CREATE TABLE IF NOT EXISTS performance_marks (
            id SERIAL PRIMARY KEY,
            class_name VARCHAR(50) NOT NULL,
            subject VARCHAR(100) NOT NULL,
            topic VARCHAR(255) NOT NULL,
            test_date TIMESTAMP NOT NULL,
            total_marks NUMERIC NOT NULL,
            student_name VARCHAR(255) NOT NULL,
            marks NUMERIC,
            comments TEXT,
            created_at TIMESTAMP DEFAULT NOW(),
            UNIQUE(class_name, subject, topic, student_name)
        )
    `;

    await sql`
        CREATE TABLE IF NOT EXISTS notifications (
            id SERIAL PRIMARY KEY,
            username VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            is_read BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT NOW()
        )
    `;

    await sql`
        CREATE TABLE IF NOT EXISTS user_login_logs (
            id SERIAL PRIMARY KEY,
            username VARCHAR(255) NOT NULL,
            name VARCHAR(255),
            role VARCHAR(50),
            user_agent TEXT,
            device_type VARCHAR(50),
            browser VARCHAR(100),
            os VARCHAR(100),
            login_time TIMESTAMP DEFAULT (timezone('Asia/Kolkata', NOW()))
        )
    `;

    await sql`
        CREATE TABLE IF NOT EXISTS feedback (
            id SERIAL PRIMARY KEY,
            parent_name VARCHAR(255),
            student_name VARCHAR(255),
            message TEXT NOT NULL,
            teacher_reply TEXT,
            replied_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT NOW()
        )
    `;

    await sql`
        CREATE TABLE IF NOT EXISTS teacher_mappings (
            id SERIAL PRIMARY KEY,
            teacher_username VARCHAR(255) NOT NULL,
            class_name VARCHAR(50) NOT NULL,
            subject VARCHAR(100) NOT NULL,
            created_at TIMESTAMP DEFAULT NOW(),
            UNIQUE(teacher_username, class_name, subject)
        )
    `;

    await sql`
        CREATE TABLE IF NOT EXISTS teacher_logs (
            id SERIAL PRIMARY KEY,
            teacher_username VARCHAR(255) NOT NULL,
            teacher_name VARCHAR(255) NOT NULL,
            action_type VARCHAR(50) NOT NULL,
            description TEXT NOT NULL,
            class_name VARCHAR(50),
            subject VARCHAR(100),
            topic VARCHAR(255),
            student_name VARCHAR(255),
            details JSONB,
            created_at TIMESTAMP DEFAULT (timezone('Asia/Kolkata', NOW()))
        )
    `;


    // Migrate any legacy 'Total' subject entries to 'Combined'
    await sql`
        UPDATE performance_marks
        SET subject = 'Combined'
        WHERE subject = 'Total'
    `;

    // Alter default value and migrate existing data for user_login_logs if not already done
    try {
        const defaultCheck = await sql`
            SELECT column_default 
            FROM information_schema.columns 
            WHERE table_name = 'user_login_logs' AND column_name = 'login_time'
        `;
        if (defaultCheck.length > 0) {
            const currentDefault = String(defaultCheck[0].column_default || '').toLowerCase();
            if (currentDefault === 'now()' || !currentDefault.includes('timezone')) {
                // Convert existing UTC timestamps to IST
                await sql`
                    UPDATE user_login_logs 
                    SET login_time = login_time + INTERVAL '5 hours 30 minutes'
                `;
                // Alter default to use IST timezone-converted now()
                await sql`
                    ALTER TABLE user_login_logs 
                    ALTER COLUMN login_time SET DEFAULT (timezone('Asia/Kolkata', NOW()))
                `;
            }
        }
    } catch (e) {
        console.error('Error migrating user_login_logs default time:', e);
    }

    try {
        await cleanupClassTestData();
    } catch (e) {
        console.error('Error cleaning up dummy class test data:', e);
    }
}
// ---------- Performance Queries ----------

export async function savePerformanceData(
    className: string,
    subject: string,
    topicName: string,
    testDate: string,
    totalMarks: number,
    studentName: string,
    marks: number | null,
    comments: string | null
): Promise<void> {
    const sql = getSQL();
    await sql`
        INSERT INTO performance_marks (class_name, subject, topic, test_date, total_marks, student_name, marks, comments)
        VALUES (${className}, ${subject}, ${topicName}, ${testDate}, ${totalMarks}, ${studentName}, ${marks}, ${comments})
        ON CONFLICT (class_name, subject, topic, student_name)
        DO UPDATE SET 
            marks = EXCLUDED.marks,
            comments = EXCLUDED.comments,
            test_date = EXCLUDED.test_date,
            total_marks = EXCLUDED.total_marks
    `;
}

export async function getPerformanceDataFromDB(): Promise<any[]> {
    const sql = getSQL();
    const rows = await sql`SELECT * FROM performance_marks ORDER BY test_date ASC`;
    return rows;
}

export async function updatePerformanceEntry(
    className: string,
    subject: string,
    topicName: string,
    studentName: string,
    marks: number | null,
    comments: string | null
): Promise<boolean> {
    const sql = getSQL();
    const result = await sql`
        UPDATE performance_marks
        SET marks = ${marks},
            comments = ${comments}
        WHERE class_name = ${className}
          AND subject = ${subject}
          AND topic = ${topicName}
          AND student_name = ${studentName}
        RETURNING id
    `;

    if (result.length > 0) return true;

    // If row didn't exist (e.g. new student added to class), lookup test_date and total_marks from existing topic rows
    const topicInfo = await sql`
        SELECT test_date, total_marks
        FROM performance_marks
        WHERE class_name = ${className}
          AND subject = ${subject}
          AND topic = ${topicName}
        LIMIT 1
    `;

    if (topicInfo.length > 0) {
        await sql`
            INSERT INTO performance_marks (class_name, subject, topic, test_date, total_marks, student_name, marks, comments)
            VALUES (${className}, ${subject}, ${topicName}, ${topicInfo[0].test_date}, ${topicInfo[0].total_marks}, ${studentName}, ${marks}, ${comments})
            ON CONFLICT (class_name, subject, topic, student_name)
            DO UPDATE SET marks = EXCLUDED.marks, comments = EXCLUDED.comments
        `;
        return true;
    }

    return false;
}

export async function updateTopicDetails(
    className: string,
    oldSubject: string,
    oldTopicName: string,
    newSubject: string,
    newTopicName: string,
    newTestDate: string,
    newTotalMarks: number
): Promise<boolean> {
    const sql = getSQL();
    const result = await sql`
        UPDATE performance_marks
        SET subject = ${newSubject},
            topic = ${newTopicName},
            test_date = ${newTestDate},
            total_marks = ${newTotalMarks}
        WHERE class_name = ${className}
          AND subject = ${oldSubject}
          AND topic = ${oldTopicName}
        RETURNING id
    `;
    return result.length > 0;
}

// ---------- Queries ----------

/** Get all users (for auth / class listing) */
export async function getAllUsers(): Promise<DBUser[]> {
    const sql = getSQL();
    const rows = await sql`SELECT * FROM users ORDER BY id`;
    return rows as DBUser[];
}

export async function getStudentsByClass(folderClassName: string, includeDeleted: boolean = true): Promise<DBUser[]> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();

    // Use ANY to match against multiple possible class values
    const rows = await sql`
        SELECT * FROM users
        WHERE LOWER(role) = 'student'
          AND class = ANY(${possibleValues})
          AND (${includeDeleted}::boolean = true OR status != 'Deleted')
        ORDER BY username, name
    `;
    return rows as DBUser[];
}

/** Check if a student exists in a class */
export async function studentExists(studentName: string, folderClassName: string): Promise<boolean> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const rows = await sql`
        SELECT 1 FROM users
        WHERE name = ${studentName}
          AND class = ANY(${possibleValues})
        LIMIT 1
    `;
    return rows.length > 0;
}

/** Add a new student */
export async function addStudent(
    username: string,
    rawClassValue: string,
    rollNo: string,
    password: string,
    email: string | null = null
): Promise<void> {
    const sql = getSQL();
    await sql`
        INSERT INTO users (name, password, class, role, username, status, email)
        VALUES (${username}, ${password}, ${rawClassValue}, 'Student', ${rollNo}, 'Active', ${email})
    `;
}

/** Update student details across all tables */
export async function updateStudentDetails(oldUsername: string, newUsername: string, folderClassName: string, password?: string, email?: string | null): Promise<boolean> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    
    // We only use COALESCE for name (it should always be provided).
    // For password and email, we use the value directly so that empty strings
    // can overwrite existing values (allowing the teacher to clear them).
    const pwVal = password !== undefined ? password : null;
    const emailVal = email !== undefined ? email : null;

    const result = await sql`
        UPDATE users
        SET name     = COALESCE(${newUsername}::text, name),
            password = CASE WHEN ${pwVal}::text IS NOT NULL THEN ${pwVal}::text ELSE password END,
            email    = CASE WHEN ${emailVal}::text IS NOT NULL THEN ${emailVal}::text ELSE email END
        WHERE name = ${oldUsername}
          AND class = ANY(${possibleValues})
        RETURNING id
    `;
    if (result.length === 0) return false;

    await sql`
        UPDATE performance_marks
        SET student_name = ${newUsername}
        WHERE student_name = ${oldUsername}
          AND class_name = ${folderClassName}
    `;

    try {
        await sql`
            UPDATE notifications
            SET username = ${newUsername}
            WHERE username = ${oldUsername}
        `;
    } catch (e) {
        // Ignore if notifications table hasn't been created yet
    }

    return true;
}

/** Soft-delete a student (set status to 'Deleted') */
export async function deleteStudent(studentName: string, folderClassName: string): Promise<boolean> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const result = await sql`
        UPDATE users
        SET status = 'Deleted'
        WHERE name = ${studentName}
          AND class = ANY(${possibleValues})
        RETURNING id
    `;
    return result.length > 0;
}

/** Permanently delete a student */
export async function permanentDeleteStudent(studentName: string, folderClassName: string): Promise<boolean> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const result = await sql`
        DELETE FROM users
        WHERE name = ${studentName}
          AND class = ANY(${possibleValues})
        RETURNING id
    `;
    return result.length > 0;
}
export async function restoreStudent(studentName: string, folderClassName: string): Promise<boolean> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const result = await sql`
        UPDATE users
        SET status = 'Active'
        WHERE name = ${studentName}
          AND class = ANY(${possibleValues})
        RETURNING id
    `;
    return result.length > 0;
}

/** Get the maximum roll number sequence for a class */
export async function getMaxRollSequence(folderClassName: string): Promise<number> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const rows = await sql`
        SELECT username FROM users
        WHERE class = ANY(${possibleValues})
          AND username IS NOT NULL
    `;

    const classPrefix = folderClassName.replace(/^Class_/i, '');
    let maxSeq = 0;

    for (const row of rows) {
        const roll = String(row.username || '').trim();
        if (roll.startsWith(classPrefix) && roll.length >= classPrefix.length + 2) {
            const seqStr = roll.slice(-2);
            if (/^\d{2}$/.test(seqStr)) {
                const seq = parseInt(seqStr, 10);
                if (seq > maxSeq) maxSeq = seq;
            }
        } else if (roll.length >= 2) {
            const seqStr = roll.slice(-2);
            if (/^\d{2}$/.test(seqStr)) {
                const seq = parseInt(seqStr, 10);
                if (seq > maxSeq) maxSeq = seq;
            }
        }
    }

    return maxSeq;
}

/** Get the raw class value used by existing students in a folder-class */
export async function getRawClassValue(folderClassName: string): Promise<string> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const rows = await sql`
        SELECT class FROM users
        WHERE class = ANY(${possibleValues})
        LIMIT 1
    `;
    if (rows.length > 0 && rows[0].class) {
        return rows[0].class;
    }
    // Fallback: strip "Class_" prefix
    return folderClassName.replace(/^Class_/i, '');
}

/** Get all unique class values from the database (for class dropdown) */
export async function getAllClasses(): Promise<string[]> {
    const sql = getSQL();
    const rows = await sql`
        SELECT DISTINCT class FROM users 
        WHERE class IS NOT NULL 
          AND LOWER(TRIM(class)) NOT IN ('test', 'class_test', 'class test')
    `;
    return rows.map(r => `Class_${String(r.class).trim()}`);
}

/** Clean up any dummy test class records */
export async function cleanupClassTestData(): Promise<void> {
    const sql = getSQL();
    try {
        await sql`DELETE FROM users WHERE LOWER(TRIM(class)) IN ('test', 'class_test', 'class test')`;
        await sql`DELETE FROM performance_marks WHERE LOWER(TRIM(class_name)) IN ('test', 'class_test', 'class test')`;
        await sql`DELETE FROM teacher_mappings WHERE LOWER(TRIM(class_name)) IN ('test', 'class_test', 'class test')`;
    } catch (err) {
        console.error('cleanupClassTestData error:', err);
    }
}

// ---------- Notifications ----------

export async function addNotification(username: string, message: string): Promise<void> {
    const sql = getSQL();
    try {
        await sql`
            INSERT INTO notifications (username, message)
            VALUES (${username}, ${message})
        `;
    } catch (e: any) {
        if (e.message && e.message.includes('relation "notifications" does not exist')) {
            await initializeDatabase();
            await sql`
                INSERT INTO notifications (username, message)
                VALUES (${username}, ${message})
            `;
        } else {
            throw e;
        }
    }
}

export async function editClass(oldClassName: string, newClassName: string): Promise<void> {
    const sql = getSQL();
    const oldClassRawArray = folderToExcelClassValues(oldClassName);
    const newClassRaw = newClassName.replace(/^Class_/i, '');
    const resolvedNewClassName = newClassName.startsWith('Class_') ? newClassName : `Class_${newClassName}`;

    await sql`
        UPDATE users 
        SET class = ${newClassRaw} 
        WHERE class = ANY(${oldClassRawArray})
    `;

    await sql`
        UPDATE performance_marks 
        SET class_name = ${resolvedNewClassName} 
        WHERE class_name = ${oldClassName}
    `;

    await sql`
        UPDATE teacher_mappings
        SET class_name = ${resolvedNewClassName}
        WHERE class_name = ${oldClassName}
    `;
}

export async function deleteClassFromDB(className: string): Promise<void> {
    const sql = getSQL();
    const classRawArray = folderToExcelClassValues(className);

    // Delete feedback for students in the class
    await sql`
        DELETE FROM feedback
        WHERE student_name IN (
            SELECT name FROM users 
            WHERE class = ANY(${classRawArray}) AND LOWER(role) = 'student'
        )
    `;

    // Delete notifications for students in the class
    await sql`
        DELETE FROM notifications
        WHERE username IN (
            SELECT username FROM users 
            WHERE class = ANY(${classRawArray}) AND LOWER(role) = 'student'
        )
    `;

    // Delete teacher mappings for the class
    await sql`
        DELETE FROM teacher_mappings
        WHERE class_name = ${className}
    `;

    // Delete users in the class
    await sql`
        DELETE FROM users 
        WHERE class = ANY(${classRawArray})
    `;

    // Delete performance marks for the class
    await sql`
        DELETE FROM performance_marks 
        WHERE class_name = ${className}
    `;
}

export async function getUnreadNotifications(username: string): Promise<any[]> {
    const sql = getSQL();
    const rows = await sql`
        SELECT * FROM notifications
        WHERE username = ${username} AND is_read = FALSE
        ORDER BY created_at DESC
    `;
    return rows;
}

export async function markNotificationsAsRead(username: string): Promise<void> {
    const sql = getSQL();
    await sql`
        UPDATE notifications
        SET is_read = TRUE
        WHERE username = ${username} AND is_read = FALSE
    `;
}

export async function markNotificationAsReadById(id: number, username: string): Promise<void> {
    const sql = getSQL();
    await sql`
        UPDATE notifications
        SET is_read = TRUE
        WHERE id = ${id} AND username = ${username}
    `;
}

// ---------- Analytics ----------

/** Parse userAgent string into device, browser, os */
function parseUserAgent(ua: string): { device: string; browser: string; os: string } {
    const uaLower = ua.toLowerCase();

    // Device
    let device = 'Desktop';
    if (/mobile|android.*mobile|iphone|ipod|blackberry|windows phone/i.test(ua)) {
        device = 'Mobile';
    } else if (/tablet|ipad|android(?!.*mobile)/i.test(ua)) {
        device = 'Tablet';
    }

    // Browser
    let browser = 'Other';
    if (/edg\//i.test(ua)) browser = 'Edge';
    else if (/opr\//i.test(ua)) browser = 'Opera';
    else if (/chrome\//i.test(ua) && !/chromium/i.test(ua)) browser = 'Chrome';
    else if (/firefox\//i.test(ua)) browser = 'Firefox';
    else if (/safari\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
    else if (/msie|trident/i.test(ua)) browser = 'IE';

    // OS
    let os = 'Other';
    if (/windows nt/i.test(ua)) os = 'Windows';
    else if (/mac os x/i.test(ua) && !/iphone|ipad/i.test(ua)) os = 'macOS';
    else if (/android/i.test(ua)) os = 'Android';
    else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
    else if (/linux/i.test(ua)) os = 'Linux';

    return { device, browser, os };
}

export async function logUserLogin(
    username: string,
    name: string | null,
    role: string | null,
    userAgent: string
): Promise<void> {
    const sql = getSQL();
    const { device, browser, os } = parseUserAgent(userAgent);

    if (!name || !role) {
        try {
            const userRows = await sql`SELECT name, role FROM users WHERE username = ${username} LIMIT 1`;
            if (userRows.length > 0) {
                if (!name) name = userRows[0].name;
                if (!role) role = userRows[0].role;
            }
        } catch (e) {
            console.error('Error fetching user details for login log:', e);
        }
    }

    try {
        await sql`
            INSERT INTO user_login_logs (username, name, role, user_agent, device_type, browser, os)
            VALUES (${username}, ${name}, ${role}, ${userAgent}, ${device}, ${browser}, ${os})
        `;
    } catch (e: any) {
        if (e.message?.includes('relation "user_login_logs" does not exist')) {
            await initializeDatabase();
            await sql`
                INSERT INTO user_login_logs (username, name, role, user_agent, device_type, browser, os)
                VALUES (${username}, ${name}, ${role}, ${userAgent}, ${device}, ${browser}, ${os})
            `;
        }
    }
}

export async function getLoginStats(activePeriodDays?: number, fromDate?: string, toDate?: string): Promise<any> {
    const sql = getSQL();
    try {
        const useRange = !!(fromDate && toDate);
        const useDays = !!(!useRange && activePeriodDays);

        let days = 0;
        if (activePeriodDays !== undefined && activePeriodDays !== null) {
            days = parseInt(String(activePeriodDays), 10);
            if (isNaN(days) || days < 0) {
                days = 0;
            }
        }

        // Last login per user with frequency (exclude teachers and Class_Test)
        const lastLogins = await sql`
            SELECT DISTINCT ON (username) 
                username, 
                name, 
                role, 
                device_type, 
                browser, 
                os, 
                (login_time AT TIME ZONE 'Asia/Kolkata') as login_time,
                COUNT(*) OVER (PARTITION BY username) as login_count
            FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
            ORDER BY username, login_time DESC
        `;

        // Total logins today (students only, excluding Class_Test and teachers)
        const todayLogins = await sql`
            SELECT COUNT(*) as count FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND login_time >= timezone('Asia/Kolkata', NOW()) - INTERVAL '1 day'
        `;

        // Active users in selected period (students only, excluding Class_Test and teachers)
        const periodSql = await sql`
            SELECT COUNT(DISTINCT username) as count FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
        `;

        // Device breakdown (students only, excluding Class_Test and teachers)
        const deviceBreakdown = await sql`
            SELECT device_type, COUNT(*) as count
            FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
            GROUP BY device_type
            ORDER BY count DESC
        `;

        // Browser breakdown (students only, excluding Class_Test and teachers)
        const browserBreakdown = await sql`
            SELECT browser, COUNT(*) as count
            FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
            GROUP BY browser
            ORDER BY count DESC
        `;

        // OS breakdown (students only, excluding Class_Test and teachers)
        const osBreakdown = await sql`
            SELECT os, COUNT(*) as count
            FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
            GROUP BY os
            ORDER BY count DESC
        `;

        // Login trend (students only, excluding Class_Test and teachers)
        const loginTrend = await sql`
            SELECT DATE(login_time) as date, COUNT(*) as count
            FROM user_login_logs
            WHERE LOWER(role) = 'student'
              AND username NOT IN (
                SELECT username FROM users WHERE LOWER(class) = 'test' AND username IS NOT NULL
              )
              AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false AND login_time >= timezone('Asia/Kolkata', NOW()) - INTERVAL '30 days') OR
                (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
              )
            GROUP BY DATE(login_time)
            ORDER BY date ASC
        `;

        // Total users (students only, excluding Class_Test)
        const totalUsers = await sql`SELECT COUNT(*) as count FROM users WHERE status != 'Deleted' AND LOWER(role) = 'student' AND LOWER(class) != 'test'`;

        // Students who have never logged in (excluding Class_Test)
        const neverLoggedIn = await sql`
            SELECT u.username, u.name, u.class
            FROM users u
            LEFT JOIN user_login_logs l ON l.username = u.username
            WHERE LOWER(u.role) = 'student'
              AND u.status != 'Deleted'
              AND LOWER(u.class) != 'test'
              AND l.id IS NULL
            ORDER BY u.class, u.name
        `;

        return {
            lastLogins,
            todayLogins: Number(todayLogins[0]?.count ?? 0),
            activeUsers: Number(periodSql[0]?.count ?? 0),
            deviceBreakdown,
            browserBreakdown,
            osBreakdown,
            loginTrend,
            totalUsers: Number(totalUsers[0]?.count ?? 0),
            neverLoggedIn,
        };
    } catch (e: any) {
        if (e.message?.includes('relation "user_login_logs" does not exist')) {
            await initializeDatabase();
            return { lastLogins: [], todayLogins: 0, activeUsers: 0, deviceBreakdown: [], browserBreakdown: [], osBreakdown: [], loginTrend: [], totalUsers: 0, neverLoggedIn: [] };
        }
        throw e;
    }
}

export async function getUserLoginLogs(
    username: string,
    fromDate?: string,
    toDate?: string,
    activePeriodDays?: number
): Promise<any[]> {
    const sql = getSQL();
    const useRange = !!(fromDate && toDate);
    const useDays = !!(!useRange && activePeriodDays);
    let days = 0;
    if (activePeriodDays !== undefined && activePeriodDays !== null) {
        days = parseInt(String(activePeriodDays), 10);
        if (isNaN(days) || days < 0) {
            days = 0;
        }
    }

    const rows = await sql`
        SELECT id, username, name, role, user_agent, device_type, browser, os, (login_time AT TIME ZONE 'Asia/Kolkata') as login_time
        FROM user_login_logs
        WHERE username = ${username}
          AND (
            (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
            (${useRange}::boolean = true AND login_time >= ${fromDate || null}::TIMESTAMP AND login_time < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
            (${useDays}::boolean = true AND login_time >= timezone('Asia/Kolkata', NOW()) - (${days} || ' days')::INTERVAL)
          )
        ORDER BY login_time DESC
    `;
    return rows;
}

// ---------- Feedback ----------

export async function saveFeedback(
    parentName: string | null,
    studentName: string | null,
    message: string
): Promise<void> {
    const sql = getSQL();
    try {
        await sql`
            INSERT INTO feedback (parent_name, student_name, message)
            VALUES (${parentName}, ${studentName}, ${message})
        `;
    } catch (e: any) {
        if (e.message?.includes('relation "feedback" does not exist')) {
            await initializeDatabase();
            await sql`
                INSERT INTO feedback (parent_name, student_name, message)
                VALUES (${parentName}, ${studentName}, ${message})
            `;
        } else throw e;
    }
}

export async function getAllFeedback(): Promise<any[]> {
    const sql = getSQL();
    try {
        const rows = await sql`SELECT * FROM feedback ORDER BY created_at DESC`;
        return rows;
    } catch (e: any) {
        if (e.message?.includes('relation "feedback" does not exist')) {
            await initializeDatabase();
            return [];
        }
        throw e;
    }
}

export async function replyToFeedback(id: number, reply: string): Promise<boolean> {
    const sql = getSQL();
    const result = await sql`
        UPDATE feedback
        SET teacher_reply = ${reply}, replied_at = NOW()
        WHERE id = ${id}
        RETURNING id
    `;
    return result.length > 0;
}

export async function deleteFeedback(id: number): Promise<boolean> {
    const sql = getSQL();
    const result = await sql`
        DELETE FROM feedback
        WHERE id = ${id}
        RETURNING id
    `;
    return result.length > 0;
}

// ---------- Helpers ----------

/**
 * Converts a folder-style className (e.g. "Class_12+", "Class_XII") to
 * the raw value stored in the database (e.g. "12+", "12").
 * Returns an array of possible values to match against.
 */
function folderToExcelClassValues(folderName: string): string[] {
    let raw = folderName.replace(/^Class_/i, '');
    const values: string[] = [raw];
    values.push(raw.toLowerCase(), raw.toUpperCase());
    return [...new Set(values)];
}

// ---------- Teacher Management Helpers ----------

export interface TeacherMapping {
    id: number;
    teacher_username: string;
    class_name: string;
    subject: string;
}

export async function getAllTeachers(): Promise<DBUser[]> {
    const sql = getSQL();
    try {
        const rows = await sql`
            SELECT * FROM users
            WHERE LOWER(role) = 'teacher'
            ORDER BY name
        `;
        return rows as DBUser[];
    } catch (e: any) {
        if (e.message?.includes('relation "users" does not exist')) {
            await initializeDatabase();
            const rows = await sql`
                SELECT * FROM users
                WHERE LOWER(role) = 'teacher'
                ORDER BY name
            `;
            return rows as DBUser[];
        }
        throw e;
    }
}

export async function addTeacher(name: string, password: string): Promise<void> {
    const sql = getSQL();
    const trimmedName = name.trim();
    
    // Check if user already exists
    const existing = await sql`
        SELECT 1 FROM users WHERE LOWER(username) = LOWER(${trimmedName}) AND LOWER(role) = 'teacher' LIMIT 1
    `;
    if (existing.length > 0) {
        throw new Error('A user with this name already exists.');
    }
    
    await sql`
        INSERT INTO users (name, password, class, role, username, status)
        VALUES (${trimmedName}, ${password.trim()}, null, 'teacher', ${trimmedName}, 'Active')
    `;
}

export async function updateTeacher(oldName: string, newName: string, password?: string): Promise<boolean> {
    const sql = getSQL();
    const trimmedNewName = newName.trim();
    const trimmedOldName = oldName.trim();
    
    if (trimmedOldName.toLowerCase() !== trimmedNewName.toLowerCase()) {
        const existing = await sql`
            SELECT 1 FROM users WHERE LOWER(username) = LOWER(${trimmedNewName}) AND LOWER(role) = 'teacher' LIMIT 1
        `;
        if (existing.length > 0) {
            throw new Error('A user with this name already exists.');
        }
    }

    let result;
    if (password && password.trim() !== '') {
        result = await sql`
            UPDATE users
            SET name = ${trimmedNewName},
                username = ${trimmedNewName},
                password = ${password.trim()}
            WHERE name = ${trimmedOldName} AND LOWER(role) = 'teacher'
            RETURNING id
        `;
    } else {
        result = await sql`
            UPDATE users
            SET name = ${trimmedNewName},
                username = ${trimmedNewName}
            WHERE name = ${trimmedOldName} AND LOWER(role) = 'teacher'
            RETURNING id
        `;
    }

    if (result.length > 0) {
        await sql`
            UPDATE teacher_mappings
            SET teacher_username = ${trimmedNewName}
            WHERE teacher_username = ${trimmedOldName}
        `;
        return true;
    }
    return false;
}

export async function deleteTeacher(name: string): Promise<boolean> {
    const sql = getSQL();
    const trimmedName = name.trim();
    const result = await sql`
        DELETE FROM users
        WHERE name = ${trimmedName} AND LOWER(role) = 'teacher'
        RETURNING id
    `;
    if (result.length > 0) {
        await sql`
            DELETE FROM teacher_mappings
            WHERE teacher_username = ${trimmedName}
        `;
        return true;
    }
    return false;
}

export async function getTeacherMappings(): Promise<TeacherMapping[]> {
    const sql = getSQL();
    try {
        const rows = await sql`
            SELECT * FROM teacher_mappings
            ORDER BY teacher_username, class_name, subject
        `;
        return rows as TeacherMapping[];
    } catch (e: any) {
        if (e.message?.includes('relation "teacher_mappings" does not exist')) {
            await initializeDatabase();
            const rows = await sql`
                SELECT * FROM teacher_mappings
                ORDER BY teacher_username, class_name, subject
            `;
            return rows as TeacherMapping[];
        }
        throw e;
    }
}

export async function getMappingsForTeacher(teacherUsername: string): Promise<TeacherMapping[]> {
    const sql = getSQL();
    const rows = await sql`
        SELECT * FROM teacher_mappings
        WHERE LOWER(teacher_username) = LOWER(${teacherUsername.trim()})
        ORDER BY class_name, subject
    `;
    return rows as TeacherMapping[];
}

export async function addTeacherMapping(teacherUsername: string, className: string, subject: string): Promise<void> {
    const sql = getSQL();
    await sql`
        INSERT INTO teacher_mappings (teacher_username, class_name, subject)
        VALUES (${teacherUsername.trim()}, ${className.trim()}, ${subject.trim()})
        ON CONFLICT (teacher_username, class_name, subject) DO NOTHING
    `;
}

export async function deleteTeacherMapping(teacherUsername: string, className: string, subject: string): Promise<void> {
    const sql = getSQL();
    await sql`
        DELETE FROM teacher_mappings
        WHERE teacher_username = ${teacherUsername.trim()}
          AND class_name = ${className.trim()}
          AND subject = ${subject.trim()}
    `;
}

export async function isTeacherMapped(teacherUsername: string, className: string, subject: string): Promise<boolean> {
    const sql = getSQL();
    
    // If subject is Combined and the class is Class 11, Class 12, or Class 12+,
    // check if the teacher is mapped to ANY subject for this class.
    if (subject.toLowerCase() === 'combined' && ['class_11', 'class_12', 'class_12+'].includes(className.toLowerCase())) {
        const rows = await sql`
            SELECT 1 FROM teacher_mappings
            WHERE LOWER(teacher_username) = LOWER(${teacherUsername.trim()})
              AND LOWER(class_name) = LOWER(${className.trim()})
            LIMIT 1
        `;
        return rows.length > 0;
    }

    const rows = await sql`
        SELECT 1 FROM teacher_mappings
        WHERE LOWER(teacher_username) = LOWER(${teacherUsername.trim()})
          AND LOWER(class_name) = LOWER(${className.trim()})
          AND LOWER(subject) = LOWER(${subject.trim()})
        LIMIT 1
    `;
    return rows.length > 0;
}

export async function getStudentRollNo(studentName: string, folderClassName: string): Promise<string | null> {
    const possibleValues = folderToExcelClassValues(folderClassName);
    const sql = getSQL();
    const rows = await sql`
        SELECT username FROM users
        WHERE name = ${studentName}
          AND class = ANY(${possibleValues})
          AND LOWER(role) = 'student'
        LIMIT 1
    `;
    return rows.length > 0 ? rows[0].username : null;
}

// ---------- Teacher Activity Logs ----------

export interface AddTeacherLogParams {
    teacherUsername: string;
    teacherName: string;
    actionType: string;
    description: string;
    className?: string | null;
    subject?: string | null;
    topic?: string | null;
    studentName?: string | null;
    details?: any;
}

export async function addTeacherLog(logData: AddTeacherLogParams): Promise<void> {
    const sql = getSQL();
    const detailsJson = logData.details ? JSON.stringify(logData.details) : null;
    try {
        await sql`
            INSERT INTO teacher_logs (
                teacher_username, teacher_name, action_type, description,
                class_name, subject, topic, student_name, details
            )
            VALUES (
                ${logData.teacherUsername.trim()},
                ${logData.teacherName.trim()},
                ${logData.actionType.trim()},
                ${logData.description.trim()},
                ${logData.className ? logData.className.trim() : null},
                ${logData.subject ? logData.subject.trim() : null},
                ${logData.topic ? logData.topic.trim() : null},
                ${logData.studentName ? logData.studentName.trim() : null},
                ${detailsJson}
            )
        `;
    } catch (e: any) {
        if (e.message && e.message.includes('relation "teacher_logs" does not exist')) {
            await initializeDatabase();
            await sql`
                INSERT INTO teacher_logs (
                    teacher_username, teacher_name, action_type, description,
                    class_name, subject, topic, student_name, details
                )
                VALUES (
                    ${logData.teacherUsername.trim()},
                    ${logData.teacherName.trim()},
                    ${logData.actionType.trim()},
                    ${logData.description.trim()},
                    ${logData.className ? logData.className.trim() : null},
                    ${logData.subject ? logData.subject.trim() : null},
                    ${logData.topic ? logData.topic.trim() : null},
                    ${logData.studentName ? logData.studentName.trim() : null},
                    ${detailsJson}
                )
            `;
        } else {
            console.error('Error adding teacher log:', e);
        }
    }
}

export async function getTeacherLogs(options?: {
    teacher?: string;
    actionType?: string;
    className?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    days?: number;
    limit?: number;
    offset?: number;
}): Promise<{
    logs: any[];
    total: number;
    todayCount: number;
    teacherStats: { name: string; count: number }[];
    availableTeachers: string[];
    availableClasses: string[];
    availableActions: string[];
}> {
    const sql = getSQL();
    try {
        const teacher = options?.teacher?.trim() || '';
        const actionType = options?.actionType?.trim() || '';
        const className = options?.className?.trim() || '';
        const search = options?.search?.trim().toLowerCase() || '';
        const fromDate = options?.fromDate || '';
        const toDate = options?.toDate || '';
        const days = options?.days;
        const limit = options?.limit || 100;
        const offset = options?.offset || 0;

        const useDays = !!(days && days > 0);
        const useRange = !!(fromDate && toDate);

        const rows = await sql`
            SELECT id, teacher_username, teacher_name, action_type, description,
                   class_name, subject, topic, student_name, details,
                   (created_at AT TIME ZONE 'Asia/Kolkata') as created_at
            FROM teacher_logs
            WHERE (
                ${teacher} = '' OR 
                LOWER(teacher_username) = LOWER(${teacher}) OR 
                LOWER(teacher_name) = LOWER(${teacher})
            )
            AND (
                ${actionType} = '' OR 
                LOWER(action_type) = LOWER(${actionType})
            )
            AND (
                ${className} = '' OR 
                LOWER(class_name) = LOWER(${className}) OR 
                LOWER(class_name) = LOWER(${'Class_' + className}) OR
                LOWER(REPLACE(class_name, 'Class_', '')) = LOWER(${className})
            )
            AND (
                ${search} = '' OR
                LOWER(description) LIKE ${'%' + search + '%'} OR
                LOWER(teacher_name) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(student_name, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(topic, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(class_name, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(subject, '')) LIKE ${'%' + search + '%'}
            )
            AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND created_at >= ${fromDate || null}::TIMESTAMP AND created_at < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND created_at >= timezone('Asia/Kolkata', NOW()) - (${days || 0} || ' days')::INTERVAL)
            )
            ORDER BY created_at DESC
            LIMIT ${limit} OFFSET ${offset}
        `;

        const countRes = await sql`
            SELECT COUNT(*) as total
            FROM teacher_logs
            WHERE (
                ${teacher} = '' OR 
                LOWER(teacher_username) = LOWER(${teacher}) OR 
                LOWER(teacher_name) = LOWER(${teacher})
            )
            AND (
                ${actionType} = '' OR 
                LOWER(action_type) = LOWER(${actionType})
            )
            AND (
                ${className} = '' OR 
                LOWER(class_name) = LOWER(${className}) OR 
                LOWER(class_name) = LOWER(${'Class_' + className}) OR
                LOWER(REPLACE(class_name, 'Class_', '')) = LOWER(${className})
            )
            AND (
                ${search} = '' OR
                LOWER(description) LIKE ${'%' + search + '%'} OR
                LOWER(teacher_name) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(student_name, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(topic, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(class_name, '')) LIKE ${'%' + search + '%'} OR
                LOWER(COALESCE(subject, '')) LIKE ${'%' + search + '%'}
            )
            AND (
                (${useRange}::boolean = false AND ${useDays}::boolean = false) OR
                (${useRange}::boolean = true AND created_at >= ${fromDate || null}::TIMESTAMP AND created_at < ${toDate || null}::TIMESTAMP + INTERVAL '1 day') OR
                (${useDays}::boolean = true AND created_at >= timezone('Asia/Kolkata', NOW()) - (${days || 0} || ' days')::INTERVAL)
            )
        `;
        const total = Number(countRes[0]?.total || 0);

        const todayRes = await sql`
            SELECT COUNT(*) as today_count
            FROM teacher_logs
            WHERE DATE(created_at AT TIME ZONE 'Asia/Kolkata') = DATE(timezone('Asia/Kolkata', NOW()))
        `;
        const todayCount = Number(todayRes[0]?.today_count || 0);

        const teacherStatsRes = await sql`
            SELECT teacher_name, COUNT(*) as count
            FROM teacher_logs
            GROUP BY teacher_name
            ORDER BY count DESC
            LIMIT 10
        `;
        const teacherStats = teacherStatsRes.map(r => ({ name: String(r.teacher_name), count: Number(r.count) }));

        const teachersRes = await sql`SELECT DISTINCT teacher_name FROM teacher_logs WHERE teacher_name IS NOT NULL ORDER BY teacher_name`;
        const classesRes = await sql`SELECT DISTINCT class_name FROM teacher_logs WHERE class_name IS NOT NULL ORDER BY class_name`;
        const actionsRes = await sql`SELECT DISTINCT action_type FROM teacher_logs WHERE action_type IS NOT NULL ORDER BY action_type`;

        return {
            logs: rows,
            total,
            todayCount,
            teacherStats,
            availableTeachers: teachersRes.map(r => String(r.teacher_name)),
            availableClasses: classesRes.map(r => String(r.class_name)),
            availableActions: actionsRes.map(r => String(r.action_type))
        };
    } catch (e: any) {
        if (e.message && e.message.includes('relation "teacher_logs" does not exist')) {
            await initializeDatabase();
            return {
                logs: [],
                total: 0,
                todayCount: 0,
                teacherStats: [],
                availableTeachers: [],
                availableClasses: [],
                availableActions: []
            };
        }
        throw e;
    }
}

export async function deleteTeacherLog(id: number): Promise<boolean> {
    const sql = getSQL();
    const result = await sql`
        DELETE FROM teacher_logs
        WHERE id = ${id}
        RETURNING id
    `;
    return result.length > 0;
}

