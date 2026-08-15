'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState, useCallback, useMemo } from 'react';
import Header from '@/components/Header';
import StudentDashboardView from '@/components/StudentDashboardView';
import { useRouter } from 'next/navigation';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Cell } from 'recharts';
import { toast } from 'react-hot-toast';
import { COLORS } from '@/lib/designTokens';
import * as xlsx from 'xlsx';
import {
    GraduationCap,
    Users,
    BookOpen,
    Trophy,
    AlertTriangle,
    Download,
    RefreshCw,
    ChevronDown,
    ChevronUp,
    Search,
    Award,
    TrendingUp,
    Filter,
    CheckCircle2,
    XCircle,
    ArrowLeft
} from 'lucide-react';
import type {
    AnalyticsStats,
    FeedbackItem,
    TeacherLog,
    StudentAnalyticsResponse,
    ClassAnalyticsSummary,
    ClassStudentAnalytics,
    TopAchiever
} from '@/lib/types';

const SUBJECT_COLORS = COLORS.subjects;

export default function AdminDashboard() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<'system' | 'analytics' | 'teacherLogs' | 'studentAnalytics'>('analytics');

    // Teachers' Log state
    const [teacherLogs, setTeacherLogs] = useState<TeacherLog[]>([]);
    const [teacherLogsLoading, setTeacherLogsLoading] = useState(false);
    const [teacherLogsTotal, setTeacherLogsTotal] = useState(0);
    const [teacherLogsTodayCount, setTeacherLogsTodayCount] = useState(0);
    const [teacherStats, setTeacherStats] = useState<{ name: string; count: number }[]>([]);
    const [availableTeachers, setAvailableTeachers] = useState<string[]>([]);
    const [availableClasses, setAvailableClasses] = useState<string[]>([]);
    const [availableActions, setAvailableActions] = useState<string[]>([]);
    const [teacherFilter, setTeacherFilter] = useState('');
    const [actionFilter, setActionFilter] = useState('');
    const [classFilter, setClassFilter] = useState('');
    const [searchFilter, setSearchFilter] = useState('');
    const [teacherLogDays, setTeacherLogDays] = useState<number | undefined>(30);
    const [teacherLogDateType, setTeacherLogDateType] = useState<'days' | 'custom'>('days');
    const [teacherLogCustomFrom, setTeacherLogCustomFrom] = useState('');
    const [teacherLogCustomTo, setTeacherLogCustomTo] = useState('');
    const [logToDelete, setLogToDelete] = useState<number | null>(null);

    // User Analytics state
    const [analyticsStats, setAnalyticsStats] = useState<AnalyticsStats | null>(null);
    const [analyticsLoading, setAnalyticsLoading] = useState(false);
    const [activePeriod, setActivePeriod] = useState<number | undefined>(7);
    const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
    const [neverLoggedInOpen, setNeverLoggedInOpen] = useState(false);
    const [replyingToId, setReplyingToId] = useState<number | null>(null);
    const [replyDraft, setReplyDraft] = useState('');
    const [isSavingReply, setIsSavingReply] = useState(false);
    const [analyticsFilterType, setAnalyticsFilterType] = useState<'days' | 'custom'>('days');
    const [customDateFrom, setCustomDateFrom] = useState('');
    const [customDateTo, setCustomDateTo] = useState('');
    const [feedbackToDelete, setFeedbackToDelete] = useState<number | null>(null);

    // Student Analytics state
    const [studentAnalytics, setStudentAnalytics] = useState<StudentAnalyticsResponse | null>(null);
    const [studentAnalyticsLoading, setStudentAnalyticsLoading] = useState(false);
    const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>('');
    const [selectedClassFilter, setSelectedClassFilter] = useState<string>('');
    const [studentSearchFilter, setStudentSearchFilter] = useState<string>('');
    const [activeChartMetric, setActiveChartMetric] = useState<'average' | 'attendance' | 'tests'>('average');
    const [rankSortField, setRankSortField] = useState<string>('rank');
    const [rankSortDirection, setRankSortDirection] = useState<'asc' | 'desc'>('asc');
    const [selectedPerformanceStudent, setSelectedPerformanceStudent] = useState<{ name: string; rollNo?: string; className?: string } | null>(null);

    // Sorting state for Student Logins Table
    const [sortField, setSortField] = useState<string>('login_time');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

    // Clickable Student Logins detail modal state
    const [selectedLoginsStudent, setSelectedLoginsStudent] = useState<{ username: string; displayName: string } | null>(null);
    const [studentLoginsDetail, setStudentLoginsDetail] = useState<any[]>([]);
    const [loginsDetailLoading, setLoginsDetailLoading] = useState(false);

    const sortedLogins = useMemo(() => {
        if (!analyticsStats?.lastLogins) return [];
        return [...analyticsStats.lastLogins].sort((a: any, b: any) => {
            let valA: any = a[sortField];
            let valB: any = b[sortField];

            if (sortField === 'name') {
                valA = a.name || a.username || '';
                valB = b.name || b.username || '';
            } else if (sortField === 'login_count') {
                valA = Number(a.login_count || 0);
                valB = Number(b.login_count || 0);
            } else if (sortField === 'login_time') {
                valA = new Date(a.login_time || 0).getTime();
                valB = new Date(b.login_time || 0).getTime();
            } else {
                valA = valA ? String(valA).toLowerCase() : '';
                valB = valB ? String(valB).toLowerCase() : '';
            }

            if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
            if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }, [analyticsStats?.lastLogins, sortField, sortDirection]);

    const handleSort = (field: string) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('desc');
        }
    };

    const getSortIcon = (field: string) => {
        if (sortField !== field) return <span style={{ color: '#94a3b8', marginLeft: '0.25rem' }}>↕</span>;
        return sortDirection === 'asc' ? 
            <span style={{ color: '#7c3aed', marginLeft: '0.25rem', fontWeight: 'bold' }}>▲</span> : 
            <span style={{ color: '#7c3aed', marginLeft: '0.25rem', fontWeight: 'bold' }}>▼</span>;
    };

    // Student Leaderboard Sorting for Current Selected Class
    const currentSelectedClassData = useMemo(() => {
        if (!studentAnalytics?.classes || !selectedClassFilter) return null;
        return studentAnalytics.classes.find(c => c.className === selectedClassFilter) || null;
    }, [studentAnalytics?.classes, selectedClassFilter]);

    const sortedClassStudents = useMemo(() => {
        if (!currentSelectedClassData?.students) return [];
        let list = [...currentSelectedClassData.students];
        if (studentSearchFilter.trim()) {
            const q = studentSearchFilter.toLowerCase().trim();
            list = list.filter(s => s.name.toLowerCase().includes(q) || (s.rollNo && s.rollNo.toLowerCase().includes(q)));
        }
        return list.sort((a, b) => {
            let valA: any = a[rankSortField as keyof ClassStudentAnalytics];
            let valB: any = b[rankSortField as keyof ClassStudentAnalytics];

            if (rankSortField === 'rank') {
                valA = a.rank ?? 999999;
                valB = b.rank ?? 999999;
            } else if (rankSortField === 'name') {
                valA = (a.name || '').toLowerCase();
                valB = (b.name || '').toLowerCase();
            } else if (typeof valA === 'number' && typeof valB === 'number') {
                // numbers
            } else {
                valA = String(valA || '').toLowerCase();
                valB = String(valB || '').toLowerCase();
            }

            if (valA < valB) return rankSortDirection === 'asc' ? -1 : 1;
            if (valA > valB) return rankSortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }, [currentSelectedClassData?.students, studentSearchFilter, rankSortField, rankSortDirection]);

    const handleRankSort = (field: string) => {
        if (rankSortField === field) {
            setRankSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setRankSortField(field);
            setRankSortDirection(field === 'rank' || field === 'name' ? 'asc' : 'desc');
        }
    };

    const getRankSortIcon = (field: string) => {
        if (rankSortField !== field) return <span style={{ color: '#94a3b8', marginLeft: '0.25rem' }}>↕</span>;
        return rankSortDirection === 'asc' ? 
            <span style={{ color: '#7c3aed', marginLeft: '0.25rem', fontWeight: 'bold' }}>▲</span> : 
            <span style={{ color: '#7c3aed', marginLeft: '0.25rem', fontWeight: 'bold' }}>▼</span>;
    };

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        } else if (status === 'authenticated' && session?.user?.role !== 'admin') {
            router.push('/dashboard');
        }
    }, [status, session, router]);

    const fetchAnalytics = useCallback(async (period?: number, fromDate?: string, toDate?: string) => {
        setAnalyticsLoading(true);
        try {
            const params = new URLSearchParams();
            if (period !== undefined) params.append('period', period.toString());
            if (fromDate) params.append('from', fromDate);
            if (toDate) params.append('to', toDate);

            const url = `/api/analytics/stats?${params.toString()}`;
            const res = await fetch(url);
            const data = await res.json();
            setAnalyticsStats(data);
        } catch (e) {
            console.error(e);
        } finally {
            setAnalyticsLoading(false);
        }
    }, []);

    const fetchFeedback = useCallback(async () => {
        try {
            const res = await fetch('/api/feedback');
            const data = await res.json();
            if (Array.isArray(data)) setFeedbackList(data);
        } catch (e) {
            console.error(e);
        }
    }, []);

    const fetchStudentAnalytics = useCallback(async (teacherParam?: string) => {
        setStudentAnalyticsLoading(true);
        try {
            const t = teacherParam !== undefined ? teacherParam : selectedTeacherFilter;
            const url = t ? `/api/admin/student-analytics?teacher=${encodeURIComponent(t)}` : '/api/admin/student-analytics';
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                setStudentAnalytics(data);
            } else {
                toast.error(data.error || 'Failed to load student analytics');
            }
        } catch (e) {
            console.error(e);
            toast.error('Error loading student analytics');
        } finally {
            setStudentAnalyticsLoading(false);
        }
    }, [selectedTeacherFilter]);

    const handleExportStudentAnalyticsExcel = () => {
        if (!studentAnalytics) return;
        try {
            const wb = xlsx.utils.book_new();

            // Sheet 1: Class Summaries
            const classSummariesData = [
                ['Class Name', 'Total Students', 'Active Students', 'Total Tests', 'Class Average (%)', 'Attendance Rate (%)', 'Class Topper', 'Topper Avg (%)', 'Distinction (>=80%)', 'First Class (60-79%)', 'Second Class (40-59%)', 'Needs Attention (<40%)'],
                ...studentAnalytics.classes.map(c => [
                    c.displayName,
                    c.totalStudents,
                    c.activeStudents,
                    c.totalTests,
                    `${c.classAverage}%`,
                    `${c.attendanceRate}%`,
                    c.topper?.name || '—',
                    c.topper ? `${c.topper.averagePercentage}%` : '—',
                    c.gradeDistribution.distinction,
                    c.gradeDistribution.firstClass,
                    c.gradeDistribution.secondClass,
                    c.gradeDistribution.needsAttention
                ])
            ];
            const wsClasses = xlsx.utils.aoa_to_sheet(classSummariesData);
            xlsx.utils.book_append_sheet(wb, wsClasses, 'Class_Summaries');

            // Sheet 2: Student Rankings
            const studentRankingsData = [
                ['Class', 'Rank', 'Student Name', 'Roll No', 'Status', 'Tests Taken', 'Total Tests', 'Attendance (%)', 'Overall Average (%)']
            ];
            studentAnalytics.classes.forEach(c => {
                c.students.forEach(st => {
                    studentRankingsData.push([
                        c.displayName,
                        st.rank !== null ? String(st.rank) : '—',
                        st.name,
                        st.rollNo || '—',
                        st.status,
                        String(st.testsTaken),
                        String(st.totalTests),
                        `${st.attendancePercentage}%`,
                        `${st.averagePercentage}%`
                    ]);
                });
            });
            const wsStudents = xlsx.utils.aoa_to_sheet(studentRankingsData);
            xlsx.utils.book_append_sheet(wb, wsStudents, 'Student_Rankings');

            // Sheet 3: Subject Breakdown
            const subjectBreakdownData = [
                ['Class', 'Subject', 'Tests Conducted', 'Subject Average (%)', 'Subject Topper', 'Topper Score (%)']
            ];
            studentAnalytics.classes.forEach(c => {
                c.subjects.forEach(sub => {
                    subjectBreakdownData.push([
                        c.displayName,
                        sub.subjectName,
                        String(sub.testCount),
                        `${sub.averagePercentage}%`,
                        sub.topperName || '—',
                        `${sub.topperPercentage}%`
                    ]);
                });
            });
            const wsSubjects = xlsx.utils.aoa_to_sheet(subjectBreakdownData);
            xlsx.utils.book_append_sheet(wb, wsSubjects, 'Subject_Summaries');

            const todayStr = new Date().toISOString().split('T')[0];
            const teacherPrefix = selectedTeacherFilter ? `Teacher_${selectedTeacherFilter.replace(/\s+/g, '_')}_` : '';
            xlsx.writeFile(wb, `${teacherPrefix}SRSMA_Student_Analytics_Summary_${todayStr}.xlsx`);
            toast.success('Excel summary downloaded successfully');
        } catch (err) {
            console.error(err);
            toast.error('Failed to export Excel summary');
        }
    };

    const executeDeleteFeedback = async () => {
        if (!feedbackToDelete) return;
        try {
            const res = await fetch(`/api/feedback?id=${feedbackToDelete}`, { method: 'DELETE' });
            const result = await res.json();
            if (result.success) {
                toast.success('Feedback deleted');
                fetchFeedback();
            } else {
                toast.error(result.error || 'Failed to delete feedback');
            }
        } catch {
            toast.error('Error deleting feedback');
        } finally {
            setFeedbackToDelete(null);
        }
    };

    const handleStudentNameClick = async (username: string, displayName: string) => {
        setSelectedLoginsStudent({ username, displayName });
        setStudentLoginsDetail([]);
        setLoginsDetailLoading(true);

        try {
            const params = new URLSearchParams();
            params.append('username', username);
            if (analyticsFilterType === 'days' && activePeriod !== undefined) {
                params.append('period', activePeriod.toString());
            } else if (analyticsFilterType === 'custom') {
                if (customDateFrom) params.append('from', customDateFrom);
                if (customDateTo) params.append('to', customDateTo);
            }

            const url = `/api/analytics/user-logins?${params.toString()}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.success && Array.isArray(data.logs)) {
                setStudentLoginsDetail(data.logs);
            } else {
                toast.error(data.error || 'Failed to fetch login logs');
            }
        } catch (err) {
            toast.error('Error fetching login logs');
        } finally {
            setLoginsDetailLoading(false);
        }
    };

    const fetchTeacherLogs = useCallback(async (
        teacherVal?: string,
        actionVal?: string,
        classVal?: string,
        searchVal?: string,
        daysVal?: number,
        fromVal?: string,
        toVal?: string
    ) => {
        setTeacherLogsLoading(true);
        try {
            const params = new URLSearchParams();
            const teacherToUse = teacherVal !== undefined ? teacherVal : teacherFilter;
            const actionToUse = actionVal !== undefined ? actionVal : actionFilter;
            const classToUse = classVal !== undefined ? classVal : classFilter;
            const searchToUse = searchVal !== undefined ? searchVal : searchFilter;

            if (teacherToUse) params.append('teacher', teacherToUse);
            if (actionToUse) params.append('action', actionToUse);
            if (classToUse) params.append('class', classToUse);
            if (searchToUse) params.append('search', searchToUse);

            if (teacherLogDateType === 'days') {
                const daysToUse = daysVal !== undefined ? daysVal : teacherLogDays;
                if (daysToUse !== undefined) params.append('days', daysToUse.toString());
            } else if (teacherLogDateType === 'custom') {
                const fromToUse = fromVal !== undefined ? fromVal : teacherLogCustomFrom;
                const toToUse = toVal !== undefined ? toVal : teacherLogCustomTo;
                if (fromToUse) params.append('from', fromToUse);
                if (toToUse) params.append('to', toToUse);
            }

            const res = await fetch(`/api/admin/teacher-logs?${params.toString()}`);
            const data = await res.json();
            if (data.success) {
                setTeacherLogs(data.logs || []);
                setTeacherLogsTotal(data.total || 0);
                setTeacherLogsTodayCount(data.todayCount || 0);
                setTeacherStats(data.teacherStats || []);
                setAvailableTeachers(data.availableTeachers || []);
                setAvailableClasses(data.availableClasses || []);
                setAvailableActions(data.availableActions || []);
            } else {
                toast.error(data.error || 'Failed to fetch teacher logs');
            }
        } catch (err) {
            console.error(err);
            toast.error('Error loading teacher logs');
        } finally {
            setTeacherLogsLoading(false);
        }
    }, [teacherFilter, actionFilter, classFilter, searchFilter, teacherLogDateType, teacherLogDays, teacherLogCustomFrom, teacherLogCustomTo]);

    const executeDeleteLog = async () => {
        if (!logToDelete) return;
        try {
            const res = await fetch(`/api/admin/teacher-logs?id=${logToDelete}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                toast.success('Log entry deleted');
                fetchTeacherLogs();
            } else {
                toast.error(data.error || 'Failed to delete log');
            }
        } catch {
            toast.error('Error deleting log');
        } finally {
            setLogToDelete(null);
        }
    };

    useEffect(() => {
        if (activeTab === 'analytics') {
            fetchAnalytics(activePeriod);
            fetchFeedback();
        } else if (activeTab === 'teacherLogs') {
            fetchTeacherLogs();
        } else if (activeTab === 'studentAnalytics') {
            fetchStudentAnalytics();
        }
    }, [activeTab, activePeriod, fetchAnalytics, fetchFeedback, fetchTeacherLogs, fetchStudentAnalytics]);


    if (status === 'loading') return <div>Loading...</div>;
    if (!session) return null;

    return (
        <>
            <Header />
            <main className="container" style={{ paddingBottom: '3rem' }}>
                <h2 className="text-xl font-bold mb-4" style={{ fontFamily: 'Outfit, sans-serif' }}>Admin Panel</h2>

                {/* Tabs selection */}
                <div className="tabs" style={{ marginBottom: '1.5rem' }}>
                    <button
                        onClick={() => setActiveTab('analytics')}
                        className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
                    >
                        📊 User Analytics
                    </button>
                    <button
                        onClick={() => setActiveTab('studentAnalytics')}
                        className={`tab-btn ${activeTab === 'studentAnalytics' ? 'active' : ''}`}
                    >
                        🎓 Student Analytics
                    </button>
                    <button
                        onClick={() => setActiveTab('teacherLogs')}
                        className={`tab-btn ${activeTab === 'teacherLogs' ? 'active' : ''}`}
                    >
                        📝 Teachers' Log
                    </button>
                    <button
                        onClick={() => setActiveTab('system')}
                        className={`tab-btn ${activeTab === 'system' ? 'active' : ''}`}
                    >
                        ⚙️ System Overview
                    </button>
                </div>



                {/* ── SYSTEM VIEW ── */}
                {activeTab === 'system' && (
                    <div className="dashboard-grid">
                        <div className="card">
                            <h3 className="card-title">System Status</h3>
                            <div className="flex gap-4 items-center">
                                <div className="p-4 bg-green-100 rounded text-green-800">
                                    <span className="block text-2xl font-bold">Online</span>
                                    <span className="text-sm">System Operational</span>
                                </div>
                            </div>
                        </div>

                        <div className="card">
                            <h3 className="card-title">Data Management</h3>
                            <p className="mb-4 text-sm text-muted">Data is synced automatically from the Excel source files on every request.</p>
                            <button
                                className="btn btn-secondary"
                                onClick={() => window.location.reload()}
                            >
                                Verify Data Sync
                            </button>
                        </div>

                        <div className="card">
                            <h3 className="card-title">User Management</h3>
                            <p className="text-sm text-muted">User accounts are managed via the database. Teachers can manage students from the Class Manager tab.</p>
                        </div>
                    </div>
                )}

                {/* ── ANALYTICS VIEW ── */}
                {activeTab === 'analytics' && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        {/* Global Date Filter */}
                        <div className="card" style={{ padding: '1rem 1.5rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <label style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>Date Range:</label>
                                <select
                                    value={analyticsFilterType === 'days' ? (activePeriod ?? '') : 'custom'}
                                    onChange={e => {
                                        const val = e.target.value;
                                        if (val === 'custom') {
                                            setAnalyticsFilterType('custom');
                                        } else {
                                            setAnalyticsFilterType('days');
                                            const v = val === '' ? undefined : Number(val);
                                            setActivePeriod(v);
                                            fetchAnalytics(v, undefined, undefined);
                                        }
                                    }}
                                    style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.4rem 0.5rem', outline: 'none', cursor: 'pointer', color: '#334155' }}
                                >
                                    <option value="7">Last 7 days</option>
                                    <option value="30">Last 30 days</option>
                                    <option value="90">Last 90 days</option>
                                    <option value="">All time</option>
                                    <option value="custom">Custom Range</option>
                                </select>
                            </div>

                            {analyticsFilterType === 'custom' && (
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <input
                                        type="date"
                                        value={customDateFrom}
                                        onChange={e => setCustomDateFrom(e.target.value)}
                                        style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', outline: 'none', color: '#334155' }}
                                    />
                                    <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>to</span>
                                    <input
                                        type="date"
                                        value={customDateTo}
                                        onChange={e => setCustomDateTo(e.target.value)}
                                        style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', outline: 'none', color: '#334155' }}
                                    />
                                    <button
                                        onClick={() => fetchAnalytics(undefined, customDateFrom, customDateTo)}
                                        disabled={!customDateFrom || !customDateTo}
                                        style={{ background: (!customDateFrom || !customDateTo) ? '#94a3b8' : '#10b981', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.45rem 1.25rem', fontSize: '0.85rem', cursor: (!customDateFrom || !customDateTo) ? 'not-allowed' : 'pointer', fontWeight: 600, transition: 'background 0.2s' }}
                                    >
                                        Apply
                                    </button>
                                </div>
                            )}
                        </div>

                        {analyticsLoading ? (
                            <div className="card" style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>Loading analytics…</div>
                        ) : (
                            <>
                                {/* KPI Cards */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #1a365d' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Logins Today</p>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#1a365d', margin: 0 }}>{analyticsStats?.todayLogins ?? '—'}</p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #7c3aed' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Logged in Users in Range</p>
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#7c3aed', margin: 0 }}>{analyticsStats?.activeUsers ?? '—'}</p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Total Users</p>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#10b981', margin: 0 }}>{analyticsStats?.totalUsers ?? '—'}</p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #f59e0b' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Mobile Users %</p>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#f59e0b', margin: 0 }}>
                                            {analyticsStats?.deviceBreakdown?.length
                                                ? (() => {
                                                    const total = analyticsStats.deviceBreakdown.reduce((a: number, d: any) => a + Number(d.count), 0);
                                                    const mobile = Number(analyticsStats.deviceBreakdown.find((d: any) => d.device_type === 'Mobile')?.count ?? 0);
                                                    return total > 0 ? `${Math.round((mobile / total) * 100)}%` : '0%';
                                                })()
                                                : '—'}
                                        </p>
                                    </div>
                                </div>

                                {/* Charts row */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                    <div className="card">
                                        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Device Breakdown</h3>
                                        {(analyticsStats?.deviceBreakdown?.length ?? 0) > 0 ? (
                                            <div style={{ height: 200 }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={analyticsStats!.deviceBreakdown.map(d => ({ name: d.device_type, Logins: Number(d.count) }))} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} allowDecimals={false} />
                                                        <Tooltip contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '0.85rem' }} />
                                                        <Bar dataKey="Logins" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        ) : <p style={{ color: '#94a3b8', textAlign: 'center', padding: '2rem 0' }}>No data yet</p>}
                                    </div>
                                    <div className="card">
                                        <h3 className="card-title" style={{ marginBottom: '1rem' }}>Browser Distribution</h3>
                                        {(analyticsStats?.browserBreakdown?.length ?? 0) > 0 ? (
                                            <div style={{ height: 200 }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={analyticsStats!.browserBreakdown.map(d => ({ name: d.browser, Logins: Number(d.count) }))} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} allowDecimals={false} />
                                                        <Tooltip contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '0.85rem' }} />
                                                        <Bar dataKey="Logins" fill="#10b981" radius={[4, 4, 0, 0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        ) : <p style={{ color: '#94a3b8', textAlign: 'center', padding: '2rem 0' }}>No data yet</p>}
                                    </div>
                                </div>

                                {/* Login Trend */}
                                <div className="card" style={{ marginBottom: '1.5rem' }}>
                                    <h3 className="card-title" style={{ marginBottom: '1rem' }}>Login Trend (Last 30 Days)</h3>
                                    {(analyticsStats?.loginTrend?.length ?? 0) > 0 ? (
                                        <div style={{ height: 220 }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <LineChart
                                                    data={analyticsStats!.loginTrend.map((d: any) => ({ date: new Date(d.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' }), Logins: Number(d.count) }))}
                                                    margin={{ top: 10, right: 20, left: 0, bottom: 30 }}
                                                >
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b', dy: 12 }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} angle={-35} textAnchor="end" />
                                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} allowDecimals={false} />
                                                    <Tooltip contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '0.85rem' }} />
                                                    <Line type="monotone" dataKey="Logins" stroke="#1a365d" strokeWidth={3} dot={{ r: 4, fill: '#1a365d' }} activeDot={{ r: 6 }} />
                                                </LineChart>
                                            </ResponsiveContainer>
                                        </div>
                                    ) : <p style={{ color: '#94a3b8', textAlign: 'center', padding: '2rem 0' }}>No login data in the last 30 days</p>}
                                </div>

                                {/* Feedback Section */}
                                <div className="card" style={{ marginBottom: '1.5rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                                        <h3 className="card-title" style={{ margin: 0 }}>Parent Feedback</h3>
                                        <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{feedbackList.length} submission{feedbackList.length !== 1 ? 's' : ''}</span>
                                    </div>
                                    {feedbackList.length === 0 ? (
                                        <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', border: '2px dashed #f1f5f9', borderRadius: '0.5rem' }}>No feedback submitted yet.</div>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                            {feedbackList.map((fb: any) => (
                                                <div key={fb.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1.25rem', backgroundColor: '#fafafa' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                        <div>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                                <span style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{fb.parent_name || 'Anonymous'}</span>
                                                                {fb.student_name && (
                                                                    <span style={{ fontSize: '0.8rem', color: '#7c3aed', backgroundColor: '#f3f0ff', padding: '0.15rem 0.5rem', borderRadius: '1rem', fontWeight: 600 }}>
                                                                        👤 {fb.student_name}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                                                                {new Date(fb.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                            </p>
                                                        </div>
                                                        <button
                                                            onClick={() => setFeedbackToDelete(fb.id)}
                                                            style={{ padding: '0.3rem 0.6rem', border: '1px solid #fee2e2', borderRadius: '0.4rem', background: '#fef2f2', color: '#ef4444', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                                                            title="Delete feedback"
                                                        >
                                                            🗑️ Delete
                                                        </button>
                                                    </div>
                                                    <p style={{ margin: '0 0 0.75rem', color: '#334155', fontSize: '0.9rem', lineHeight: 1.6 }}>{fb.message}</p>
                                                    {fb.teacher_reply ? (
                                                        <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '0.5rem', padding: '0.75rem 1rem' }}>
                                                            <p style={{ margin: '0 0 0.25rem', fontSize: '0.8rem', fontWeight: 700, color: '#166534' }}>✅ Teacher Reply</p>
                                                            <p style={{ margin: 0, fontSize: '0.88rem', color: '#166534' }}>{fb.teacher_reply}</p>
                                                        </div>
                                                    ) : replyingToId === fb.id ? (
                                                        <div style={{ marginTop: '0.75rem' }}>
                                                            <textarea
                                                                value={replyDraft}
                                                                onChange={e => setReplyDraft(e.target.value)}
                                                                placeholder="Type your reply..."
                                                                rows={3}
                                                                style={{ width: '100%', padding: '0.65rem 0.85rem', border: '1.5px solid #7c3aed', borderRadius: '0.5rem', fontSize: '0.9rem', outline: 'none', fontFamily: 'Inter, sans-serif', resize: 'vertical', boxSizing: 'border-box' }}
                                                            />
                                                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', justifyContent: 'flex-end' }}>
                                                                <button onClick={() => { setReplyingToId(null); setReplyDraft(''); }} style={{ padding: '0.4rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', background: '#fff', cursor: 'pointer', color: '#64748b', fontSize: '0.85rem' }}>Cancel</button>
                                                                <button
                                                                    disabled={isSavingReply || !replyDraft.trim()}
                                                                    onClick={async () => {
                                                                        if (!replyDraft.trim()) return;
                                                                        setIsSavingReply(true);
                                                                        try {
                                                                            const res = await fetch('/api/feedback', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: fb.id, reply: replyDraft.trim() }) });
                                                                            const result = await res.json();
                                                                            if (result.success) { toast.success('Reply saved'); setReplyingToId(null); setReplyDraft(''); await fetchFeedback(); }
                                                                            else toast.error('Failed to save reply');
                                                                        } catch { toast.error('Error saving reply'); }
                                                                        finally { setIsSavingReply(false); }
                                                                    }}
                                                                    style={{ padding: '0.4rem 1rem', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.4rem', cursor: isSavingReply || !replyDraft.trim() ? 'not-allowed' : 'pointer', fontSize: '0.85rem', fontWeight: 600, opacity: isSavingReply || !replyDraft.trim() ? 0.6 : 1 }}
                                                                >
                                                                    {isSavingReply ? 'Saving…' : 'Send Reply'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            onClick={() => { setReplyingToId(fb.id); setReplyDraft(''); }}
                                                            style={{ marginTop: '0.5rem', padding: '0.35rem 0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', background: '#fff', color: '#7c3aed', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}
                                                        >
                                                            💬 Reply
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Last Login Table */}
                                <div className="card">
                                    <h3 className="card-title" style={{ marginBottom: '1rem' }}>Student Logins</h3>
                                    {(analyticsStats?.lastLogins?.length ?? 0) > 0 ? (
                                        <div style={{ overflowX: 'auto' }}>
                                            <table className="data-table" style={{ width: '100%' }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b' }}>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'left', userSelect: 'none' }}
                                                            onClick={() => handleSort('username')}
                                                        >
                                                            Username {getSortIcon('username')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'left', userSelect: 'none' }}
                                                            onClick={() => handleSort('name')}
                                                        >
                                                            Name {getSortIcon('name')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'center', userSelect: 'none' }}
                                                            onClick={() => handleSort('login_count')}
                                                        >
                                                            Logins (Frequency) {getSortIcon('login_count')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'center', userSelect: 'none' }}
                                                            onClick={() => handleSort('device_type')}
                                                        >
                                                            Latest Device {getSortIcon('device_type')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'center', userSelect: 'none' }}
                                                            onClick={() => handleSort('browser')}
                                                        >
                                                            Latest Browser {getSortIcon('browser')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'center', userSelect: 'none' }}
                                                            onClick={() => handleSort('os')}
                                                        >
                                                            Latest OS {getSortIcon('os')}
                                                        </th>
                                                        <th 
                                                            style={{ padding: '0.75rem 1rem', textAlign: 'right', userSelect: 'none' }}
                                                            onClick={() => handleSort('login_time')}
                                                        >
                                                            Last Login Time {getSortIcon('login_time')}
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {sortedLogins.map((u: any, idx: number) => (
                                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                                            <td style={{ padding: '0.75rem 1rem', fontWeight: 500, color: '#1e293b', fontSize: '0.88rem' }}>{u.username}</td>
                                                            <td
                                                                style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#7c3aed', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.88rem' }}
                                                                onClick={() => handleStudentNameClick(u.username, u.name || u.username)}
                                                            >
                                                                {u.name || u.username}
                                                            </td>
                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: '#1e293b', fontSize: '0.88rem' }}>
                                                                {Number(u.login_count || 0)}
                                                            </td>
                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                                                                {u.device_type === 'Mobile' ? '📱' : u.device_type === 'Tablet' ? '📟' : '🖥️'} {u.device_type || '—'}
                                                            </td>
                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>{u.browser || '—'}</td>
                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>{u.os || '—'}</td>
                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#94a3b8', fontSize: '0.82rem' }}>
                                                                {new Date(u.login_time).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', border: '2px dashed #f1f5f9', borderRadius: '0.5rem' }}>
                                            No login records yet. Records appear after users log in.
                                        </div>
                                    )}
                                </div>

                                {/* ── NEVER LOGGED IN ── */}
                                <div className="card">
                                    <div
                                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
                                        onClick={() => setNeverLoggedInOpen(o => !o)}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#fff7ed', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                <span style={{ fontSize: '1.1rem' }}>🔕</span>
                                            </div>
                                            <div>
                                                <h3 className="card-title" style={{ margin: 0, fontSize: '0.95rem' }}>Never Logged In</h3>
                                                <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                                                    {analyticsStats?.neverLoggedIn?.length ?? 0} student{(analyticsStats?.neverLoggedIn?.length ?? 0) !== 1 ? 's' : ''} have not logged in yet
                                                </p>
                                            </div>
                                        </div>
                                        <span style={{ fontSize: '0.85rem', color: '#94a3b8', transition: 'transform 0.2s', transform: neverLoggedInOpen ? 'rotate(180deg)' : 'none' }}>▼</span>
                                    </div>

                                    {neverLoggedInOpen && (
                                        <div style={{ marginTop: '1.25rem' }}>
                                            {(analyticsStats?.neverLoggedIn?.length ?? 0) === 0 ? (
                                                <div style={{ textAlign: 'center', padding: '1.5rem', color: '#10b981', background: '#f0fdf4', borderRadius: '0.5rem', border: '1px solid #bbf7d0', fontSize: '0.88rem', fontWeight: 600 }}>
                                                    ✅ All students have logged in at least once!
                                                </div>
                                            ) : (
                                                <div style={{ overflowX: 'auto' }}>
                                                    <table className="data-table" style={{ width: '100%' }}>
                                                        <thead>
                                                            <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#fff7ed' }}>
                                                                <th style={{ padding: '0.65rem 1rem', textAlign: 'left', fontSize: '0.78rem', color: '#92400e', fontWeight: 700 }}>Name</th>
                                                                <th style={{ padding: '0.65rem 1rem', textAlign: 'left', fontSize: '0.78rem', color: '#92400e', fontWeight: 700 }}>Username / Roll</th>
                                                                <th style={{ padding: '0.65rem 1rem', textAlign: 'left', fontSize: '0.78rem', color: '#92400e', fontWeight: 700 }}>Class</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {analyticsStats!.neverLoggedIn!.map((s, idx) => (
                                                                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#fffbf5' }}>
                                                                    <td style={{ padding: '0.65rem 1rem', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b' }}>{s.name}</td>
                                                                    <td style={{ padding: '0.65rem 1rem', fontSize: '0.85rem', color: '#64748b' }}>{s.username || '—'}</td>
                                                                    <td style={{ padding: '0.65rem 1rem', fontSize: '0.85rem', color: '#64748b' }}>{s.class || '—'}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                )}


                {/* ── STUDENT ANALYTICS VIEW ── */}

                {activeTab === 'studentAnalytics' && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        {/* Control Bar: Teacher Filter, Class Filter, Search, Export, Refresh */}
                        <div className="card" style={{ padding: '1rem 1.5rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', flex: 1 }}>
                                {/* Teacher Filter */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                        👨‍🏫 Teacher:
                                    </label>
                                    <select
                                        value={selectedTeacherFilter}
                                        onChange={e => {
                                            const t = e.target.value;
                                            setSelectedTeacherFilter(t);
                                            setSelectedClassFilter('');
                                            fetchStudentAnalytics(t);
                                        }}
                                        style={{
                                            fontSize: '0.85rem',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: '0.4rem',
                                            padding: '0.45rem 0.75rem',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            color: '#1e293b',
                                            fontWeight: 600,
                                            backgroundColor: selectedTeacherFilter ? '#f5f3ff' : '#f8fafc'
                                        }}
                                    >
                                        <option value="">All Institute (All Teachers)</option>
                                        {availableTeachers.map(t => (
                                            <option key={t} value={t}>{t}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Class Filter */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                        <Filter size={15} color="#7c3aed" /> Class:
                                    </label>
                                    <select
                                        value={selectedClassFilter}
                                        onChange={e => {
                                            setSelectedClassFilter(e.target.value);
                                            setStudentSearchFilter('');
                                        }}
                                        style={{
                                            fontSize: '0.85rem',
                                            border: '1px solid #e2e8f0',
                                            borderRadius: '0.4rem',
                                            padding: '0.45rem 0.75rem',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            color: '#1e293b',
                                            fontWeight: 600,
                                            backgroundColor: '#f8fafc'
                                        }}
                                    >
                                        <option value="">All Assigned Classes ({studentAnalytics?.classes?.length || 0})</option>
                                        {studentAnalytics?.classes?.map(c => (
                                            <option key={c.className} value={c.className}>
                                                {c.displayName} ({c.activeStudents} students)
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Student Search */}
                                <div style={{ minWidth: '220px', flex: 1, maxWidth: '360px' }}>
                                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                        <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '0.75rem' }} />
                                        <input
                                            type="text"
                                            value={studentSearchFilter}
                                            onChange={e => setStudentSearchFilter(e.target.value)}
                                            placeholder="Search student by name or roll..."
                                            style={{
                                                width: '100%',
                                                fontSize: '0.85rem',
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '0.4rem',
                                                padding: '0.45rem 0.75rem 0.45rem 2.2rem',
                                                outline: 'none',
                                                color: '#1e293b',
                                                backgroundColor: '#fff'
                                            }}
                                        />
                                        {studentSearchFilter && (
                                            <button
                                                onClick={() => setStudentSearchFilter('')}
                                                style={{ position: 'absolute', right: '0.5rem', background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '0.8rem' }}
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                <button
                                    onClick={handleExportStudentAnalyticsExcel}
                                    disabled={studentAnalyticsLoading || !studentAnalytics}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        padding: '0.45rem 1rem',
                                        backgroundColor: '#10b981',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '0.4rem',
                                        fontSize: '0.85rem',
                                        fontWeight: 600,
                                        cursor: (studentAnalyticsLoading || !studentAnalytics) ? 'not-allowed' : 'pointer',
                                        transition: 'background 0.2s',
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                                    }}
                                >
                                    <Download size={15} /> Export Summary (Excel)
                                </button>
                                <button
                                    onClick={() => fetchStudentAnalytics()}
                                    disabled={studentAnalyticsLoading}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        padding: '0.45rem 0.9rem',
                                        backgroundColor: '#f1f5f9',
                                        color: '#334155',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '0.4rem',
                                        fontSize: '0.85rem',
                                        fontWeight: 600,
                                        cursor: studentAnalyticsLoading ? 'not-allowed' : 'pointer',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    <RefreshCw size={14} className={studentAnalyticsLoading ? 'animate-spin' : ''} /> Refresh
                                </button>
                            </div>
                        </div>

                        {/* Active Teacher Filter Banner */}
                        {selectedTeacherFilter && (
                            <div style={{
                                backgroundColor: '#f5f3ff',
                                border: '1px solid #ddd6fe',
                                padding: '0.75rem 1.25rem',
                                borderRadius: '0.6rem',
                                marginBottom: '1.5rem',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '0.5rem'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontSize: '1.1rem' }}>👨‍🏫</span>
                                    <span style={{ fontSize: '0.9rem', color: '#5b21b6', fontWeight: 600 }}>
                                        Showing Student Analytics for Teacher: <strong style={{ color: '#7c3aed', textDecoration: 'underline' }}>{selectedTeacherFilter}</strong>
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedTeacherFilter('');
                                        setSelectedClassFilter('');
                                        fetchStudentAnalytics('');
                                    }}
                                    style={{
                                        backgroundColor: '#fff',
                                        border: '1px solid #c4b5fd',
                                        color: '#6d28d9',
                                        padding: '0.3rem 0.75rem',
                                        borderRadius: '0.4rem',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                                    }}
                                >
                                    ✕ Clear Filter / View All Institute
                                </button>
                            </div>
                        )}

                        {studentAnalyticsLoading ? (
                            <div className="card" style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                                <p style={{ fontSize: '1rem', fontWeight: 600, color: '#475569', margin: '0 0 0.25rem' }}>Loading Student Analytics...</p>
                                <p style={{ fontSize: '0.85rem', margin: 0 }}>Aggregating summary data, class averages, and test metrics.</p>
                            </div>
                        ) : !studentAnalytics ? (
                            <div className="card" style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                                <p>No student analytics data available.</p>
                            </div>
                        ) : (
                            <>
                                {/* ── Global KPI Cards ── */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #1a365d' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Total Active Students</p>
                                            <Users size={18} color="#1a365d" />
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#1a365d', margin: 0 }}>
                                            {studentAnalytics.totalStudents}
                                        </p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #7c3aed' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Active Classes</p>
                                            <GraduationCap size={18} color="#7c3aed" />
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#7c3aed', margin: 0 }}>
                                            {studentAnalytics.totalClasses}
                                        </p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #0284c7' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Total Tests Conducted</p>
                                            <BookOpen size={18} color="#0284c7" />
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#0284c7', margin: 0 }}>
                                            {studentAnalytics.totalTests}
                                        </p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Overall Academic Avg</p>
                                            <TrendingUp size={18} color="#10b981" />
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#10b981', margin: 0 }}>
                                            {studentAnalytics.overallAverage}%
                                        </p>
                                    </div>
                                    <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #f59e0b' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Overall Attendance Rate</p>
                                            <Award size={18} color="#f59e0b" />
                                        </div>
                                        <p style={{ fontSize: '2rem', fontWeight: 700, color: '#f59e0b', margin: 0 }}>
                                            {studentAnalytics.overallAttendanceRate}%
                                        </p>
                                    </div>
                                </div>

                                {/* ── Visual Analytics Charts Row ── */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                    {/* Chart 1: Interactive Class Comparison Chart */}
                                    <div className="card">
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                            <div>
                                                <h3 className="card-title" style={{ margin: 0 }}>Class Performance Comparison</h3>
                                                <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                                                    💡 Click on any bar to filter and focus on that class
                                                </p>
                                            </div>
                                            {/* Interactive Metric Switcher Buttons */}
                                            <div style={{ display: 'flex', background: '#f1f5f9', padding: '0.2rem', borderRadius: '0.4rem', gap: '0.2rem' }}>
                                                <button
                                                    onClick={() => setActiveChartMetric('average')}
                                                    style={{
                                                        padding: '0.25rem 0.55rem',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 600,
                                                        border: 'none',
                                                        borderRadius: '0.3rem',
                                                        cursor: 'pointer',
                                                        background: activeChartMetric === 'average' ? '#fff' : 'transparent',
                                                        color: activeChartMetric === 'average' ? '#1e293b' : '#64748b',
                                                        boxShadow: activeChartMetric === 'average' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                                                    }}
                                                >
                                                    Avg (%)
                                                </button>
                                                <button
                                                    onClick={() => setActiveChartMetric('attendance')}
                                                    style={{
                                                        padding: '0.25rem 0.55rem',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 600,
                                                        border: 'none',
                                                        borderRadius: '0.3rem',
                                                        cursor: 'pointer',
                                                        background: activeChartMetric === 'attendance' ? '#fff' : 'transparent',
                                                        color: activeChartMetric === 'attendance' ? '#1e293b' : '#64748b',
                                                        boxShadow: activeChartMetric === 'attendance' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                                                    }}
                                                >
                                                    Attendance (%)
                                                </button>
                                                <button
                                                    onClick={() => setActiveChartMetric('tests')}
                                                    style={{
                                                        padding: '0.25rem 0.55rem',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 600,
                                                        border: 'none',
                                                        borderRadius: '0.3rem',
                                                        cursor: 'pointer',
                                                        background: activeChartMetric === 'tests' ? '#fff' : 'transparent',
                                                        color: activeChartMetric === 'tests' ? '#1e293b' : '#64748b',
                                                        boxShadow: activeChartMetric === 'tests' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                                                    }}
                                                >
                                                    Tests Count
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{ height: 230 }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart
                                                    data={studentAnalytics.classAveragesComparison.map(c => ({
                                                        name: c.displayName,
                                                        className: c.className,
                                                        value: activeChartMetric === 'average'
                                                            ? c.averagePercentage
                                                            : activeChartMetric === 'attendance'
                                                            ? c.attendanceRate
                                                            : c.totalTests,
                                                        average: c.averagePercentage,
                                                        attendance: c.attendanceRate,
                                                        tests: c.totalTests,
                                                        topper: c.topperName,
                                                        topperScore: c.topperPercentage
                                                    }))}
                                                    margin={{ top: 10, right: 10, left: -10, bottom: 5 }}
                                                    onClick={(data: any) => {
                                                        if (data && data.activePayload && data.activePayload[0]) {
                                                            const rawClass = data.activePayload[0].payload.className;
                                                            setSelectedClassFilter(rawClass);
                                                        }
                                                    }}
                                                >
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                    <Tooltip
                                                        content={({ active, payload }) => {
                                                            if (active && payload && payload.length) {
                                                                const p = payload[0].payload;
                                                                return (
                                                                    <div style={{ background: '#fff', padding: '0.75rem 1rem', borderRadius: '0.5rem', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', fontSize: '0.8rem', border: '1px solid #e2e8f0' }}>
                                                                        <p style={{ fontWeight: 700, margin: '0 0 0.35rem', color: '#1e293b', fontSize: '0.9rem' }}>{p.name}</p>
                                                                        <p style={{ margin: '0.15rem 0', color: '#10b981' }}>Class Average: <strong>{p.average}%</strong></p>
                                                                        <p style={{ margin: '0.15rem 0', color: '#f59e0b' }}>Attendance: <strong>{p.attendance}%</strong></p>
                                                                        <p style={{ margin: '0.15rem 0', color: '#0284c7' }}>Tests Conducted: <strong>{p.tests}</strong></p>
                                                                        {p.topper && p.topper !== '—' && (
                                                                            <p style={{ margin: '0.25rem 0 0', color: '#7c3aed', borderTop: '1px dashed #e2e8f0', paddingTop: '0.25rem' }}>
                                                                                🏆 Topper: <strong>{p.topper} ({p.topperScore}%)</strong>
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar dataKey="value" radius={[4, 4, 0, 0]} cursor="pointer">
                                                        {studentAnalytics.classAveragesComparison.map((entry, index) => {
                                                            let barColor = '#7c3aed';
                                                            if (activeChartMetric === 'average') {
                                                                barColor = entry.averagePercentage >= 70 ? '#10b981' : entry.averagePercentage >= 50 ? '#f59e0b' : '#ef4444';
                                                            } else if (activeChartMetric === 'attendance') {
                                                                barColor = entry.attendanceRate >= 80 ? '#3b82f6' : entry.attendanceRate >= 60 ? '#f59e0b' : '#ef4444';
                                                            } else {
                                                                barColor = '#0284c7';
                                                            }
                                                            if (selectedClassFilter && selectedClassFilter === entry.className) {
                                                                barColor = '#1a365d';
                                                            }
                                                            return <Cell key={`cell-${index}`} fill={barColor} />;
                                                        })}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                    {/* Chart 2: Subject Performance Matrix & Grade Distribution */}
                                    <div className="card">
                                        <h3 className="card-title" style={{ marginBottom: '0.5rem' }}>Subject Performance Matrix</h3>
                                        <p style={{ margin: '0 0 0.75rem', fontSize: '0.75rem', color: '#64748b' }}>
                                            Overall average score per subject across all classes
                                        </p>
                                        <div style={{ height: 140, marginBottom: '1rem' }}>
                                            {studentAnalytics.subjectAveragesComparison.length === 0 ? (
                                                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                                                    No subject test data recorded yet.
                                                </div>
                                            ) : (
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart
                                                        data={studentAnalytics.subjectAveragesComparison.map(s => ({
                                                            name: s.subjectName,
                                                            Average: s.averagePercentage,
                                                            totalTests: s.totalTests,
                                                            color: SUBJECT_COLORS[s.subjectName as keyof typeof SUBJECT_COLORS] || '#64748b'
                                                        }))}
                                                        margin={{ top: 5, right: 10, left: -10, bottom: 5 }}
                                                    >
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                                                        <Tooltip
                                                            contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '0.85rem' }}
                                                            formatter={(value: any) => [`${value}%`, 'Average']}
                                                        />
                                                        <Bar dataKey="Average" radius={[4, 4, 0, 0]}>
                                                            {studentAnalytics.subjectAveragesComparison.map((entry, idx) => (
                                                                <Cell key={`sub-${idx}`} fill={SUBJECT_COLORS[entry.subjectName as keyof typeof SUBJECT_COLORS] || '#64748b'} />
                                                            ))}
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            )}
                                        </div>

                                        {/* Performance Tier Summary */}
                                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
                                                <div style={{ background: '#f3e8ff', padding: '0.4rem', borderRadius: '0.4rem' }}>
                                                    <span style={{ fontSize: '0.7rem', color: '#6b21a8', fontWeight: 600, display: 'block' }}>≥80%</span>
                                                    <strong style={{ fontSize: '1.05rem', color: '#7e22ce' }}>{studentAnalytics.systemGradeDistribution.distinction}</strong>
                                                    <span style={{ fontSize: '0.65rem', color: '#6b21a8', display: 'block' }}>Distinction</span>
                                                </div>
                                                <div style={{ background: '#ecfdf5', padding: '0.4rem', borderRadius: '0.4rem' }}>
                                                    <span style={{ fontSize: '0.7rem', color: '#047857', fontWeight: 600, display: 'block' }}>60-79%</span>
                                                    <strong style={{ fontSize: '1.05rem', color: '#059669' }}>{studentAnalytics.systemGradeDistribution.firstClass}</strong>
                                                    <span style={{ fontSize: '0.65rem', color: '#047857', display: 'block' }}>1st Class</span>
                                                </div>
                                                <div style={{ background: '#fef3c7', padding: '0.4rem', borderRadius: '0.4rem' }}>
                                                    <span style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 600, display: 'block' }}>40-59%</span>
                                                    <strong style={{ fontSize: '1.05rem', color: '#d97706' }}>{studentAnalytics.systemGradeDistribution.secondClass}</strong>
                                                    <span style={{ fontSize: '0.65rem', color: '#b45309', display: 'block' }}>2nd Class</span>
                                                </div>
                                                <div style={{ background: '#fee2e2', padding: '0.4rem', borderRadius: '0.4rem' }}>
                                                    <span style={{ fontSize: '0.7rem', color: '#b91c1c', fontWeight: 600, display: 'block' }}>&lt;40%</span>
                                                    <strong style={{ fontSize: '1.05rem', color: '#dc2626' }}>{studentAnalytics.systemGradeDistribution.needsAttention}</strong>
                                                    <span style={{ fontSize: '0.65rem', color: '#b91c1c', display: 'block' }}>Support</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* ── Institute Highlights: Top 3 Achievers & Academic Support Needed ── */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                    {/* Card 1: Top 3 Achievers Across All Classes */}
                                    <div className="card" style={{ padding: '1.25rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                                            <Trophy size={20} color="#d4942a" />
                                            <h3 className="card-title" style={{ margin: 0, color: '#1e293b' }}>
                                                Top 3 Achievers
                                            </h3>
                                        </div>
                                        {studentAnalytics.topAchievers.length === 0 ? (
                                            <p style={{ color: '#94a3b8', textAlign: 'center', padding: '1.5rem 0' }}>No student records found</p>
                                        ) : (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                                {studentAnalytics.topAchievers.map((st, idx) => {
                                                    const badgeColor = idx === 0 ? '#f59e0b' : idx === 1 ? '#94a3b8' : '#cd7f32';
                                                    const badgeIcon = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
                                                    return (
                                                        <div
                                                            key={idx}
                                                            onClick={() => setSelectedPerformanceStudent({ name: st.name, rollNo: st.rollNo, className: st.className })}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                padding: '0.75rem 1rem',
                                                                backgroundColor: idx === 0 ? '#fefce8' : '#f8fafc',
                                                                border: `1px solid ${idx === 0 ? '#fef08a' : '#e2e8f0'}`,
                                                                borderRadius: '0.6rem',
                                                                cursor: 'pointer',
                                                                transition: 'transform 0.15s, box-shadow 0.15s'
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                                <span style={{ fontSize: '1.3rem' }}>{badgeIcon}</span>
                                                                <div>
                                                                    <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.92rem' }}>
                                                                        {st.name}
                                                                    </div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                        <span style={{ backgroundColor: '#e2e8f0', padding: '0.1rem 0.4rem', borderRadius: '0.25rem', fontWeight: 600 }}>{st.displayName}</span>
                                                                        {st.rollNo && <span>Roll: {st.rollNo}</span>}
                                                                        <span>• {st.testsTaken} tests</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div style={{ textAlign: 'right' }}>
                                                                <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10b981' }}>
                                                                    {st.averagePercentage}%
                                                                </span>
                                                                <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Average</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    {/* Card 2: Academic Support Needed (< 50% Average) */}
                                    <div className="card" style={{ padding: '1.25rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                                            <AlertTriangle size={20} color="#ef4444" />
                                            <h3 className="card-title" style={{ margin: 0, color: '#1e293b' }}>
                                                Students Needing Support (&lt;50% Avg)
                                            </h3>
                                        </div>
                                        {studentAnalytics.studentsNeedingAttention.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#10b981', background: '#ecfdf5', borderRadius: '0.5rem' }}>
                                                <CheckCircle2 size={24} style={{ margin: '0 auto 0.35rem' }} />
                                                <p style={{ fontWeight: 600, fontSize: '0.9rem', margin: 0 }}>All students are scoring 50% or above!</p>
                                            </div>
                                        ) : (
                                            <div style={{ maxHeight: '210px', overflowY: 'auto', border: '1px solid #fee2e2', borderRadius: '0.5rem' }}>
                                                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                                    <thead>
                                                        <tr style={{ background: '#fef2f2', borderBottom: '1px solid #fecaca', fontSize: '0.75rem', color: '#991b1b' }}>
                                                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left' }}>Student</th>
                                                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>Class</th>
                                                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>Avg %</th>
                                                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Tests</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {studentAnalytics.studentsNeedingAttention.slice(0, 8).map((st, idx) => (
                                                            <tr
                                                                key={idx}
                                                                onClick={() => setSelectedPerformanceStudent({ name: st.name, rollNo: st.rollNo, className: st.className })}
                                                                style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '0.82rem' }}
                                                            >
                                                                <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600, color: '#1e293b' }}>
                                                                    {st.name}
                                                                </td>
                                                                <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: '#64748b' }}>
                                                                    <span style={{ backgroundColor: '#f1f5f9', padding: '0.1rem 0.4rem', borderRadius: '0.25rem', fontSize: '0.75rem' }}>
                                                                        {st.displayName.replace(/^Class\s*/i, '')}
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                                                                    <span style={{ color: '#dc2626', fontWeight: 700, backgroundColor: '#fee2e2', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', fontSize: '0.78rem' }}>
                                                                        {st.averagePercentage}%
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', color: '#64748b' }}>
                                                                    {st.testsTaken}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* ── Class Breakdown & Student Leaderboard ── */}
                                {!selectedClassFilter ? (
                                    /* 1. All Classes Summary Grid */
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                                            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#1e293b', margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                                                Summary Information of All Classes ({studentAnalytics.classes.length})
                                            </h3>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                                            {studentAnalytics.classes.map((cls) => {
                                                const avgColor = cls.classAverage >= 70 ? '#10b981' : cls.classAverage >= 50 ? '#f59e0b' : '#ef4444';
                                                const avgBg = cls.classAverage >= 70 ? '#ecfdf5' : cls.classAverage >= 50 ? '#fef3c7' : '#fee2e2';

                                                return (
                                                    <div
                                                        key={cls.className}
                                                        className="card"
                                                        style={{
                                                            padding: '1.25rem',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            justifyContent: 'space-between',
                                                            borderTop: `4px solid ${avgColor}`,
                                                            transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                                                        }}
                                                    >
                                                        <div>
                                                            {/* Class Header */}
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                                                <div>
                                                                    <h4 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#1e293b', fontFamily: 'Outfit, sans-serif' }}>
                                                                        {cls.displayName}
                                                                    </h4>
                                                                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                                                        {cls.activeStudents} Active Students • {cls.totalTests} Tests
                                                                    </span>
                                                                </div>
                                                                <div style={{ textAlign: 'right' }}>
                                                                    <div style={{ backgroundColor: avgBg, color: avgColor, padding: '0.2rem 0.6rem', borderRadius: '0.4rem', fontWeight: 800, fontSize: '1.1rem' }}>
                                                                        {cls.classAverage}%
                                                                    </div>
                                                                    <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Class Average</span>
                                                                </div>
                                                            </div>

                                                            {/* Key Stats Row */}
                                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem', backgroundColor: '#f8fafc', padding: '0.6rem 0.75rem', borderRadius: '0.5rem' }}>
                                                                <div>
                                                                    <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Attendance Rate</span>
                                                                    <strong style={{ fontSize: '0.9rem', color: '#1e293b' }}>{cls.attendanceRate}%</strong>
                                                                </div>
                                                                <div>
                                                                    <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Class Topper</span>
                                                                    <strong style={{ fontSize: '0.85rem', color: '#7c3aed', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                                                                        {cls.topper ? `${cls.topper.name} (${cls.topper.averagePercentage}%)` : '—'}
                                                                    </strong>
                                                                </div>
                                                            </div>

                                                            {/* Subjects breakdown pills */}
                                                            <div style={{ marginBottom: '1.25rem' }}>
                                                                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.35rem' }}>Subject Averages:</span>
                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                                                    {cls.subjects.filter(sub => sub.testCount >= 1).length === 0 ? (
                                                                        <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>No subject tests recorded</span>
                                                                    ) : (
                                                                        cls.subjects.filter(sub => sub.testCount >= 1).map(sub => {
                                                                            const subColor = SUBJECT_COLORS[sub.subjectName as keyof typeof SUBJECT_COLORS] || '#64748b';
                                                                            return (
                                                                                <span
                                                                                    key={sub.subjectName}
                                                                                    style={{
                                                                                        fontSize: '0.75rem',
                                                                                        backgroundColor: '#fff',
                                                                                        border: `1px solid ${subColor}40`,
                                                                                        color: '#1e293b',
                                                                                        padding: '0.2rem 0.5rem',
                                                                                        borderRadius: '0.35rem',
                                                                                        display: 'inline-flex',
                                                                                        alignItems: 'center',
                                                                                        gap: '0.25rem'
                                                                                    }}
                                                                                >
                                                                                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: subColor }} />
                                                                                    <strong>{sub.subjectName}:</strong> {sub.averagePercentage}%
                                                                                </span>
                                                                            );
                                                                        })
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Drilldown button */}
                                                        <button
                                                            onClick={() => setSelectedClassFilter(cls.className)}
                                                            style={{
                                                                width: '100%',
                                                                padding: '0.55rem',
                                                                backgroundColor: '#f1f5f9',
                                                                color: '#1e293b',
                                                                border: '1px solid #e2e8f0',
                                                                borderRadius: '0.4rem',
                                                                fontSize: '0.82rem',
                                                                fontWeight: 600,
                                                                cursor: 'pointer',
                                                                transition: 'all 0.2s',
                                                                textAlign: 'center'
                                                            }}
                                                        >
                                                            View Class Details & Leaderboard →
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    /* 2. Specific Class Drilldown View */
                                    currentSelectedClassData && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                            {/* Class Header Banner */}
                                            <div className="card" style={{ padding: '1.25rem 1.5rem', background: 'linear-gradient(135deg, #1a365d 0%, #2a4365 100%)', color: '#fff' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                                                    <div>
                                                        <button
                                                            onClick={() => setSelectedClassFilter('')}
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '0.35rem',
                                                                background: 'rgba(255, 255, 255, 0.15)',
                                                                border: 'none',
                                                                color: '#fff',
                                                                padding: '0.3rem 0.65rem',
                                                                borderRadius: '0.3rem',
                                                                fontSize: '0.75rem',
                                                                fontWeight: 600,
                                                                cursor: 'pointer',
                                                                marginBottom: '0.5rem'
                                                            }}
                                                        >
                                                            <ArrowLeft size={13} /> Back to All Classes
                                                        </button>
                                                        <h3 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                                                            {currentSelectedClassData.displayName} Analytics
                                                        </h3>
                                                        <p style={{ margin: '0.2rem 0 0', opacity: 0.85, fontSize: '0.85rem' }}>
                                                            {currentSelectedClassData.activeStudents} Students • {currentSelectedClassData.totalTests} Tests Recorded
                                                        </p>
                                                    </div>

                                                    <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                                                        <div style={{ textAlign: 'center', background: 'rgba(255, 255, 255, 0.1)', padding: '0.5rem 1rem', borderRadius: '0.5rem' }}>
                                                            <span style={{ fontSize: '0.7rem', opacity: 0.85, display: 'block' }}>Class Average</span>
                                                            <strong style={{ fontSize: '1.3rem' }}>{currentSelectedClassData.classAverage}%</strong>
                                                        </div>
                                                        <div style={{ textAlign: 'center', background: 'rgba(255, 255, 255, 0.1)', padding: '0.5rem 1rem', borderRadius: '0.5rem' }}>
                                                            <span style={{ fontSize: '0.7rem', opacity: 0.85, display: 'block' }}>Attendance</span>
                                                            <strong style={{ fontSize: '1.3rem' }}>{currentSelectedClassData.attendanceRate}%</strong>
                                                        </div>
                                                        <div style={{ textAlign: 'center', background: 'rgba(255, 255, 255, 0.1)', padding: '0.5rem 1rem', borderRadius: '0.5rem' }}>
                                                            <span style={{ fontSize: '0.7rem', opacity: 0.85, display: 'block' }}>Class Topper</span>
                                                            <strong style={{ fontSize: '1.05rem', color: '#fef08a' }}>
                                                                {currentSelectedClassData.topper ? currentSelectedClassData.topper.name : '—'}
                                                            </strong>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Subject Breakdown Table for this Class */}
                                            <div className="card">
                                                <h3 className="card-title" style={{ marginBottom: '1rem' }}>Subject Performance Breakdown</h3>
                                                <div style={{ overflowX: 'auto' }}>
                                                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                                        <thead>
                                                            <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '0.82rem' }}>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Subject</th>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Tests Conducted</th>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Subject Average</th>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Subject Topper</th>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Top Score</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {currentSelectedClassData.subjects.filter(s => s.testCount >= 1).length === 0 ? (
                                                                <tr>
                                                                    <td colSpan={5} style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic' }}>
                                                                        No subject tests conducted for this class yet.
                                                                    </td>
                                                                </tr>
                                                            ) : (
                                                                currentSelectedClassData.subjects.filter(s => s.testCount >= 1).map((sub, idx) => {
                                                                    const subColor = SUBJECT_COLORS[sub.subjectName as keyof typeof SUBJECT_COLORS] || '#64748b';
                                                                    return (
                                                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', fontSize: '0.88rem' }}>
                                                                            <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#1e293b' }}>
                                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: subColor }} />
                                                                                    {sub.subjectName}
                                                                                </span>
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b' }}>
                                                                                {sub.testCount}
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                                                <span style={{ fontWeight: 700, color: sub.averagePercentage >= 70 ? '#10b981' : sub.averagePercentage >= 50 ? '#f59e0b' : '#ef4444' }}>
                                                                                    {sub.averagePercentage}%
                                                                                </span>
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', color: '#1e293b', fontWeight: 500 }}>
                                                                                {sub.topperName}
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>
                                                                                {sub.topperPercentage > 0 ? `${sub.topperPercentage}%` : '—'}
                                                                            </td>
                                                                        </tr>
                                                                    );
                                                                })
                                                            )}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>

                                            {/* Student Leaderboard & Rankings Table */}
                                            <div className="card">
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                                                    <div>
                                                        <h3 className="card-title" style={{ margin: 0 }}>Class Student Leaderboard</h3>
                                                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                                                            Showing {sortedClassStudents.length} students • Click any student to view their complete performance report
                                                        </p>
                                                    </div>
                                                    <div style={{ minWidth: '220px' }}>
                                                        <input
                                                            type="text"
                                                            value={studentSearchFilter}
                                                            onChange={e => setStudentSearchFilter(e.target.value)}
                                                            placeholder="🔍 Filter student..."
                                                            style={{
                                                                width: '100%',
                                                                fontSize: '0.85rem',
                                                                border: '1px solid #e2e8f0',
                                                                borderRadius: '0.4rem',
                                                                padding: '0.4rem 0.65rem',
                                                                outline: 'none'
                                                            }}
                                                        />
                                                    </div>
                                                </div>

                                                <div style={{ overflowX: 'auto' }}>
                                                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                                        <thead>
                                                            <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '0.82rem' }}>
                                                                <th onClick={() => handleRankSort('rank')} style={{ padding: '0.75rem 1rem', textAlign: 'center', cursor: 'pointer' }}>
                                                                    Rank {getRankSortIcon('rank')}
                                                                </th>
                                                                <th onClick={() => handleRankSort('name')} style={{ padding: '0.75rem 1rem', textAlign: 'left', cursor: 'pointer' }}>
                                                                    Student Name {getRankSortIcon('name')}
                                                                </th>
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Roll No</th>
                                                                <th onClick={() => handleRankSort('testsTaken')} style={{ padding: '0.75rem 1rem', textAlign: 'center', cursor: 'pointer' }}>
                                                                    Tests {getRankSortIcon('testsTaken')}
                                                                </th>
                                                                <th onClick={() => handleRankSort('attendancePercentage')} style={{ padding: '0.75rem 1rem', textAlign: 'center', cursor: 'pointer' }}>
                                                                    Attendance {getRankSortIcon('attendancePercentage')}
                                                                </th>
                                                                <th onClick={() => handleRankSort('averagePercentage')} style={{ padding: '0.75rem 1rem', textAlign: 'center', cursor: 'pointer' }}>
                                                                    Average Score {getRankSortIcon('averagePercentage')}
                                                                </th>
                                                                {currentSelectedClassData.subjects.filter(s => s.testCount >= 1).map(sub => (
                                                                    <th key={sub.subjectName} style={{ padding: '0.75rem 0.75rem', textAlign: 'center' }}>
                                                                        {sub.subjectName}
                                                                    </th>
                                                                ))}
                                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Status</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {sortedClassStudents.map((st, idx) => {
                                                                const isDeleted = st.status === 'Deleted';
                                                                const rankBadge = st.rank === 1 ? '🥇 #1' : st.rank === 2 ? '🥈 #2' : st.rank === 3 ? '🥉 #3' : st.rank ? `#${st.rank}` : '—';
                                                                const rankBg = st.rank === 1 ? '#fef08a' : st.rank === 2 ? '#e2e8f0' : st.rank === 3 ? '#fed7aa' : 'transparent';
                                                                const avgColor = st.averagePercentage >= 70 ? '#10b981' : st.averagePercentage >= 50 ? '#f59e0b' : '#ef4444';

                                                                return (
                                                                    <tr
                                                                        key={idx}
                                                                        style={{
                                                                            borderBottom: '1px solid #f1f5f9',
                                                                            backgroundColor: idx % 2 === 0 ? '#fff' : '#fafafa',
                                                                            opacity: isDeleted ? 0.6 : 1,
                                                                            fontSize: '0.88rem'
                                                                        }}
                                                                    >
                                                                        {/* Rank */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                                            <span style={{
                                                                                display: 'inline-block',
                                                                                padding: '0.15rem 0.45rem',
                                                                                borderRadius: '0.35rem',
                                                                                backgroundColor: rankBg,
                                                                                fontWeight: st.rank && st.rank <= 3 ? 800 : 600,
                                                                                color: st.rank && st.rank <= 3 ? '#0f172a' : '#64748b',
                                                                                fontSize: '0.8rem'
                                                                            }}>
                                                                                {rankBadge}
                                                                            </span>
                                                                        </td>

                                                                        {/* Student Name */}
                                                                        <td style={{ padding: '0.75rem 1rem' }}>
                                                                            <button
                                                                                onClick={() => setSelectedPerformanceStudent({ name: st.name, rollNo: st.rollNo, className: currentSelectedClassData.className })}
                                                                                style={{
                                                                                    background: 'none',
                                                                                    border: 'none',
                                                                                    padding: 0,
                                                                                    color: '#1a365d',
                                                                                    fontWeight: 600,
                                                                                    fontSize: '0.9rem',
                                                                                    cursor: 'pointer',
                                                                                    textAlign: 'left',
                                                                                    textDecoration: 'underline',
                                                                                    textUnderlineOffset: '2px'
                                                                                }}
                                                                                title="Click to view detailed student performance dashboard"
                                                                            >
                                                                                {st.name}
                                                                            </button>
                                                                        </td>

                                                                        {/* Roll No */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
                                                                            {st.rollNo || '—'}
                                                                        </td>

                                                                        {/* Tests Taken */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#334155' }}>
                                                                            {st.testsTaken} / {st.totalTests}
                                                                        </td>

                                                                        {/* Attendance */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#334155' }}>
                                                                            {st.attendancePercentage}%
                                                                        </td>

                                                                        {/* Average */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                                            <span style={{
                                                                                padding: '0.2rem 0.5rem',
                                                                                borderRadius: '0.35rem',
                                                                                backgroundColor: `${avgColor}15`,
                                                                                color: avgColor,
                                                                                fontWeight: 700
                                                                            }}>
                                                                                {st.averagePercentage}%
                                                                            </span>
                                                                        </td>

                                                                        {/* Subject Scores */}
                                                                        {currentSelectedClassData.subjects.filter(s => s.testCount >= 1).map(sub => {
                                                                            const score = st.subjectAverages[sub.subjectName];
                                                                            return (
                                                                                <td key={sub.subjectName} style={{ padding: '0.75rem 0.75rem', textAlign: 'center', color: score !== null && score !== undefined ? '#334155' : '#cbd5e1', fontSize: '0.82rem' }}>
                                                                                    {score !== null && score !== undefined ? `${score}%` : '—'}
                                                                                </td>
                                                                            );
                                                                        })}

                                                                        {/* Status */}
                                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                                            {isDeleted ? (
                                                                                <span style={{ color: '#ef4444', backgroundColor: '#fee2e2', padding: '0.15rem 0.45rem', borderRadius: '1rem', fontSize: '0.7rem', fontWeight: 600 }}>
                                                                                    Deleted
                                                                                </span>
                                                                            ) : (
                                                                                <span style={{ color: '#10b981', backgroundColor: '#ecfdf5', padding: '0.15rem 0.45rem', borderRadius: '1rem', fontSize: '0.7rem', fontWeight: 600 }}>
                                                                                    Active
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>

                                            {/* Recent Tests Table */}
                                            {currentSelectedClassData.recentTests && currentSelectedClassData.recentTests.length > 0 && (
                                                <div className="card">
                                                    <h3 className="card-title" style={{ marginBottom: '1rem' }}>Recent Tests Recorded ({currentSelectedClassData.recentTests.length})</h3>
                                                    <div style={{ overflowX: 'auto' }}>
                                                        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                                            <thead>
                                                                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '0.82rem' }}>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Date</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Subject</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Topic Name</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Total Marks</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Class Average</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Topper</th>
                                                                    <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Attendance</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {currentSelectedClassData.recentTests.map((t, idx) => {
                                                                    const subColor = SUBJECT_COLORS[t.subject as keyof typeof SUBJECT_COLORS] || '#64748b';
                                                                    return (
                                                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', fontSize: '0.88rem' }}>
                                                                            <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', color: '#64748b', fontSize: '0.82rem' }}>
                                                                                {new Date(t.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem' }}>
                                                                                <span style={{
                                                                                    backgroundColor: `${subColor}15`,
                                                                                    color: subColor,
                                                                                    padding: '0.15rem 0.5rem',
                                                                                    borderRadius: '0.3rem',
                                                                                    fontWeight: 600,
                                                                                    fontSize: '0.78rem'
                                                                                }}>
                                                                                    {t.subject}
                                                                                </span>
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#1e293b' }}>
                                                                                {t.topicName}
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', color: '#64748b' }}>
                                                                                {t.totalMarks}
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center', fontWeight: 700, color: '#10b981' }}>
                                                                                {t.classAveragePercentage}% ({t.classAverage})
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', color: '#7c3aed', fontWeight: 600 }}>
                                                                                {t.topperName} ({t.topperMarks}/{t.totalMarks})
                                                                            </td>
                                                                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: '#64748b', fontSize: '0.82rem' }}>
                                                                                {t.presentCount} Present • {t.absentCount} Absent
                                                                            </td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* ── TEACHERS' LOG VIEW ── */}
                {activeTab === 'teacherLogs' && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        {/* KPI Cards */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                            <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #7c3aed' }}>
                                <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Total Logged Activities</p>
                                <p style={{ fontSize: '2rem', fontWeight: 700, color: '#7c3aed', margin: 0 }}>{teacherLogsTotal}</p>
                            </div>
                            <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
                                <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Actions Today</p>
                                <p style={{ fontSize: '2rem', fontWeight: 700, color: '#10b981', margin: 0 }}>{teacherLogsTodayCount}</p>
                            </div>
                            <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #f59e0b' }}>
                                <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Active Teachers</p>
                                <p style={{ fontSize: '2rem', fontWeight: 700, color: '#f59e0b', margin: 0 }}>{availableTeachers.length}</p>
                            </div>
                            <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #1a365d' }}>
                                <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, marginBottom: '0.25rem' }}>Most Active Teacher</p>
                                <p style={{ fontSize: '1.2rem', fontWeight: 700, color: '#1a365d', margin: '0.35rem 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {teacherStats[0] ? `${teacherStats[0].name} (${teacherStats[0].count})` : '—'}
                                </p>
                            </div>
                        </div>

                        {/* Filters Card */}
                        <div className="card" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.5rem' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', flex: 1 }}>
                                    {/* Search Filter */}
                                    <div style={{ minWidth: '220px', flex: 1 }}>
                                        <input
                                            type="text"
                                            value={searchFilter}
                                            onChange={e => {
                                                setSearchFilter(e.target.value);
                                                fetchTeacherLogs(undefined, undefined, undefined, e.target.value);
                                            }}
                                            placeholder="🔍 Search teacher, student, class, topic..."
                                            style={{ width: '100%', fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.5rem 0.75rem', outline: 'none', boxSizing: 'border-box', color: '#1e293b' }}
                                        />
                                    </div>

                                    {/* Teacher Filter */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Teacher:</label>
                                        <select
                                            value={teacherFilter}
                                            onChange={e => {
                                                setTeacherFilter(e.target.value);
                                                fetchTeacherLogs(e.target.value);
                                            }}
                                            style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.45rem 0.6rem', outline: 'none', cursor: 'pointer', color: '#334155', background: '#fff' }}
                                        >
                                            <option value="">All Teachers</option>
                                            {availableTeachers.map(t => (
                                                <option key={t} value={t}>{t}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Action Filter */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Action:</label>
                                        <select
                                            value={actionFilter}
                                            onChange={e => {
                                                setActionFilter(e.target.value);
                                                fetchTeacherLogs(undefined, e.target.value);
                                            }}
                                            style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.45rem 0.6rem', outline: 'none', cursor: 'pointer', color: '#334155', background: '#fff' }}
                                        >
                                            <option value="">All Actions</option>
                                            <option value="ADD_CLASS">🏫 Added Class</option>
                                            <option value="ADD_STUDENT">👤 Added Student</option>
                                            <option value="ADD_MARKS">📊 Added Marks</option>
                                            <option value="EDIT_TOPIC">✏️ Edited Topic</option>
                                            <option value="EDIT_STUDENT">👤 Edited Student</option>
                                            <option value="DELETE_STUDENT">🗑️ Removed Student</option>
                                        </select>
                                    </div>

                                    {/* Class Filter */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Class:</label>
                                        <select
                                            value={classFilter}
                                            onChange={e => {
                                                setClassFilter(e.target.value);
                                                fetchTeacherLogs(undefined, undefined, e.target.value);
                                            }}
                                            style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.45rem 0.6rem', outline: 'none', cursor: 'pointer', color: '#334155', background: '#fff' }}
                                        >
                                            <option value="">All Classes</option>
                                            {availableClasses.map(c => (
                                                <option key={c} value={c}>{c.replace(/^Class_/i, '')}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Date Range Selector */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Date:</label>
                                        <select
                                            value={teacherLogDateType === 'days' ? (teacherLogDays ?? '') : 'custom'}
                                            onChange={e => {
                                                const val = e.target.value;
                                                if (val === 'custom') {
                                                    setTeacherLogDateType('custom');
                                                } else {
                                                    setTeacherLogDateType('days');
                                                    const d = val === '' ? undefined : Number(val);
                                                    setTeacherLogDays(d);
                                                    fetchTeacherLogs(undefined, undefined, undefined, undefined, d, undefined, undefined);
                                                }
                                            }}
                                            style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.45rem 0.6rem', outline: 'none', cursor: 'pointer', color: '#334155', background: '#fff' }}
                                        >
                                            <option value="7">Last 7 days</option>
                                            <option value="30">Last 30 days</option>
                                            <option value="90">Last 90 days</option>
                                            <option value="">All time</option>
                                            <option value="custom">Custom Range</option>
                                        </select>
                                    </div>
                                </div>

                                <button
                                    onClick={() => fetchTeacherLogs()}
                                    disabled={teacherLogsLoading}
                                    style={{
                                        padding: '0.45rem 1rem',
                                        background: '#f1f5f9',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '0.4rem',
                                        fontSize: '0.82rem',
                                        fontWeight: 600,
                                        color: '#334155',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.35rem'
                                    }}
                                >
                                    🔄 Refresh
                                </button>
                            </div>

                            {/* Custom Date Range Sub-row */}
                            {teacherLogDateType === 'custom' && (
                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                                    <input
                                        type="date"
                                        value={teacherLogCustomFrom}
                                        onChange={e => setTeacherLogCustomFrom(e.target.value)}
                                        style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', outline: 'none', color: '#334155' }}
                                    />
                                    <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>to</span>
                                    <input
                                        type="date"
                                        value={teacherLogCustomTo}
                                        onChange={e => setTeacherLogCustomTo(e.target.value)}
                                        style={{ fontSize: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '0.4rem', padding: '0.35rem 0.5rem', outline: 'none', color: '#334155' }}
                                    />
                                    <button
                                        onClick={() => fetchTeacherLogs(undefined, undefined, undefined, undefined, undefined, teacherLogCustomFrom, teacherLogCustomTo)}
                                        disabled={!teacherLogCustomFrom || !teacherLogCustomTo}
                                        style={{ background: (!teacherLogCustomFrom || !teacherLogCustomTo) ? '#94a3b8' : '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.45rem 1.25rem', fontSize: '0.85rem', cursor: (!teacherLogCustomFrom || !teacherLogCustomTo) ? 'not-allowed' : 'pointer', fontWeight: 600 }}
                                    >
                                        Apply
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Logs Table Card */}
                        <div className="card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                                <div>
                                    <h3 className="card-title" style={{ margin: 0 }}>Teachers' Activity Log</h3>
                                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                                        Showing {teacherLogs.length} of {teacherLogsTotal} recorded action{teacherLogsTotal !== 1 ? 's' : ''}
                                    </p>
                                </div>
                            </div>

                            {teacherLogsLoading ? (
                                <div style={{ textAlign: 'center', padding: '3.5rem', color: '#94a3b8' }}>
                                    Loading teacher activity logs…
                                </div>
                            ) : teacherLogs.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: '#94a3b8', border: '2px dashed #f1f5f9', borderRadius: '0.75rem' }}>
                                    <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '0.5rem' }}>📝</span>
                                    <p style={{ fontWeight: 600, fontSize: '1rem', color: '#475569', margin: '0 0 0.25rem' }}>No Teacher Logs Found</p>
                                    <p style={{ fontSize: '0.85rem', margin: 0 }}>Teacher actions (adding classes, adding students, uploading marks) will appear here in real time.</p>
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                        <thead>
                                            <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b', fontSize: '0.82rem' }}>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Time (IST)</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Teacher</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Action Type</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Activity Description</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {teacherLogs.map((log: TeacherLog, idx: number) => {
                                                const cleanClass = (log.class_name || '').replace(/^Class_/i, '');
                                                const teacher = log.teacher_name || log.teacher_username || 'Teacher';

                                                return (
                                                    <tr key={log.id || idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#fafafa', fontSize: '0.88rem' }}>
                                                        {/* Timestamp */}
                                                        <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', color: '#64748b', fontSize: '0.82rem' }}>
                                                            <span style={{ display: 'block', fontWeight: 600, color: '#334155' }}>
                                                                {new Date(log.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                            </span>
                                                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                                                {new Date(log.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                            </span>
                                                        </td>

                                                        {/* Teacher */}
                                                        <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const tName = teacher !== 'Teacher' ? teacher : (log.teacher_username || '');
                                                                    setSelectedTeacherFilter(tName);
                                                                    setSelectedClassFilter('');
                                                                    setActiveTab('studentAnalytics');
                                                                    fetchStudentAnalytics(tName);
                                                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                                                }}
                                                                style={{
                                                                    background: 'none',
                                                                    border: 'none',
                                                                    padding: 0,
                                                                    cursor: 'pointer',
                                                                    textAlign: 'left',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '0.6rem'
                                                                }}
                                                                title={`Click to view Student Analytics for ${teacher}`}
                                                            >
                                                                <div style={{
                                                                    width: '32px', height: '32px', borderRadius: '50%',
                                                                    backgroundColor: '#f3e8ff', color: '#7c3aed',
                                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                    fontWeight: 700, fontSize: '0.85rem'
                                                                }}>
                                                                    {teacher.charAt(0).toUpperCase()}
                                                                </div>
                                                                <div>
                                                                    <div style={{ fontWeight: 600, color: '#7c3aed', textDecoration: 'underline', textUnderlineOffset: '2px', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                                        {teacher}
                                                                        <span style={{ fontSize: '0.75rem' }}>↗</span>
                                                                    </div>
                                                                    {log.teacher_username && log.teacher_username !== teacher && (
                                                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>@{log.teacher_username}</div>
                                                                    )}
                                                                </div>
                                                            </button>
                                                        </td>

                                                        {/* Action Badge */}
                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                            {log.action_type === 'ADD_CLASS' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#e0e7ff', color: '#4338ca', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    🏫 Add Class
                                                                </span>
                                                            )}
                                                            {log.action_type === 'ADD_STUDENT' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#dcfce7', color: '#15803d', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    👤 Add Student
                                                                </span>
                                                            )}
                                                            {log.action_type === 'ADD_MARKS' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#f3e8ff', color: '#7e22ce', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    📊 Add Marks
                                                                </span>
                                                            )}
                                                            {log.action_type === 'EDIT_TOPIC' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    ✏️ Edit Topic
                                                                </span>
                                                            )}
                                                            {log.action_type === 'EDIT_STUDENT' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    ✏️ Edit Student
                                                                </span>
                                                            )}
                                                            {log.action_type === 'RESTORE_STUDENT' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    🔄 Restored
                                                                </span>
                                                            )}
                                                            {log.action_type === 'DELETE_STUDENT' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    🗑️ Delete Student
                                                                </span>
                                                            )}
                                                            {log.action_type === 'DELETE_CLASS' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fee2e2', color: '#b91c1c', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    🗑️ Delete Class
                                                                </span>
                                                            )}
                                                            {log.action_type === 'EDIT_CLASS' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    ✏️ Edit Class
                                                                </span>
                                                            )}
                                                            {log.action_type === 'ADD_TEACHER' && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '0.25rem 0.65rem', borderRadius: '1rem', fontSize: '0.78rem', fontWeight: 700 }}>
                                                                    👨‍🏫 Add Teacher
                                                                </span>
                                                            )}
                                                        </td>

                                                        {/* Description / Event Highlight */}
                                                        <td style={{ padding: '0.75rem 1rem' }}>
                                                            {log.action_type === 'ADD_CLASS' && (
                                                                <div>
                                                                    <div style={{ fontSize: '0.92rem', color: '#1e293b' }}>
                                                                        <strong style={{ color: '#4338ca' }}>{teacher}</strong> Added class <strong style={{ backgroundColor: '#f1f5f9', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', color: '#0f172a' }}>{cleanClass || log.description.replace(/.*Added class\s*/i, '')}</strong>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {log.action_type === 'ADD_STUDENT' && (
                                                                <div>
                                                                    <div style={{ fontSize: '0.92rem', color: '#1e293b' }}>
                                                                        <strong style={{ color: '#15803d' }}>{log.student_name || 'Student'}</strong> Added in Class <strong style={{ backgroundColor: '#f1f5f9', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', color: '#0f172a' }}>{cleanClass}</strong>
                                                                        <span style={{ marginLeft: '0.5rem', color: '#64748b', fontSize: '0.8rem' }}>by <strong>{teacher}</strong></span>
                                                                    </div>
                                                                    {log.details?.rollNo && (
                                                                        <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.15rem', display: 'inline-block' }}>
                                                                            Roll: {log.details.rollNo}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {log.action_type === 'ADD_MARKS' && (
                                                                <div>
                                                                    <div style={{ fontSize: '0.92rem', color: '#1e293b' }}>
                                                                        <strong style={{ color: '#7e22ce' }}>{teacher}</strong> Added Marks for <strong style={{ color: '#7e22ce', backgroundColor: '#f3e8ff', padding: '0.1rem 0.45rem', borderRadius: '0.3rem' }}>{log.topic || 'Topic'}</strong> for Class <strong style={{ backgroundColor: '#f1f5f9', padding: '0.1rem 0.45rem', borderRadius: '0.3rem', color: '#0f172a' }}>{cleanClass}</strong> {log.subject && <strong style={{ color: '#0369a1', backgroundColor: '#e0f2fe', padding: '0.1rem 0.45rem', borderRadius: '0.3rem' }}>{log.subject}</strong>}
                                                                    </div>
                                                                    {log.details?.studentCount && (
                                                                        <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.15rem', display: 'inline-block' }}>
                                                                            {log.details.studentCount} student{log.details.studentCount !== 1 ? 's' : ''} &bull; Total Marks: {log.details.totalMarks || '—'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {log.action_type !== 'ADD_CLASS' && log.action_type !== 'ADD_STUDENT' && log.action_type !== 'ADD_MARKS' && (
                                                                <div style={{ fontSize: '0.92rem', color: '#334155' }}>
                                                                    {log.description}
                                                                </div>
                                                            )}
                                                        </td>

                                                        {/* Delete Single Log Button */}
                                                        <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                                            <button
                                                                onClick={() => setLogToDelete(log.id)}
                                                                style={{
                                                                    padding: '0.25rem 0.5rem',
                                                                    border: '1px solid #fee2e2',
                                                                    borderRadius: '0.35rem',
                                                                    background: '#fef2f2',
                                                                    color: '#ef4444',
                                                                    cursor: 'pointer',
                                                                    fontSize: '0.75rem',
                                                                    fontWeight: 600
                                                                }}
                                                                title="Delete log entry"
                                                            >
                                                                🗑️
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            {/* ── DELETE TEACHER LOG MODAL ── */}
            {logToDelete !== null && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ background: '#fff', padding: '2rem', borderRadius: '1rem', width: '100%', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                            <div style={{ background: '#fee2e2', color: '#ef4444', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#1e293b' }}>Delete Log Entry</h3>
                        </div>
                        <p style={{ color: '#475569', fontSize: '0.95rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                            Are you sure you want to delete this activity log record? This action cannot be undone.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button onClick={() => setLogToDelete(null)} style={{ padding: '0.5rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem', background: '#fff', color: '#475569', cursor: 'pointer', fontWeight: 500 }}>
                                Cancel
                            </button>
                            <button onClick={executeDeleteLog} style={{ padding: '0.5rem 1rem', border: 'none', borderRadius: '0.5rem', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── DELETE FEEDBACK MODAL ── */}
            {feedbackToDelete !== null && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div style={{ background: '#fff', padding: '2rem', borderRadius: '1rem', width: '100%', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                            <div style={{ background: '#fee2e2', color: '#ef4444', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                            </div>
                            <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#1e293b' }}>Delete Feedback</h3>
                        </div>
                        <p style={{ color: '#475569', fontSize: '0.95rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                            Are you sure you want to delete this feedback? This action cannot be undone.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button onClick={() => setFeedbackToDelete(null)} style={{ padding: '0.5rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem', background: '#fff', color: '#475569', cursor: 'pointer', fontWeight: 500 }}>
                                Cancel
                            </button>
                            <button onClick={executeDeleteFeedback} style={{ padding: '0.5rem 1rem', border: 'none', borderRadius: '0.5rem', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── STUDENT DETAILED LOGINS MODAL ── */}
            {selectedLoginsStudent !== null && (
                <div
                    style={{
                        position: 'fixed', inset: 0, zIndex: 3000,
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: '1rem', backdropFilter: 'blur(4px)',
                    }}
                    onClick={e => { if (e.target === e.currentTarget) setSelectedLoginsStudent(null); }}
                >
                    <div style={{

                        background: '#fff', borderRadius: '1.25rem',
                        padding: '2rem', width: '95%', maxWidth: '1100px',
                        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                        animation: 'slideUp 0.25s ease',
                    }}>
                        <style>{`@keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }`}</style>
                        
                        {/* Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 700, color: '#1a365d', fontFamily: 'Outfit, sans-serif' }}>
                                    Login History for {selectedLoginsStudent.displayName}
                                </h3>
                                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                                    Username / Roll: {selectedLoginsStudent.username} &bull; showing all logins in selected date range
                                </p>
                            </div>
                            <button
                                onClick={() => setSelectedLoginsStudent(null)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.25rem', padding: '0.25rem' }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Content */}
                        <div style={{ overflowY: 'auto', flex: 1, marginTop: '1.25rem', marginBottom: '1.5rem' }}>
                            {loginsDetailLoading ? (
                                <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.95rem' }}>
                                    Loading history...
                                </div>
                            ) : studentLoginsDetail.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.95rem', border: '2px dashed #f1f5f9', borderRadius: '0.5rem' }}>
                                    No login records found for this student.
                                </div>
                            ) : (
                                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b', fontSize: '0.85rem' }}>
                                            <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left' }}>Date & Time</th>
                                            <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Device</th>
                                            <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Browser</th>
                                            <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>OS</th>
                                            <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left' }}>User Agent</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {studentLoginsDetail.map((log: any, idx: number) => (
                                            <tr key={log.id || idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc', fontSize: '0.85rem' }}>
                                                <td style={{ padding: '0.65rem 0.85rem', color: '#334155', fontWeight: 500 }}>
                                                    {new Date(log.login_time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                </td>
                                                <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: '#475569' }}>
                                                    {log.device_type === 'Mobile' ? '📱 Mobile' : log.device_type === 'Tablet' ? '📟 Tablet' : '🖥️ Desktop'}
                                                </td>
                                                <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: '#475569' }}>{log.browser || '—'}</td>
                                                <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: '#475569' }}>{log.os || '—'}</td>
                                                <td
                                                    style={{ padding: '0.65rem 0.85rem', color: '#64748b', fontSize: '0.78rem', maxWidth: '450px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                                                    title={log.user_agent}
                                                >
                                                    {log.user_agent || '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        {/* Footer */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                            <button
                                onClick={() => setSelectedLoginsStudent(null)}
                                style={{ padding: '0.5rem 1.5rem', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.4rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── STUDENT PERFORMANCE REPORT MODAL ── */}
            {selectedPerformanceStudent !== null && (
                <div
                    style={{
                        position: 'fixed', inset: 0, zIndex: 3000,
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: '1rem', backdropFilter: 'blur(4px)',
                    }}
                    onClick={e => { if (e.target === e.currentTarget) setSelectedPerformanceStudent(null); }}
                >
                    <div style={{
                        background: '#fff', borderRadius: '1.25rem',
                        padding: '1.75rem 2rem', width: '95%', maxWidth: '1200px',
                        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                        animation: 'slideUp 0.25s ease',
                    }}>
                        {/* Modal Header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{
                                    width: '40px', height: '40px', borderRadius: '50%',
                                    backgroundColor: '#f3e8ff', color: '#7c3aed',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontWeight: 700, fontSize: '1.1rem'
                                }}>
                                    {selectedPerformanceStudent.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 700, color: '#1a365d', fontFamily: 'Outfit, sans-serif' }}>
                                        {selectedPerformanceStudent.name}
                                    </h3>
                                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                                        {selectedPerformanceStudent.className ? `${selectedPerformanceStudent.className.replace(/^Class_/i, 'Class ')} • ` : ''}
                                        Roll No: {selectedPerformanceStudent.rollNo || selectedPerformanceStudent.name}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setSelectedPerformanceStudent(null)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '1.4rem', padding: '0.25rem 0.5rem', lineHeight: 1 }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Modal Body: StudentDashboardView */}
                        <div style={{ overflowY: 'auto', flex: 1, marginTop: '1.25rem', paddingRight: '0.5rem' }}>
                            <StudentDashboardView
                                studentName={selectedPerformanceStudent.name}
                                editable={false}
                            />
                        </div>

                        {/* Modal Footer */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #e2e8f0', paddingTop: '1rem', marginTop: '1rem' }}>
                            <button
                                onClick={() => setSelectedPerformanceStudent(null)}
                                style={{ padding: '0.5rem 1.5rem', background: '#1a365d', color: '#fff', border: 'none', borderRadius: '0.4rem', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
                            >
                                Close Report
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

