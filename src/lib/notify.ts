import { db } from "@/db/db";
import {
    notifications,
    users,
    students,
    parentStudentMappings,
    staffClassAssignments,
    staffSubjectAssignments,
    staffProfiles,
    studentGroups,
} from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";

export type NotificationType = "info" | "success" | "warning" | "error";

interface BaseNotifyOptions {
    title: string;
    message: string;
    type?: NotificationType;
    link?: string | null;
    excludeUserId?: number | null;
}

/**
 * Bulk-insert in-app notifications for a list of userIds.
 * Deduplicates userIds, chunks inserts for performance, and never throws.
 */
export async function notifyUsers({
    userIds,
    title,
    message,
    type = "info",
    link = null,
    excludeUserId = null,
}: BaseNotifyOptions & { userIds: number[] }): Promise<number> {
    try {
        const uniqueIds = Array.from(
            new Set(
                userIds.filter(
                    (id): id is number =>
                        typeof id === "number" &&
                        Number.isFinite(id) &&
                        id > 0 &&
                        (excludeUserId == null || id !== excludeUserId)
                )
            )
        );
        if (uniqueIds.length === 0) return 0;

        const rows = uniqueIds.map((userId) => ({
            userId,
            title: title.slice(0, 250),
            message,
            type,
            link: link ? link.slice(0, 250) : null,
            channel: "toast" as const,
            isRead: false,
            isToasted: false,
        }));

        // Chunk inserts (200 per batch) so large broadcasts never exceed MySQL packet limits
        const CHUNK_SIZE = 200;
        for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            await db.insert(notifications).values(rows.slice(i, i + CHUNK_SIZE));
        }

        return uniqueIds.length;
    } catch (error) {
        console.error("[notifyUsers] Failed to dispatch notifications:", error);
        return 0;
    }
}

/**
 * Notify one or more students AND all of their linked parents/guardians.
 * Allows separate deep links for students vs. parents (e.g. /student/fees vs /parent/fees).
 */
export async function notifyStudentsAndParents({
    studentIds,
    title,
    message,
    type = "info",
    studentLink = null,
    parentLink = null,
    excludeUserId = null,
}: {
    studentIds: number[];
    title: string;
    message: string;
    type?: NotificationType;
    studentLink?: string | null;
    parentLink?: string | null;
    excludeUserId?: number | null;
}): Promise<{ studentsNotified: number; parentsNotified: number }> {
    try {
        const cleanIds = Array.from(new Set(studentIds.filter((id) => id > 0)));
        if (cleanIds.length === 0) return { studentsNotified: 0, parentsNotified: 0 };

        const [studentRows, parentRows] = await Promise.all([
            db
                .select({ userId: students.userId })
                .from(students)
                .where(inArray(students.id, cleanIds)),
            db
                .select({ parentUserId: parentStudentMappings.parentId })
                .from(parentStudentMappings)
                .where(inArray(parentStudentMappings.studentId, cleanIds)),
        ]);

        const studentUserIds = studentRows.map((r) => r.userId).filter((id): id is number => !!id);
        const parentUserIds = parentRows.map((r) => r.parentUserId).filter((id): id is number => !!id);

        const [studentsNotified, parentsNotified] = await Promise.all([
            notifyUsers({
                userIds: studentUserIds,
                title,
                message,
                type,
                link: studentLink,
                excludeUserId,
            }),
            notifyUsers({
                userIds: parentUserIds,
                title,
                message,
                type,
                link: parentLink ?? studentLink,
                excludeUserId,
            }),
        ]);

        return { studentsNotified, parentsNotified };
    } catch (error) {
        console.error("[notifyStudentsAndParents] Failed:", error);
        return { studentsNotified: 0, parentsNotified: 0 };
    }
}

/**
 * Notify the assigned Class Teacher & Assistant Class Teacher for a class arm (groupId),
 * and optionally also subject teachers assigned to that arm.
 */
export async function notifyClassStaff({
    groupId,
    sessionId,
    includeSubjectTeachers = false,
    title,
    message,
    type = "info",
    link = "/staff/ca-sheet",
    excludeUserId = null,
}: BaseNotifyOptions & {
    groupId: number;
    sessionId?: number | null;
    includeSubjectTeachers?: boolean;
}): Promise<number> {
    try {
        const classConds = [eq(staffClassAssignments.groupId, groupId)];
        if (sessionId) classConds.push(eq(staffClassAssignments.sessionId, sessionId));

        const classRows = await db
            .select({ userId: staffProfiles.userId })
            .from(staffClassAssignments)
            .innerJoin(staffProfiles, eq(staffClassAssignments.staffProfileId, staffProfiles.id))
            .where(and(...classConds));

        const userIds = classRows.map((r) => r.userId);

        if (includeSubjectTeachers) {
            const subjConds = [eq(staffSubjectAssignments.groupId, groupId)];
            if (sessionId) subjConds.push(eq(staffSubjectAssignments.sessionId, sessionId));

            const subjRows = await db
                .select({ userId: staffProfiles.userId })
                .from(staffSubjectAssignments)
                .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
                .where(and(...subjConds));

            for (const r of subjRows) userIds.push(r.userId);
        }

        return await notifyUsers({ userIds, title, message, type, link, excludeUserId });
    } catch (error) {
        console.error("[notifyClassStaff] Failed:", error);
        return 0;
    }
}

/**
 * Notify all users matching one or more roles, optionally scoped to an institutional unit (branch).
 */
export async function notifyUsersByRole({
    roles,
    unitId = null,
    title,
    message,
    type = "info",
    link = null,
    excludeUserId = null,
}: BaseNotifyOptions & {
    roles: string[];
    unitId?: number | null;
}): Promise<number> {
    try {
        if (!roles || roles.length === 0) return 0;

        let userIds: number[] = [];

        if (unitId && roles.length === 1 && roles[0] === "staff") {
            // Branch-scoped staff: staffProfiles with unitId OR staff assigned to groups in that unit
            const [directStaff, branchGroupStaff] = await Promise.all([
                db
                    .select({ userId: staffProfiles.userId })
                    .from(staffProfiles)
                    .where(eq(staffProfiles.unitId, unitId)),
                db
                    .select({ userId: staffProfiles.userId })
                    .from(staffSubjectAssignments)
                    .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
                    .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                    .where(eq(studentGroups.unitId, unitId)),
            ]);
            userIds = [
                ...directStaff.map((r) => r.userId),
                ...branchGroupStaff.map((r) => r.userId),
            ];
            // Fallback to all staff if no branch-specific staff mapping exists yet
            if (userIds.length === 0) {
                const allStaff = await db
                    .select({ id: users.id })
                    .from(users)
                    .where(eq(users.role, "staff" as any));
                userIds = allStaff.map((r) => r.id);
            }
        } else if (unitId && roles.length === 1 && roles[0] === "student") {
            const rows = await db
                .select({ userId: students.userId })
                .from(students)
                .where(eq(students.unitId, unitId));
            userIds = rows.map((r) => r.userId).filter((id): id is number => !!id);
        } else {
            const rows = await db
                .select({ id: users.id })
                .from(users)
                .where(inArray(users.role, roles as any));
            userIds = rows.map((r) => r.id);
        }

        return await notifyUsers({ userIds, title, message, type, link, excludeUserId });
    } catch (error) {
        console.error("[notifyUsersByRole] Failed:", error);
        return 0;
    }
}

/**
 * Notify all students in a specific class arm (groupId), optionally including their parents.
 */
export async function notifyClassStudents({
    groupId,
    includeParents = false,
    title,
    message,
    type = "info",
    studentLink = null,
    parentLink = null,
    excludeUserId = null,
}: {
    groupId: number;
    includeParents?: boolean;
    title: string;
    message: string;
    type?: NotificationType;
    studentLink?: string | null;
    parentLink?: string | null;
    excludeUserId?: number | null;
}): Promise<number> {
    try {
        const classStudents = await db
            .select({ id: students.id, userId: students.userId })
            .from(students)
            .where(eq(students.studentGroupId, groupId));

        if (classStudents.length === 0) return 0;

        if (includeParents) {
            const res = await notifyStudentsAndParents({
                studentIds: classStudents.map((s) => s.id),
                title,
                message,
                type,
                studentLink,
                parentLink,
                excludeUserId,
            });
            return res.studentsNotified + res.parentsNotified;
        }

        return await notifyUsers({
            userIds: classStudents.map((s) => s.userId).filter((id): id is number => !!id),
            title,
            message,
            type,
            link: studentLink,
            excludeUserId,
        });
    } catch (error) {
        console.error("[notifyClassStudents] Failed:", error);
        return 0;
    }
}
