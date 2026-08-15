import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getTeacherLogs, deleteTeacherLog, addTeacherLog } from '@/lib/db';

export async function GET(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || (session.user?.role?.toLowerCase() !== 'teacher' && session.user?.role?.toLowerCase() !== 'admin')) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const teacher = searchParams.get('teacher') || undefined;
        const actionType = searchParams.get('action') || undefined;
        const className = searchParams.get('class') || undefined;
        const search = searchParams.get('search') || undefined;
        const fromDate = searchParams.get('from') || undefined;
        const toDate = searchParams.get('to') || undefined;
        const daysParam = searchParams.get('days');
        const days = daysParam ? parseInt(daysParam, 10) : undefined;
        const limitParam = searchParams.get('limit');
        const limit = limitParam ? parseInt(limitParam, 10) : 100;
        const offsetParam = searchParams.get('offset');
        const offset = offsetParam ? parseInt(offsetParam, 10) : 0;

        const data = await getTeacherLogs({
            teacher,
            actionType,
            className,
            search,
            fromDate,
            toDate,
            days,
            limit,
            offset
        });

        return NextResponse.json({ success: true, ...data });
    } catch (error) {
        console.error('Error fetching teacher logs:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || (session.user?.role?.toLowerCase() !== 'teacher' && session.user?.role?.toLowerCase() !== 'admin')) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        const { actionType, description, className, subject, topic, studentName, details } = body;

        if (!actionType || !description) {
            return NextResponse.json({ error: 'Missing actionType or description' }, { status: 400 });
        }

        await addTeacherLog({
            teacherUsername: session.user.username || session.user.name || 'teacher',
            teacherName: session.user.name || session.user.username || 'Teacher',
            actionType,
            description,
            className,
            subject,
            topic,
            studentName,
            details
        });

        return NextResponse.json({ success: true, message: 'Log created' });
    } catch (error) {
        console.error('Error adding teacher log:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user?.role?.toLowerCase() !== 'admin') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const idParam = searchParams.get('id');
        if (!idParam) {
            return NextResponse.json({ error: 'Missing log ID' }, { status: 400 });
        }

        const id = parseInt(idParam, 10);
        const success = await deleteTeacherLog(id);

        if (!success) {
            return NextResponse.json({ error: 'Log not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: 'Log deleted successfully' });
    } catch (error) {
        console.error('Error deleting teacher log:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
