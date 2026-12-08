"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import { notifyClassStaff } from "@/lib/notify";
import { isClassTermLockedToPdf } from "@/actions/k12-result-governance";
import {
    academicSessions,
    attendance,
    courses,
    enrollments,
    results,
    staffClassAssignments,
    staffProfiles,
    staffSubjectAssignments,
    studentGroups,
    students,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { hasRole } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import {
    CaSheetMaxConfig,
    CaSheetRowInput,
    DEFAULT_CA_SHEET_MAX,
    clampScore,
    computeAndRankCaSheet,
    round2,
} from "@/lib/ca-sheet-types";
import {
    getClassTeacherSignatory,
    getSubjectTeacherSignatory,
} from "@/services/SignatureService";

async function ensureCaSheetTables() {
    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS ca_sheet_entries (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            course_id INT NOT NULL,
            group_id INT NOT NULL,
            session_id INT NOT NULL,
            term INT NOT NULL DEFAULT 1,
            quiz DECIMAL(5,2) NOT NULL DEFAULT 0,
            practical DECIMAL(5,2) NOT NULL DEFAULT 0,
            creativity DECIMAL(5,2) NOT NULL DEFAULT 0,
            attendance DECIMAL(5,2) NOT NULL DEFAULT 0,
            cw1 DECIMAL(5,2) NOT NULL DEFAULT 0,
            cw2 DECIMAL(5,2) NOT NULL DEFAULT 0,
            cw3 DECIMAL(5,2) NOT NULL DEFAULT 0,
            cw4 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ass1 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ass2 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ass3 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ass4 DECIMAL(5,2) NOT NULL DEFAULT 0,
            neatness DECIMAL(5,2) NOT NULL DEFAULT 0,
            attitude DECIMAL(5,2) NOT NULL DEFAULT 0,
            excursion DECIMAL(5,2) NOT NULL DEFAULT 0,
            field_trip DECIMAL(5,2) NOT NULL DEFAULT 0,
            activity_total DECIMAL(6,2) NOT NULL DEFAULT 0,
            activity_20 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ca1 DECIMAL(5,2) NOT NULL DEFAULT 0,
            ca2 DECIMAL(5,2) NOT NULL DEFAULT 0,
            total_ca_40 DECIMAL(5,2) NOT NULL DEFAULT 0,
            exam_60 DECIMAL(5,2) NOT NULL DEFAULT 0,
            total_100 DECIMAL(6,2) NOT NULL DEFAULT 0,
            position VARCHAR(16) NULL,
            remarks VARCHAR(100) NULL,
            max_config TEXT NULL,
            updated_by INT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_ca_sheet_entry (student_id, course_id, group_id, session_id, term),
            INDEX idx_ca_sheet_lookup (course_id, group_id, session_id, term)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS class_affective_ca (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            group_id INT NOT NULL,
            session_id INT NOT NULL,
            term INT NOT NULL DEFAULT 1,
            attendance DECIMAL(5,2) NOT NULL DEFAULT 0,
            neatness DECIMAL(5,2) NOT NULL DEFAULT 0,
            attitude DECIMAL(5,2) NOT NULL DEFAULT 0,
            excursion DECIMAL(5,2) NOT NULL DEFAULT 0,
            field_trip DECIMAL(5,2) NOT NULL DEFAULT 0,
            updated_by INT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_class_affective_ca (student_id, group_id, session_id, term),
            INDEX idx_class_affective_lookup (group_id, session_id, term)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

function normalizeRows(raw: any): any[] {
    if (Array.isArray(raw)) {
        if (Array.isArray(raw[0])) return raw[0];
        return raw;
    }
    return [];
}

function isAdminUser(user: any): boolean {
    return (
        hasRole(user, "admin") ||
        hasRole(user, "superadmin") ||
        hasRole(user, "icitify_dev") ||
        hasRole(user, "registrar")
    );
}

/**
 * Returns the logged-in teacher's:
 * - classTeacherGroups (from staff_class_assignments) for Attendance & Affective Domain
 * - assignedPairs (from staff_subject_assignments) for Subject C.A. Sheets
 * - sessions, allGroups, allSubjects (full access for Admin)
 */
export async function getTeacherCaSheetContext() {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in first." };

        const isAdmin = isAdminUser(session?.user);
        const isStaff =
            isAdmin ||
            hasRole(session?.user, "staff") ||
            hasRole(session?.user, "hod") ||
            hasRole(session?.user, "dean");

        if (!isStaff) {
            return { success: false, error: "Only teachers and administrators can access the C.A. Sheet." };
        }

        const allSessions = await db
            .select({
                id: academicSessions.id,
                name: academicSessions.name,
                isCurrent: academicSessions.isCurrent,
                isActive: academicSessions.isActive,
            })
            .from(academicSessions)
            .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id))
            .limit(10);

        const currentSession =
            allSessions.find((s) => s.isCurrent) ||
            allSessions.find((s) => s.name === "2026/2027") ||
            allSessions[0];

        const [staffProf] = await db
            .select({
                id: staffProfiles.id,
                staffId: staffProfiles.staffId,
                unitId: staffProfiles.unitId,
            })
            .from(staffProfiles)
            .where(eq(staffProfiles.userId, userId))
            .limit(1);

        const teacherName = session?.user?.name || "Teacher";

        let assignedPairs: Array<{
            courseId: number;
            courseCode: string;
            courseName: string;
            groupId: number;
            groupName: string;
            level: number | null;
            studentCount: number;
            recordedCount: number;
        }> = [];

        let classTeacherGroups: Array<{
            id: number;
            name: string;
            level: number | null;
            role: "class_teacher" | "assistant_class_teacher";
        }> = [];

        if (staffProf && !isAdmin) {
            // 1. Subject Teacher assignments (STRICTLY assigned pairs only, scoped to teacher's assigned branch if set)
            const rows = await db
                .select({
                    courseId: courses.id,
                    courseCode: courses.code,
                    courseName: courses.name,
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                })
                .from(staffSubjectAssignments)
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .where(eq(staffSubjectAssignments.staffProfileId, staffProf.id))
                .orderBy(asc(studentGroups.level), asc(studentGroups.name), asc(courses.name));

            const seenPairs = new Set<string>();
            const filteredRows = staffProf.unitId
                ? rows.filter((r) => !r.unitId || r.unitId === staffProf.unitId)
                : rows;

            // Compute student counts & recorded C.A. counts per (groupId, courseId)
            const gIds = Array.from(new Set(filteredRows.map((r) => r.groupId)));
            const stuCountMap = new Map<number, number>();
            const recCountMap = new Map<string, number>();
            const activeSessId = currentSession?.id || 6;

            if (gIds.length > 0) {
                const stuCounts = await db
                    .select({ groupId: students.groupId, cnt: sql<number>`COUNT(*)` })
                    .from(students)
                    .where(and(inArray(students.groupId, gIds), isNull(students.deletedAt)))
                    .groupBy(students.groupId);
                for (const sc of stuCounts) {
                    if (sc.groupId) stuCountMap.set(sc.groupId, Number(sc.cnt || 0));
                }

                try {
                    const [recRows]: any = await db.execute(sql`
                        SELECT group_id, course_id, COUNT(DISTINCT student_id) AS rec_cnt
                        FROM ca_sheet_entries
                        WHERE session_id = ${activeSessId}
                          AND term = 1
                          AND (total_100 > 0 OR ca1 > 0 OR ca2 > 0 OR exam_60 > 0 OR activity_total > 0)
                        GROUP BY group_id, course_id
                    `);
                    for (const rr of (recRows as any[]) || []) {
                        recCountMap.set(`${rr.group_id}:${rr.course_id}`, Number(rr.rec_cnt || 0));
                    }
                } catch {
                    // non-blocking
                }
            }

            for (const r of filteredRows) {
                const k = `${r.groupId}:${r.courseId}`;
                if (!seenPairs.has(k)) {
                    seenPairs.add(k);
                    assignedPairs.push({
                        courseId: r.courseId,
                        courseCode: r.courseCode,
                        courseName: r.courseName,
                        groupId: r.groupId,
                        groupName: r.groupName,
                        level: r.level,
                        studentCount: stuCountMap.get(r.groupId) || 0,
                        recordedCount: recCountMap.get(k) || 0,
                    });
                }
            }

            // 2. Class Teacher & Assistant Class Teacher assignments (STRICTLY assigned class arms only)
            const ctRows = await db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    role: staffClassAssignments.role,
                })
                .from(staffClassAssignments)
                .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id))
                .where(eq(staffClassAssignments.staffProfileId, staffProf.id))
                .orderBy(asc(studentGroups.level), asc(studentGroups.name));

            const seenGroups = new Set<number>();
            for (const g of ctRows) {
                if (!seenGroups.has(g.id)) {
                    seenGroups.add(g.id);
                    classTeacherGroups.push({
                        id: g.id,
                        name: g.name,
                        level: g.level,
                        role: (g.role as "class_teacher" | "assistant_class_teacher") || "class_teacher",
                    });
                }
            }
        }

        const allGroups = isAdmin
            ? await db
                  .select({
                      id: studentGroups.id,
                      name: studentGroups.name,
                      level: studentGroups.level,
                      unitId: studentGroups.unitId,
                  })
                  .from(studentGroups)
                  .orderBy(asc(studentGroups.unitId), asc(studentGroups.level), asc(studentGroups.name))
            : [];

        // Subjects list is ONLY returned for Admins — teachers strictly see their assigned subjects only
        const allSubjects = isAdmin
            ? await db
                  .select({
                      id: courses.id,
                      code: courses.code,
                      name: courses.name,
                  })
                  .from(courses)
                  .orderBy(asc(courses.name))
            : [];

        if (isAdmin) {
            classTeacherGroups = allGroups.map((g) => ({
                id: g.id,
                name: g.name,
                level: g.level,
                role: "class_teacher" as const,
            }));
        }

        return {
            success: true,
            isAdmin,
            teacherName,
            sessions: allSessions,
            defaultSessionId: currentSession?.id || 6,
            assignedPairs,
            classTeacherGroups,
            allGroups,
            allSubjects,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load C.A. Sheet context" };
    }
}

export interface ClassAffectiveRow {
    studentId: number;
    studentName: string;
    admissionNumber: string;
    attendance: number;
    neatness: number;
    attitude: number;
    excursion: number;
    fieldTrip: number;
}

/**
 * Loads the Class Teacher's Attendance & Affective Domain sheet
 * (Attendance 10, Neatness 5, Attitude 5, Excursion 5, Field Trip 5 = 30 raw marks)
 * for all students in a class arm.
 */
export async function getClassAffectiveCaData(params: {
    groupId: number;
    sessionId: number;
    term: number;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated" };

        await ensureCaSheetTables();

        const isAdmin = isAdminUser(session?.user);
        let canEditAffective = isAdmin;

        if (!isAdmin) {
            const [staffProf] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (staffProf) {
                const [ct] = await db
                    .select({ id: staffClassAssignments.id })
                    .from(staffClassAssignments)
                    .where(
                        and(
                            eq(staffClassAssignments.staffProfileId, staffProf.id),
                            eq(staffClassAssignments.groupId, params.groupId)
                        )
                    )
                    .limit(1);
                canEditAffective = Boolean(ct);
            }
            if (!canEditAffective) {
                return {
                    success: false,
                    error: "Access denied: Only the assigned Class Teacher or Assistant Class Teacher for this class arm can access it.",
                };
            }
        }

        const [group] = await db
            .select({ id: studentGroups.id, name: studentGroups.name })
            .from(studentGroups)
            .where(eq(studentGroups.id, params.groupId))
            .limit(1);

        const [sess] = await db
            .select({ id: academicSessions.id, name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);

        if (!group) return { success: false, error: "Class arm not found." };

        // Find assigned Class Teacher name for this class arm
        const [classTeacher] = await db
            .select({ name: users.name })
            .from(staffClassAssignments)
            .innerJoin(staffProfiles, eq(staffClassAssignments.staffProfileId, staffProfiles.id))
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .where(eq(staffClassAssignments.groupId, params.groupId))
            .limit(1);

        const classStudents = await db
            .select({
                id: students.id,
                name: users.name,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(and(eq(students.groupId, params.groupId), isNull(students.deletedAt)))
            .orderBy(asc(users.name));

        const rawSaved = await db.execute(sql`
            SELECT * FROM class_affective_ca
            WHERE group_id = ${params.groupId}
              AND session_id = ${params.sessionId}
              AND term = ${params.term}
        `);
        const savedRows = normalizeRows(rawSaved);
        const byStudent = new Map<number, any>();
        for (const r of savedRows) {
            byStudent.set(Number(r.student_id), r);
        }

        const rows: ClassAffectiveRow[] = classStudents.map((stu) => {
            const s = byStudent.get(stu.id);
            return {
                studentId: stu.id,
                studentName: stu.name,
                admissionNumber: stu.admissionNumber || stu.matricNumber || "",
                attendance: Number(s?.attendance || 0),
                neatness: Number(s?.neatness || 0),
                attitude: Number(s?.attitude || 0),
                excursion: Number(s?.excursion || 0),
                fieldTrip: Number(s?.field_trip || 0),
            };
        });

        return {
            success: true,
            canEditAffective,
            meta: {
                className: group.name,
                classTeacherName: classTeacher?.name || (isAdmin ? "Admin / Unassigned" : "Unassigned"),
                term: params.term,
                sessionName: sess?.name || "2026/2027",
                savedCount: savedRows.length,
            },
            rows,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load class affective C.A." };
    }
}

/**
 * Saves Class Teacher's Attendance & Affective Domain marks (Attendance, Neatness,
 * Attitude, Excursion, Field Trip) and automatically propagates & recalculates
 * every subject C.A. Sheet and Report Card for that class arm + term.
 */
export async function saveClassAffectiveCa(params: {
    groupId: number;
    sessionId: number;
    term: number;
    rows: ClassAffectiveRow[];
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated" };

        await ensureCaSheetTables();

        const isAdmin = isAdminUser(session?.user);
        if (!isAdmin) {
            const lockedToPdf = await isClassTermLockedToPdf(params.groupId, params.sessionId, params.term);
            if (lockedToPdf) {
                return {
                    success: false,
                    error: "Results for this class & term have been Converted to PDF and locked by Administration. Teacher updates are no longer accepted.",
                };
            }
            const [staffProf] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (!staffProf) {
                return { success: false, error: "Only the assigned Class Teacher or Admin can grade Attendance & Affective Domain." };
            }
            const [ct] = await db
                .select({ id: staffClassAssignments.id })
                .from(staffClassAssignments)
                .where(
                    and(
                        eq(staffClassAssignments.staffProfileId, staffProf.id),
                        eq(staffClassAssignments.groupId, params.groupId)
                    )
                )
                .limit(1);
            if (!ct) {
                return {
                    success: false,
                    error: "Only the assigned Class Teacher for this class arm (or Admin) can edit Attendance, Neatness, Attitude, Excursion & Field Trip.",
                };
            }
        }

        const affectiveByStudent = new Map<
            number,
            { neatness: number; attitude: number; excursion: number; fieldTrip: number }
        >();

        for (const r of params.rows) {
            const att = clampScore(r.attendance, 10);
            const neat = clampScore(r.neatness, 5);
            const atti = clampScore(r.attitude, 5);
            const excr = clampScore(r.excursion, 5);
            const ft = clampScore(r.fieldTrip, 5);

            affectiveByStudent.set(r.studentId, {
                neatness: neat,
                attitude: atti,
                excursion: excr,
                fieldTrip: ft,
            });

            await db.execute(sql`
                INSERT INTO class_affective_ca (
                    student_id, group_id, session_id, term,
                    attendance, neatness, attitude, excursion, field_trip, updated_by
                ) VALUES (
                    ${r.studentId}, ${params.groupId}, ${params.sessionId}, ${params.term},
                    ${att}, ${neat}, ${atti}, ${excr}, ${ft}, ${userId}
                )
                ON DUPLICATE KEY UPDATE
                    attendance = VALUES(attendance),
                    neatness = VALUES(neatness),
                    attitude = VALUES(attitude),
                    excursion = VALUES(excursion),
                    field_trip = VALUES(field_trip),
                    updated_by = VALUES(updated_by)
            `);
        }

        // Propagate into any existing subject ca_sheet_entries for this class arm & term and recompute totals/ranks
        const existingEntriesRaw = await db.execute(sql`
            SELECT * FROM ca_sheet_entries
            WHERE group_id = ${params.groupId}
              AND session_id = ${params.sessionId}
              AND term = ${params.term}
        `);
        const existingEntries = normalizeRows(existingEntriesRaw);
        const byCourse = new Map<number, any[]>();
        for (const e of existingEntries) {
            const cid = Number(e.course_id);
            if (!byCourse.has(cid)) byCourse.set(cid, []);
            byCourse.get(cid)!.push(e);
        }

        let propagatedSubjects = 0;
        const [sess] = await db
            .select({ name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);
        const academicYear = sess?.name || "2026/2027";

        for (const [courseId, courseEntries] of byCourse.entries()) {
            let maxCfg: CaSheetMaxConfig = { ...DEFAULT_CA_SHEET_MAX };
            for (const e of courseEntries) {
                if (e.max_config) {
                    try {
                        maxCfg = { ...DEFAULT_CA_SHEET_MAX, ...JSON.parse(e.max_config) };
                        break;
                    } catch {
                        // ignore
                    }
                }
            }

            const rebuiltInputs: CaSheetRowInput[] = courseEntries.map((e) => {
                const sid = Number(e.student_id);
                const aff = affectiveByStudent.get(sid);
                return {
                    studentId: sid,
                    studentName: "",
                    admissionNumber: "",
                    quiz: Number(e.quiz || 0),
                    practical: Number(e.practical || 0),
                    creativity: Number(e.creativity || 0),
                    attendance: Number(e.attendance || 0),
                    cw1: Number(e.cw1 || 0),
                    cw2: Number(e.cw2 || 0),
                    cw3: Number(e.cw3 || 0),
                    cw4: Number(e.cw4 || 0),
                    ass1: Number(e.ass1 || 0),
                    ass2: Number(e.ass2 || 0),
                    ass3: Number(e.ass3 || 0),
                    ass4: Number(e.ass4 || 0),
                    neatness: aff ? aff.neatness : Number(e.neatness || 0),
                    attitude: aff ? aff.attitude : Number(e.attitude || 0),
                    excursion: aff ? aff.excursion : Number(e.excursion || 0),
                    fieldTrip: aff ? aff.fieldTrip : Number(e.field_trip || 0),
                    ca1: Number(e.ca1 || 0),
                    ca2: Number(e.ca2 || 0),
                    exam60: Number(e.exam_60 || 0),
                    remarks: e.remarks || "",
                };
            });

            const recomputed = computeAndRankCaSheet(rebuiltInputs, maxCfg);
            for (const r of recomputed) {
                await db.execute(sql`
                    UPDATE ca_sheet_entries
                    SET attendance = ${r.attendance},
                        neatness = ${r.neatness},
                        attitude = ${r.attitude},
                        excursion = ${r.excursion},
                        field_trip = ${r.fieldTrip},
                        activity_total = ${r.activityTotal},
                        activity_20 = ${r.activity20},
                        total_ca_40 = ${r.totalCa40},
                        total_100 = ${r.total100},
                        position = ${r.position}
                    WHERE student_id = ${r.studentId}
                      AND course_id = ${courseId}
                      AND group_id = ${params.groupId}
                      AND session_id = ${params.sessionId}
                      AND term = ${params.term}
                `);

                if (r.total100 > 0 || r.totalCa40 > 0 || r.exam60 > 0) {
                    const [existingEnr] = await db
                        .select({ id: enrollments.id })
                        .from(enrollments)
                        .where(
                            and(
                                eq(enrollments.studentId, r.studentId),
                                eq(enrollments.courseId, courseId),
                                eq(enrollments.sessionId, params.sessionId),
                                eq(enrollments.semester, params.term)
                            )
                        )
                        .limit(1);

                    let enrollmentId = existingEnr?.id;
                    if (!enrollmentId) {
                        const [ins] = await db.insert(enrollments).values({
                            studentId: r.studentId,
                            courseId,
                            sessionId: params.sessionId,
                            academicYear,
                            semester: params.term,
                            status: "approved",
                        });
                        enrollmentId = Number((ins as any).insertId);
                    }

                    const [existingRes] = await db
                        .select({ id: results.id })
                        .from(results)
                        .where(eq(results.enrollmentId, enrollmentId))
                        .limit(1);

                    if (existingRes) {
                        await db
                            .update(results)
                            .set({
                                caScore: r.totalCa40.toFixed(2),
                                examScore: r.exam60.toFixed(2),
                                totalScore: r.total100.toFixed(2),
                                score: Math.round(r.total100),
                                grade: r.grade,
                                gradePoint: r.gradePoint.toFixed(2),
                                rankClass: r.position !== "—" ? r.position : null,
                                lastEditedBy: userId,
                                lastEditedAt: new Date(),
                            })
                            .where(eq(results.id, existingRes.id));
                    }
                }
            }
            propagatedSubjects++;
        }

        await notifyClassStaff({
            groupId: params.groupId,
            sessionId: params.sessionId,
            includeSubjectTeachers: true,
            title: `Affective Domain Scores Updated (Term ${params.term})`,
            message: `Class Teacher affective marks (NEAT, ATTI, EXCR, F.TRP) were saved for ${params.rows.length} student(s) and synced across ${propagatedSubjects} subject C.A. sheet(s).`,
            type: "info",
            link: "/staff/ca-sheet",
            excludeUserId: userId,
        });

        revalidatePath("/staff/ca-sheet");
        revalidatePath("/staff/results");
        revalidatePath("/admin/k12/reports");

        return {
            success: true,
            savedCount: params.rows.length,
            propagatedSubjects,
            message:
                propagatedSubjects > 0
                    ? `Saved Class Teacher affective marks for ${params.rows.length} students and updated ${propagatedSubjects} subject C.A. sheet(s).`
                    : `Saved Class Teacher affective marks for ${params.rows.length} students. They will auto-populate into all subject C.A. sheets.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save class affective C.A." };
    }
}

/**
 * Loads all students in a class arm along with their saved Subject C.A. Sheet scores,
 * automatically merging the Class Teacher's Attendance & Affective Domain marks.
 */
export async function getCaSheetData(params: {
    courseId: number;
    groupId: number;
    sessionId: number;
    term: number;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated" };

        await ensureCaSheetTables();

        const isAdmin = isAdminUser(session?.user);
        let isClassTeacherForGroup = isAdmin;
        let isSubjectTeacherForPair = isAdmin;

        if (!isAdmin) {
            const [staffProf] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (staffProf) {
                const [ct] = await db
                    .select({ id: staffClassAssignments.id })
                    .from(staffClassAssignments)
                    .where(
                        and(
                            eq(staffClassAssignments.staffProfileId, staffProf.id),
                            eq(staffClassAssignments.groupId, params.groupId)
                        )
                    )
                    .limit(1);
                isClassTeacherForGroup = Boolean(ct);

                const [st] = await db
                    .select({ id: staffSubjectAssignments.id })
                    .from(staffSubjectAssignments)
                    .where(
                        and(
                            eq(staffSubjectAssignments.staffProfileId, staffProf.id),
                            eq(staffSubjectAssignments.courseId, params.courseId),
                            eq(staffSubjectAssignments.groupId, params.groupId)
                        )
                    )
                    .limit(1);
                isSubjectTeacherForPair = Boolean(st);
            }
            if (!isSubjectTeacherForPair) {
                return {
                    success: false,
                    error: "Access denied: You are not assigned to teach this subject for this class arm.",
                };
            }
        }

        const [group] = await db
            .select({ id: studentGroups.id, name: studentGroups.name, level: studentGroups.level })
            .from(studentGroups)
            .where(eq(studentGroups.id, params.groupId))
            .limit(1);

        const [course] = await db
            .select({ id: courses.id, code: courses.code, name: courses.name })
            .from(courses)
            .where(eq(courses.id, params.courseId))
            .limit(1);

        const [sess] = await db
            .select({ id: academicSessions.id, name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);

        if (!group || !course) {
            return { success: false, error: "Selected class arm or subject was not found." };
        }

        const [assignedTeacher] = await db
            .select({ name: users.name })
            .from(staffSubjectAssignments)
            .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .where(
                and(
                    eq(staffSubjectAssignments.courseId, params.courseId),
                    eq(staffSubjectAssignments.groupId, params.groupId)
                )
            )
            .limit(1);

        const [classTeacher] = await db
            .select({ name: users.name })
            .from(staffClassAssignments)
            .innerJoin(staffProfiles, eq(staffClassAssignments.staffProfileId, staffProfiles.id))
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .where(eq(staffClassAssignments.groupId, params.groupId))
            .limit(1);

        const classStudents = await db
            .select({
                id: students.id,
                name: users.name,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(and(eq(students.groupId, params.groupId), isNull(students.deletedAt)))
            .orderBy(asc(users.name));

        // 1. Load Class Teacher's authoritative Attendance & Affective marks
        const rawAff = await db.execute(sql`
            SELECT * FROM class_affective_ca
            WHERE group_id = ${params.groupId}
              AND session_id = ${params.sessionId}
              AND term = ${params.term}
        `);
        const affByStudent = new Map<number, any>();
        for (const a of normalizeRows(rawAff)) {
            affByStudent.set(Number(a.student_id), a);
        }

        // 2. Load Subject Teacher's saved ca_sheet_entries
        const rawEntries = await db.execute(sql`
            SELECT *
            FROM ca_sheet_entries
            WHERE course_id = ${params.courseId}
              AND group_id = ${params.groupId}
              AND session_id = ${params.sessionId}
              AND term = ${params.term}
        `);
        const savedRows = normalizeRows(rawEntries);
        const savedByStudent = new Map<number, any>();
        let savedMaxConfig: CaSheetMaxConfig = { ...DEFAULT_CA_SHEET_MAX };

        for (const r of savedRows) {
            savedByStudent.set(Number(r.student_id), r);
            if (r.max_config) {
                try {
                    savedMaxConfig = { ...DEFAULT_CA_SHEET_MAX, ...JSON.parse(r.max_config) };
                } catch {
                    // ignore
                }
            }
        }

        // 3. Existing results fallback
        const studentIds = classStudents.map((s) => s.id);
        const fallbackByStudent = new Map<number, { examScore: number; teacherRemark: string }>();
        if (studentIds.length > 0) {
            const existingResults = await db
                .select({
                    studentId: enrollments.studentId,
                    examScore: results.examScore,
                    teacherRemark: results.teacherRemark,
                })
                .from(enrollments)
                .innerJoin(results, eq(results.enrollmentId, enrollments.id))
                .where(
                    and(
                        inArray(enrollments.studentId, studentIds),
                        eq(enrollments.courseId, params.courseId),
                        eq(enrollments.sessionId, params.sessionId),
                        eq(enrollments.semester, params.term)
                    )
                );
            for (const er of existingResults) {
                if (er.studentId) {
                    fallbackByStudent.set(er.studentId, {
                        examScore: Number(er.examScore || 0),
                        teacherRemark: er.teacherRemark || "",
                    });
                }
            }
        }

        const rows: CaSheetRowInput[] = classStudents.map((stu) => {
            const saved = savedByStudent.get(stu.id);
            const aff = affByStudent.get(stu.id);
            const fb = fallbackByStudent.get(stu.id);

            return {
                studentId: stu.id,
                studentName: stu.name,
                admissionNumber: stu.admissionNumber || stu.matricNumber || "",
                quiz: Number(saved?.quiz || 0),
                practical: Number(saved?.practical || 0),
                creativity: Number(saved?.creativity || 0),
                attendance: Number(saved?.attendance || 0),
                cw1: Number(saved?.cw1 || 0),
                cw2: Number(saved?.cw2 || 0),
                cw3: Number(saved?.cw3 || 0),
                cw4: Number(saved?.cw4 || 0),
                ass1: Number(saved?.ass1 || 0),
                ass2: Number(saved?.ass2 || 0),
                ass3: Number(saved?.ass3 || 0),
                ass4: Number(saved?.ass4 || 0),
                neatness: aff ? Number(aff.neatness || 0) : Number(saved?.neatness || 0),
                attitude: aff ? Number(aff.attitude || 0) : Number(saved?.attitude || 0),
                excursion: aff ? Number(aff.excursion || 0) : Number(saved?.excursion || 0),
                fieldTrip: aff ? Number(aff.field_trip || 0) : Number(saved?.field_trip || 0),
                ca1: Number(saved?.ca1 || 0),
                ca2: Number(saved?.ca2 || 0),
                exam60: saved ? Number(saved.exam_60 || 0) : fb?.examScore || 0,
                remarks: saved?.remarks || fb?.teacherRemark || "",
            };
        });

        const [subjectSig, classSig] = await Promise.all([
            getSubjectTeacherSignatory(params.groupId, params.courseId),
            getClassTeacherSignatory(params.groupId),
        ]);

        return {
            success: true,
            permissions: {
                canEditAffective: isClassTeacherForGroup,
                canEditSubject: isSubjectTeacherForPair || (!isClassTeacherForGroup && !isAdmin),
                isClassTeacherForGroup,
                isSubjectTeacherForPair,
                isAdmin,
            },
            meta: {
                teacherName: subjectSig?.fullName || assignedTeacher?.name || session?.user?.name || "Subject Teacher",
                teacherSignatureUrl: subjectSig?.signatureUrl || null,
                classTeacherName: classSig?.fullName || classTeacher?.name || "Not Assigned",
                classTeacherSignatureUrl: classSig?.signatureUrl || null,
                className: group.name,
                subjectName: course.name,
                subjectCode: course.code,
                term: params.term,
                sessionName: sess?.name || "2026/2027",
                savedCount: savedRows.length,
                affectiveCount: affByStudent.size,
            },
            maxConfig: savedMaxConfig,
            rows,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load C.A. Sheet data" };
    }
}

/**
 * Saves Subject C.A. Sheet entries while enforcing role boundaries:
 * - Subject Teachers cannot overwrite Class Teacher's Attendance/Neatness/Attitude/Excursion/Field Trip
 *   (those 5 columns are pulled authoritatively from `class_affective_ca`).
 * - Class Teachers / Admins editing those 5 columns also update `class_affective_ca`.
 * - Automatically syncs 40%, 60%, 100%, Grade & Position into `enrollments` + `results`.
 */
export async function saveCaSheetEntries(params: {
    courseId: number;
    groupId: number;
    sessionId: number;
    term: number;
    maxConfig: CaSheetMaxConfig;
    rows: CaSheetRowInput[];
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated" };

        const isAdmin = isAdminUser(session?.user);
        const isAllowed =
            isAdmin ||
            hasRole(session?.user, "staff") ||
            hasRole(session?.user, "hod") ||
            hasRole(session?.user, "dean");
        if (!isAllowed) return { success: false, error: "Unauthorized" };

        if (!isAdmin) {
            const lockedToPdf = await isClassTermLockedToPdf(params.groupId, params.sessionId, params.term);
            if (lockedToPdf) {
                return {
                    success: false,
                    error: "Results for this class & term have been Converted to PDF and locked by Administration. Teacher updates are no longer accepted.",
                };
            }
        }

        await ensureCaSheetTables();

        // Check if caller is Class Teacher / Assistant Class Teacher OR assigned Subject Teacher for this pair
        let canEditAffective = isAdmin;
        let isSubjectTeacherForPair = isAdmin;
        if (!isAdmin) {
            const [staffProf] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);
            if (staffProf) {
                const [ct] = await db
                    .select({ id: staffClassAssignments.id })
                    .from(staffClassAssignments)
                    .where(
                        and(
                            eq(staffClassAssignments.staffProfileId, staffProf.id),
                            eq(staffClassAssignments.groupId, params.groupId)
                        )
                    )
                    .limit(1);
                canEditAffective = Boolean(ct);

                const [st] = await db
                    .select({ id: staffSubjectAssignments.id })
                    .from(staffSubjectAssignments)
                    .where(
                        and(
                            eq(staffSubjectAssignments.staffProfileId, staffProf.id),
                            eq(staffSubjectAssignments.courseId, params.courseId),
                            eq(staffSubjectAssignments.groupId, params.groupId)
                        )
                    )
                    .limit(1);
                isSubjectTeacherForPair = Boolean(st);
            }
            if (!canEditAffective && !isSubjectTeacherForPair) {
                return {
                    success: false,
                    error: "Access denied: You can only save grades for your assigned subjects or assigned class arm.",
                };
            }
        }

        // Load authoritative Class Teacher affective values for non-class-teachers
        const rawAff = await db.execute(sql`
            SELECT * FROM class_affective_ca
            WHERE group_id = ${params.groupId}
              AND session_id = ${params.sessionId}
              AND term = ${params.term}
        `);
        const affByStudent = new Map<number, any>();
        for (const a of normalizeRows(rawAff)) {
            affByStudent.set(Number(a.student_id), a);
        }

        const sanitizedInputs: CaSheetRowInput[] = params.rows.map((r) => {
            if (canEditAffective) return r;
            const aff = affByStudent.get(r.studentId);
            return {
                ...r,
                neatness: aff ? Number(aff.neatness || 0) : 0,
                attitude: aff ? Number(aff.attitude || 0) : 0,
                excursion: aff ? Number(aff.excursion || 0) : 0,
                fieldTrip: aff ? Number(aff.field_trip || 0) : 0,
            };
        });

        const [sess] = await db
            .select({ id: academicSessions.id, name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);
        const academicYear = sess?.name || "2026/2027";

        const maxConfigJson = JSON.stringify(params.maxConfig || DEFAULT_CA_SHEET_MAX);
        const computedRows = computeAndRankCaSheet(sanitizedInputs, params.maxConfig || DEFAULT_CA_SHEET_MAX);

        let savedCount = 0;

        for (const r of computedRows) {
            const finalRemark = (r.remarks || "").trim() || r.autoRemark;

            // If Class Teacher or Admin edited on this sheet, keep class_affective_ca in sync too
            if (canEditAffective) {
                await db.execute(sql`
                    INSERT INTO class_affective_ca (
                        student_id, group_id, session_id, term,
                        attendance, neatness, attitude, excursion, field_trip, updated_by
                    ) VALUES (
                        ${r.studentId}, ${params.groupId}, ${params.sessionId}, ${params.term},
                        ${r.attendance}, ${r.neatness}, ${r.attitude}, ${r.excursion}, ${r.fieldTrip}, ${userId}
                    )
                    ON DUPLICATE KEY UPDATE
                        attendance = VALUES(attendance),
                        neatness = VALUES(neatness),
                        attitude = VALUES(attitude),
                        excursion = VALUES(excursion),
                        field_trip = VALUES(field_trip),
                        updated_by = VALUES(updated_by)
                `);
            }

            await db.execute(sql`
                INSERT INTO ca_sheet_entries (
                    student_id, course_id, group_id, session_id, term,
                    quiz, practical, creativity, attendance,
                    cw1, cw2, cw3, cw4,
                    ass1, ass2, ass3, ass4,
                    neatness, attitude, excursion, field_trip,
                    activity_total, activity_20,
                    ca1, ca2, total_ca_40, exam_60, total_100,
                    position, remarks, max_config, updated_by
                ) VALUES (
                    ${r.studentId}, ${params.courseId}, ${params.groupId}, ${params.sessionId}, ${params.term},
                    ${r.quiz}, ${r.practical}, ${r.creativity}, ${r.attendance},
                    ${r.cw1}, ${r.cw2}, ${r.cw3}, ${r.cw4},
                    ${r.ass1}, ${r.ass2}, ${r.ass3}, ${r.ass4},
                    ${r.neatness}, ${r.attitude}, ${r.excursion}, ${r.fieldTrip},
                    ${r.activityTotal}, ${r.activity20},
                    ${r.ca1}, ${r.ca2}, ${r.totalCa40}, ${r.exam60}, ${r.total100},
                    ${r.position}, ${finalRemark}, ${maxConfigJson}, ${userId}
                )
                ON DUPLICATE KEY UPDATE
                    quiz = VALUES(quiz),
                    practical = VALUES(practical),
                    creativity = VALUES(creativity),
                    attendance = VALUES(attendance),
                    cw1 = VALUES(cw1),
                    cw2 = VALUES(cw2),
                    cw3 = VALUES(cw3),
                    cw4 = VALUES(cw4),
                    ass1 = VALUES(ass1),
                    ass2 = VALUES(ass2),
                    ass3 = VALUES(ass3),
                    ass4 = VALUES(ass4),
                    neatness = VALUES(neatness),
                    attitude = VALUES(attitude),
                    excursion = VALUES(excursion),
                    field_trip = VALUES(field_trip),
                    activity_total = VALUES(activity_total),
                    activity_20 = VALUES(activity_20),
                    ca1 = VALUES(ca1),
                    ca2 = VALUES(ca2),
                    total_ca_40 = VALUES(total_ca_40),
                    exam_60 = VALUES(exam_60),
                    total_100 = VALUES(total_100),
                    position = VALUES(position),
                    remarks = VALUES(remarks),
                    max_config = VALUES(max_config),
                    updated_by = VALUES(updated_by)
            `);

            if (r.total100 > 0 || r.totalCa40 > 0 || r.exam60 > 0) {
                const [existingEnr] = await db
                    .select({ id: enrollments.id })
                    .from(enrollments)
                    .where(
                        and(
                            eq(enrollments.studentId, r.studentId),
                            eq(enrollments.courseId, params.courseId),
                            eq(enrollments.sessionId, params.sessionId),
                            eq(enrollments.semester, params.term)
                        )
                    )
                    .limit(1);

                let enrollmentId = existingEnr?.id;
                if (!enrollmentId) {
                    const [ins] = await db.insert(enrollments).values({
                        studentId: r.studentId,
                        courseId: params.courseId,
                        sessionId: params.sessionId,
                        academicYear,
                        semester: params.term,
                        status: "approved",
                    });
                    enrollmentId = Number((ins as any).insertId);
                }

                const [existingRes] = await db
                    .select({ id: results.id })
                    .from(results)
                    .where(eq(results.enrollmentId, enrollmentId))
                    .limit(1);

                if (existingRes) {
                    await db
                        .update(results)
                        .set({
                            caScore: r.totalCa40.toFixed(2),
                            examScore: r.exam60.toFixed(2),
                            totalScore: r.total100.toFixed(2),
                            score: Math.round(r.total100),
                            grade: r.grade,
                            gradePoint: r.gradePoint.toFixed(2),
                            teacherRemark: finalRemark || null,
                            rankClass: r.position !== "—" ? r.position : null,
                            status: "published",
                            isApproved: true,
                            lastEditedBy: userId,
                            lastEditedAt: new Date(),
                        })
                        .where(eq(results.id, existingRes.id));
                } else {
                    await db.insert(results).values({
                        enrollmentId,
                        caScore: r.totalCa40.toFixed(2),
                        examScore: r.exam60.toFixed(2),
                        totalScore: r.total100.toFixed(2),
                        score: Math.round(r.total100),
                        grade: r.grade,
                        gradePoint: r.gradePoint.toFixed(2),
                        teacherRemark: finalRemark || null,
                        rankClass: r.position !== "—" ? r.position : null,
                        status: "published",
                        isApproved: true,
                        lastEditedBy: userId,
                        lastEditedAt: new Date(),
                    });
                }
            }

            savedCount++;
        }

        await notifyClassStaff({
            groupId: params.groupId,
            sessionId: params.sessionId,
            includeSubjectTeachers: false,
            title: `C.A. Sheet Updated (Term ${params.term})`,
            message: `${session?.user?.name || "A subject teacher"} saved C.A. Sheet scores for ${savedCount} student(s) and synced results to Report Cards.`,
            type: "success",
            link: "/staff/ca-sheet",
            excludeUserId: userId,
        });

        revalidatePath("/staff/ca-sheet");
        revalidatePath("/staff/results");
        revalidatePath("/admin/k12/reports");

        return {
            success: true,
            savedCount,
            message: `Saved C.A. Sheet for ${savedCount} students and synced scores to Report Cards.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save C.A. Sheet entries" };
    }
}

/**
 * Calculates suggested Attendance scores (0..maxAttendance) for every student
 * in a class arm using live E-Attendance records.
 */
export async function syncAttendanceToCaSheet(params: {
    groupId: number;
    maxAttendance?: number;
}) {
    try {
        const session = await auth();
        if (!session?.user) return { success: false, error: "Not authenticated" };

        const maxAtt = Number(params.maxAttendance || 10);

        const classStudents = await db
            .select({ id: students.id })
            .from(students)
            .where(and(eq(students.groupId, params.groupId), isNull(students.deletedAt)));

        const studentIds = classStudents.map((s) => s.id);
        if (studentIds.length === 0) {
            return { success: true, scores: {} as Record<number, number>, daysTracked: 0 };
        }

        const logs = await db
            .select({
                studentId: attendance.studentId,
                status: attendance.status,
                date: attendance.date,
            })
            .from(attendance)
            .where(inArray(attendance.studentId, studentIds));

        if (logs.length === 0) {
            return {
                success: true,
                scores: {} as Record<number, number>,
                daysTracked: 0,
                message: "No E-Attendance logs found yet for this class arm.",
            };
        }

        const distinctDays = new Set<string>();
        const presentDaysByStudent = new Map<number, Set<string>>();

        for (const l of logs) {
            if (!l.studentId || !l.date) continue;
            const dayKey = new Date(l.date).toISOString().slice(0, 10);
            distinctDays.add(dayKey);
            if (l.status === "present" || l.status === "late") {
                if (!presentDaysByStudent.has(l.studentId)) {
                    presentDaysByStudent.set(l.studentId, new Set());
                }
                presentDaysByStudent.get(l.studentId)!.add(dayKey);
            }
        }

        const totalDays = Math.max(1, distinctDays.size);
        const scores: Record<number, number> = {};
        for (const sid of studentIds) {
            const presentDays = presentDaysByStudent.get(sid)?.size || 0;
            scores[sid] = round2((presentDays / totalDays) * maxAtt);
        }

        return {
            success: true,
            scores,
            daysTracked: totalDays,
            message: `Synced attendance from ${totalDays} tracked school day(s).`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to sync attendance" };
    }
}
