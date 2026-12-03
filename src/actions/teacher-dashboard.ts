"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import {
    academicSessions,
    courses,
    staffClassAssignments,
    staffProfiles,
    staffSubjectAssignments,
    studentGroups,
    students,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

export async function getMinaretTeacherDashboard() {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) {
            return { success: false, error: "Not authenticated" };
        }

        const [currentSession] = await db
            .select({
                id: academicSessions.id,
                name: academicSessions.name,
                currentSemester: academicSessions.currentSemester,
            })
            .from(academicSessions)
            .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.isActive), desc(academicSessions.id))
            .limit(1);

        const [staffProf] = await db
            .select({
                id: staffProfiles.id,
                staffId: staffProfiles.staffId,
                jobTitle: staffProfiles.jobTitle,
                qualification: staffProfiles.qualification,
                expertise: staffProfiles.expertise,
                unitId: staffProfiles.unitId,
            })
            .from(staffProfiles)
            .where(eq(staffProfiles.userId, userId))
            .limit(1);

        let subjectAssignments: Array<{
            courseId: number;
            courseCode: string;
            courseName: string;
            groupId: number;
            groupName: string;
            level: number | null;
            studentCount: number;
            recordedCount: number;
        }> = [];

        let classTeacherArms: Array<{
            groupId: number;
            groupName: string;
            level: number | null;
            studentCount: number;
            role: "class_teacher" | "assistant_class_teacher";
        }> = [];

        let totalUniqueStudents = 0;

        if (staffProf) {
            const rawSubj = await db
                .select({
                    courseId: courses.id,
                    courseCode: courses.code,
                    courseName: courses.name,
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                    level: studentGroups.level,
                })
                .from(staffSubjectAssignments)
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .where(eq(staffSubjectAssignments.staffProfileId, staffProf.id))
                .orderBy(asc(studentGroups.level), asc(studentGroups.name), asc(courses.name));

            const rawClasses = await db
                .select({
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                    level: studentGroups.level,
                    role: staffClassAssignments.role,
                })
                .from(staffClassAssignments)
                .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id))
                .where(eq(staffClassAssignments.staffProfileId, staffProf.id))
                .orderBy(asc(studentGroups.level), asc(studentGroups.name));

            // Deduplicate
            const seenSubj = new Set<string>();
            const dedupSubj = rawSubj.filter((r) => {
                const k = `${r.groupId}:${r.courseId}`;
                if (seenSubj.has(k)) return false;
                seenSubj.add(k);
                return true;
            });

            const seenClass = new Set<number>();
            const dedupClasses = rawClasses.filter((c) => {
                if (seenClass.has(c.groupId)) return false;
                seenClass.add(c.groupId);
                return true;
            });

            const allGroupIds = Array.from(
                new Set([...dedupSubj.map((s) => s.groupId), ...dedupClasses.map((c) => c.groupId)])
            );

            const countByGroup = new Map<number, number>();
            if (allGroupIds.length > 0) {
                const counts = await db
                    .select({
                        groupId: students.groupId,
                        cnt: sql<number>`COUNT(*)`,
                    })
                    .from(students)
                    .where(and(inArray(students.groupId, allGroupIds), isNull(students.deletedAt)))
                    .groupBy(students.groupId);

                for (const c of counts) {
                    if (c.groupId) {
                        const n = Number(c.cnt || 0);
                        countByGroup.set(c.groupId, n);
                        totalUniqueStudents += n;
                    }
                }
            }

            const recordedByPair = new Map<string, number>();
            const activeSessId = currentSession?.id || 6;
            const activeTermNum = Number(currentSession?.currentSemester || 1) || 1;
            if (allGroupIds.length > 0 && dedupSubj.length > 0) {
                try {
                    const [recRows]: any = await db.execute(sql`
                        SELECT
                            group_id,
                            course_id,
                            COUNT(DISTINCT student_id) AS rec_cnt
                        FROM ca_sheet_entries
                        WHERE session_id = ${activeSessId}
                          AND term = ${activeTermNum}
                          AND (total_100 > 0 OR ca1 > 0 OR ca2 > 0 OR exam_60 > 0 OR activity_total > 0)
                        GROUP BY group_id, course_id
                    `);
                    for (const rr of (recRows as any[]) || []) {
                        recordedByPair.set(`${rr.group_id}:${rr.course_id}`, Number(rr.rec_cnt || 0));
                    }
                } catch {
                    // non-blocking if table not yet populated
                }
            }

            subjectAssignments = dedupSubj.map((s) => ({
                ...s,
                studentCount: countByGroup.get(s.groupId) || 0,
                recordedCount: recordedByPair.get(`${s.groupId}:${s.courseId}`) || 0,
            }));

            classTeacherArms = dedupClasses.map((c) => ({
                ...c,
                role: (c.role as "class_teacher" | "assistant_class_teacher") || "class_teacher",
                studentCount: countByGroup.get(c.groupId) || 0,
            }));
        }

        const uniqueSubjectCount = new Set(subjectAssignments.map((s) => s.courseId)).size;
        const uniqueClassCount = new Set([
            ...subjectAssignments.map((s) => s.groupId),
            ...classTeacherArms.map((c) => c.groupId),
        ]).size;

        return {
            success: true,
            teacher: {
                name: session?.user?.name || "Teacher",
                email: session?.user?.email || "",
                role: (session?.user as any)?.role || "staff",
                staffId: staffProf?.staffId || "STAFF",
                title: "",
                jobTitle: staffProf?.jobTitle || "Subject Teacher",
                qualification: staffProf?.qualification || "",
                expertise: staffProf?.expertise || "",
            },
            session: {
                id: currentSession?.id || 6,
                name: currentSession?.name || "2026/2027",
                term: Number(currentSession?.currentSemester || 1),
            },
            stats: {
                assignedSubjectClasses: subjectAssignments.length,
                uniqueSubjects: uniqueSubjectCount,
                uniqueClasses: uniqueClassCount,
                classTeacherArmsCount: classTeacherArms.length,
                totalStudents: totalUniqueStudents,
            },
            subjectAssignments,
            classTeacherArms,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load teacher dashboard" };
    }
}
