import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { editClass, deleteClassFromDB, addTeacherLog } from '@/lib/db';

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { className } = body;
        if (!className) {
            return NextResponse.json({ error: 'Missing class name' }, { status: 400 });
        }

        const teacherName = session.user.name || session.user.username || 'Teacher';
        const teacherUsername = session.user.username || session.user.name || 'teacher';
        const formattedClass = className.startsWith('Class_') ? className : `Class_${className}`;
        const displayClass = formattedClass.replace(/^Class_/i, '');

        await addTeacherLog({
            teacherUsername,
            teacherName,
            actionType: 'ADD_CLASS',
            description: `${teacherName} Added class ${displayClass}`,
            className: formattedClass
        });

        return NextResponse.json({ success: true, message: `Class ${displayClass} registered and logged successfully` });
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: 'Failed to add class' }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { oldClassName, newClassName } = body;
        if (!oldClassName || !newClassName) {
            return NextResponse.json({ error: 'Missing class names' }, { status: 400 });
        }
        await editClass(oldClassName, newClassName);

        const teacherName = session.user.name || session.user.username || 'Teacher';
        const teacherUsername = session.user.username || session.user.name || 'teacher';
        const oldDisplay = oldClassName.replace(/^Class_/i, '');
        const newDisplay = newClassName.replace(/^Class_/i, '');

        await addTeacherLog({
            teacherUsername,
            teacherName,
            actionType: 'EDIT_CLASS',
            description: `${teacherName} Renamed class ${oldDisplay} to ${newDisplay}`,
            className: newClassName.startsWith('Class_') ? newClassName : `Class_${newClassName}`
        });

        return NextResponse.json({ success: true, message: 'Class name updated' });
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: 'Failed to update class' }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { className } = body;
        if (!className) {
            return NextResponse.json({ error: 'Missing class name' }, { status: 400 });
        }
        await deleteClassFromDB(className);

        const teacherName = session.user.name || session.user.username || 'Teacher';
        const teacherUsername = session.user.username || session.user.name || 'teacher';
        const displayClass = className.replace(/^Class_/i, '');

        await addTeacherLog({
            teacherUsername,
            teacherName,
            actionType: 'DELETE_CLASS',
            description: `${teacherName} Deleted class ${displayClass}`,
            className: className.startsWith('Class_') ? className : `Class_${className}`
        });

        return NextResponse.json({ success: true, message: 'Class deleted successfully' });
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: 'Failed to delete class' }, { status: 500 });
    }
}

