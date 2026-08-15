export interface StudentRecord {
    name: string;
    rollNo?: string;
    marks: number | null; // null indicates "AB" or "ABS" (Absent)
    comments: string | null;
    // Computed fields
    percentage?: number | null;
    rank?: number | null;
}

export interface TopicData {
    topicName: string;
    date: string; // ISO string
    totalMarks: number;
    students: StudentRecord[];
    // Computed fields
    classAverage?: number;
    topperMarks?: number;
    classAveragePercentage?: number;
    topperPercentage?: number;
    standardDeviation?: number;
}

export interface SubjectData {
    subjectName: string;
    className: string; // e.g., "Class_XI"
    topics: TopicData[];
}

export interface ClassData {
    className: string;
    subjects: SubjectData[];
}

export interface User {
    name: string;
    username: string; // Used as roll number / login ID
    password?: string; // Only used internally during auth
    role: 'student' | 'teacher' | 'admin';
    class?: string;
    email?: string | null;
}

export interface StudentPerformanceRecord extends StudentRecord {
    className?: string;
    subject: string;
    topic: string;
    date: string;
    totalMarks: number;
    classAverage: number;
    standardDeviation: number;
    topperMarks: number;
    classAveragePercentage: number;
    topperPercentage: number;
}

// ---------- Teacher Dashboard Types ----------

export interface BatchTopicStudent {
    name: string;
    marks: number | null; // null = absent, -1 = NA
    percentage?: number | null;
    rank?: number | null;
    comments?: string | null;
}

export interface BatchTopic {
    topicName: string;
    date: string;
    totalMarks: number;
    students: BatchTopicStudent[];
    classAverage?: number;
    topperMarks?: number;
    classAveragePercentage?: number;
    topperPercentage?: number;
    standardDeviation?: number;
}

export interface TeacherUser {
    id: number;
    name: string;
    username: string;
    role: string;
    password?: string;
    class?: string | null;
    status?: string;
    email?: string | null;
    rollNo?: string;
}

export interface TeacherMapping {
    id: number;
    teacher_username: string;
    class_name: string;
    subject: string;
}

export interface TeacherPermission {
    class_name: string;
    subject: string;
}

// ---------- Admin Analytics Types ----------

export interface LoginEntry {
    username: string;
    name: string;
    role: string;
    device_type: string;
    browser: string;
    os: string;
    login_time: string;
    login_count: number;
}

export interface DeviceBreakdown {
    device_type: string;
    count: number;
}

export interface BrowserBreakdown {
    browser: string;
    count: number;
}

export interface LoginTrendEntry {
    date: string;
    count: number;
}

export interface NeverLoggedInStudent {
    username: string;
    name: string;
    class: string | null;
}

export interface AnalyticsStats {
    lastLogins: LoginEntry[];
    todayLogins: number;
    activeUsers: number;
    deviceBreakdown: DeviceBreakdown[];
    browserBreakdown: BrowserBreakdown[];
    osBreakdown: { os: string; count: number }[];
    loginTrend: LoginTrendEntry[];
    totalUsers: number;
    neverLoggedIn?: NeverLoggedInStudent[];
}

// ---------- Feedback Types ----------

export interface FeedbackItem {
    id: number;
    parent_name: string | null;
    student_name: string | null;
    message: string;
    teacher_reply: string | null;
    replied_at: string | null;
    created_at: string;
}

// ---------- Notification Types ----------

export interface NotificationItem {
    id: number;
    message: string;
    created_at: string;
    is_read: boolean;
}

// ---------- Upload / Pivot Types ----------

export interface UploadStudent {
    name: string;
    marks: string;
    comments: string;
}

export interface PivotStudentRow {
    name: string;
    totalPercentage: number;
    presentCount: number;
    naCount: number;
    averagePercentage: number;
    testMarks: Record<string, number | string | null>;
}

// ---------- Teachers' Log Types ----------

export interface TeacherLog {
    id: number;
    teacher_username: string;
    teacher_name: string;
    action_type: string;
    description: string;
    class_name?: string | null;
    subject?: string | null;
    topic?: string | null;
    student_name?: string | null;
    details?: any;
    created_at: string;
}

// ---------- Student Analytics Types ----------

export interface ClassStudentAnalytics {
    name: string;
    rollNo: string;
    status: string;
    testsTaken: number;
    totalTests: number;
    attendancePercentage: number;
    averagePercentage: number;
    rank: number | null;
    subjectAverages: Record<string, number | null>;
}

export interface ClassSubjectSummary {
    subjectName: string;
    testCount: number;
    averagePercentage: number;
    topperName: string;
    topperPercentage: number;
}

export interface ClassRecentTest {
    topicName: string;
    subject: string;
    date: string;
    totalMarks: number;
    classAverage: number;
    classAveragePercentage: number;
    topperMarks: number;
    topperPercentage: number;
    topperName: string;
    presentCount: number;
    absentCount: number;
}

export interface ClassAnalyticsSummary {
    className: string;
    displayName: string;
    totalStudents: number;
    activeStudents: number;
    totalTests: number;
    classAverage: number;
    attendanceRate: number;
    topper: { name: string; rollNo: string; averagePercentage: number } | null;
    gradeDistribution: { distinction: number; firstClass: number; secondClass: number; needsAttention: number };
    subjects: ClassSubjectSummary[];
    students: ClassStudentAnalytics[];
    recentTests: ClassRecentTest[];
}

export interface TopAchiever {
    rank?: number;
    name: string;
    rollNo: string;
    className: string;
    displayName: string;
    averagePercentage: number;
    testsTaken: number;
    totalTests: number;
    attendancePercentage?: number;
}

export interface StudentAnalyticsResponse {
    success: boolean;
    teacherFilter?: string | null;
    totalStudents: number;
    totalClasses: number;
    totalTests: number;
    overallAverage: number;
    overallAttendanceRate: number;
    classAveragesComparison: Array<{
        className: string;
        displayName: string;
        totalStudents: number;
        totalTests: number;
        averagePercentage: number;
        attendanceRate: number;
        topperName: string;
        topperPercentage: number;
    }>;
    subjectAveragesComparison: Array<{
        subjectName: string;
        averagePercentage: number;
        totalTests: number;
        totalAttempts: number;
    }>;
    systemGradeDistribution: {
        distinction: number;
        firstClass: number;
        secondClass: number;
        needsAttention: number;
    };
    topAchievers: TopAchiever[];
    studentsNeedingAttention: TopAchiever[];
    classes: ClassAnalyticsSummary[];
}


