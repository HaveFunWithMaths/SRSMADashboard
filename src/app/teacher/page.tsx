'use client';

import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import StudentDashboardView from '@/components/StudentDashboardView';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, Cell } from 'recharts';
import { toast } from 'react-hot-toast';
import { COLORS } from '@/lib/designTokens';
import {
    BookOpen, TrendingUp, Users, Edit2, Download, UploadCloud, FileSpreadsheet,
    ChevronUp, ChevronDown, Filter, Search, Award, Trophy, AlertTriangle,
    CheckCircle2, ArrowLeft, RefreshCw, GraduationCap
} from 'lucide-react';
import * as xlsx from 'xlsx';
import FullScreenChart from '@/components/FullScreenChart';
import { sortSubjects } from '@/lib/subjectUtils';
import type {
    TeacherUser, TeacherMapping, TeacherPermission, UploadStudent, BatchTopic,
    PivotStudentRow, StudentAnalyticsResponse, ClassAnalyticsSummary, ClassStudentAnalytics
} from '@/lib/types';

const SUBJECT_COLORS = COLORS.subjects;

export default function TeacherDashboard() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const [classes, setClasses] = useState<string[]>([]);
    const [subjects, setSubjects] = useState<string[]>([]);
    const [selectedClass, setSelectedClass] = useState('');
    const [selectedSubject, setSelectedSubject] = useState('');

    const subjectColor = SUBJECT_COLORS[selectedSubject as keyof typeof SUBJECT_COLORS] || SUBJECT_COLORS['default'];
    const [batchData, setBatchData] = useState<BatchTopic[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
    const [topicDetails, setTopicDetails] = useState<BatchTopic | null>(null);
    const [students, setStudents] = useState<TeacherUser[]>([]);
    const [selectedStudent, setSelectedStudent] = useState('');
    const [activeTab, setActiveTab] = useState<'analysis' | 'studentAnalytics' | 'students' | 'manage' | 'upload' | 'analytics' | 'manage-teachers'>('analysis');
    const [viewMode, setViewMode] = useState<'table' | 'graph'>('graph');
    const [showPerformanceMatrix, setShowPerformanceMatrix] = useState(true);

    const [newStudentName, setNewStudentName] = useState('');
    const [isAddingStudent, setIsAddingStudent] = useState(false);

    // Upload Tab State
    const [uploadDate, setUploadDate] = useState(new Date().toISOString().split('T')[0]);
    const [uploadTopicName, setUploadTopicName] = useState('');
    const [uploadTotalMarks, setUploadTotalMarks] = useState('');
    const [uploadStudents, setUploadStudents] = useState<UploadStudent[]>([]);
    const [isUploading, setIsUploading] = useState(false);

    // Cutoff State
    const [showCutoffModal, setShowCutoffModal] = useState(false);
    const [customHighCutoff, setCustomHighCutoff] = useState<number | null>(null);
    const [customLowCutoff, setCustomLowCutoff] = useState<number | null>(null);

    // Edit Student Marks in Subject Analysis
    const [editingStudentRow, setEditingStudentRow] = useState<string | null>(null);
    const [draftStudentMarks, setDraftStudentMarks] = useState('');
    const [draftStudentComments, setDraftStudentComments] = useState('');
    const [isSavingMark, setIsSavingMark] = useState(false);

    // Edit Topic Details
    const [isEditingTopicDetails, setIsEditingTopicDetails] = useState(false);
    const [editTopicName, setEditTopicName] = useState('');
    const [editTopicDate, setEditTopicDate] = useState('');
    const [editTopicTotalMarks, setEditTopicTotalMarks] = useState('');
    const [editTopicSubject, setEditTopicSubject] = useState('');
    const [isSavingTopicDetails, setIsSavingTopicDetails] = useState(false);


    // Password masking state
    const [revealedPasswords, setRevealedPasswords] = useState<Set<string>>(new Set());

    // Bulk Edit states
    const [isBulkEditing, setIsBulkEditing] = useState(false);
    const [bulkDraft, setBulkDraft] = useState<Record<string, { marks: string; comments: string }>>({});
    const [isSavingBulk, setIsSavingBulk] = useState(false);

    // Add Class Modal state
    const [showAddClassModal, setShowAddClassModal] = useState(false);
    const [newClassNameModalInput, setNewClassNameModalInput] = useState('');

    // Teacher check
    const isRegularTeacher = session?.user?.role !== 'admin' &&
        session?.user?.name?.toLowerCase() !== 'srsma' &&
        session?.user?.username?.toLowerCase() !== 'srsma';

    // Teacher Mappings & Accounts Admin state
    const [teachersList, setTeachersList] = useState<TeacherUser[]>([]);
    const [teacherMappings, setTeacherMappings] = useState<TeacherMapping[]>([]);
    const [newTeacherName, setNewTeacherName] = useState('');
    const [newTeacherPassword, setNewTeacherPassword] = useState('');
    const [editingTeacherNameId, setEditingTeacherNameId] = useState<number | null>(null);
    const [editedTeacherNameVal, setEditedTeacherNameVal] = useState('');
    const [editedTeacherPasswordVal, setEditedTeacherPasswordVal] = useState('');
    const [isAddingTeacherAction, setIsAddingTeacherAction] = useState(false);
    const [selectedTeacherClasses, setSelectedTeacherClasses] = useState<Record<string, string>>({});
    const [selectedTeacherSubjects, setSelectedTeacherSubjects] = useState<Record<string, string>>({});
    const [selectedTeacherSubjectsMulti, setSelectedTeacherSubjectsMulti] = useState<Record<string, string[]>>({});
    const [mappingToDelete, setMappingToDelete] = useState<{ teacherUsername: string; className: string; subject: string } | null>(null);
    const [teacherPermissions, setTeacherPermissions] = useState<TeacherPermission[]>([]);

    // ── STUDENT ANALYTICS TAB STATE ──
    const [studentAnalytics, setStudentAnalytics] = useState<StudentAnalyticsResponse | null>(null);
    const [studentAnalyticsLoading, setStudentAnalyticsLoading] = useState(false);
    const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>('');
    const [selectedClassFilter, setSelectedClassFilter] = useState<string>('');
    const [studentSearchFilter, setStudentSearchFilter] = useState('');
    const [activeChartMetric, setActiveChartMetric] = useState<'average' | 'attendance' | 'tests'>('average');
    const [rankSortField, setRankSortField] = useState<'rank' | 'name' | 'averagePercentage' | 'testsTaken' | 'attendancePercentage'>('rank');
    const [rankSortDirection, setRankSortDirection] = useState<'asc' | 'desc'>('asc');
    const [selectedPerformanceStudent, setSelectedPerformanceStudent] = useState<{ name: string; rollNo?: string; className?: string } | null>(null);

    const fetchStudentAnalytics = useCallback(async (teacherParam?: string) => {
        setStudentAnalyticsLoading(true);
        try {
            const t = teacherParam !== undefined ? teacherParam : selectedTeacherFilter;
            const url = t ? `/api/admin/student-analytics?teacher=${encodeURIComponent(t)}` : '/api/admin/student-analytics';
            const res = await fetch(url);
            if (!res.ok) {
                toast.error('Failed to load student analytics');
                return;
            }
            const data = await res.json();
            setStudentAnalytics(data);
        } catch (err) {
            console.error('Error fetching student analytics:', err);
            toast.error('Network error loading student analytics');
        } finally {
            setStudentAnalyticsLoading(false);
        }
    }, [selectedTeacherFilter]);

    useEffect(() => {
        if (activeTab === 'studentAnalytics') {
            fetchStudentAnalytics();
        }
    }, [activeTab, fetchStudentAnalytics]);

    const currentSelectedClassData = useMemo(() => {
        if (!studentAnalytics || !selectedClassFilter) return null;
        return studentAnalytics.classes.find(c => c.className === selectedClassFilter) || null;
    }, [studentAnalytics, selectedClassFilter]);

    const sortedClassStudents = useMemo(() => {
        if (!currentSelectedClassData) return [];
        let list = [...currentSelectedClassData.students];

        if (studentSearchFilter.trim()) {
            const q = studentSearchFilter.toLowerCase().trim();
            list = list.filter(s =>
                s.name.toLowerCase().includes(q) ||
                (s.rollNo && s.rollNo.toLowerCase().includes(q))
            );
        }

        list.sort((a, b) => {
            let valA: any = a[rankSortField as keyof ClassStudentAnalytics];
            let valB: any = b[rankSortField as keyof ClassStudentAnalytics];

            if (valA === null || valA === undefined) valA = rankSortDirection === 'asc' ? 999999 : -999999;
            if (valB === null || valB === undefined) valB = rankSortDirection === 'asc' ? 999999 : -999999;

            if (typeof valA === 'string') {
                return rankSortDirection === 'asc'
                    ? valA.localeCompare(valB)
                    : valB.localeCompare(valA);
            }
            return rankSortDirection === 'asc' ? valA - valB : valB - valA;
        });

        return list;
    }, [currentSelectedClassData, studentSearchFilter, rankSortField, rankSortDirection]);

    const handleRankSort = (field: typeof rankSortField) => {
        if (rankSortField === field) {
            setRankSortDirection(d => d === 'asc' ? 'desc' : 'asc');
        } else {
            setRankSortField(field);
            setRankSortDirection(field === 'name' ? 'asc' : 'desc');
        }
    };

    const getRankSortIcon = (field: typeof rankSortField) => {
        if (rankSortField !== field) return '↕';
        return rankSortDirection === 'asc' ? '▲' : '▼';
    };

    const handleExportStudentAnalyticsExcel = () => {
        if (!studentAnalytics) {
            toast.error('No analytics data to export');
            return;
        }

        const wb = xlsx.utils.book_new();

        const overviewRows: any[] = [
            ['INSTITUTE / TEACHER STUDENT PERFORMANCE SUMMARY'],
            ['Generated On', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
            [''],
            ['METRIC', 'VALUE'],
            ['Total Active Students', studentAnalytics.totalStudents],
            ['Total Assigned Classes', studentAnalytics.totalClasses],
            ['Total Tests Conducted', studentAnalytics.totalTests],
            ['Overall Academic Average (%)', `${studentAnalytics.overallAverage}%`],
            ['Overall Attendance Rate (%)', `${studentAnalytics.overallAttendanceRate}%`],
            [''],
            ['GRADE TIER BREAKDOWN', 'STUDENTS COUNT'],
            ['Distinction (>= 80%)', studentAnalytics.systemGradeDistribution.distinction],
            ['First Class (60 - 79%)', studentAnalytics.systemGradeDistribution.firstClass],
            ['Second Class (40 - 59%)', studentAnalytics.systemGradeDistribution.secondClass],
            ['Needs Support (< 40%)', studentAnalytics.systemGradeDistribution.needsAttention],
            [''],
            ['TOP 3 ACHIEVERS'],
            ['Rank', 'Student Name', 'Roll No', 'Class', 'Average (%)', 'Tests Taken'],
            ...studentAnalytics.topAchievers.map(t => [t.rank, t.name, t.rollNo || '—', t.displayName, `${t.averagePercentage}%`, t.testsTaken]),
            [''],
            ['CLASSES SUMMARY'],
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
        const wsOverview = xlsx.utils.aoa_to_sheet(overviewRows);
        xlsx.utils.book_append_sheet(wb, wsOverview, 'Summary Overview');

        const allStudentsRows: any[] = [
            ['Class', 'Rank', 'Student Name', 'Roll No', 'Status', 'Tests Taken', 'Total Tests', 'Attendance (%)', 'Overall Average (%)']
        ];
        studentAnalytics.classes.forEach(cls => {
            cls.students.forEach(st => {
                allStudentsRows.push([
                    cls.displayName,
                    st.rank || '—',
                    st.name,
                    st.rollNo || '—',
                    st.status,
                    st.testsTaken,
                    st.totalTests,
                    `${st.attendancePercentage}%`,
                    `${st.averagePercentage}%`
                ]);
            });
        });
        const wsAllStudents = xlsx.utils.aoa_to_sheet(allStudentsRows);
        xlsx.utils.book_append_sheet(wb, wsAllStudents, 'Students Leaderboard');

        const teacherPrefix = selectedTeacherFilter ? `Teacher_${selectedTeacherFilter.replace(/\s+/g, '_')}_` : '';
        xlsx.writeFile(wb, `${teacherPrefix}Student_Analytics_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
        toast.success('Analytics Excel workbook exported successfully!');
    };

    const handleSaveTopicDetails = async () => {
        if (!selectedClass || !selectedSubject || !selectedTopic || !topicDetails) return;
        if (!isSubjectEditable) {
            toast.error('You do not have permission to edit topic details for this subject');
            return;
        }
        setIsSavingTopicDetails(true);
        try {
            const res = await fetch('/api/admin/topic', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    className: selectedClass,
                    oldSubject: selectedSubject,
                    oldTopicName: selectedTopic,
                    newSubject: editTopicSubject,
                    newTopicName: editTopicName,
                    newTestDate: editTopicDate,
                    newTotalMarks: editTopicTotalMarks
                })
            });
            const result = await res.json();
            if (result.success) {
                toast.success('Topic details updated');
                setIsEditingTopicDetails(false);
                if (selectedSubject !== editTopicSubject) {
                    setSelectedSubject(editTopicSubject);
                } else {
                    await refreshBatchData();
                }
                setSelectedTopic(editTopicName);
            } else {
                toast.error(result.error || 'Failed to update topic details');
            }
        } catch (error) {
            toast.error('Error updating topic details');
        } finally {
            setIsSavingTopicDetails(false);
        }
    };

    // Class Management
    const [newClassNameInput, setNewClassNameInput] = useState('');
    const [editingClass, setEditingClass] = useState<string | null>(null);
    const [editedClassName, setEditedClassName] = useState('');
    const [isManagingClassAction, setIsManagingClassAction] = useState(false);

    // Student Management
    const [editingStudentName, setEditingStudentName] = useState<string | null>(null);
    const [editedStudentNameValue, setEditedStudentNameValue] = useState('');
    const [editedStudentEmailValue, setEditedStudentEmailValue] = useState('');
    const [editedStudentPasswordValue, setEditedStudentPasswordValue] = useState('');
    const [isManagingStudentAction, setIsManagingStudentAction] = useState(false);

    const refreshBatchData = useCallback(async () => {
        if (!selectedClass || !selectedSubject) return;

        setLoading(true);
        try {
            const response = await fetch(`/api/data?type=batch&class=${encodeURIComponent(selectedClass)}&subject=${encodeURIComponent(selectedSubject)}`);
            const data = await response.json();

            let currentTopics: any[] = [];
            const currentAllStudents = new Set<string>();

            if (Array.isArray(data) && data.length > 0) {
                const subject = data[0];
                currentTopics = subject.topics || [];
                setBatchData(currentTopics);

                currentTopics.forEach((topic: any) => {
                    topic.students?.forEach((student: any) => {
                        if (student.name) currentAllStudents.add(student.name);
                    });
                });
            } else {
                setBatchData([]);
            }

            setSelectedTopic((prev) => {
                if (prev && currentTopics.some((topic: any) => topic.topicName === prev)) return prev;
                return null;
            });

            setSelectedStudent((prev) => {
                if (prev && currentAllStudents.has(prev)) return prev;
                return '';
            });
        } catch (error) {
            console.error(error);
            setBatchData([]);
        } finally {
            setLoading(false);
        }
    }, [selectedClass, selectedSubject]);

    const refreshStudents = useCallback(async () => {
        if (!selectedClass) return;

        try {
            const response = await fetch(`/api/admin/students?class=${encodeURIComponent(selectedClass)}`);
            const data = await response.json();

            if (Array.isArray(data)) {
                const sortedStudents = data.sort((a, b) => String(a.rollNo || a.username).localeCompare(String(b.rollNo || b.username)));
                setStudents(sortedStudents);

                const newUploadStudents = sortedStudents
                    .filter((student) => student.status !== 'Deleted')
                    .map((student) => ({ name: student.username, marks: '', comments: '' }));
                setUploadStudents(newUploadStudents);
            }
        } catch (error) {
            console.error(error);
        }
    }, [selectedClass]);

    useEffect(() => {
        if (status === 'unauthenticated') router.push('/login');
        if (session && session.user?.role === 'student') router.push('/dashboard');
    }, [status, session, router]);

    useEffect(() => {
        if (isRegularTeacher && (activeTab === 'manage' || activeTab === 'analytics' || activeTab === 'manage-teachers')) {
            setActiveTab('analysis');
        }
    }, [activeTab, isRegularTeacher]);

    // Load teacher permissions on mount (or if user changes)
    const fetchTeacherPermissions = useCallback(async () => {
        if (isRegularTeacher) {
            try {
                const res = await fetch('/api/data?type=teacher-permissions');
                const data = await res.json();
                if (data && Array.isArray(data.permissions)) {
                    setTeacherPermissions(data.permissions);
                }
            } catch (err) {
                console.error('Error fetching teacher permissions:', err);
            }
        }
    }, [isRegularTeacher]);

    const fetchTeachersAndMappings = useCallback(async () => {
        if (!isRegularTeacher) {
            try {
                const res = await fetch('/api/admin/teachers');
                if (!res.ok) {
                    const data = await res.json();
                    toast.error(`Failed to load teachers: ${data.error || 'Server error'}`);
                    return;
                }
                const data = await res.json();
                if (data) {
                    if (Array.isArray(data.teachers)) setTeachersList(data.teachers);
                    if (Array.isArray(data.mappings)) setTeacherMappings(data.mappings);
                }
            } catch (err) {
                toast.error('Network error loading teachers');
            }
        }
    }, [isRegularTeacher]);

    useEffect(() => {
        fetchTeacherPermissions();
    }, [fetchTeacherPermissions]);

    useEffect(() => {
        fetchTeachersAndMappings();
    }, [fetchTeachersAndMappings]);

    const handleAddNewTeacher = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTeacherName.trim() || !newTeacherPassword.trim()) return;
        setIsAddingTeacherAction(true);
        try {
            const res = await fetch('/api/admin/teachers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'addTeacher', name: newTeacherName.trim(), password: newTeacherPassword.trim() })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Teacher added successfully');
                setNewTeacherName('');
                setNewTeacherPassword('');
                await fetchTeachersAndMappings();
            } else {
                toast.error(data.error || 'Failed to add teacher');
            }
        } catch (err) {
            toast.error('Error adding teacher');
        } finally {
            setIsAddingTeacherAction(false);
        }
    };

    const handleSaveTeacherEdit = async (teacher: any) => {
        if (!editedTeacherNameVal.trim()) return;
        try {
            const res = await fetch('/api/admin/teachers', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ oldName: teacher.name, newName: editedTeacherNameVal.trim(), password: editedTeacherPasswordVal })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Teacher details updated');
                setEditingTeacherNameId(null);
                await fetchTeachersAndMappings();
            } else {
                toast.error(data.error || 'Failed to update teacher');
            }
        } catch (err) {
            toast.error('Error updating teacher');
        }
    };

    const handleDeleteTeacher = async (name: string) => {
        if (!window.confirm(`Are you sure you want to delete teacher ${name} and all their mappings?`)) return;
        try {
            const res = await fetch('/api/admin/teachers', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'deleteTeacher', name })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Teacher deleted successfully');
                await fetchTeachersAndMappings();
            } else {
                toast.error(data.error || 'Failed to delete teacher');
            }
        } catch (err) {
            toast.error('Error deleting teacher');
        }
    };

    const getDynamicSubjectsForClass = (clsName: string) => {
        if (!clsName) return [];
        const is11Or12 = ['Class_11', 'Class_12', 'Class_12+'].includes(clsName);
        if (is11Or12) {
            return ['Maths', 'Physics', 'Chemistry'];
        }
        return ['Maths', 'Physics', 'Chemistry', 'Biology'];
    };

    const handleAddMultiMapping = async (teacherUsername: string) => {
        const cls = selectedTeacherClasses[teacherUsername];
        const subs = selectedTeacherSubjectsMulti[teacherUsername] || [];
        if (!cls || subs.length === 0) return;

        let successCount = 0;
        let failCount = 0;
        let lastError = '';

        for (const sub of subs) {
            try {
                const res = await fetch('/api/admin/teachers', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'addMapping', teacherUsername, className: cls, subject: sub })
                });
                const data = await res.json();
                if (data.success) {
                    successCount++;
                } else {
                    failCount++;
                    lastError = data.error || 'Failed to add mapping';
                }
            } catch (err) {
                failCount++;
                lastError = 'Network error adding mapping';
            }
        }

        if (successCount > 0) {
            toast.success(`Successfully added ${successCount} mapping(s)`);
            setSelectedTeacherClasses(prev => ({ ...prev, [teacherUsername]: '' }));
            setSelectedTeacherSubjectsMulti(prev => ({ ...prev, [teacherUsername]: [] }));
            await fetchTeachersAndMappings();
        }
        if (failCount > 0) {
            toast.error(`Failed to add ${failCount} mapping(s): ${lastError}`);
        }
    };

    const handleDeleteMapping = (teacherUsername: string, className: string, subject: string) => {
        setMappingToDelete({ teacherUsername, className, subject });
    };

    const confirmDeleteMapping = async () => {
        if (!mappingToDelete) return;
        const { teacherUsername, className, subject } = mappingToDelete;
        try {
            const res = await fetch('/api/admin/teachers', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'deleteMapping', teacherUsername, className, subject })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Mapping removed successfully');
                await fetchTeachersAndMappings();
            } else {
                toast.error(data.error || 'Failed to remove mapping');
            }
        } catch (err) {
            toast.error('Error removing mapping');
        } finally {
            setMappingToDelete(null);
        }
    };

    const fetchClasses = async () => {
        try {
            const res = await fetch('/api/data?type=classes');
            const data = await res.json();
            if (Array.isArray(data)) {
                const order = ['Class_12+', 'Class_12', 'Class_11', 'Class_10', 'Class_9', 'Class_8'];
                const sortedClasses = data.sort((a, b) => {
                    const idxA = order.indexOf(a);
                    const idxB = order.indexOf(b);
                    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                    if (idxA !== -1) return -1;
                    if (idxB !== -1) return 1;
                    return String(b).localeCompare(String(a));
                });
                setClasses(sortedClasses);
                if (sortedClasses.length > 0 && !selectedClass) {
                    const defaultClass = sortedClasses.find((c: string) => c === 'Class_12+') || sortedClasses[0];
                    setSelectedClass(defaultClass);
                }
            }
        } catch (error) {
            console.error(error);
        }
    };

    useEffect(() => {
        fetchClasses();
    }, []);

    useEffect(() => {
        if (!selectedClass) return;
        setSelectedSubject('');
        fetch(`/api/data?type=subjects&class=${encodeURIComponent(selectedClass)}`)
            .then(res => res.json())
            .then(data => {
                if (Array.isArray(data)) {
                    const sortedSubjects = sortSubjects(data, selectedClass);

                    setSubjects(sortedSubjects);
                    if (sortedSubjects.length > 0) {
                        let defaultSub = sortedSubjects[0];
                        if (isRegularTeacher && teacherPermissions.length > 0) {
                            const taughtSub = sortedSubjects.find(sub =>
                                teacherPermissions.some((p: TeacherPermission) =>
                                    p.class_name.toLowerCase() === selectedClass.toLowerCase() &&
                                    p.subject.toLowerCase() === sub.toLowerCase()
                                )
                            );
                            if (taughtSub) {
                                defaultSub = taughtSub;
                            }
                        }
                        setSelectedSubject(defaultSub);
                    }
                }
            });
    }, [selectedClass, isRegularTeacher, teacherPermissions]);

    useEffect(() => {
        if (!selectedClass || !selectedSubject) return;
        refreshBatchData();
    }, [selectedClass, selectedSubject, refreshBatchData]);

    useEffect(() => {
        if (selectedTopic && batchData.length > 0) {
            setTopicDetails(batchData.find(t => t.topicName === selectedTopic) || null);
        } else {
            setTopicDetails(null);
        }
        // Reset custom cutoffs when topic changes
        setCustomHighCutoff(null);
        setCustomLowCutoff(null);
    }, [selectedTopic, batchData]);

    useEffect(() => {
        setCustomHighCutoff(null);
        setCustomLowCutoff(null);
    }, [activeTab]);

    useEffect(() => {
        if (selectedClass) {
            refreshStudents();
        }
    }, [selectedClass, refreshStudents]);



    const handleAddStudent = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newStudentName.trim() || !selectedClass) return;

        setIsAddingStudent(true);
        try {
            const res = await fetch('/api/admin/students', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ studentName: newStudentName.trim(), className: selectedClass })
            });
            const result = await res.json();
            if (result.success) {
                await refreshStudents();
                setNewStudentName('');
                toast.success(result.message || 'Student added successfully!');
            } else {
                toast.error(result.error || 'Failed to add student');
            }
        } catch (error) {
            console.error(error);
            toast.error('Error adding student');
        } finally {
            setIsAddingStudent(false);
        }
    };

    const handleDeleteStudent = async (studentName: string) => {
        if (!window.confirm(`Are you sure you want to remove ${studentName} from ${selectedClass.replace(/_/g, ' ')}?`)) return;
        try {
            const res = await fetch('/api/admin/students', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ studentName, className: selectedClass })
            });
            const result = await res.json();
            if (result.success) {
                await refreshStudents();
                toast.success(`Removed ${studentName}.`);
            } else {
                toast.error(result.error || 'Failed to delete student');
            }
        } catch (error) {
            console.error(error);
            toast.error('Error deleting student');
        }
    };

    const handleRestoreStudent = async (studentName: string) => {
        try {
            const res = await fetch('/api/admin/students', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ studentName, className: selectedClass, action: 'restore' })
            });
            const result = await res.json();
            if (result.success) {
                await refreshStudents();
                toast.success(`Restored ${studentName}.`);
            } else {
                toast.error(result.error || 'Failed to restore student');
            }
        } catch (error) {
            console.error(error);
            toast.error('Error restoring student');
        }
    };

    const handleUploadMarks = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedClass || !selectedSubject || !uploadTopicName || !uploadTotalMarks) return;
        if (!isSubjectEditable) {
            toast.error('You do not have permission to upload marks for this subject');
            return;
        }

        setIsUploading(true);
        try {
            const payload = {
                className: selectedClass,
                subject: selectedSubject,
                topicName: uploadTopicName,
                date: uploadDate,
                totalMarks: Number(uploadTotalMarks),
                students: uploadStudents
            };

            const res = await fetch('/api/data/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await res.json();
            if (result.success) {
                toast.success('Marks uploaded successfully!');
                setUploadTopicName('');
                setUploadTotalMarks('');
                setUploadStudents(prev => prev.map(s => ({ ...s, marks: '', comments: '' })));
                await refreshBatchData();
            } else {
                toast.error(result.error || 'Failed to upload marks');
            }
        } catch (error) {
            console.error(error);
            toast.error('Error uploading marks');
        } finally {
            setIsUploading(false);
        }
    };

    // Calculate dynamic cutoffs based on marks array
    const calculateCutoffs = (marksArray: (number | null)[]) => {
        const validMarks = marksArray.filter((m): m is number => m !== null && typeof m === 'number');
        if (validMarks.length === 0) return { mean: 0, sd: 0, high: 0, low: 0 };
        const mean = validMarks.reduce((a, b) => a + b, 0) / validMarks.length;
        const variance = validMarks.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / validMarks.length;
        const sd = Math.sqrt(variance);
        return {
            mean,
            sd,
            high: customHighCutoff !== null ? customHighCutoff : mean + sd,
            low: customLowCutoff !== null ? customLowCutoff : mean - sd
        };
    };

    const getColorForMark = (mark: number | null, highCutoff: number, lowCutoff: number) => {
        if (mark === null) return { bg: '#fee2e2', text: '#991b1b' }; // Default for absent? Actually absent is '-'
        if (mark > highCutoff) return { bg: '#dcfce7', text: '#166534' }; // Green
        if (mark < lowCutoff) return { bg: '#fee2e2', text: '#991b1b' }; // Red
        return { bg: '#fef9c3', text: '#854d0e' }; // Yellow
    };

    const isSubjectEditable = useMemo(() => {
        if (!isRegularTeacher) return true;
        if (!selectedClass || !selectedSubject) return false;

        // Combined is editable by default if the teacher is teaching any subject in Class 11, 12, or 12+
        if (selectedSubject.toLowerCase() === 'combined' && ['class_11', 'class_12', 'class_12+'].includes(selectedClass.toLowerCase())) {
            return teacherPermissions.some(
                (p: any) => p.class_name.toLowerCase() === selectedClass.toLowerCase()
            );
        }

        return teacherPermissions.some(
            (p: any) => p.class_name.toLowerCase() === selectedClass.toLowerCase() &&
                p.subject.toLowerCase() === selectedSubject.toLowerCase()
        );
    }, [isRegularTeacher, selectedClass, selectedSubject, teacherPermissions]);

    // BUG-01 FIX: useMemo must be called BEFORE any early returns (React Rules of Hooks).
    const pivotTableData = useMemo(() => {
        if (!batchData || batchData.length === 0) return [];
        const studentMap: Record<string, any> = {};

        batchData.forEach(topic => {
            topic.students?.forEach((s: any) => {
                if (!studentMap[s.name]) {
                    studentMap[s.name] = { name: s.name, totalPercentage: 0, presentCount: 0, naCount: 0, testMarks: {} };
                }
                let p = null;
                if (s.marks !== null) {
                    if (s.marks === -1) {
                        p = 'NA';
                        studentMap[s.name].naCount += 1;
                    } else {
                        p = s.percentage !== undefined ? s.percentage : Math.round((s.marks / topic.totalMarks) * 100);
                        studentMap[s.name].totalPercentage += p;
                        studentMap[s.name].presentCount += 1;
                    }
                }
                studentMap[s.name].testMarks[topic.topicName] = p;
            });
        });

        // Add active class students missing from batchData topics
        const activeClassStudents = students.filter(st => st.status !== 'Deleted');
        activeClassStudents.forEach(st => {
            const stName = st.username || st.name;
            if (stName && !studentMap[stName]) {
                studentMap[stName] = { name: stName, totalPercentage: 0, presentCount: 0, naCount: 0, testMarks: {} };
            }
        });

        Object.values(studentMap).forEach(student => {
            if (student.presentCount > 0) {
                student.averagePercentage = student.totalPercentage / student.presentCount;
            } else if (student.naCount > 0) {
                student.averagePercentage = -2; // Special flag for all-NA
            } else {
                student.averagePercentage = -1; // So they go to the bottom
            }
        });

        return Object.values(studentMap).sort((a, b) => b.averagePercentage - a.averagePercentage);
    }, [batchData, students]);

    const tableData = useMemo(() => {
        if (!topicDetails) return [];

        const activeClassStudents = students.filter(s => s.status !== 'Deleted');
        const existingStudentNames = new Set((topicDetails.students || []).map((s: any) => s.name));

        const result = (topicDetails.students || []).map((s: any) => ({
            date: topicDetails.date,
            topic: topicDetails.topicName,
            subject: selectedSubject,
            totalMarks: topicDetails.totalMarks,
            classAverage: topicDetails.classAverage,
            topperMarks: topicDetails.topperMarks,
            ...s
        }));

        activeClassStudents.forEach(st => {
            const stName = st.username || st.name;
            if (stName && !existingStudentNames.has(stName)) {
                result.push({
                    date: topicDetails.date,
                    topic: topicDetails.topicName,
                    subject: selectedSubject,
                    totalMarks: topicDetails.totalMarks,
                    classAverage: topicDetails.classAverage,
                    topperMarks: topicDetails.topperMarks,
                    name: stName,
                    marks: -1, // NA
                    percentage: null,
                    rank: null,
                    comments: null
                });
            }
        });

        return result;
    }, [topicDetails, selectedSubject, students]);

    if (status === 'loading') return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', color: '#64748b' }}>Loading...</div>;
    if (!session) return null;

    const chartData = batchData.map(topic => ({
        topic: topic.topicName,
        'Class Average': topic.classAveragePercentage ?? 0,
        'Topper': topic.topperPercentage ?? 0
    }));

    const overallAvg = batchData.length > 0
        ? Math.round(batchData.reduce((a: number, c: any) => a + (c.classAveragePercentage || 0), 0) / batchData.length)
        : 0;

    const tableMarksArray = tableData.map((s: any) => s.marks);
    const { high: highCutoff, low: lowCutoff } = calculateCutoffs(tableMarksArray);

    const uploadMarksArray = uploadStudents.filter(s => s.marks !== '').map(s => Number(s.marks)).filter(m => !isNaN(m));
    const { high: uploadHighCutoff, low: uploadLowCutoff } = calculateCutoffs(uploadMarksArray);

    const handleDownloadTopic = (topic: any) => {
        try {
            const d = new Date(topic.date);
            const activeClassStudents = students.filter(st => st.status !== 'Deleted');
            const existingNames = new Set((topic.students || []).map((s: any) => s.name));
            const topicStudents = [...(topic.students || [])];
            activeClassStudents.forEach(st => {
                const stName = st.username || st.name;
                if (stName && !existingNames.has(stName)) {
                    topicStudents.push({ name: stName, marks: -1, comments: '' });
                }
            });
            const wsData = [
                ["Date", d.toLocaleDateString(), "Total Marks", topic.totalMarks],
                ["Name", "Marks", "Comments"],
                ...topicStudents.map((s: any) => [s.name, s.marks === -1 ? 'NA' : (s.marks !== null ? s.marks : 'AB'), s.comments || ''])
            ];
            const ws = xlsx.utils.aoa_to_sheet(wsData);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, "Marks");
            xlsx.writeFile(wb, `${selectedClass}_${selectedSubject}_${topic.topicName.replace(/\//g, '-')}.xlsx`);
        } catch (e) { toast.error("Failed to download"); }
    };

    const handleDownloadTemplate = () => {
        if (!selectedClass || !selectedSubject) return;
        try {
            const wsData = [
                ["Date", uploadDate, "Total Marks", uploadTotalMarks || "100"],
                ["Name", "Marks", "Comments"],
                ...students.filter(s => s.status !== 'Deleted').map(s => [s.username, "", ""])
            ];
            const ws = xlsx.utils.aoa_to_sheet(wsData);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, "Marks");
            xlsx.writeFile(wb, `${selectedClass}_${selectedSubject}_Template.xlsx`);
        } catch (e) { toast.error("Failed to download"); }
    };

    const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Auto-populate topic name from the file name (without extension)
        const fileName = file.name;
        const topicNameFromFileName = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
        setUploadTopicName(topicNameFromFileName);

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const wb = xlsx.read(bstr, { type: 'binary', cellDates: true });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data: any[] = xlsx.utils.sheet_to_json(ws, { header: 1 });
                const row1 = data[0];
                if (row1 && row1[0] === 'Date' && row1[2] === 'Total Marks') {
                    if (row1[1]) {
                        const dateObj = new Date(row1[1]);
                        if (!isNaN(dateObj.getTime())) setUploadDate(dateObj.toISOString().split('T')[0]);
                    }
                    if (row1[3] !== undefined) setUploadTotalMarks(String(row1[3]));
                }
                const studentsData = data.slice(2).map(r => ({ name: r[0], marks: r[1] !== undefined && String(r[1]).toUpperCase() !== 'AB' ? String(r[1]) : '', comments: r[2] || '' })).filter(s => s.name);
                setUploadStudents(prev => {
                    const next = [...prev];
                    studentsData.forEach(s => {
                        const idx = next.findIndex(ps => ps.name === s.name);
                        if (idx !== -1) next[idx] = { ...next[idx], marks: s.marks, comments: s.comments };
                        else next.push({ name: s.name, marks: s.marks, comments: s.comments });
                    });
                    return next;
                });
                toast.success('Excel loaded! You can now verify and save.');
                e.target.value = '';
            } catch (err) { toast.error('Failed to parse Excel'); }
        };
        reader.readAsBinaryString(file);
    };

    const handleSaveStudentMark = async (studentName: string) => {
        if (!selectedClass || !selectedSubject || !selectedTopic || !topicDetails) return;
        if (!isSubjectEditable) {
            toast.error('You do not have permission to edit marks for this subject');
            return;
        }
        const trimmed = draftStudentMarks.trim().toUpperCase();
        const parsedMarks = (trimmed === '' || trimmed === 'AB')
            ? null
            : (trimmed === 'NA' ? -1 : Number(draftStudentMarks.trim()));

        if (trimmed !== '' && trimmed !== 'AB' && trimmed !== 'NA' && (parsedMarks === null || isNaN(parsedMarks) || parsedMarks < 0 || parsedMarks > topicDetails.totalMarks)) {
            toast.error(`Enter valid marks between 0 and ${topicDetails.totalMarks} or NA`);
            return;
        }

        setIsSavingMark(true);
        try {
            const res = await fetch('/api/data/performance', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    className: selectedClass,
                    subject: selectedSubject,
                    topicName: selectedTopic,
                    studentName,
                    marks: parsedMarks,
                    comments: draftStudentComments
                })
            });
            const result = await res.json();
            if (result.success) {
                toast.success('Marks updated');
                setEditingStudentRow(null);
                await refreshBatchData();
            } else {
                toast.error(result.error || 'Failed to update marks');
            }
        } catch (error) {
            toast.error('Error updating marks');
        } finally {
            setIsSavingMark(false);
        }
    };

    const handleStartBulkEdit = () => {
        const initialDraft: Record<string, { marks: string; comments: string }> = {};
        tableData.forEach((s: any) => {
            initialDraft[s.name] = {
                marks: s.marks === -1 ? 'NA' : s.marks !== null ? String(s.marks) : '',
                comments: s.comments || ''
            };
        });
        setBulkDraft(initialDraft);
        setIsBulkEditing(true);
    };

    const handleSaveBulkMarks = async () => {
        if (!selectedClass || !selectedSubject || !selectedTopic || !topicDetails) return;
        if (!isSubjectEditable) {
            toast.error('You do not have permission to edit marks for this subject');
            return;
        }

        // Validation
        for (const [studentName, draft] of Object.entries(bulkDraft)) {
            const m = draft.marks.trim().toUpperCase();
            if (m !== '' && m !== 'AB' && m !== 'NA') {
                const num = Number(draft.marks.trim());
                if (isNaN(num) || num < 0 || num > topicDetails.totalMarks) {
                    toast.error(`Enter valid marks between 0 and ${topicDetails.totalMarks} or NA for ${studentName}`);
                    return;
                }
            }
        }

        setIsSavingBulk(true);
        try {
            const updates = Object.entries(bulkDraft).map(([studentName, draft]) => {
                const m = draft.marks.trim().toUpperCase();
                const marksValue = (m === '' || m === 'AB')
                    ? null
                    : (m === 'NA' ? -1 : Number(draft.marks.trim()));
                return {
                    studentName,
                    marks: marksValue,
                    comments: draft.comments.trim() || null
                };
            });

            const res = await fetch('/api/data/performance', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    isBulk: true,
                    className: selectedClass,
                    subject: selectedSubject,
                    topicName: selectedTopic,
                    updates
                })
            });

            const result = await res.json();
            if (result.success) {
                toast.success('All marks updated successfully');
                setIsBulkEditing(false);
                await refreshBatchData();
            } else {
                toast.error(result.error || 'Failed to update marks');
            }
        } catch (error) {
            toast.error('Error updating marks');
        } finally {
            setIsSavingBulk(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, field: 'marks' | 'remarks', index: number) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const nextInput = document.getElementById(`${field}-${index + 1}`);
            if (nextInput) {
                (nextInput as HTMLInputElement).focus();
                (nextInput as HTMLInputElement).select();
            }
        } else if (e.key === 'Tab') {
            e.preventDefault();
            if (e.shiftKey) {
                if (field === 'remarks') {
                    const prevInput = document.getElementById(`marks-${index}`);
                    if (prevInput) {
                        (prevInput as HTMLInputElement).focus();
                        (prevInput as HTMLInputElement).select();
                    }
                } else {
                    const prevInput = document.getElementById(`remarks-${index - 1}`);
                    if (prevInput) {
                        (prevInput as HTMLInputElement).focus();
                        (prevInput as HTMLInputElement).select();
                    }
                }
            } else {
                if (field === 'marks') {
                    const nextInput = document.getElementById(`remarks-${index}`);
                    if (nextInput) {
                        (nextInput as HTMLInputElement).focus();
                        (nextInput as HTMLInputElement).select();
                    }
                } else {
                    const nextInput = document.getElementById(`marks-${index + 1}`);
                    if (nextInput) {
                        (nextInput as HTMLInputElement).focus();
                        (nextInput as HTMLInputElement).select();
                    }
                }
            }
        }
    };

    return (
        <>
            <Header />
            <main className="container" style={{ paddingBottom: '3rem', paddingTop: '1rem' }}>

                {/* Page Title */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1e293b', margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                        Teacher Dashboard
                    </h2>
                </div>

                {/* Tabs */}
                <div className="tabs">
                    <button onClick={() => setActiveTab('analysis')} className={`tab-btn ${activeTab === 'analysis' ? 'active' : ''}`}>📈 Subject Analysis</button>
                    <button onClick={() => setActiveTab('studentAnalytics')} className={`tab-btn ${activeTab === 'studentAnalytics' ? 'active' : ''}`}>🎓 Student Analytics</button>
                    <button onClick={() => setActiveTab('students')} className={`tab-btn ${activeTab === 'students' ? 'active' : ''}`}>👤 Student Dashboard</button>
                    {!isRegularTeacher && (
                        <button onClick={() => setActiveTab('manage')} className={`tab-btn ${activeTab === 'manage' ? 'active' : ''}`}>👥 Class Manager</button>
                    )}
                    <button onClick={() => setActiveTab('upload')} className={`tab-btn ${activeTab === 'upload' ? 'active' : ''}`}>📤 Upload Marks</button>
                    {!isRegularTeacher && (
                        <button onClick={() => setActiveTab('manage-teachers')} className={`tab-btn ${activeTab === 'manage-teachers' ? 'active' : ''}`}>👥 Manage Teachers</button>
                    )}
                </div>

                {/* Controls */}
                {activeTab !== 'manage-teachers' && activeTab !== 'studentAnalytics' && (
                    <div className="card" style={{ marginBottom: '1.5rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem', alignItems: 'start' }}>

                            {/* Class Select */}
                            <div>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Class</label>
                                <select
                                    value={selectedClass}
                                    onChange={e => setSelectedClass(e.target.value)}
                                    style={{
                                        width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem',
                                        fontSize: '0.9rem', backgroundColor: '#f8fafc', cursor: 'pointer', outline: 'none'
                                    }}
                                >
                                    {classes.map(c => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                                </select>
                            </div>

                            {/* Subject Buttons */}
                            {activeTab !== 'manage' && (
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Subject</label>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        {subjects.map(s => (
                                            <button
                                                key={s}
                                                onClick={() => setSelectedSubject(s)}
                                                style={{
                                                    padding: '0.5rem 1rem',
                                                    borderRadius: '0.5rem',
                                                    fontSize: '0.85rem',
                                                    fontWeight: 600,
                                                    border: selectedSubject === s ? 'none' : '1px solid #e2e8f0',
                                                    backgroundColor: selectedSubject === s ? (SUBJECT_COLORS[s as keyof typeof SUBJECT_COLORS] || SUBJECT_COLORS.default) : '#fff',
                                                    color: selectedSubject === s ? '#fff' : '#475569',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s',
                                                }}
                                            >
                                                {s}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'analysis' && (
                    loading ? (
                        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
                            <p style={{ color: '#94a3b8' }}>Loading data...</p>
                        </div>
                    ) : batchData.length === 0 ? (
                        /* Empty State */
                        <div className="card" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
                            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📋</div>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>No Data Available</h3>
                            <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                                No performance data found for <strong>{selectedSubject}</strong> in <strong>{selectedClass.replace(/_/g, ' ')}</strong>.
                            </p>
                            <p style={{ color: '#cbd5e1', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                                Please upload an Excel file using the Upload Marks tab.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Stats Row */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                                <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #1a365d' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500 }}>Total Topics</p>
                                        <BookOpen size={18} color="#1a365d" />
                                    </div>
                                    <p style={{ fontSize: '2rem', fontWeight: 700, color: '#1a365d' }}>{batchData.length}</p>
                                </div>
                                <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #d4942a' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500 }}>Overall Class Avg</p>
                                        <TrendingUp size={18} color="#d4942a" />
                                    </div>
                                    <p style={{ fontSize: '2rem', fontWeight: 700, color: '#d4942a' }}>{overallAvg}%</p>
                                </div>
                                <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500 }}>Students</p>
                                        <Users size={18} color="#10b981" />
                                    </div>
                                    <p style={{ fontSize: '2rem', fontWeight: 700, color: '#10b981' }}>{students.filter(s => s.status !== 'Deleted').length}</p>
                                </div>
                            </div>

                            {/* Student Performance Matrix */}
                            <div className="card" style={{ marginBottom: '1.5rem', overflow: 'hidden' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showPerformanceMatrix ? '1rem' : 0 }}>
                                    <h3 className="card-title" style={{ margin: 0, color: subjectColor }}>Student Performance Overview</h3>
                                    <button
                                        onClick={() => setShowPerformanceMatrix(!showPerformanceMatrix)}
                                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
                                    >
                                        {showPerformanceMatrix ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                    </button>
                                </div>
                                {showPerformanceMatrix && (
                                    <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '400px', border: '1px solid #e2e8f0', borderRadius: '0.5rem' }}>
                                        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', position: 'relative' }}>
                                            <thead style={{ position: 'sticky', top: 0, zIndex: 10, backgroundColor: '#f8fafc', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                                                <tr>
                                                    <th style={{ position: 'sticky', left: 0, zIndex: 11, backgroundColor: '#f8fafc', textAlign: 'left', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600, borderBottom: '2px solid #e2e8f0', borderRight: '1px solid #e2e8f0' }}>Student Name</th>
                                                    {batchData.map((topic, index) => (
                                                        <th key={index} style={{ textAlign: 'center', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600, minWidth: '80px', borderBottom: '2px solid #e2e8f0' }}>
                                                            {topic.topicName} (%)
                                                        </th>
                                                    ))}
                                                    <th style={{ textAlign: 'center', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600, minWidth: '90px', borderBottom: '2px solid #e2e8f0' }}>Avg (%)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {pivotTableData.map((student, idx) => (
                                                    <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                                        <td style={{ position: 'sticky', left: 0, zIndex: 5, backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc', padding: '0.75rem 1rem', fontWeight: 500, color: '#334155', borderRight: '1px solid #e2e8f0', borderBottom: '1px solid #f1f5f9' }}>{student.name}</td>
                                                        {batchData.map((topic, tIdx) => {
                                                            const mark = student.testMarks[topic.topicName];
                                                            return (
                                                                <td key={tIdx} style={{ textAlign: 'center', padding: '0.75rem 1rem', color: mark !== null && mark !== undefined ? '#334155' : '#cbd5e1', borderBottom: '1px solid #f1f5f9' }}>
                                                                    {mark !== null && mark !== undefined ? (mark === 'NA' ? 'NA' : `${mark}%`) : 'AB'}
                                                                </td>
                                                            );
                                                        })}
                                                        <td style={{ textAlign: 'center', padding: '0.75rem 1rem', fontWeight: 600, color: '#1a365d', borderBottom: '1px solid #f1f5f9' }}>
                                                            {student.averagePercentage === -2 ? 'NA' : student.averagePercentage === -1 ? 'AB' : `${Number(student.averagePercentage).toFixed(1)}%`}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Batch Performance Trend - Table or Graph */}
                            <div className="card" style={{ marginBottom: '1.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                                    <h3 className="card-title" style={{ margin: 0, color: subjectColor }}>Batch Performance Trend</h3>
                                    <div style={{ display: 'flex', gap: '0.5rem', background: '#f1f5f9', padding: '0.25rem', borderRadius: '0.5rem' }}>
                                        <button
                                            onClick={() => setViewMode('table')}
                                            style={{
                                                padding: '0.35rem 0.75rem',
                                                borderRadius: '0.35rem',
                                                border: 'none',
                                                backgroundColor: viewMode === 'table' ? '#fff' : 'transparent',
                                                color: viewMode === 'table' ? '#0f172a' : '#64748b',
                                                fontWeight: viewMode === 'table' ? 600 : 500,
                                                fontSize: '0.8rem',
                                                boxShadow: viewMode === 'table' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Table
                                        </button>
                                        <button
                                            onClick={() => setViewMode('graph')}
                                            style={{
                                                padding: '0.35rem 0.75rem',
                                                borderRadius: '0.35rem',
                                                border: 'none',
                                                backgroundColor: viewMode === 'graph' ? '#fff' : 'transparent',
                                                color: viewMode === 'graph' ? '#0f172a' : '#64748b',
                                                fontWeight: viewMode === 'graph' ? 600 : 500,
                                                fontSize: '0.8rem',
                                                boxShadow: viewMode === 'graph' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Graph
                                        </button>
                                    </div>
                                </div>

                                {viewMode === 'table' ? (
                                    <div style={{ overflowX: 'auto' }}>
                                        <table className="data-table" style={{ width: '100%' }}>
                                            <thead>
                                                <tr style={{ borderBottom: '2px solid #e2e8f0' }}>
                                                    <th style={{ textAlign: 'left', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600 }}>Topic</th>
                                                    <th style={{ textAlign: 'center', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600 }}>Class Average</th>
                                                    <th style={{ textAlign: 'center', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600 }}>Topper</th>
                                                    <th style={{ textAlign: 'right', padding: '0.75rem 1rem', color: '#64748b', fontWeight: 600 }}>Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {batchData.map((topic, index) => (
                                                    <tr
                                                        key={index}
                                                        style={{
                                                            backgroundColor: index % 2 === 0 ? '#fff' : '#f8fafc',
                                                            borderBottom: '1px solid #f1f5f9'
                                                        }}
                                                    >
                                                        <td style={{ padding: '0.75rem 1rem', fontWeight: 500, color: '#334155' }}>{topic.topicName}</td>
                                                        <td style={{ textAlign: 'center', padding: '0.75rem 1rem' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '0.2rem 0.5rem',
                                                                borderRadius: '0.25rem',
                                                                backgroundColor: '#fef3c7',
                                                                color: '#d4942a',
                                                                fontWeight: 600
                                                            }}>
                                                                {topic.classAveragePercentage}%
                                                            </span>
                                                        </td>
                                                        <td style={{ textAlign: 'center', padding: '0.75rem 1rem', color: '#10b981', fontWeight: 600 }}>{topic.topperPercentage}%</td>
                                                        <td style={{ textAlign: 'right', padding: '0.75rem 1rem' }}>
                                                            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                                                <button
                                                                    onClick={() => handleDownloadTopic(topic)}
                                                                    title="Download Excel"
                                                                    style={{ border: 'none', background: 'transparent', color: '#10b981', cursor: 'pointer', padding: '0.25rem' }}
                                                                >
                                                                    <Download size={16} />
                                                                </button>
                                                                <button
                                                                    onClick={() => setSelectedTopic(topic.topicName)}
                                                                    style={{
                                                                        border: '1px solid #e2e8f0',
                                                                        background: '#fff',
                                                                        cursor: 'pointer',
                                                                        padding: '0.25rem 0.5rem',
                                                                        borderRadius: '0.25rem',
                                                                        color: '#64748b',
                                                                        fontSize: '0.8rem'
                                                                    }}
                                                                >
                                                                    View Details
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <>
                                        <div style={{ width: '100%', height: 320 }} key={viewMode}>
                                            <FullScreenChart height={320}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <LineChart data={chartData} margin={{ top: 15, right: 20, left: 0, bottom: 40 }} onClick={(e) => {
                                                        if (e && e.activeLabel) setSelectedTopic(String(e.activeLabel));
                                                    }}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                        <XAxis dataKey="topic" tick={{ fontSize: 11, fill: '#64748b', dy: 20, dx: -5 }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} angle={-45} textAnchor="end" height={Math.min(Math.max(60, Math.max(...chartData.map(d => d.topic ? d.topic.length : 0), 10) * 4), 120)} />
                                                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} unit="%" />
                                                        <Tooltip
                                                            contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: '0.85rem' }}
                                                            formatter={(value: any, name: any) => [`${value}%`, name]}
                                                        />
                                                        <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '0.85rem' }} />
                                                        <Line type="monotone" dataKey="Class Average" stroke="#d4942a" strokeWidth={3} dot={{ r: 4, fill: '#d4942a' }} activeDot={{ r: 6 }} />
                                                        <Line type="monotone" dataKey="Topper" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981' }} activeDot={{ r: 6 }} />
                                                    </LineChart>
                                                </ResponsiveContainer>
                                            </FullScreenChart>
                                        </div>
                                        <p style={{ textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.75rem', fontStyle: 'italic' }}>
                                            Click any point to view the student breakdown for that topic
                                        </p>
                                    </>
                                )}
                            </div>

                            {/* Topic Drill-Down */}
                            {topicDetails ? (
                                <div className="card" style={{ overflow: 'hidden', padding: 0 }}>
                                    <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        {isEditingTopicDetails ? (
                                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Topic Name</label>
                                                    <input type="text" value={editTopicName} onChange={e => setEditTopicName(e.target.value)} style={{ padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', outline: 'none' }} />
                                                </div>
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Date</label>
                                                    <input type="date" value={editTopicDate} onChange={e => setEditTopicDate(e.target.value)} style={{ padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', outline: 'none' }} />
                                                </div>
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Total Marks</label>
                                                    <input type="number" value={editTopicTotalMarks} onChange={e => setEditTopicTotalMarks(e.target.value)} style={{ padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', outline: 'none', width: '80px' }} />
                                                </div>
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Subject</label>
                                                    <select value={editTopicSubject} onChange={e => setEditTopicSubject(e.target.value)} style={{ padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', outline: 'none' }}>
                                                        {subjects.filter(s => s !== 'Combined').map(s => <option key={s} value={s}>{s}</option>)}
                                                    </select>
                                                </div>
                                                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.2rem' }}>
                                                    <button onClick={handleSaveTopicDetails} disabled={isSavingTopicDetails} style={{ padding: '0.4rem 0.8rem', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '0.25rem', cursor: 'pointer' }}>Save</button>
                                                    <button onClick={() => setIsEditingTopicDetails(false)} disabled={isSavingTopicDetails} style={{ padding: '0.4rem 0.8rem', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '0.25rem', cursor: 'pointer' }}>Cancel</button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: subjectColor, margin: 0, fontFamily: 'Outfit, sans-serif' }}>
                                                            {selectedTopic}
                                                        </h3>
                                                        {isSubjectEditable && (
                                                            <button onClick={() => {
                                                                setEditTopicName(selectedTopic || '');
                                                                setEditTopicDate(topicDetails.date ? new Date(topicDetails.date).toISOString().split('T')[0] : '');
                                                                setEditTopicTotalMarks(String(topicDetails.totalMarks));
                                                                setEditTopicSubject(selectedSubject);
                                                                setIsEditingTopicDetails(true);
                                                            }} style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center' }} title="Edit Test Details">
                                                                <Edit2 size={16} />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                                                        {(() => {
                                                            const d = new Date(topicDetails.date);
                                                            return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getFullYear()).slice(-2)}`;
                                                        })()}
                                                    </p>
                                                </div>
                                                <div style={{ display: 'flex', gap: '2rem' }}>
                                                    <div style={{ textAlign: 'right' }}>
                                                        <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Class Avg</span>
                                                        <span style={{ fontSize: '1.25rem', fontWeight: 700, color: '#7c3aed' }}>{topicDetails.classAveragePercentage ?? 0}%</span>
                                                    </div>
                                                    <div style={{ textAlign: 'right' }}>
                                                        <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase' }}>Total Marks</span>
                                                        <span style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1e293b' }}>{topicDetails.totalMarks}</span>
                                                    </div>
                                                    {isSubjectEditable && (
                                                    <button
                                                        onClick={() => {
                                                            setCustomHighCutoff(highCutoff !== null ? Number(highCutoff.toFixed(2)) : null);
                                                            setCustomLowCutoff(lowCutoff !== null ? Number(lowCutoff.toFixed(2)) : null);
                                                            setShowCutoffModal(!showCutoffModal);
                                                        }}
                                                        style={{
                                                            backgroundColor: showCutoffModal ? '#7c3aed' : '#f1f5f9',
                                                            border: '1px solid #cbd5e1', padding: '0.5rem 1rem',
                                                            borderRadius: '0.5rem', cursor: 'pointer',
                                                            color: showCutoffModal ? '#fff' : '#475569',
                                                            fontSize: '0.85rem', fontWeight: 600,
                                                            transition: 'all 0.2s'
                                                        }}
                                                    >
                                                        {showCutoffModal ? 'Hide Cutoffs' : 'Set Cutoffs'}
                                                    </button>
                                                    )}
                                                    {isSubjectEditable && (
                                                        isBulkEditing ? (
                                                            <div style={{ display: 'flex', gap: '0.5rem', marginLeft: '0.5rem' }}>
                                                                <button
                                                                    onClick={handleSaveBulkMarks}
                                                                    disabled={isSavingBulk}
                                                                    style={{
                                                                        backgroundColor: '#10b981',
                                                                        border: 'none', padding: '0.5rem 1rem',
                                                                        borderRadius: '0.5rem', cursor: 'pointer',
                                                                        color: '#fff',
                                                                        fontSize: '0.85rem', fontWeight: 600,
                                                                        transition: 'all 0.2s'
                                                                    }}
                                                                >
                                                                    {isSavingBulk ? 'Saving...' : 'Save'}
                                                                </button>
                                                                <button
                                                                    onClick={() => setIsBulkEditing(false)}
                                                                    disabled={isSavingBulk}
                                                                    style={{
                                                                        backgroundColor: '#ef4444',
                                                                        border: 'none', padding: '0.5rem 1rem',
                                                                        borderRadius: '0.5rem', cursor: 'pointer',
                                                                        color: '#fff',
                                                                        fontSize: '0.85rem', fontWeight: 600,
                                                                        transition: 'all 0.2s'
                                                                    }}
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                onClick={handleStartBulkEdit}
                                                                style={{
                                                                    backgroundColor: '#f1f5f9',
                                                                    border: '1px solid #cbd5e1', padding: '0.5rem 1rem',
                                                                    borderRadius: '0.5rem', cursor: 'pointer',
                                                                    color: '#475569',
                                                                    fontSize: '0.85rem', fontWeight: 600,
                                                                    transition: 'all 0.2s',
                                                                    marginLeft: '0.5rem'
                                                                }}
                                                            >
                                                                Bulk Edit
                                                            </button>
                                                        )
                                                    )}
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {showCutoffModal && (
                                        <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#fcfcfc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '2rem', alignItems: 'center' }}>
                                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <div style={{ flex: 1 }}>
                                                    <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#166534' }}>Green (Greater than)</label>
                                                    <input
                                                        type="number" step="0.01" value={customHighCutoff ?? Number(highCutoff.toFixed(2))}
                                                        onChange={e => setCustomHighCutoff(e.target.value ? Number(e.target.value) : null)}
                                                        style={{ width: '100%', padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', fontSize: '0.9rem' }}
                                                    />
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#991b1b' }}>Red (Less than)</label>
                                                    <input
                                                        type="number" step="0.01" value={customLowCutoff ?? Number(lowCutoff.toFixed(2))}
                                                        onChange={e => setCustomLowCutoff(e.target.value ? Number(e.target.value) : null)}
                                                        style={{ width: '100%', padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', fontSize: '0.9rem' }}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <button
                                                    onClick={() => { setCustomHighCutoff(null); setCustomLowCutoff(null); }}
                                                    style={{ padding: '0.4rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.25rem', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.85rem' }}
                                                >
                                                    Reset
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <div>
                                        <table className="data-table" style={{ width: '100%' }}>
                                            <thead>
                                                <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b', backgroundColor: '#fff' }}>
                                                    <th style={{ padding: '0.75rem', textAlign: 'center', width: '60px' }}>Rank</th>
                                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Name</th>
                                                    <th style={{ padding: '0.75rem', textAlign: 'center' }}>Marks</th>
                                                    <th style={{ padding: '0.75rem', textAlign: 'center' }}>%</th>
                                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Remarks</th>
                                                    <th style={{ padding: '0.75rem', textAlign: 'center', width: '80px' }}>Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {[...tableData].sort((a: any, b: any) => ((a.rank || 999) - (b.rank || 999)) || String(a.name).localeCompare(String(b.name))).map((student: any, idx: number) => (
                                                    <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                                        <td style={{ padding: '0.75rem', textAlign: 'center', fontWeight: 'bold', color: '#7c3aed' }}>{student.rank !== null ? `#${student.rank}` : '-'}</td>
                                                        <td
                                                            style={{ padding: '0.75rem', fontWeight: 500, color: '#7c3aed', cursor: 'pointer', textDecoration: 'underline' }}
                                                            onClick={() => {
                                                                setSelectedStudent(student.name);
                                                                setActiveTab('students');
                                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                                            }}
                                                            title="View Student Dashboard"
                                                        >
                                                            {student.name}
                                                        </td>
                                                        <td style={{ padding: '0.75rem', textAlign: 'center', color: '#64748b' }}>
                                                            {isBulkEditing ? (
                                                                <input
                                                                    id={`marks-${idx}`}
                                                                    type="text"
                                                                    value={bulkDraft[student.name]?.marks ?? ''}
                                                                    onChange={e => setBulkDraft(prev => ({
                                                                        ...prev,
                                                                        [student.name]: {
                                                                            ...prev[student.name],
                                                                            marks: e.target.value
                                                                        }
                                                                    }))}
                                                                    onKeyDown={e => handleKeyDown(e, 'marks', idx)}
                                                                    style={{ width: '60px', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', textAlign: 'center' }}
                                                                    placeholder="AB"
                                                                />
                                                            ) : editingStudentRow === student.name ? (
                                                                <input type="text" value={draftStudentMarks} onChange={e => setDraftStudentMarks(e.target.value)} style={{ width: '50px', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem' }} disabled={isSavingMark} placeholder="AB" />
                                                            ) : (
                                                                student.marks === -1 ? (
                                                                    <span style={{ fontWeight: 600, color: '#64748b' }}>NA</span>
                                                                ) : (
                                                                    <>{student.marks ?? '-'} <span style={{ fontSize: '0.8em', opacity: 0.7 }}>/ {student.totalMarks}</span></>
                                                                )
                                                            )}
                                                        </td>
                                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                                            {student.marks !== null && student.marks !== -1 ? (
                                                                <span style={{
                                                                    display: 'inline-block', padding: '0.2rem 0.6rem', borderRadius: '1rem',
                                                                    backgroundColor: getColorForMark(student.marks, highCutoff, lowCutoff).bg,
                                                                    color: getColorForMark(student.marks, highCutoff, lowCutoff).text,
                                                                    fontWeight: 600, fontSize: '0.8rem'
                                                                }}>
                                                                    {student.percentage ? `${student.percentage}%` : '-'}
                                                                </span>
                                                            ) : student.marks === -1 ? (
                                                                <span style={{ color: '#94a3b8' }}>NA</span>
                                                            ) : '-'}
                                                        </td>
                                                        <td style={{ padding: '0.75rem', color: '#64748b', fontSize: '0.85rem' }}>
                                                            {isBulkEditing ? (
                                                                <input
                                                                    id={`remarks-${idx}`}
                                                                    type="text"
                                                                    value={bulkDraft[student.name]?.comments ?? ''}
                                                                    onChange={e => setBulkDraft(prev => ({
                                                                        ...prev,
                                                                        [student.name]: {
                                                                            ...prev[student.name],
                                                                            comments: e.target.value
                                                                        }
                                                                    }))}
                                                                    onKeyDown={e => handleKeyDown(e, 'remarks', idx)}
                                                                    style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem' }}
                                                                    placeholder="Remarks"
                                                                />
                                                            ) : editingStudentRow === student.name ? (
                                                                <input type="text" value={draftStudentComments} onChange={e => setDraftStudentComments(e.target.value)} style={{ width: '100%', padding: '0.25rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem' }} disabled={isSavingMark} placeholder="Remarks" />
                                                            ) : (
                                                                student.comments || '-'
                                                            )}
                                                        </td>
                                                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                                            {isBulkEditing ? (
                                                                <span style={{ color: '#cbd5e1' }}>-</span>
                                                            ) : editingStudentRow === student.name ? (
                                                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                                    <button onClick={() => handleSaveStudentMark(student.name)} disabled={isSavingMark} style={{ color: '#10b981', border: 'none', background: 'transparent', cursor: 'pointer' }} title="Save"><UploadCloud size={16} /></button>
                                                                    <button onClick={() => setEditingStudentRow(null)} disabled={isSavingMark} style={{ color: '#ef4444', border: 'none', background: 'transparent', cursor: 'pointer' }} title="Cancel">✕</button>
                                                                </div>
                                                            ) : isSubjectEditable ? (
                                                                <button onClick={() => { setEditingStudentRow(student.name); setDraftStudentMarks(student.marks === -1 ? 'NA' : student.marks !== null ? String(student.marks) : ''); setDraftStudentComments(student.comments || ''); }} style={{ color: '#64748b', border: 'none', background: 'transparent', cursor: 'pointer' }} title="Edit Marks"><Edit2 size={16} /></button>
                                                            ) : (
                                                                <span style={{ color: '#cbd5e1' }}>-</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : (
                                <div className="card" style={{ textAlign: 'center', padding: '2.5rem', borderStyle: 'dashed' }}>
                                    <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                                        Select a topic from the table or graph above to see details.
                                    </p>
                                </div>
                            )}
                        </>
                    )
                )}

                {activeTab === 'students' && (
                    <div className="card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                        <h3 className="card-title" style={{ marginBottom: '1rem', color: subjectColor }}>Student Dashboard</h3>

                        {/* Student Selector */}
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: selectedStudent ? '1.5rem' : 0 }}>
                            <select
                                value={selectedStudent}
                                onChange={e => setSelectedStudent(e.target.value)}
                                style={{
                                    padding: '0.6rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem',
                                    fontSize: '0.9rem', backgroundColor: '#f8fafc', cursor: 'pointer', outline: 'none', minWidth: '220px'
                                }}
                            >
                                <option value="">Select a student...</option>
                                {students.filter(s => s.status !== 'Deleted').map(s => <option key={s.username} value={s.username}>{s.username}</option>)}
                            </select>
                        </div>

                        {selectedStudent ? (
                            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1.5rem' }}>
                                <StudentDashboardView
                                    studentName={selectedStudent}
                                    externalActiveSubject={selectedSubject}
                                    onSubjectChange={setSelectedSubject}
                                    onPerformanceUpdated={refreshBatchData}
                                    editable={session?.user?.role === 'teacher' || session?.user?.role === 'admin'}
                                    onTopicClick={(topic, subject) => {
                                        if (subject && subjects.includes(subject)) {
                                            setSelectedSubject(subject);
                                        }
                                        setSelectedTopic(topic);
                                        setActiveTab('analysis');
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                />
                            </div>
                        ) : (
                            <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', border: '2px dashed #f1f5f9', borderRadius: '0.5rem', marginTop: '1rem' }}>
                                <p>Select a student to view their detailed performance report.</p>
                            </div>
                        )}
                    </div>
                )}

                {/* ── STUDENT ANALYTICS VIEW ── */}
                {activeTab === 'studentAnalytics' && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        {/* Control Bar: Teacher Filter, Class Filter, Search, Export, Refresh */}
                        <div className="card" style={{ padding: '1rem 1.5rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', flex: 1 }}>
                                {/* Teacher Filter (for Admin / Master teacher) */}
                                {!isRegularTeacher && (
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
                                            <option value="">All Institute ({teachersList.length} Teachers)</option>
                                            {teachersList.map(t => (
                                                <option key={t.id} value={t.name}>{t.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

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
                                <p style={{ fontSize: '0.85rem', margin: 0 }}>Aggregating summary data for your assigned classes and subjects.</p>
                            </div>
                        ) : !studentAnalytics || studentAnalytics.classes.length === 0 ? (
                            <div className="card" style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                                <p style={{ fontSize: '1rem', fontWeight: 600, color: '#475569' }}>No Student Analytics Found</p>
                                <p style={{ fontSize: '0.85rem', margin: 0 }}>No classes or subjects have been assigned to your account, or no test records exist yet.</p>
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
                                            <p style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 500, margin: 0 }}>Assigned Classes</p>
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
                                            Average student performance in your assigned subjects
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

                                {/* ── Highlights: Top 3 Achievers & Academic Support Needed ── */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                    {/* Card 1: Top 3 Achievers */}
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
                                                Summary Information of Assigned Classes ({studentAnalytics.classes.length})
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
                                                            {currentSelectedClassData.subjects.filter(s => s.testCount >= 1).map((sub, idx) => {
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
                                                            })}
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

                {activeTab === 'manage' && (
                    <div className="card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 className="card-title" style={{ margin: 0 }}>Manage Students for: {selectedClass ? selectedClass.replace(/_/g, ' ') : 'None'}</h3>
                            <button
                                onClick={() => setShowAddClassModal(true)}
                                style={{
                                    padding: '0.5rem 1rem',
                                    backgroundColor: '#7c3aed',
                                    border: 'none',
                                    color: '#fff',
                                    borderRadius: '0.5rem',
                                    fontWeight: 600,
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.25rem'
                                }}
                            >
                                + Add Class
                            </button>
                        </div>

                        <form onSubmit={handleAddStudent} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', marginBottom: '2rem', padding: '1.5rem', backgroundColor: '#f8fafc', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                            <div style={{ flex: 1 }}>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Add New Student Name</label>
                                <input
                                    type="text"
                                    value={newStudentName}
                                    onChange={e => setNewStudentName(e.target.value)}
                                    placeholder="Enter student name..."
                                    style={{
                                        width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem',
                                        fontSize: '0.9rem', outline: 'none'
                                    }}
                                    required
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={isAddingStudent || !newStudentName.trim()}
                                style={{
                                    padding: '0.6rem 1.5rem', backgroundColor: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.5rem',
                                    fontWeight: 600, cursor: isAddingStudent || !newStudentName.trim() ? 'not-allowed' : 'pointer', opacity: isAddingStudent || !newStudentName.trim() ? 0.7 : 1,
                                    height: '42px'
                                }}
                            >
                                {isAddingStudent ? 'Adding...' : 'Add Student'}
                            </button>
                        </form>

                        <div>
                            <h4 style={{ fontSize: '1rem', fontWeight: 600, color: '#334155', marginBottom: '1rem' }}>Enrolled Students</h4>
                            {students.filter(s => s.status !== 'Deleted').length > 0 ? (
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table" style={{ width: '100%', backgroundColor: '#fff' }}>
                                        <thead>
                                            <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b' }}>
                                                <th style={{ padding: '0.75rem 1rem' }}>Roll Number</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Name</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Email</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Password</th>
                                                <th style={{ padding: '0.75rem 1rem', width: '80px', textAlign: 'center' }}>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {students.filter(s => s.status !== 'Deleted').map((student, idx) => (
                                                <tr key={student.username} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 !== 0 ? '#f8fafc' : '#ffffff' }}>
                                                    <td style={{ padding: '0.75rem 1rem', fontWeight: 500 }}>{student.rollNo || '-'}</td>
                                                    <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>
                                                        {editingStudentName === student.username ? (
                                                            <input
                                                                type="text"
                                                                value={editedStudentNameValue}
                                                                onChange={e => setEditedStudentNameValue(e.target.value)}
                                                                placeholder="Name"
                                                                style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                            />
                                                        ) : (
                                                            student.username
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>
                                                        {editingStudentName === student.username ? (
                                                            <input
                                                                type="text"
                                                                value={editedStudentEmailValue}
                                                                onChange={e => setEditedStudentEmailValue(e.target.value)}
                                                                placeholder="Email"
                                                                style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                            />
                                                        ) : (
                                                            student.email || '-'
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>
                                                        {editingStudentName === student.username ? (
                                                            <input
                                                                type="text"
                                                                value={editedStudentPasswordValue}
                                                                onChange={e => setEditedStudentPasswordValue(e.target.value)}
                                                                placeholder="Password"
                                                                style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                            />
                                                        ) : (
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                <span style={{ fontFamily: 'monospace', letterSpacing: '0.1em', color: revealedPasswords.has(student.username) ? '#334155' : '#94a3b8' }}>
                                                                    {revealedPasswords.has(student.username) ? (student.password || '—') : '••••••'}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setRevealedPasswords(prev => {
                                                                        const next = new Set(prev);
                                                                        if (next.has(student.username)) next.delete(student.username);
                                                                        else next.add(student.username);
                                                                        return next;
                                                                    })}
                                                                    title={revealedPasswords.has(student.username) ? 'Hide password' : 'Show password'}
                                                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '0.15rem', display: 'flex', alignItems: 'center', flexShrink: 0 }}
                                                                >
                                                                    {revealedPasswords.has(student.username) ? (
                                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" />
                                                                        </svg>
                                                                    ) : (
                                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                                                                        </svg>
                                                                    )}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                        {editingStudentName === student.username ? (
                                                            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                                <button
                                                                    onClick={async () => {
                                                                        if (!editedStudentNameValue.trim()) {
                                                                            setEditingStudentName(null);
                                                                            return;
                                                                        }
                                                                        // BUG-14 FIX: save even if only password or email changed
                                                                        const nameChanged = editedStudentNameValue.trim() !== student.username;
                                                                        const passwordChanged = editedStudentPasswordValue !== (student.password || '');
                                                                        const emailChanged = editedStudentEmailValue !== (student.email || '');
                                                                        if (!nameChanged && !passwordChanged && !emailChanged) {
                                                                            setEditingStudentName(null);
                                                                            return;
                                                                        }
                                                                        setIsManagingStudentAction(true);
                                                                        try {
                                                                            const res = await fetch('/api/admin/students', {
                                                                                method: 'PATCH',
                                                                                headers: { 'Content-Type': 'application/json' },
                                                                                body: JSON.stringify({ action: 'update', studentName: student.username, newName: editedStudentNameValue.trim(), password: editedStudentPasswordValue, email: editedStudentEmailValue, className: selectedClass })
                                                                            });
                                                                            const json = await res.json();
                                                                            if (json.success) {
                                                                                toast.success('Student details updated successfully');
                                                                                setEditingStudentName(null);
                                                                                await refreshStudents();
                                                                            } else {
                                                                                toast.error(json.error || 'Failed to update student');
                                                                            }
                                                                        } catch (err) {
                                                                            toast.error('Error updating student');
                                                                        }
                                                                        setIsManagingStudentAction(false);
                                                                    }}
                                                                    disabled={isManagingStudentAction}
                                                                    style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', outline: 'none' }}
                                                                    title="Save"
                                                                >
                                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                                                                </button>
                                                                <button
                                                                    onClick={() => setEditingStudentName(null)}
                                                                    disabled={isManagingStudentAction}
                                                                    style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', outline: 'none' }}
                                                                    title="Cancel"
                                                                >
                                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingStudentName(student.username);
                                                                        setEditedStudentNameValue(student.username);
                                                                        setEditedStudentEmailValue(student.email || '');
                                                                        setEditedStudentPasswordValue(student.password || '');
                                                                    }}
                                                                    style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', outline: 'none' }}
                                                                    title="Edit Student Name"
                                                                >
                                                                    <Edit2 size={16} />
                                                                </button>
                                                                <button
                                                                    onClick={() => handleDeleteStudent(student.username)}
                                                                    style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', outline: 'none' }}
                                                                    title="Delete Student"
                                                                >
                                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" /></svg>
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <p style={{ color: '#94a3b8', fontSize: '0.9rem', fontStyle: 'italic' }}>No students enrolled in this class yet.</p>
                            )}
                        </div>

                        {students.some(s => s.status === 'Deleted') && (
                            <div style={{ marginTop: '2rem' }}>
                                <h4 style={{ fontSize: '1rem', fontWeight: 600, color: '#ef4444', marginBottom: '1rem' }}>Deleted Students</h4>
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="data-table" style={{ width: '100%', backgroundColor: '#fef2f2' }}>
                                        <thead>
                                            <tr style={{ borderBottom: '2px solid #fca5a5', color: '#b91c1c' }}>
                                                <th style={{ padding: '0.75rem 1rem' }}>Roll Number</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Name</th>
                                                <th style={{ padding: '0.75rem 1rem', width: '80px', textAlign: 'center' }}>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {students.filter(s => s.status === 'Deleted').map((student, idx) => (
                                                <tr key={student.username} style={{ borderBottom: '1px solid #fecaca' }}>
                                                    <td style={{ padding: '0.75rem 1rem', fontWeight: 500, color: '#991b1b', textDecoration: 'line-through' }}>{student.rollNo || '-'}</td>
                                                    <td style={{ padding: '0.75rem 1rem', color: '#991b1b', textDecoration: 'line-through' }}>{student.username}</td>
                                                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                            <button
                                                                onClick={() => handleRestoreStudent(student.username)}
                                                                style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', outline: 'none' }}
                                                                title="Restore Student"
                                                            >
                                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h10a5 5 0 015 5v2M3 10l6 6m-6-6l6-6" /></svg>
                                                            </button>
                                                            <button
                                                                onClick={async () => {
                                                                    if (!window.confirm(`Are you sure you want to PERMANENTLY delete ${student.username}? This cannot be undone.`)) return;
                                                                    try {
                                                                        const res = await fetch('/api/admin/students', {
                                                                            method: 'DELETE',
                                                                            headers: { 'Content-Type': 'application/json' },
                                                                            body: JSON.stringify({ studentName: student.username, className: selectedClass, permanent: true })
                                                                        });
                                                                        const result = await res.json();
                                                                        if (result.success) {
                                                                            await refreshStudents();
                                                                            toast.success(`Permanently deleted ${student.username}.`);
                                                                        } else {
                                                                            toast.error(result.error || 'Failed to delete student');
                                                                        }
                                                                    } catch (error) {
                                                                        console.error(error);
                                                                        toast.error('Error permanently deleting student');
                                                                    }
                                                                }}
                                                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', outline: 'none' }}
                                                                title="Permanently Delete Student"
                                                            >
                                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" /></svg>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                        <hr style={{ border: 'none', borderTop: '2px solid #e2e8f0', margin: '2rem 0' }} />

                        <div id='manage-classes-section' style={{ marginBottom: '2rem' }}>
                            <h3 className="card-title" style={{ marginBottom: '1rem' }}>Manage Classes</h3>

                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', marginBottom: '1.5rem', padding: '1.5rem', backgroundColor: '#f8fafc', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>Add New Class Name</label>
                                    <input
                                        type="text"
                                        placeholder="e.g., 11_A"
                                        value={newClassNameInput}
                                        onChange={e => setNewClassNameInput(e.target.value)}
                                        style={{ width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem', fontSize: '0.9rem', outline: 'none' }}
                                    />
                                </div>
                                <button
                                    onClick={() => {
                                        if (newClassNameInput.trim()) {
                                            const formattedClass = newClassNameInput.trim().toUpperCase().startsWith('CLASS_') ? newClassNameInput.trim() : `Class_${newClassNameInput.trim()}`;
                                            if (!classes.includes(formattedClass)) {
                                                setClasses([...classes, formattedClass]);
                                                setSelectedClass(formattedClass);
                                                setNewClassNameInput('');
                                                toast.success('Class added locally! Add a student to save it permanently.');
                                            } else {
                                                toast.error('Class already exists');
                                            }
                                        }
                                    }}
                                    disabled={!newClassNameInput.trim()}
                                    style={{ padding: '0.6rem 1.5rem', backgroundColor: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.5rem', fontWeight: 600, cursor: !newClassNameInput.trim() ? 'not-allowed' : 'pointer', opacity: !newClassNameInput.trim() ? 0.7 : 1, height: '42px' }}
                                >
                                    + Add Class
                                </button>
                            </div>

                            <div style={{ overflowX: 'auto', marginBottom: '1rem' }}>
                                <table className="data-table" style={{ width: '100%', backgroundColor: '#fff' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#64748b' }}>
                                            <th style={{ padding: '0.75rem 1rem' }}>Class Name</th>
                                            <th style={{ padding: '0.75rem 1rem', width: '150px', textAlign: 'center' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {classes.map((cls, idx) => (
                                            <tr key={cls} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 !== 0 ? '#f8fafc' : '#ffffff' }}>
                                                <td style={{ padding: '0.75rem 1rem', fontWeight: 500 }}>
                                                    {editingClass === cls ? (
                                                        <input
                                                            type="text"
                                                            value={editedClassName}
                                                            onChange={e => setEditedClassName(e.target.value)}
                                                            style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                        />
                                                    ) : (
                                                        cls.replace('Class_', '')
                                                    )}
                                                </td>
                                                <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                    {editingClass === cls ? (
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                            <button
                                                                onClick={async () => {
                                                                    if (!editedClassName.trim() || editedClassName === cls.replace('Class_', '')) {
                                                                        setEditingClass(null);
                                                                        return;
                                                                    }
                                                                    const newFormatted = editedClassName.toUpperCase().startsWith('CLASS_') ? editedClassName : `Class_${editedClassName}`;
                                                                    setIsManagingClassAction(true);
                                                                    try {
                                                                        const res = await fetch('/api/admin/classes', {
                                                                            method: 'PATCH',
                                                                            headers: { 'Content-Type': 'application/json' },
                                                                            body: JSON.stringify({ oldClassName: cls, newClassName: newFormatted })
                                                                        });
                                                                        const json = await res.json();
                                                                        if (json.success) {
                                                                            toast.success('Class renamed successfully');
                                                                            setEditingClass(null);
                                                                            if (selectedClass === cls) setSelectedClass(newFormatted);
                                                                            await fetchClasses();
                                                                        } else {
                                                                            toast.error(json.error || 'Failed to rename class');
                                                                        }
                                                                    } catch (err) {
                                                                        toast.error('Error renaming class');
                                                                    }
                                                                    setIsManagingClassAction(false);
                                                                }}
                                                                disabled={isManagingClassAction}
                                                                style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', outline: 'none' }}
                                                                title="Save"
                                                            >
                                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                                                            </button>
                                                            <button
                                                                onClick={() => setEditingClass(null)}
                                                                disabled={isManagingClassAction}
                                                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', outline: 'none' }}
                                                                title="Cancel"
                                                            >
                                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                            <button
                                                                onClick={() => {
                                                                    setEditingClass(cls);
                                                                    setEditedClassName(cls.replace('Class_', ''));
                                                                }}
                                                                style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', outline: 'none' }}
                                                                title="Edit Class Name"
                                                            >
                                                                <Edit2 size={16} />
                                                            </button>
                                                            <button
                                                                onClick={async () => {
                                                                    if (!window.confirm(`Are you sure you want to PERMANENTLY delete class "${cls.replace('Class_', '')}" and ALL its data?`)) return;
                                                                    setIsManagingClassAction(true);
                                                                    try {
                                                                        const res = await fetch('/api/admin/classes', {
                                                                            method: 'DELETE',
                                                                            headers: { 'Content-Type': 'application/json' },
                                                                            body: JSON.stringify({ className: cls })
                                                                        });
                                                                        const json = await res.json();
                                                                        if (json.success) {
                                                                            toast.success('Class deleted successfully');
                                                                            if (selectedClass === cls) setSelectedClass('');
                                                                            await fetchClasses();
                                                                        } else {
                                                                            toast.error(json.error || 'Failed to delete class');
                                                                        }
                                                                    } catch (err) {
                                                                        toast.error('Error deleting class');
                                                                    }
                                                                    setIsManagingClassAction(false);
                                                                }}
                                                                disabled={isManagingClassAction}
                                                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', outline: 'none' }}
                                                                title="Delete Class"
                                                            >
                                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" /></svg>
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                    </div>
                )}
                {activeTab === 'upload' && (
                    <div className="card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                        {!isSubjectEditable && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem',
                                padding: '1rem 1.5rem',
                                backgroundColor: '#fffbeb',
                                border: '1px solid #fef3c7',
                                borderRadius: '0.5rem',
                                color: '#b45309',
                                marginBottom: '1.5rem',
                                fontSize: '0.9rem',
                                fontWeight: 500
                            }}>
                                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                                    <line x1="12" y1="9" x2="12" y2="13"></line>
                                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                                </svg>
                                <span>
                                    You are viewing this subject in <strong>read-only mode</strong> because you are not assigned as the teacher for <strong>{selectedSubject}</strong> in <strong>{selectedClass.replace(/_/g, ' ')}</strong>.
                                </span>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                            <h3 className="card-title" style={{ margin: 0, color: subjectColor }}>Upload Marks: {selectedClass.replace(/_/g, ' ')} - {selectedSubject}</h3>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {isSubjectEditable && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={handleDownloadTemplate}
                                            style={{
                                                backgroundColor: '#fff', border: '1px solid #cbd5e1', padding: '0.4rem 0.8rem',
                                                borderRadius: '0.5rem', cursor: 'pointer', color: '#475569', fontSize: '0.85rem', fontWeight: 600,
                                                display: 'flex', alignItems: 'center', gap: '0.4rem'
                                            }}
                                        >
                                            <FileSpreadsheet size={16} /> Sample Template
                                        </button>
                                        <label style={{
                                            backgroundColor: '#7c3aed', border: 'none', padding: '0.4rem 0.8rem',
                                            borderRadius: '0.5rem', cursor: 'pointer', color: '#fff', fontSize: '0.85rem', fontWeight: 600,
                                            display: 'flex', alignItems: 'center', gap: '0.4rem'
                                        }}>
                                            <UploadCloud size={16} /> Upload Excel
                                            <input type="file" accept=".xlsx, .xls" onChange={handleExcelUpload} style={{ display: 'none' }} />
                                        </label>
                                    </>
                                )}
                                {isSubjectEditable && (
                                <button
                                    onClick={() => {
                                        setCustomHighCutoff(uploadHighCutoff !== null ? Number(uploadHighCutoff.toFixed(2)) : null);
                                        setCustomLowCutoff(uploadLowCutoff !== null ? Number(uploadLowCutoff.toFixed(2)) : null);
                                        setShowCutoffModal(!showCutoffModal);

                                        // Sort Table by Marks descending
                                        if (!showCutoffModal) {
                                            setUploadStudents(prev => [...prev].sort((a, b) => {
                                                const m1 = Number(a.marks);
                                                const m2 = Number(b.marks);
                                                if ((isNaN(m1) || a.marks === '') && (isNaN(m2) || b.marks === '')) return 0;
                                                if (isNaN(m1) || a.marks === '') return 1;
                                                if (isNaN(m2) || b.marks === '') return -1;
                                                return m2 - m1;
                                            }));
                                        }
                                    }}
                                    style={{
                                        backgroundColor: showCutoffModal ? '#7c3aed' : '#f1f5f9',
                                        border: '1px solid #cbd5e1', padding: '0.5rem 1rem',
                                        borderRadius: '0.5rem', cursor: 'pointer',
                                        color: showCutoffModal ? '#fff' : '#475569',
                                        fontSize: '0.85rem', fontWeight: 600,
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {showCutoffModal ? 'Hide Cutoffs' : 'Set Cutoffs'}
                                </button>
                                )}
                            </div>
                        </div>

                        {showCutoffModal && (
                            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#fcfcfc', border: '1px solid #e2e8f0', borderRadius: '0.5rem', marginBottom: '1.5rem', display: 'flex', gap: '2rem', alignItems: 'center' }}>
                                <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#166534' }}>Green (Greater than)</label>
                                        <input
                                            type="number" step="0.01" value={customHighCutoff ?? Number(uploadHighCutoff.toFixed(2))}
                                            onChange={e => setCustomHighCutoff(e.target.value ? Number(e.target.value) : null)}
                                            style={{ width: '100%', padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', fontSize: '0.9rem' }}
                                        />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#991b1b' }}>Red (Less than)</label>
                                        <input
                                            type="number" step="0.01" value={customLowCutoff ?? Number(uploadLowCutoff.toFixed(2))}
                                            onChange={e => setCustomLowCutoff(e.target.value ? Number(e.target.value) : null)}
                                            style={{ width: '100%', padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem', fontSize: '0.9rem' }}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <button
                                        onClick={() => { setCustomHighCutoff(null); setCustomLowCutoff(null); }}
                                        style={{ padding: '0.4rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.25rem', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.85rem' }}
                                    >
                                        Reset
                                    </button>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleUploadMarks}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Topic Name</label>
                                    <input
                                        type="text"
                                        value={uploadTopicName}
                                        onChange={e => setUploadTopicName(e.target.value)}
                                        placeholder="e.g. Chapter 1 Test"
                                        required
                                        disabled={!isSubjectEditable}
                                        style={{ width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem', outline: 'none' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Date</label>
                                    <input
                                        type="date"
                                        value={uploadDate}
                                        onChange={e => setUploadDate(e.target.value)}
                                        required
                                        disabled={!isSubjectEditable}
                                        style={{ width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem', outline: 'none' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Total Marks</label>
                                    <input
                                        type="number"
                                        min="0.1"
                                        step="0.1"
                                        value={uploadTotalMarks}
                                        onChange={e => setUploadTotalMarks(e.target.value)}
                                        required
                                        disabled={!isSubjectEditable}
                                        style={{ width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem', outline: 'none' }}
                                    />
                                </div>
                            </div>

                            <div style={{ overflowX: 'auto', marginBottom: '2rem' }}>
                                <table className="data-table" style={{ width: '100%' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b', backgroundColor: '#f8fafc' }}>
                                            <th style={{ padding: '0.75rem', textAlign: 'left' }}>Student Name</th>
                                            <th style={{ padding: '0.75rem', textAlign: 'left' }}>Marks (Leave blank if AB)</th>
                                            <th style={{ padding: '0.75rem', textAlign: 'left' }}>Remarks (Optional)</th>
                                            <th style={{ padding: '0.75rem', textAlign: 'center' }}>Color Preview</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {uploadStudents.map((student, idx) => (
                                            <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                                <td style={{ padding: '0.75rem', fontWeight: 500, color: '#334155' }}>
                                                    {student.name}
                                                </td>
                                                <td style={{ padding: '0.75rem' }}>
                                                    <input
                                                        type="text"
                                                        value={student.marks}
                                                        disabled={!isSubjectEditable}
                                                        onChange={e => {
                                                            const newStudents = [...uploadStudents];
                                                            newStudents[idx].marks = e.target.value;
                                                            setUploadStudents(newStudents);
                                                        }}
                                                        style={{ width: '100%', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem' }}
                                                        placeholder="AB"
                                                    />
                                                </td>
                                                <td style={{ padding: '0.75rem' }}>
                                                    <input
                                                        type="text"
                                                        value={student.comments}
                                                        disabled={!isSubjectEditable}
                                                        onChange={e => {
                                                            const newStudents = [...uploadStudents];
                                                            newStudents[idx].comments = e.target.value;
                                                            setUploadStudents(newStudents);
                                                        }}
                                                        style={{ width: '100%', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '0.25rem' }}
                                                    />
                                                </td>
                                                <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                                    {student.marks !== '' && !isNaN(Number(student.marks)) && Number(student.marks) !== -1 ? (
                                                        <span style={{
                                                            display: 'inline-block', width: '2rem', height: '2rem', borderRadius: '50%',
                                                            backgroundColor: getColorForMark(Number(student.marks), uploadHighCutoff, uploadLowCutoff).bg,
                                                            border: `2px solid ${getColorForMark(Number(student.marks), uploadHighCutoff, uploadLowCutoff).text}`
                                                        }}></span>
                                                    ) : (
                                                        <span style={{ color: '#94a3b8' }}>{String(student.marks || '').toUpperCase() === 'NA' ? 'NA' : 'AB'}</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div style={{ textAlign: 'right' }}>
                                <button
                                    type="submit"
                                    disabled={isUploading || !isSubjectEditable}
                                    style={{
                                        padding: '0.75rem 2rem', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '0.5rem',
                                        fontWeight: 600, cursor: (isUploading || !isSubjectEditable) ? 'not-allowed' : 'pointer', opacity: (isUploading || !isSubjectEditable) ? 0.6 : 1,
                                        fontSize: '1rem'
                                    }}
                                >
                                    {isUploading ? 'Uploading...' : 'Save Data'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {activeTab === 'manage-teachers' && (
                    <div className="card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                        {/* Section 1: Teacher Mappings (Mapping) */}
                        <div style={{ marginBottom: '2.5rem' }}>
                            <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Teacher Mappings</h3>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.5rem' }}>
                                Assign class and subject combinations to teachers. Teachers can only edit/upload data for their assigned subjects (though they can view all subjects of a class they teach).
                            </p>
                            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '0.5rem' }}>
                                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Teacher</th>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Assigned Mappings</th>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'left', width: '380px' }}>Assign New Mapping</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {teachersList.map((teacher, idx) => {
                                            const teacherMaps = teacherMappings
                                                .filter(m => m.teacher_username.toLowerCase() === teacher.name.toLowerCase())
                                                .filter(m => m.subject !== 'Combined');
                                            return (
                                                <tr key={teacher.id} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#334155' }}>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedTeacherFilter(teacher.name);
                                                                setSelectedClassFilter('');
                                                                setActiveTab('studentAnalytics');
                                                                fetchStudentAnalytics(teacher.name);
                                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                                            }}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                padding: 0,
                                                                color: '#7c3aed',
                                                                fontWeight: 700,
                                                                fontSize: '0.92rem',
                                                                cursor: 'pointer',
                                                                textAlign: 'left',
                                                                textDecoration: 'underline',
                                                                textUnderlineOffset: '3px',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '0.35rem'
                                                            }}
                                                            title={`Click to view Student Analytics for ${teacher.name}`}
                                                        >
                                                            {teacher.name}
                                                            <span style={{ fontSize: '0.8rem', color: '#9333ea' }}>↗</span>
                                                        </button>
                                                    </td>
                                                    <td style={{ padding: '0.75rem 1rem' }}>
                                                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                            {teacherMaps.length === 0 ? (
                                                                <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontStyle: 'italic' }}>No mappings assigned</span>
                                                            ) : (
                                                                teacherMaps.map(m => (
                                                                    <span
                                                                        key={m.id}
                                                                        style={{
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '0.35rem',
                                                                            padding: '0.2rem 0.6rem',
                                                                            backgroundColor: '#f3f0ff',
                                                                            color: '#7c3aed',
                                                                            borderRadius: '0.5rem',
                                                                            fontSize: '0.8rem',
                                                                            fontWeight: 600
                                                                        }}
                                                                    >
                                                                        {m.class_name.replace('Class_', '')} - {m.subject}
                                                                        <button
                                                                            onClick={() => handleDeleteMapping(m.teacher_username, m.class_name, m.subject)}
                                                                            style={{
                                                                                background: 'transparent',
                                                                                border: 'none',
                                                                                color: '#94a3b8',
                                                                                cursor: 'pointer',
                                                                                fontSize: '0.9rem',
                                                                                padding: '0 0 0 0.2rem',
                                                                                fontWeight: 700,
                                                                                display: 'flex',
                                                                                alignItems: 'center'
                                                                            }}
                                                                            title="Delete Mapping"
                                                                        >
                                                                            ×
                                                                        </button>
                                                                    </span>
                                                                ))
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '0.75rem 1rem' }}>
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                                                <select
                                                                    value={selectedTeacherClasses[teacher.name] || ''}
                                                                    onChange={e => {
                                                                        const newClass = e.target.value;
                                                                        setSelectedTeacherClasses(prev => ({ ...prev, [teacher.name]: newClass }));
                                                                        setSelectedTeacherSubjectsMulti(prev => ({ ...prev, [teacher.name]: [] }));
                                                                    }}
                                                                    style={{
                                                                        padding: '0.4rem 0.5rem',
                                                                        border: '1px solid #cbd5e1',
                                                                        borderRadius: '0.375rem',
                                                                        fontSize: '0.85rem',
                                                                        outline: 'none',
                                                                        backgroundColor: '#fff',
                                                                        flex: 1
                                                                    }}
                                                                >
                                                                    <option value="">Select Class</option>
                                                                    {classes.map(c => <option key={c} value={c}>{c.replace('Class_', '')}</option>)}
                                                                </select>
                                                                <button
                                                                    onClick={() => handleAddMultiMapping(teacher.name)}
                                                                    disabled={!selectedTeacherClasses[teacher.name] || !(selectedTeacherSubjectsMulti[teacher.name]?.length)}
                                                                    style={{
                                                                        padding: '0.4rem 0.8rem',
                                                                        backgroundColor: '#7c3aed',
                                                                        color: '#fff',
                                                                        border: 'none',
                                                                        borderRadius: '0.375rem',
                                                                        fontWeight: 600,
                                                                        fontSize: '0.85rem',
                                                                        cursor: 'pointer',
                                                                        opacity: (!selectedTeacherClasses[teacher.name] || !(selectedTeacherSubjectsMulti[teacher.name]?.length)) ? 0.6 : 1,
                                                                        transition: 'opacity 0.2s'
                                                                    }}
                                                                >
                                                                    + Add
                                                                </button>
                                                            </div>

                                                            {selectedTeacherClasses[teacher.name] && (
                                                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                                    {getDynamicSubjectsForClass(selectedTeacherClasses[teacher.name]).map(s => {
                                                                        const isSelected = selectedTeacherSubjectsMulti[teacher.name]?.includes(s);
                                                                        return (
                                                                            <button
                                                                                key={s}
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setSelectedTeacherSubjectsMulti(prev => {
                                                                                        const current = prev[teacher.name] || [];
                                                                                        const next = current.includes(s)
                                                                                            ? current.filter(item => item !== s)
                                                                                            : [...current, s];
                                                                                        return { ...prev, [teacher.name]: next };
                                                                                    });
                                                                                }}
                                                                                style={{
                                                                                    padding: '0.25rem 0.5rem',
                                                                                    borderRadius: '0.375rem',
                                                                                    fontSize: '0.78rem',
                                                                                    fontWeight: 600,
                                                                                    border: isSelected ? 'none' : '1px solid #cbd5e1',
                                                                                    backgroundColor: isSelected ? '#7c3aed' : '#fff',
                                                                                    color: isSelected ? '#fff' : '#475569',
                                                                                    cursor: 'pointer',
                                                                                    transition: 'all 0.15s'
                                                                                }}
                                                                            >
                                                                                {s}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <hr style={{ border: 'none', borderTop: '2px solid #e2e8f0', margin: '2rem 0' }} />

                        {/* Section 2: Teacher Data */}
                        <div>
                            <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Teacher Accounts</h3>

                            <form onSubmit={handleAddNewTeacher} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', marginBottom: '2rem', padding: '1.25rem', backgroundColor: '#f8fafc', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem' }}>Add New Teacher Name</label>
                                    <input
                                        type="text"
                                        value={newTeacherName}
                                        onChange={e => setNewTeacherName(e.target.value)}
                                        placeholder="Teacher name..."
                                        style={{ width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', fontSize: '0.9rem', outline: 'none' }}
                                        required
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.4rem' }}>Password</label>
                                    <input
                                        type="text"
                                        value={newTeacherPassword}
                                        onChange={e => setNewTeacherPassword(e.target.value)}
                                        placeholder="Password..."
                                        style={{ width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '0.375rem', fontSize: '0.9rem', outline: 'none' }}
                                        required
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={isAddingTeacherAction || !newTeacherName.trim() || !newTeacherPassword.trim()}
                                    style={{
                                        padding: '0.55rem 1.5rem', backgroundColor: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.375rem',
                                        fontWeight: 600, cursor: (isAddingTeacherAction || !newTeacherName.trim() || !newTeacherPassword.trim()) ? 'not-allowed' : 'pointer', opacity: (isAddingTeacherAction || !newTeacherName.trim() || !newTeacherPassword.trim()) ? 0.7 : 1,
                                        height: '38px'
                                    }}
                                >
                                    {isAddingTeacherAction ? 'Adding...' : 'Add Teacher'}
                                </button>
                            </form>

                            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '0.5rem' }}>
                                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Teacher Name</th>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>Password</th>
                                            <th style={{ padding: '0.75rem 1rem', textAlign: 'center', width: '150px' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {teachersList.map((teacher, idx) => (
                                            <tr key={teacher.id} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                                <td style={{ padding: '0.75rem 1rem', fontWeight: 500 }}>
                                                    {editingTeacherNameId === teacher.id ? (
                                                        <input
                                                            type="text"
                                                            value={editedTeacherNameVal}
                                                            onChange={e => setEditedTeacherNameVal(e.target.value)}
                                                            style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                        />
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedTeacherFilter(teacher.name);
                                                                setSelectedClassFilter('');
                                                                setActiveTab('studentAnalytics');
                                                                fetchStudentAnalytics(teacher.name);
                                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                                            }}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                padding: 0,
                                                                color: '#7c3aed',
                                                                fontWeight: 600,
                                                                fontSize: '0.9rem',
                                                                cursor: 'pointer',
                                                                textAlign: 'left',
                                                                textDecoration: 'underline',
                                                                textUnderlineOffset: '2px',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '0.35rem'
                                                            }}
                                                            title={`Click to view Student Analytics for ${teacher.name}`}
                                                        >
                                                            {teacher.name}
                                                            <span style={{ fontSize: '0.8rem', color: '#9333ea' }}>↗</span>
                                                        </button>
                                                    )}
                                                </td>
                                                <td style={{ padding: '0.75rem 1rem' }}>
                                                    {editingTeacherNameId === teacher.id ? (
                                                        <input
                                                            type="text"
                                                            value={editedTeacherPasswordVal}
                                                            onChange={e => setEditedTeacherPasswordVal(e.target.value)}
                                                            style={{ padding: '0.4rem', borderRadius: '0.3rem', border: '1px solid #cbd5e1', width: '100%', outline: 'none' }}
                                                        />
                                                    ) : (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                            <span style={{ fontFamily: 'monospace', letterSpacing: '0.1em', color: revealedPasswords.has(teacher.name) ? '#334155' : '#94a3b8' }}>
                                                                {revealedPasswords.has(teacher.name) ? (teacher.password || '—') : '••••••'}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRevealedPasswords(prev => {
                                                                    const next = new Set(prev);
                                                                    if (next.has(teacher.name)) next.delete(teacher.name);
                                                                    else next.add(teacher.name);
                                                                    return next;
                                                                })}
                                                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '0.15rem', display: 'flex', alignItems: 'center' }}
                                                            >
                                                                {revealedPasswords.has(teacher.name) ? 'Hide' : 'Show'}
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                                    {editingTeacherNameId === teacher.id ? (
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                            <button
                                                                onClick={() => handleSaveTeacherEdit(teacher)}
                                                                style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer' }}
                                                                title="Save"
                                                            >
                                                                ✓
                                                            </button>
                                                            <button
                                                                onClick={() => setEditingTeacherNameId(null)}
                                                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                                                                title="Cancel"
                                                            >
                                                                ✕
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                            <button
                                                                onClick={() => {
                                                                    setEditingTeacherNameId(teacher.id);
                                                                    setEditedTeacherNameVal(teacher.name);
                                                                    setEditedTeacherPasswordVal(teacher.password ?? '');
                                                                }}
                                                                style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer' }}
                                                                title="Edit Teacher"
                                                            >
                                                                <Edit2 size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDeleteTeacher(teacher.name)}
                                                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                                                title="Delete Teacher"
                                                            >
                                                                Delete
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}



                {/* ── DELETE MAPPING CONFIRMATION MODAL ── */}
                {mappingToDelete !== null && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                        <div style={{ background: '#fff', padding: '2rem', borderRadius: '1rem', width: '100%', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                                <div style={{ background: '#fee2e2', color: '#ef4444', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 7l-.867 12.142A2 2 0 0 1 16.138 21H7.862a2 2 0 0 1-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v3M4 7h16"></path></svg>
                                </div>
                                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#1e293b', fontFamily: 'Outfit, sans-serif' }}>Remove Mapping</h3>
                            </div>
                            <p style={{ color: '#475569', fontSize: '0.95rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                                Are you sure you want to remove the mapping <strong>{mappingToDelete.className.replace('Class_', '')} - {mappingToDelete.subject}</strong> for <strong>{mappingToDelete.teacherUsername}</strong>?
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                                <button onClick={() => setMappingToDelete(null)} style={{ padding: '0.5rem 1rem', border: '1px solid #e2e8f0', borderRadius: '0.5rem', background: '#fff', color: '#475569', cursor: 'pointer', fontWeight: 500 }}>
                                    Cancel
                                </button>
                                <button onClick={confirmDeleteMapping} style={{ padding: '0.5rem 1rem', border: 'none', borderRadius: '0.5rem', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                                    Remove
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Add Class Modal */}
                {showAddClassModal && (
                    <div
                        style={{
                            position: 'fixed', inset: 0, zIndex: 3000,
                            backgroundColor: 'rgba(15, 23, 42, 0.55)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            padding: '1rem', backdropFilter: 'blur(4px)',
                        }}
                        onClick={e => { if (e.target === e.currentTarget) setShowAddClassModal(false); }}
                    >
                        <div style={{
                            background: '#fff', borderRadius: '1rem',
                            padding: '2rem', width: '100%', maxWidth: '400px',
                            boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
                        }}>
                            <h3 style={{ margin: '0 0 1rem', fontSize: '1.2rem', fontWeight: 700, color: '#1e293b', fontFamily: 'Outfit, sans-serif' }}>Add New Class</h3>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Class Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. 11_A"
                                    value={newClassNameModalInput}
                                    onChange={e => setNewClassNameModalInput(e.target.value)}
                                    style={{ width: '100%', padding: '0.65rem 0.85rem', border: '1.5px solid #e2e8f0', borderRadius: '0.6rem', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                                <button
                                    onClick={() => { setShowAddClassModal(false); setNewClassNameModalInput(''); }}
                                    style={{ padding: '0.65rem 1.25rem', border: '1.5px solid #e2e8f0', borderRadius: '0.6rem', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={async () => {
                                        if (newClassNameModalInput.trim()) {
                                            const formattedClass = newClassNameModalInput.trim().toUpperCase().startsWith('CLASS_') ? newClassNameModalInput.trim() : `Class_${newClassNameModalInput.trim()}`;
                                            if (!classes.includes(formattedClass)) {
                                                setClasses([...classes, formattedClass]);
                                                setSelectedClass(formattedClass);
                                                const enteredName = newClassNameModalInput.trim();
                                                setNewClassNameModalInput('');
                                                setShowAddClassModal(false);

                                                // Call API to log event in teacher_logs
                                                try {
                                                    await fetch('/api/admin/classes', {
                                                        method: 'POST',
                                                        headers: { 'Content-Type': 'application/json' },
                                                        body: JSON.stringify({ className: formattedClass })
                                                    });
                                                } catch (err) {
                                                    console.error('Failed to log add class:', err);
                                                }

                                                toast.success('Class added! Add a student to save it permanently.');
                                            } else {
                                                toast.error('Class already exists');
                                            }
                                        }
                                    }}
                                    disabled={!newClassNameModalInput.trim()}
                                    style={{
                                        padding: '0.65rem 1.5rem',
                                        background: !newClassNameModalInput.trim() ? '#c4b5fd' : 'linear-gradient(135deg, #7c3aed, #6d28d9)',
                                        color: '#fff', border: 'none', borderRadius: '0.6rem',
                                        fontWeight: 700, fontSize: '0.9rem',
                                        cursor: !newClassNameModalInput.trim() ? 'not-allowed' : 'pointer',
                                        fontFamily: 'Outfit, sans-serif'
                                    }}
                                >
                                    Add Class
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Student Detailed Performance Dashboard Modal ── */}
                {selectedPerformanceStudent !== null && (
                    <div style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.75)',
                        backdropFilter: 'blur(4px)',
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.5rem'
                    }}>
                        <div style={{
                            backgroundColor: '#fff',
                            borderRadius: '1rem',
                            width: '100%',
                            maxWidth: '1200px',
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            overflow: 'hidden'
                        }}>
                            {/* Modal Header */}
                            <div style={{
                                padding: '1rem 1.5rem',
                                borderBottom: '1px solid #e2e8f0',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: 'linear-gradient(135deg, #1a365d 0%, #2a4365 100%)',
                                color: '#fff'
                            }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>
                                        Student Performance Profile: {selectedPerformanceStudent.name}
                                    </h3>
                                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', opacity: 0.85 }}>
                                        {selectedPerformanceStudent.className ? selectedPerformanceStudent.className.replace(/^Class_/i, 'Class ') : ''} {selectedPerformanceStudent.rollNo ? `• Roll No: ${selectedPerformanceStudent.rollNo}` : ''}
                                    </p>
                                </div>
                                <button
                                    onClick={() => setSelectedPerformanceStudent(null)}
                                    style={{
                                        background: 'rgba(255, 255, 255, 0.2)',
                                        border: 'none',
                                        color: '#fff',
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '50%',
                                        cursor: 'pointer',
                                        fontSize: '1rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        transition: 'background 0.2s'
                                    }}
                                    title="Close"
                                >
                                    ✕
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, backgroundColor: '#f8fafc' }}>
                                <StudentDashboardView
                                    studentName={selectedPerformanceStudent.name}
                                    editable={false}
                                />
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </>
    );
}

