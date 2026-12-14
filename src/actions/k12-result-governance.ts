"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import {
    academicSessions,
    affectiveTraits,
    behavioralScores,
    courses,
    enrollments,
    institutionalUnits,
    reportRemarks,
    results,
    staffProfiles,
    staffSubjectAssignments,
    studentGroups,
    students,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notifyClassStudents } from "@/lib/notify";
import { resolveReportComments } from "@/lib/report-comments";
import { getReportCardSignatories, type ReportCardSignatories } from "@/services/SignatureService";

const ADMIN_ROLES = new Set(["admin", "superadmin", "super_admin", "registrar", "dvc", "icitify_dev"]);

async function ensureAdmin() {
    const session = await auth();
    const role = String((session?.user as any)?.role || "").toLowerCase();
    if (!session?.user?.id || !ADMIN_ROLES.has(role)) {
        return { ok: false, error: "Administrator access required." };
    }
    return { ok: true, userId: Number(session.user.id), role };
}

export async function ensureResultPublicationTable() {
    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS k12_result_publications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            group_id INT NOT NULL,
            session_id INT NOT NULL,
            term INT NOT NULL DEFAULT 1,
            mode ENUM('normal','converted_pdf') NOT NULL DEFAULT 'normal',
            is_visible_to_students TINYINT(1) NOT NULL DEFAULT 0,
            pdf_snapshot_json LONGTEXT NULL,
            converted_by INT NULL,
            converted_at DATETIME NULL,
            published_by INT NULL,
            published_at DATETIME NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_pub_group_sess_term (group_id, session_id, term)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

/**
 * Fast lock check called by teacher save actions (ca-sheet.ts & branch-templates.ts).
 * Returns true if this class arm + session + term has been Converted to PDF (locked from teacher edits).
 */
export async function isClassTermLockedToPdf(groupId: number, sessionId: number, term: number): Promise<boolean> {
    try {
        await ensureResultPublicationTable();
        const [rows]: any = await db.execute(sql`
            SELECT mode FROM k12_result_publications
            WHERE group_id = ${groupId} AND session_id = ${sessionId} AND term = ${term}
            LIMIT 1
        `);
        const row = (rows as any[])?.[0];
        return row?.mode === "converted_pdf";
    } catch {
        return false;
    }
}

function waecGrade(total: number): { grade: string; gp: number; remark: string } {
    if (total >= 75) return { grade: "A1", gp: 5.0, remark: "Excellent" };
    if (total >= 70) return { grade: "B2", gp: 4.5, remark: "Very Good" };
    if (total >= 65) return { grade: "B3", gp: 4.0, remark: "Good" };
    if (total >= 60) return { grade: "C4", gp: 3.5, remark: "Credit" };
    if (total >= 55) return { grade: "C5", gp: 3.0, remark: "Credit" };
    if (total >= 50) return { grade: "C6", gp: 2.5, remark: "Credit" };
    if (total >= 45) return { grade: "D7", gp: 2.0, remark: "Pass" };
    if (total >= 40) return { grade: "E8", gp: 1.5, remark: "Pass" };
    return { grade: "F9", gp: 0.0, remark: "Fail" };
}

function ordinal(n: number): string {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

export async function getResultGovernanceBootstrap() {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensureResultPublicationTable();

        const [units, groups, sessions, allCourses] = await Promise.all([
            db
                .select({ id: institutionalUnits.id, name: institutionalUnits.name, code: institutionalUnits.code, type: institutionalUnits.type })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.isActive, true))
                .orderBy(asc(institutionalUnits.id)),
            db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                })
                .from(studentGroups)
                .orderBy(asc(studentGroups.unitId), asc(studentGroups.level), asc(studentGroups.name)),
            db
                .select({
                    id: academicSessions.id,
                    name: academicSessions.name,
                    isCurrent: academicSessions.isCurrent,
                })
                .from(academicSessions)
                .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id))
                .limit(10),
            db
                .select({ id: courses.id, code: courses.code, name: courses.name })
                .from(courses)
                .orderBy(asc(courses.name)),
        ]);

        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;
        return { success: true, units, groups, sessions, activeSession, courses: allCourses };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load result governance data." };
    }
}

async function getPublicationRow(groupId: number, sessionId: number, term: number) {
    await ensureResultPublicationTable();
    const [rows]: any = await db.execute(sql`
        SELECT id, group_id, session_id, term, mode, is_visible_to_students, pdf_snapshot_json, converted_at, published_at
        FROM k12_result_publications
        WHERE group_id = ${groupId} AND session_id = ${sessionId} AND term = ${term}
        LIMIT 1
    `);
    const row = (rows as any[])?.[0];
    return {
        mode: (row?.mode === "converted_pdf" ? "converted_pdf" : "normal") as "normal" | "converted_pdf",
        isVisibleToStudents: Boolean(row?.is_visible_to_students),
        convertedAt: row?.converted_at || null,
        publishedAt: row?.published_at || null,
        pdfSnapshotJson: row?.pdf_snapshot_json || null,
    };
}

/* ============================================================================
 * 1. EDIT RESULT: View all subject teacher records class-by-class & edit
 * ============================================================================ */
export async function getClassSubmittedResultsForAdmin(params: {
    groupId: number;
    sessionId: number;
    term: number;
    courseId?: number;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const pub = await getPublicationRow(params.groupId, params.sessionId, params.term);

        // Class students
        const classStudents = await db
            .select({
                id: students.id,
                name: users.name,
                matricNumber: students.matricNumber,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(and(eq(students.groupId, params.groupId), isNull(students.deletedAt)))
            .orderBy(asc(users.name));

        const studentIds = classStudents.map((s) => s.id);

        // Assigned & submitted subjects overview for this class arm
        const [assignedSubjs, submittedSummaryRaw]: any = await Promise.all([
            db
                .select({
                    courseId: courses.id,
                    courseCode: courses.code,
                    courseName: courses.name,
                    teacherName: users.name,
                })
                .from(staffSubjectAssignments)
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
                .innerJoin(users, eq(staffProfiles.userId, users.id))
                .where(eq(staffSubjectAssignments.groupId, params.groupId))
                .orderBy(asc(courses.name)),
            studentIds.length > 0
                ? db.execute(sql`
                    SELECT
                        e.course_id,
                        c.code AS course_code,
                        c.name AS course_name,
                        COUNT(DISTINCT e.student_id) AS submitted_count,
                        ROUND(AVG(CAST(r.total_score AS DECIMAL(6,2))), 1) AS avg_score
                    FROM enrollments e
                    JOIN results r ON r.enrollment_id = e.id
                    JOIN courses c ON c.id = e.course_id
                    WHERE e.student_id IN (${sql.join(studentIds.map((id) => sql`${id}`), sql`,`)})
                      AND e.session_id = ${params.sessionId}
                      AND e.semester = ${params.term}
                      AND CAST(r.total_score AS DECIMAL(6,2)) > 0
                    GROUP BY e.course_id, c.code, c.name
                    ORDER BY c.name ASC
                `)
                : [[]],
        ]);

        const subjMap = new Map<
            number,
            { courseId: number; courseCode: string; courseName: string; teacherName: string; submittedCount: number; avgScore: number }
        >();
        for (const a of assignedSubjs) {
            subjMap.set(a.courseId, {
                courseId: a.courseId,
                courseCode: a.courseCode,
                courseName: a.courseName,
                teacherName: a.teacherName || "Assigned Teacher",
                submittedCount: 0,
                avgScore: 0,
            });
        }
        for (const s of (submittedSummaryRaw?.[0] as any[]) || []) {
            const cid = Number(s.course_id);
            const prev = subjMap.get(cid);
            subjMap.set(cid, {
                courseId: cid,
                courseCode: String(s.course_code),
                courseName: String(s.course_name),
                teacherName: prev?.teacherName || "Subject Teacher",
                submittedCount: Number(s.submitted_count || 0),
                avgScore: Number(s.avg_score || 0),
            });
        }

        const subjectsOverview = Array.from(subjMap.values()).sort((a, b) => a.courseName.localeCompare(b.courseName));
        const activeCourseId = params.courseId || subjectsOverview[0]?.courseId || 0;

        // Fetch student score rows for activeCourseId
        let scoreRows: Array<{
            studentId: number;
            studentName: string;
            matricNumber: string;
            caScore: number;
            examScore: number;
            totalScore: number;
            grade: string;
            position: string;
            remark: string;
        }> = [];

        if (activeCourseId && studentIds.length > 0) {
            const [resRows]: any = await db.execute(sql`
                SELECT
                    e.student_id,
                    r.ca_score,
                    r.exam_score,
                    r.total_score,
                    r.grade,
                    r.rank_class,
                    r.teacher_remark
                FROM enrollments e
                JOIN results r ON r.enrollment_id = e.id
                WHERE e.student_id IN (${sql.join(studentIds.map((id) => sql`${id}`), sql`,`)})
                  AND e.course_id = ${activeCourseId}
                  AND e.session_id = ${params.sessionId}
                  AND e.semester = ${params.term}
            `);

            const resByStudent = new Map<number, any>();
            for (const r of (resRows as any[]) || []) {
                resByStudent.set(Number(r.student_id), r);
            }

            scoreRows = classStudents.map((stu) => {
                const r = resByStudent.get(stu.id);
                const ca = Number(r?.ca_score || 0);
                const exam = Number(r?.exam_score || 0);
                const tot = round2(ca + exam);
                let cleanRem = String(r?.teacher_remark || "");
                if (cleanRem.startsWith("{")) {
                    try {
                        cleanRem = JSON.parse(cleanRem)?.remark || "";
                    } catch {
                        // keep raw
                    }
                }
                const g = waecGrade(tot);
                return {
                    studentId: stu.id,
                    studentName: stu.name || "",
                    matricNumber: stu.matricNumber || "",
                    caScore: ca,
                    examScore: exam,
                    totalScore: tot,
                    grade: tot > 0 ? String(r?.grade || g.grade) : "—",
                    position: String(r?.rank_class || "—"),
                    remark: cleanRem || (tot > 0 ? g.remark : ""),
                };
            });
        }

        return {
            success: true,
            publication: {
                mode: pub.mode,
                isVisibleToStudents: pub.isVisibleToStudents,
                convertedAt: pub.convertedAt,
                publishedAt: pub.publishedAt,
            },
            totalStudents: classStudents.length,
            subjectsOverview,
            activeCourseId,
            scoreRows,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load class results." };
    }
}

export async function adminSaveEditedSubjectResults(params: {
    groupId: number;
    courseId: number;
    sessionId: number;
    term: number;
    rows: Array<{ studentId: number; caScore: number; examScore: number; remark: string }>;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const pub = await getPublicationRow(params.groupId, params.sessionId, params.term);
        if (pub.mode === "converted_pdf") {
            return {
                success: false,
                error: 'Results are currently "Converted to PDF" (Locked). Click "Revert to Normal" first if you wish to edit scores.',
            };
        }

        const [sess] = await db
            .select({ name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);
        const academicYear = sess?.name || "2026/2027";

        const computed = params.rows.map((r) => {
            const ca = Math.max(0, Math.min(40, round2(Number(r.caScore || 0))));
            const exam = Math.max(0, Math.min(60, round2(Number(r.examScore || 0))));
            const total = round2(ca + exam);
            const g = waecGrade(total);
            return {
                studentId: r.studentId,
                ca,
                exam,
                total,
                grade: g.grade,
                gp: g.gp,
                remark: r.remark?.trim() || g.remark,
            };
        });

        const sortedTotals = [...computed].map((c) => c.total).sort((a, b) => b - a);

        for (const item of computed) {
            const rankIdx = item.total > 0 ? sortedTotals.indexOf(item.total) + 1 : 0;
            const pos = rankIdx > 0 ? ordinal(rankIdx) : null;

            const [existingEnr] = await db
                .select({ id: enrollments.id })
                .from(enrollments)
                .where(
                    and(
                        eq(enrollments.studentId, item.studentId),
                        eq(enrollments.courseId, params.courseId),
                        eq(enrollments.sessionId, params.sessionId),
                        eq(enrollments.semester, params.term)
                    )
                )
                .limit(1);

            let enrollmentId = existingEnr?.id;
            if (!enrollmentId) {
                const [ins]: any = await db.insert(enrollments).values({
                    studentId: item.studentId,
                    courseId: params.courseId,
                    sessionId: params.sessionId,
                    academicYear,
                    semester: params.term,
                    status: "approved",
                });
                enrollmentId = Number(ins.insertId);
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
                        caScore: item.ca.toFixed(2),
                        examScore: item.exam.toFixed(2),
                        totalScore: item.total.toFixed(2),
                        score: Math.round(item.total),
                        grade: item.grade,
                        gradePoint: item.gp.toFixed(2),
                        teacherRemark: item.remark,
                        rankClass: pos,
                        status: "published",
                        isApproved: true,
                        lastEditedBy: guard.userId,
                        lastEditedAt: new Date(),
                    })
                    .where(eq(results.id, existingRes.id));
            } else if (item.total > 0) {
                await db.insert(results).values({
                    enrollmentId,
                    caScore: item.ca.toFixed(2),
                    examScore: item.exam.toFixed(2),
                    totalScore: item.total.toFixed(2),
                    score: Math.round(item.total),
                    grade: item.grade,
                    gradePoint: item.gp.toFixed(2),
                    teacherRemark: item.remark,
                    rankClass: pos,
                    status: "published",
                    isApproved: true,
                    lastEditedBy: guard.userId,
                    lastEditedAt: new Date(),
                });
            }
        }

        revalidatePath("/admin/k12/edit-result");
        revalidatePath("/admin/k12/view-result");
        revalidatePath("/admin/k12/broadsheet");
        revalidatePath("/student/report-card");
        return { success: true, message: `Saved Admin edits for ${computed.length} student(s).` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save edited results." };
    }
}

/* ============================================================================
 * 2. BUILD LIVE COLLATED CLASS SNAPSHOT (used by View Result & Convert to PDF)
 * ============================================================================ */
export interface StudentReportSnapshot {
    studentId: number;
    studentName: string;
    matricNumber: string;
    gender: string;
    classArm: string;
    branchName: string;
    branchMotto: string;
    branchAddress: string;
    sessionName: string;
    term: number;
    totalScore: number;
    averageScore: number;
    subjectsCount: number;
    classPosition: string;
    classSize: number;
    classTeacherComment?: string;
    principalComment?: string;
    isPrincipalCommentAuto?: boolean;
    anecdote?: string;
    attendance?: {
        daysOpen: number;
        daysPresent: number;
        daysAbsent: number;
        nextTermStarts?: string;
    };
    behaviors?: Array<{
        name: string;
        category: string;
        score: number;
    }>;
    signatories?: ReportCardSignatories;
    subjects: Array<{
        courseId: number;
        courseCode: string;
        courseName: string;
        caScore: number;
        examScore: number;
        totalScore: number;
        grade: string;
        position: string;
        remark: string;
    }>;
}

async function buildLiveClassSnapshot(groupId: number, sessionId: number, term: number): Promise<StudentReportSnapshot[]> {
    const [grpRow] = await db
        .select({
            groupName: studentGroups.name,
            unitId: studentGroups.unitId,
            unitName: institutionalUnits.name,
            unitSettings: institutionalUnits.settings,
        })
        .from(studentGroups)
        .leftJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
        .where(eq(studentGroups.id, groupId))
        .limit(1);

    const [sessRow] = await db
        .select({ name: academicSessions.name })
        .from(academicSessions)
        .where(eq(academicSessions.id, sessionId))
        .limit(1);

    let branding: any = {};
    try {
        branding = grpRow?.unitSettings ? JSON.parse(grpRow.unitSettings)?.branding || {} : {};
    } catch {
        branding = {};
    }

    const classStudents = await db
        .select({
            id: students.id,
            name: users.name,
            matricNumber: students.matricNumber,
            gender: students.gender,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(and(eq(students.groupId, groupId), isNull(students.deletedAt)))
        .orderBy(asc(users.name));

    if (classStudents.length === 0) return [];
    const stuIds = classStudents.map((s) => s.id);

    const [allResRows]: any = await db.execute(sql`
        SELECT
            e.student_id,
            e.course_id,
            c.code AS course_code,
            c.name AS course_name,
            r.ca_score,
            r.exam_score,
            r.total_score,
            r.grade,
            r.rank_class,
            r.teacher_remark
        FROM enrollments e
        JOIN results r ON r.enrollment_id = e.id
        JOIN courses c ON c.id = e.course_id
        WHERE e.student_id IN (${sql.join(stuIds.map((id) => sql`${id}`), sql`,`)})
          AND e.session_id = ${sessionId}
          AND e.semester = ${term}
          AND (
              COALESCE(CAST(r.ca_score AS DECIMAL(6,2)), 0) > 0
              OR COALESCE(CAST(r.exam_score AS DECIMAL(6,2)), 0) > 0
              OR COALESCE(CAST(r.total_score AS DECIMAL(6,2)), 0) > 0
          )
        ORDER BY c.name ASC
    `);

    const byStudent = new Map<number, StudentReportSnapshot["subjects"]>();
    for (const r of (allResRows as any[]) || []) {
        const sid = Number(r.student_id);
        if (!byStudent.has(sid)) byStudent.set(sid, []);
        const ca = Number(r.ca_score || 0);
        const exam = Number(r.exam_score || 0);
        const tot = Number(r.total_score || round2(ca + exam));
        let cleanRem = String(r.teacher_remark || "");
        if (cleanRem.startsWith("{")) {
            try {
                cleanRem = JSON.parse(cleanRem)?.remark || "";
            } catch {
                // ignore
            }
        }
        const g = waecGrade(tot);
        byStudent.get(sid)!.push({
            courseId: Number(r.course_id),
            courseCode: String(r.course_code || ""),
            courseName: String(r.course_name || ""),
            caScore: ca,
            examScore: exam,
            totalScore: tot,
            grade: String(r.grade || g.grade),
            position: String(r.rank_class || "—"),
            remark: cleanRem || g.remark,
        });
    }

    const termStr = String(term) as "1" | "2" | "3";
    const [remarksRows, behaviorRows, signatories] = await Promise.all([
        db
            .select()
            .from(reportRemarks)
            .where(
                and(
                    inArray(reportRemarks.studentId, stuIds),
                    eq(reportRemarks.sessionId, sessionId),
                    eq(reportRemarks.term, termStr)
                )
            ),
        db
            .select({
                studentId: behavioralScores.studentId,
                score: behavioralScores.score,
                name: affectiveTraits.name,
                category: affectiveTraits.category,
            })
            .from(behavioralScores)
            .innerJoin(affectiveTraits, eq(behavioralScores.traitId, affectiveTraits.id))
            .where(
                and(
                    inArray(behavioralScores.studentId, stuIds),
                    eq(behavioralScores.sessionId, sessionId),
                    eq(behavioralScores.term, termStr)
                )
            ),
        getReportCardSignatories({ unitId: grpRow?.unitId, groupId }),
    ]);

    const remarkByStudent = new Map<number, (typeof remarksRows)[number]>();
    for (const rm of remarksRows) remarkByStudent.set(rm.studentId, rm);

    const behaviorsByStudent = new Map<number, Array<{ name: string; category: string; score: number }>>();
    for (const b of behaviorRows) {
        if (!behaviorsByStudent.has(b.studentId)) behaviorsByStudent.set(b.studentId, []);
        behaviorsByStudent.get(b.studentId)!.push({
            name: b.name,
            category: b.category,
            score: b.score,
        });
    }

    const drafts: StudentReportSnapshot[] = classStudents.map((stu) => {
        const subs = byStudent.get(stu.id) || [];
        const totalScore = round2(subs.reduce((acc, s) => acc + s.totalScore, 0));
        const avg = subs.length > 0 ? round2(totalScore / subs.length) : 0;
        const rm = remarkByStudent.get(stu.id);
        let anecdote = "";
        if (rm?.classTeacherComment && rm.classTeacherComment.trim().startsWith("{")) {
            try {
                const parsed = JSON.parse(rm.classTeacherComment);
                anecdote = parsed?.__dossier?.anecdote || "";
            } catch {
                anecdote = "";
            }
        }
        const resolvedComments = resolveReportComments({
            averageScore: avg,
            classTeacherComment: rm?.classTeacherComment,
            headTeacherComment: rm?.headTeacherComment,
            isThirdTerm: term === 3,
        });

        return {
            studentId: stu.id,
            studentName: stu.name || "",
            matricNumber: stu.matricNumber || "",
            gender: stu.gender || "",
            classArm: grpRow?.groupName || "",
            branchName: branding.name || grpRow?.unitName || "Minaret School",
            branchMotto: branding.motto || "Knowledge, Discipline & Excellence",
            branchAddress: branding.address || "",
            sessionName: sessRow?.name || "2026/2027",
            term,
            totalScore,
            averageScore: avg,
            subjectsCount: subs.length,
            classPosition: "—",
            classSize: classStudents.length,
            classTeacherComment: resolvedComments.classTeacherComment,
            principalComment: resolvedComments.principalComment,
            isPrincipalCommentAuto: resolvedComments.isPrincipalAuto,
            anecdote,
            attendance: rm
                ? {
                      daysOpen: rm.daysOpen ?? 0,
                      daysPresent: rm.daysPresent ?? 0,
                      daysAbsent: rm.daysAbsent ?? 0,
                      nextTermStarts: rm.nextTermStarts
                          ? new Date(rm.nextTermStarts).toISOString().split("T")[0]
                          : "",
                  }
                : undefined,
            behaviors: behaviorsByStudent.get(stu.id) || [],
            signatories,
            subjects: subs,
        };
    });

    const sortedAvgs = [...drafts].map((d) => d.averageScore).sort((a, b) => b - a);
    for (const d of drafts) {
        if (d.subjectsCount > 0) {
            const rank = sortedAvgs.indexOf(d.averageScore) + 1;
            d.classPosition = ordinal(rank);
        }
    }

    return drafts;
}

/* ============================================================================
 * 3. CONVERT TO PDF (LOCK) / REVERT TO NORMAL / DISPLAY TO STUDENTS SWITCH
 * ============================================================================ */
export async function convertClassResultsToPdf(params: { groupId: number; sessionId: number; term: number }) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensureResultPublicationTable();

        const snapshot = await buildLiveClassSnapshot(params.groupId, params.sessionId, params.term);
        const snapshotJson = JSON.stringify(snapshot);

        await db.execute(sql`
            INSERT INTO k12_result_publications (group_id, session_id, term, mode, pdf_snapshot_json, converted_by, converted_at)
            VALUES (${params.groupId}, ${params.sessionId}, ${params.term}, 'converted_pdf', ${snapshotJson}, ${guard.userId}, NOW())
            ON DUPLICATE KEY UPDATE
                mode = 'converted_pdf',
                pdf_snapshot_json = ${snapshotJson},
                converted_by = ${guard.userId},
                converted_at = NOW()
        `);

        revalidatePath("/admin/k12/edit-result");
        revalidatePath("/admin/k12/view-result");
        revalidatePath("/student/report-card");

        return {
            success: true,
            studentCount: snapshot.length,
            message: `Converted ${snapshot.length} student result(s) to immutable PDF Snapshot! Teacher edits are now locked and will not alter printed results.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to convert results to PDF." };
    }
}

export async function revertClassResultsToNormal(params: { groupId: number; sessionId: number; term: number }) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensureResultPublicationTable();

        await db.execute(sql`
            INSERT INTO k12_result_publications (group_id, session_id, term, mode)
            VALUES (${params.groupId}, ${params.sessionId}, ${params.term}, 'normal')
            ON DUPLICATE KEY UPDATE mode = 'normal'
        `);

        revalidatePath("/admin/k12/edit-result");
        revalidatePath("/admin/k12/view-result");
        revalidatePath("/student/report-card");

        return {
            success: true,
            message: "Results reverted to Normal mode. Teacher and Admin edits will now reflect live.",
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to revert result mode." };
    }
}

export async function toggleStudentResultVisibility(params: {
    groupId: number;
    sessionId: number;
    term: number;
    visible: boolean;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensureResultPublicationTable();

        const visInt = params.visible ? 1 : 0;
        await db.execute(sql`
            INSERT INTO k12_result_publications (group_id, session_id, term, is_visible_to_students, published_by, published_at)
            VALUES (${params.groupId}, ${params.sessionId}, ${params.term}, ${visInt}, ${guard.userId}, ${params.visible ? sql`NOW()` : sql`NULL`})
            ON DUPLICATE KEY UPDATE
                is_visible_to_students = ${visInt},
                published_by = ${guard.userId},
                published_at = ${params.visible ? sql`NOW()` : sql`published_at`}
        `);

        if (params.visible) {
            await notifyClassStudents({
                groupId: params.groupId,
                includeParents: true,
                title: `Term ${params.term} Results Are Now Available!`,
                message: `Your Term ${params.term} academic report card has been released by School Administration. Open Report Card to view and print your PDF.`,
                type: "success",
                studentLink: "/student/report-card",
                parentLink: "/parent/dashboard",
            });
        }

        revalidatePath("/admin/k12/edit-result");
        revalidatePath("/admin/k12/view-result");
        revalidatePath("/student/report-card");

        return {
            success: true,
            visible: params.visible,
            message: params.visible
                ? "Results are now VISIBLE to students (and students/parents have been notified)."
                : "Results are now HIDDEN from students.",
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to update student visibility." };
    }
}

/* ============================================================================
 * 4. VIEW RESULT: View & Print Student Results in PDF (uses Frozen Snapshot when Converted)
 * ============================================================================ */
export async function getViewResultsForClass(params: { groupId: number; sessionId: number; term: number }) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const pub = await getPublicationRow(params.groupId, params.sessionId, params.term);
        let reports: StudentReportSnapshot[] = [];

        if (pub.mode === "converted_pdf" && pub.pdfSnapshotJson) {
            try {
                reports = JSON.parse(pub.pdfSnapshotJson) as StudentReportSnapshot[];
            } catch {
                reports = await buildLiveClassSnapshot(params.groupId, params.sessionId, params.term);
            }
        } else {
            reports = await buildLiveClassSnapshot(params.groupId, params.sessionId, params.term);
        }

        return {
            success: true,
            publication: {
                mode: pub.mode,
                isVisibleToStudents: pub.isVisibleToStudents,
                convertedAt: pub.convertedAt,
                publishedAt: pub.publishedAt,
            },
            reports,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load class results." };
    }
}

/* ============================================================================
 * 5. STUDENT SELF-SERVICE REPORT CARD (Enforces Admin Visibility Switch & PDF Snapshot)
 * ============================================================================ */
export async function getMyStudentReportCard(params?: { sessionId?: number; term?: number }) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in to view your report card." };

        const [stu] = await db
            .select({ id: students.id, groupId: students.groupId, currentSessionId: students.currentSessionId })
            .from(students)
            .where(eq(students.userId, userId))
            .limit(1);
        if (!stu || !stu.groupId) return { success: false, error: "Student class record not found." };

        const sessions = await db
            .select({ id: academicSessions.id, name: academicSessions.name, isCurrent: academicSessions.isCurrent })
            .from(academicSessions)
            .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id))
            .limit(6);

        const activeSess = sessions.find((s) => s.isCurrent) || sessions[0];
        const sessionId = params?.sessionId || stu.currentSessionId || activeSess?.id || 6;
        const term = params?.term || 1;

        const pub = await getPublicationRow(stu.groupId, sessionId, term);
        if (!pub.isVisibleToStudents) {
            return {
                success: true,
                released: false,
                sessions,
                sessionId,
                term,
                message: `Term ${term} results have not been released to students yet. Please check back once School Administration enables result viewing.`,
            };
        }

        let report: StudentReportSnapshot | null = null;
        if (pub.mode === "converted_pdf" && pub.pdfSnapshotJson) {
            try {
                const all: StudentReportSnapshot[] = JSON.parse(pub.pdfSnapshotJson);
                report = all.find((r) => r.studentId === stu.id) || null;
            } catch {
                report = null;
            }
        }
        if (!report) {
            const liveAll = await buildLiveClassSnapshot(stu.groupId, sessionId, term);
            report = liveAll.find((r) => r.studentId === stu.id) || null;
        }

        return {
            success: true,
            released: true,
            mode: pub.mode,
            sessions,
            sessionId,
            term,
            report,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load report card." };
    }
}

/* ============================================================================
 * 6. ADMIN / PRINCIPAL DIRECT COMMENT OVERRIDE (from View Result Preview)
 * ============================================================================ */
export async function saveAdminReportComments(params: {
    studentId: number;
    groupId: number;
    sessionId: number;
    term: number;
    classTeacherComment: string;
    principalComment: string;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const pub = await getPublicationRow(params.groupId, params.sessionId, params.term);
        if (pub.mode === "converted_pdf") {
            return {
                success: false,
                error: 'Results are currently "Converted to PDF" (Locked). Click "Revert to Normal" first to edit comments.',
            };
        }

        const termStr = String(params.term) as "1" | "2" | "3";
        const [existing] = await db
            .select()
            .from(reportRemarks)
            .where(
                and(
                    eq(reportRemarks.studentId, params.studentId),
                    eq(reportRemarks.sessionId, params.sessionId),
                    eq(reportRemarks.term, termStr)
                )
            )
            .limit(1);

        // Preserve any __dossier metadata stored inside classTeacherComment JSON
        let storedTeacherComment = params.classTeacherComment.trim();
        if (existing?.classTeacherComment && existing.classTeacherComment.trim().startsWith("{")) {
            try {
                const parsed = JSON.parse(existing.classTeacherComment);
                if (parsed.__dossier) {
                    storedTeacherComment = JSON.stringify({
                        comment: storedTeacherComment,
                        __dossier: parsed.__dossier,
                    });
                }
            } catch {
                // keep plain string
            }
        }

        const cleanPrincipal = params.principalComment.trim() || null;

        if (existing) {
            await db
                .update(reportRemarks)
                .set({
                    classTeacherComment: storedTeacherComment,
                    headTeacherComment: cleanPrincipal,
                    recordedBy: guard.userId,
                })
                .where(eq(reportRemarks.id, existing.id));
        } else {
            await db.insert(reportRemarks).values({
                studentId: params.studentId,
                sessionId: params.sessionId,
                term: termStr,
                classTeacherComment: storedTeacherComment,
                headTeacherComment: cleanPrincipal,
                recordedBy: guard.userId,
            });
        }

        revalidatePath("/admin/k12/view-result");
        revalidatePath("/admin/k12/reports");
        revalidatePath("/staff/class-dossier");
        revalidatePath("/student/report-card");

        return { success: true, message: "Report card comments saved successfully." };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save comments." };
    }
}
