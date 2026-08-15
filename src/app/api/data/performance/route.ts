import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { updatePerformanceEntry, addNotification, isTeacherMapped, getStudentRollNo, addTeacherLog } from '@/lib/db';

export async function PATCH(request: Request) {
    const session = await getServerSession(authOptions);

    if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const isRegularTeacher = session.user.role === 'teacher' && session.user.name?.toLowerCase() !== 'srsma';
        const teacherName = session.user.name || session.user.username || 'Teacher';
        const teacherUsername = session.user.username || session.user.name || 'teacher';

        // Support bulk updates (multiple students, single topic)
        if (body.isBulk && Array.isArray(body.updates)) {
            const { className, subject, topicName, updates } = body;
            if (!className || !subject || !topicName) {
                return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
            }

            if (isRegularTeacher) {
                const hasPermission = await isTeacherMapped(session.user.username || '', String(className), String(subject));
                if (!hasPermission) {
                    return NextResponse.json({ error: 'Forbidden: You do not have permission to edit this subject.' }, { status: 403 });
                }
            }

            for (const update of updates) {
                const { studentName, marks, comments } = update;
                if (!studentName) continue;
                const rawMarks = typeof marks === 'string' ? marks.trim().toUpperCase() : String(marks ?? '').trim().toUpperCase();
                const marksValue = (rawMarks === 'NA' || rawMarks === '-1' || marks === -1)
                    ? -1
                    : (marks === null || marks === undefined || marks === '' || Number.isNaN(Number(marks)))
                        ? null
                        : Number(marks);
                const commentsValue =
                    typeof comments === 'string' && comments.trim().length > 0
                        ? comments.trim()
                        : null;

                await updatePerformanceEntry(
                    String(className),
                    String(subject),
                    String(topicName),
                    String(studentName),
                    marksValue,
                    commentsValue
                );

                if (marksValue !== null && marksValue !== -1) {
                    const rollNo = await getStudentRollNo(String(studentName), String(className));
                    if (rollNo) {
                        await addNotification(rollNo, `Your marks for ${subject} - ${topicName} have been updated to ${marksValue}.`);
                    }
                }
            }

            const displayClass = className.replace(/^Class_/i, '');
            await addTeacherLog({
                teacherUsername,
                teacherName,
                actionType: 'ADD_MARKS',
                description: `${teacherName} Added Marks for ${topicName} for Class ${displayClass} ${subject}`,
                className: className.startsWith('Class_') ? className : `Class_${className}`,
                subject,
                topic: topicName,
                details: { updateCount: updates.length }
            });

            return NextResponse.json({ success: true, message: 'All performance entries updated successfully' });
        }

        // Support bulk student updates (single student, multiple topics)
        if (body.isBulkStudent && Array.isArray(body.updates)) {
            const { className, subject, studentName, updates } = body;
            if (!className || !subject || !studentName) {
                return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
            }

            if (isRegularTeacher) {
                const hasPermission = await isTeacherMapped(session.user.username || '', String(className), String(subject));
                if (!hasPermission) {
                    return NextResponse.json({ error: 'Forbidden: You do not have permission to edit this subject.' }, { status: 403 });
                }
            }

            for (const update of updates) {
                const { topicName, marks, comments } = update;
                if (!topicName) continue;
                const rawMarks = typeof marks === 'string' ? marks.trim().toUpperCase() : String(marks ?? '').trim().toUpperCase();
                const marksValue = (rawMarks === 'NA' || rawMarks === '-1' || marks === -1)
                    ? -1
                    : (marks === null || marks === undefined || marks === '' || Number.isNaN(Number(marks)))
                        ? null
                        : Number(marks);
                const commentsValue =
                    typeof comments === 'string' && comments.trim().length > 0
                        ? comments.trim()
                        : null;

                await updatePerformanceEntry(
                    String(className),
                    String(subject),
                    String(topicName),
                    String(studentName),
                    marksValue,
                    commentsValue
                );

                if (marksValue !== null && marksValue !== -1) {
                    const rollNo = await getStudentRollNo(String(studentName), String(className));
                    if (rollNo) {
                        await addNotification(rollNo, `Your marks for ${subject} - ${topicName} have been updated to ${marksValue}.`);
                    }
                }
            }

            const displayClass = className.replace(/^Class_/i, '');
            await addTeacherLog({
                teacherUsername,
                teacherName,
                actionType: 'ADD_MARKS',
                description: `${teacherName} Added Marks for Class ${displayClass} ${subject} for ${studentName}`,
                className: className.startsWith('Class_') ? className : `Class_${className}`,
                subject,
                studentName,
                details: { updateCount: updates.length }
            });

            return NextResponse.json({ success: true, message: 'All student performance entries updated successfully' });
        }

        const {
            className,
            subject,
            topicName,
            studentName,
            marks,
            comments
        } = body;

        if (!className || !subject || !topicName || !studentName) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        if (isRegularTeacher) {
            const hasPermission = await isTeacherMapped(session.user.username || '', String(className), String(subject));
            if (!hasPermission) {
                return NextResponse.json({ error: 'Forbidden: You do not have permission to edit this subject.' }, { status: 403 });
            }
        }

        const rawMarks = typeof marks === 'string' ? marks.trim().toUpperCase() : String(marks ?? '').trim().toUpperCase();
        const marksValue = (rawMarks === 'NA' || rawMarks === '-1' || marks === -1)
            ? -1
            : (marks === null || marks === undefined || marks === '' || Number.isNaN(Number(marks)))
                ? null
                : Number(marks);
        const commentsValue =
            typeof comments === 'string' && comments.trim().length > 0
                ? comments.trim()
                : null;

        const updated = await updatePerformanceEntry(
            String(className),
            String(subject),
            String(topicName),
            String(studentName),
            marksValue,
            commentsValue
        );

        if (!updated) {
            return NextResponse.json({ error: 'Performance record not found' }, { status: 404 });
        }

        if (marksValue !== null && marksValue !== -1) {
            const rollNo = await getStudentRollNo(String(studentName), String(className));
            if (rollNo) {
                await addNotification(rollNo, `Your marks for ${subject} - ${topicName} have been updated to ${marksValue}.`);
            }
        }

        const displayClass = className.replace(/^Class_/i, '');
        await addTeacherLog({
            teacherUsername,
            teacherName,
            actionType: 'ADD_MARKS',
            description: `${teacherName} Added Marks for ${topicName} for Class ${displayClass} ${subject}`,
            className: className.startsWith('Class_') ? className : `Class_${className}`,
            subject,
            topic: topicName,
            studentName,
            details: { marks: marksValue }
        });

        return NextResponse.json({ success: true, message: 'Performance updated successfully' });
    } catch (error) {
        console.error('Performance update error:', error);
        const message = error instanceof Error ? error.message : 'Internal Server Error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

