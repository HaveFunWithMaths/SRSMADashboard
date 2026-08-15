import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getAllUsers, getPerformanceDataFromDB, getAllClasses, getMappingsForTeacher } from '@/lib/db';
import { sortSubjects } from '@/lib/subjectUtils';

/**
 * Normalizes a raw class name to "Class_X" format.
 */
function normalizeClassName(cls: string): string {
    const trimmed = String(cls || '').trim();
    if (!trimmed) return '';
    return trimmed.startsWith('Class_') ? trimmed : `Class_${trimmed}`;
}

/**
 * Formats a class name for display (e.g. "Class_12+" -> "Class 12+").
 */
function formatClassDisplay(cls: string): string {
    const raw = cls.replace(/^Class_/i, '');
    return `Class ${raw}`;
}

function isTestClass(cls: string): boolean {
    const lower = String(cls || '').toLowerCase().trim();
    return lower === 'test' || lower === 'class_test' || lower === 'class test';
}

export async function GET(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user.role !== 'admin' && session.user.role !== 'teacher')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const url = new URL(req.url);
        const queryTeacher = url.searchParams.get('teacher') || url.searchParams.get('teacherUsername') || '';

        const isRegularTeacher = session.user.role === 'teacher' &&
            session.user.name?.toLowerCase() !== 'srsma' &&
            session.user.username?.toLowerCase() !== 'srsma';

        const filterTeacher = isRegularTeacher
            ? (session.user.username || session.user.name || '')
            : (queryTeacher.trim() || null);

        let teacherClassSubjectSet: Set<string> | null = null;
        let teacherClassesSet: Set<string> | null = null;

        if (filterTeacher) {
            const mappings = await getMappingsForTeacher(filterTeacher);
            teacherClassesSet = new Set();
            teacherClassSubjectSet = new Set();

            mappings.forEach(m => {
                const normClass = normalizeClassName(m.class_name);
                if (!isTestClass(normClass)) {
                    teacherClassesSet!.add(normClass);
                    const subLower = m.subject.trim().toLowerCase();
                    teacherClassSubjectSet!.add(`${normClass}:::${subLower}`);

                    if (['class_11', 'class_12', 'class_12+'].includes(normClass.toLowerCase())) {
                        teacherClassSubjectSet!.add(`${normClass}:::combined`);
                    }
                }
            });
        }

        const [users, perfRows, dbClasses] = await Promise.all([
            getAllUsers(),
            getPerformanceDataFromDB(),
            getAllClasses()
        ]);

        const classStudentsMap = new Map<string, Array<{
            name: string;
            rollNo: string;
            status: string;
            rawClass: string;
        }>>();

        const studentRollLookup = new Map<string, string>();

        for (const u of users) {
            if (String(u.role).toLowerCase() === 'student' && u.class && !isTestClass(u.class)) {
                const normClass = normalizeClassName(u.class);
                if (filterTeacher && teacherClassesSet && !teacherClassesSet.has(normClass)) {
                    continue;
                }

                if (!classStudentsMap.has(normClass)) {
                    classStudentsMap.set(normClass, []);
                }
                const rollNo = u.username || '';
                classStudentsMap.get(normClass)!.push({
                    name: u.name,
                    rollNo,
                    status: u.status || 'Active',
                    rawClass: u.class
                });
                studentRollLookup.set(`${normClass}|${u.name.toLowerCase().trim()}`, rollNo);
            }
        }

        const allClassesSet = new Set<string>();
        dbClasses.forEach(c => {
            const norm = normalizeClassName(c);
            if (!isTestClass(norm)) {
                if (!filterTeacher || (teacherClassesSet && teacherClassesSet.has(norm))) {
                    allClassesSet.add(norm);
                }
            }
        });
        for (const cls of classStudentsMap.keys()) {
            if (!isTestClass(cls)) {
                allClassesSet.add(cls);
            }
        }
        for (const row of perfRows) {
            if (row.class_name && !isTestClass(row.class_name)) {
                const norm = normalizeClassName(row.class_name);
                if (!filterTeacher || (teacherClassesSet && teacherClassesSet.has(norm))) {
                    allClassesSet.add(norm);
                }
            }
        }

        const sortedClassNames = Array.from(allClassesSet).sort((a, b) => {
            const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
            if (numA !== numB) return numA - numB;
            return a.localeCompare(b);
        });

        interface TopicAggregate {
            topicName: string;
            subject: string;
            date: string;
            totalMarks: number;
            studentMarks: Array<{
                studentName: string;
                marks: number | null;
                percentage: number | null;
            }>;
        }

        const classTopicMap = new Map<string, Map<string, TopicAggregate>>();

        for (const row of perfRows) {
            const normClass = normalizeClassName(row.class_name);
            const subject = String(row.subject || '').trim();
            const topicName = String(row.topic || '').trim();
            const totalMarks = Number(row.total_marks) || 100;
            const testDate = row.test_date instanceof Date ? row.test_date.toISOString() : new Date(row.test_date).toISOString();
            const studentName = String(row.student_name || '').trim();
            const rawMarks = row.marks !== null && row.marks !== undefined ? Number(row.marks) : null;

            if (!normClass || !subject || !topicName || !studentName || isTestClass(normClass)) continue;

            if (filterTeacher && teacherClassSubjectSet) {
                const checkKey = `${normClass}:::${subject.toLowerCase()}`;
                if (!teacherClassSubjectSet.has(checkKey)) {
                    continue;
                }
            }

            if (!classTopicMap.has(normClass)) {
                classTopicMap.set(normClass, new Map());
            }
            const topicsForClass = classTopicMap.get(normClass)!;
            const topicKey = `${subject}:::${topicName}`;

            if (!topicsForClass.has(topicKey)) {
                topicsForClass.set(topicKey, {
                    topicName,
                    subject,
                    date: testDate,
                    totalMarks,
                    studentMarks: []
                });
            }

            const topicObj = topicsForClass.get(topicKey)!;
            let percentage: number | null = null;
            if (rawMarks !== null && rawMarks !== -1 && totalMarks > 0) {
                percentage = Math.round((rawMarks / totalMarks) * 1000) / 10;
            }

            topicObj.studentMarks.push({
                studentName,
                marks: rawMarks,
                percentage
            });
        }

        const classesSummary: any[] = [];
        let globalTotalActiveStudents = 0;
        let globalTotalTests = 0;
        let globalWeightedPercentageSum = 0;
        let globalTotalValidScoresCount = 0;
        let globalTotalPresent = 0;
        let globalTotalAbsent = 0;

        const globalGradeDistribution = {
            distinction: 0,
            firstClass: 0,
            secondClass: 0,
            needsAttention: 0
        };

        const globalAllStudentPerformances: Array<{
            name: string;
            rollNo: string;
            className: string;
            displayName: string;
            averagePercentage: number;
            testsTaken: number;
            totalTests: number;
            attendancePercentage: number;
        }> = [];

        const globalSubjectMap = new Map<string, { sum: number; count: number; tests: Set<string> }>();

        for (const normClass of sortedClassNames) {
            const topicsMap = classTopicMap.get(normClass) || new Map<string, TopicAggregate>();
            const topicsList = Array.from(topicsMap.values());
            const totalClassTests = topicsList.length;

            // Only display classes which student has written at least 1 test
            const hasWrittenTests = totalClassTests > 0 && topicsList.some(t =>
                t.studentMarks.some(sm => sm.marks !== null && sm.marks !== -1)
            );

            if (!hasWrittenTests) {
                continue;
            }

            const displayName = formatClassDisplay(normClass);
            const classStudents = classStudentsMap.get(normClass) || [];
            const activeStudents = classStudents.filter(s => s.status !== 'Deleted');
            globalTotalActiveStudents += activeStudents.length;
            globalTotalTests += totalClassTests;

            const studentStatsMap = new Map<string, {
                sumPercentage: number;
                testsTaken: number;
                absentCount: number;
                naCount: number;
                subjectScores: Map<string, { sum: number; count: number }>;
            }>();

            for (const st of classStudents) {
                studentStatsMap.set(st.name.toLowerCase().trim(), {
                    sumPercentage: 0,
                    testsTaken: 0,
                    absentCount: 0,
                    naCount: 0,
                    subjectScores: new Map()
                });
            }

            const classSubjectStats = new Map<string, {
                testCount: number;
                totalScoreSum: number;
                totalValidCount: number;
                topperName: string;
                topperPercentage: number;
            }>();

            const recentTests: any[] = [];

            for (const topic of topicsList) {
                const subKey = topic.subject;
                if (!classSubjectStats.has(subKey)) {
                    classSubjectStats.set(subKey, {
                        testCount: 0,
                        totalScoreSum: 0,
                        totalValidCount: 0,
                        topperName: '',
                        topperPercentage: 0
                    });
                }
                const subStat = classSubjectStats.get(subKey)!;
                subStat.testCount += 1;

                if (!globalSubjectMap.has(subKey)) {
                    globalSubjectMap.set(subKey, { sum: 0, count: 0, tests: new Set() });
                }
                const globSub = globalSubjectMap.get(subKey)!;
                globSub.tests.add(`${normClass}:::${subKey}:::${topic.topicName}`);

                let topicValidSum = 0;
                let topicValidCount = 0;
                let topicTopperMarks = 0;
                let topicTopperPercentage = 0;
                let topicTopperName = '';
                let presentCount = 0;
                let absentCount = 0;

                for (const sm of topic.studentMarks) {
                    const cleanName = sm.studentName.toLowerCase().trim();
                    const stStat = studentStatsMap.get(cleanName);
                    if (!stStat) continue;

                    if (sm.marks === -1) {
                        stStat.naCount += 1;
                    } else if (sm.marks === null) {
                        stStat.absentCount += 1;
                        absentCount += 1;
                    } else {
                        presentCount += 1;
                        stStat.testsTaken += 1;
                        const pct = sm.percentage ?? 0;
                        stStat.sumPercentage += pct;

                        if (!stStat.subjectScores.has(subKey)) {
                            stStat.subjectScores.set(subKey, { sum: 0, count: 0 });
                        }
                        const stSub = stStat.subjectScores.get(subKey)!;
                        stSub.sum += pct;
                        stSub.count += 1;

                        topicValidSum += pct;
                        topicValidCount += 1;

                        subStat.totalScoreSum += pct;
                        subStat.totalValidCount += 1;

                        globSub.sum += pct;
                        globSub.count += 1;

                        globalWeightedPercentageSum += pct;
                        globalTotalValidScoresCount += 1;

                        if (pct > topicTopperPercentage || (pct === topicTopperPercentage && (sm.marks || 0) > topicTopperMarks)) {
                            topicTopperPercentage = pct;
                            topicTopperMarks = sm.marks || 0;
                            topicTopperName = sm.studentName;
                        }

                        if (pct > subStat.topperPercentage) {
                            subStat.topperPercentage = pct;
                            subStat.topperName = sm.studentName;
                        }
                    }
                }

                const topicAvgPct = topicValidCount > 0 ? Math.round((topicValidSum / topicValidCount) * 10) / 10 : 0;
                const topicAvgMarks = topicValidCount > 0 ? Math.round(((topicValidSum / topicValidCount) * topic.totalMarks / 100) * 10) / 10 : 0;

                recentTests.push({
                    date: topic.date,
                    subject: topic.subject,
                    topicName: topic.topicName,
                    totalMarks: topic.totalMarks,
                    classAverage: topicAvgMarks,
                    classAveragePercentage: topicAvgPct,
                    topperName: topicTopperName || '—',
                    topperMarks: topicTopperMarks,
                    topperPercentage: topicTopperPercentage,
                    presentCount,
                    absentCount
                });
            }

            recentTests.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            const classStudentAnalytics: any[] = [];
            let classTotalScoreSum = 0;
            let classTotalValidCount = 0;
            let classPresentCount = 0;
            let classAbsentCount = 0;

            const classGradeDistribution = {
                distinction: 0,
                firstClass: 0,
                secondClass: 0,
                needsAttention: 0
            };

            for (const st of classStudents) {
                const cleanName = st.name.toLowerCase().trim();
                const stat = studentStatsMap.get(cleanName) || {
                    sumPercentage: 0,
                    testsTaken: 0,
                    absentCount: 0,
                    naCount: 0,
                    subjectScores: new Map()
                };

                const avgPct = stat.testsTaken > 0 ? Math.round((stat.sumPercentage / stat.testsTaken) * 10) / 10 : 0;
                
                const possibleTests = stat.testsTaken + stat.absentCount;
                const attendancePct = possibleTests > 0 ? Math.round((stat.testsTaken / possibleTests) * 100) : 0;

                const subjectAverages: Record<string, number | null> = {};
                stat.subjectScores.forEach((scoreObj, sub) => {
                    subjectAverages[sub] = scoreObj.count > 0 ? Math.round((scoreObj.sum / scoreObj.count) * 10) / 10 : null;
                });

                if (st.status !== 'Deleted') {
                    classPresentCount += stat.testsTaken;
                    classAbsentCount += stat.absentCount;

                    if (stat.testsTaken > 0) {
                        classTotalScoreSum += stat.sumPercentage;
                        classTotalValidCount += stat.testsTaken;

                        if (avgPct >= 80) {
                            classGradeDistribution.distinction += 1;
                            globalGradeDistribution.distinction += 1;
                        } else if (avgPct >= 60) {
                            classGradeDistribution.firstClass += 1;
                            globalGradeDistribution.firstClass += 1;
                        } else if (avgPct >= 40) {
                            classGradeDistribution.secondClass += 1;
                            globalGradeDistribution.secondClass += 1;
                        } else {
                            classGradeDistribution.needsAttention += 1;
                            globalGradeDistribution.needsAttention += 1;
                        }

                        globalAllStudentPerformances.push({
                            name: st.name,
                            rollNo: st.rollNo || studentRollLookup.get(`${normClass}|${cleanName}`) || '',
                            className: normClass,
                            displayName,
                            averagePercentage: avgPct,
                            testsTaken: stat.testsTaken,
                            totalTests: totalClassTests,
                            attendancePercentage: attendancePct
                        });
                    }
                }

                classStudentAnalytics.push({
                    name: st.name,
                    rollNo: st.rollNo || studentRollLookup.get(`${normClass}|${cleanName}`) || '',
                    status: st.status,
                    testsTaken: stat.testsTaken,
                    totalTests: totalClassTests,
                    attendancePercentage: attendancePct,
                    averagePercentage: avgPct,
                    subjectAverages
                });
            }

            classStudentAnalytics.sort((a, b) => b.averagePercentage - a.averagePercentage);
            let rank = 1;
            classStudentAnalytics.forEach(s => {
                if (s.status !== 'Deleted' && s.testsTaken > 0) s.rank = rank++;
                else s.rank = null;
            });

            const classAverage = classTotalValidCount > 0
                ? Math.round((classTotalScoreSum / classTotalValidCount) * 10) / 10
                : 0;

            const topStudent = classStudentAnalytics.find(s => s.status !== 'Deleted' && s.testsTaken > 0);
            const classTopper = topStudent ? {
                name: topStudent.name,
                rollNo: topStudent.rollNo,
                averagePercentage: topStudent.averagePercentage
            } : null;

            const classTotalPossible = classPresentCount + classAbsentCount;
            const classAttendanceRate = classTotalPossible > 0 ? Math.round((classPresentCount / classTotalPossible) * 100) : 0;

            globalTotalPresent += classPresentCount;
            globalTotalAbsent += classAbsentCount;

            const rawSubjects = Array.from(classSubjectStats.keys());
            const sortedSubjects = sortSubjects(rawSubjects, normClass);
            const subjectSummaries = sortedSubjects
                .map(subName => {
                    const st = classSubjectStats.get(subName);
                    if (!st || st.testCount < 1 || st.totalValidCount < 1) {
                        return null;
                    }
                    const subAvg = st.totalValidCount > 0 ? Math.round((st.totalScoreSum / st.totalValidCount) * 10) / 10 : 0;
                    return {
                        subjectName: subName,
                        testCount: st.testCount,
                        averagePercentage: subAvg,
                        topperName: st.topperName || '—',
                        topperPercentage: st.topperPercentage
                    };
                })
                .filter((s): s is NonNullable<typeof s> => s !== null && s.testCount >= 1);

            classesSummary.push({
                className: normClass,
                displayName,
                totalStudents: classStudents.length,
                activeStudents: activeStudents.length,
                totalTests: totalClassTests,
                classAverage,
                attendanceRate: classAttendanceRate,
                topper: classTopper,
                gradeDistribution: classGradeDistribution,
                subjects: subjectSummaries,
                students: classStudentAnalytics,
                recentTests: recentTests.slice(0, 15)
            });
        }

        const overallAverage = globalTotalValidScoresCount > 0
            ? Math.round((globalWeightedPercentageSum / globalTotalValidScoresCount) * 10) / 10
            : 0;

        const globalTotalPossibleAttempts = globalTotalPresent + globalTotalAbsent;
        const overallAttendanceRate = globalTotalPossibleAttempts > 0
            ? Math.round((globalTotalPresent / globalTotalPossibleAttempts) * 100)
            : 0;

        const classAveragesComparison = classesSummary.map(c => ({
            className: c.className,
            displayName: c.displayName,
            averagePercentage: c.classAverage,
            totalStudents: c.activeStudents,
            totalTests: c.totalTests,
            attendanceRate: c.attendanceRate,
            topperName: c.topper ? c.topper.name : '—',
            topperPercentage: c.topper ? c.topper.averagePercentage : 0
        }));

        const subjectAveragesComparison = Array.from(globalSubjectMap.entries())
            .filter(([_, stat]) => stat.tests.size >= 1 && stat.count > 0)
            .map(([subName, stat]) => ({
                subjectName: subName,
                averagePercentage: stat.count > 0 ? Math.round((stat.sum / stat.count) * 10) / 10 : 0,
                totalTests: stat.tests.size
            }));

        globalAllStudentPerformances.sort((a, b) => b.averagePercentage - a.averagePercentage);
        const topAchievers = globalAllStudentPerformances.slice(0, 3).map((st, idx) => ({
            rank: idx + 1,
            name: st.name,
            rollNo: st.rollNo,
            className: st.className,
            displayName: st.displayName,
            averagePercentage: st.averagePercentage,
            testsTaken: st.testsTaken,
            totalTests: st.totalTests
        }));

        const studentsNeedingAttention = globalAllStudentPerformances
            .filter(st => st.averagePercentage < 50)
            .sort((a, b) => a.averagePercentage - b.averagePercentage)
            .slice(0, 20);

        return NextResponse.json({
            success: true,
            teacherFilter: filterTeacher || null,
            totalStudents: globalTotalActiveStudents,
            totalClasses: classesSummary.length,
            totalTests: globalTotalTests,
            overallAverage,
            overallAttendanceRate,
            systemGradeDistribution: globalGradeDistribution,
            classAveragesComparison,
            subjectAveragesComparison,
            topAchievers,
            studentsNeedingAttention,
            classes: classesSummary
        });
    } catch (error) {
        console.error('Error fetching student analytics:', error);
        return NextResponse.json({ error: 'Failed to fetch student analytics' }, { status: 500 });
    }
}
