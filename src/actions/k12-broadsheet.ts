"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import { notifyStudentsAndParents } from "@/lib/notify";
import {
    academicSessions,
    courses,
    enrollments,
    institutionalUnits,
    results,
    staffClassAssignments,
    staffProfiles,
    studentGroups,
    students,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { hasRole } from "@/lib/rbac";
import { computeGradeMeta, formatOrdinalPos, round2 } from "@/lib/ca-sheet-types";
import { revalidatePath } from "next/cache";

function isAdminUser(user: any): boolean {
    return (
        hasRole(user, "admin") ||
        hasRole(user, "superadmin") ||
        hasRole(user, "dvc") ||
        hasRole(user, "icitify_dev") ||
        hasRole(user, "registrar")
    );
}

export type BroadsheetMode = "1" | "2" | "3" | "annual";

export interface BroadsheetSubjectMeta {
    id: number;
    code: string;
    name: string;
    shortCode: string;
}

export interface BroadsheetStudentSubjectCell {
    ca: number;
    exam: number;
    total: number;
    grade: string;
    t1?: number;
    t2?: number;
    t3?: number;
}

export interface BroadsheetStudentRow {
    studentId: number;
    admissionNumber: string;
    name: string;
    gender: string;
    classArm: string;
    currentLevel: number;
    subjects: Record<number, BroadsheetStudentSubjectCell>;
    subjectsOffered: number;
    totalScore: number;
    obtainable: number;
    average: number;
    position: string;
    positionNum: number;
    passedCount: number;
    failedCount: number;
    englishPassed: boolean | null;
    mathPassed: boolean | null;
    promotionStatus: "Promoted" | "Promoted on Trial" | "Repeat" | "Pending";
}

export interface BroadsheetSubjectSummary {
    subjectId: number;
    code: string;
    name: string;
    sat: number;
    highest: number;
    lowest: number;
    average: number;
    passCount: number;
    failCount: number;
    passRate: number;
    gradeDist: Record<string, number>;
}

/**
 * Loads branches, class arms, levels, and sessions for the Broadsheet filter bar.
 * Non-admin Class Teachers / Assistant Class Teachers only receive their assigned class arm(s).
 */
export async function getBroadsheetBootstrap() {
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
            return { success: false, error: "Only administrators and class teachers can access the Master Broadsheet." };
        }

        const [units, allGroups, sessions] = await Promise.all([
            db
                .select({
                    id: institutionalUnits.id,
                    name: institutionalUnits.name,
                    code: institutionalUnits.code,
                })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.isActive, true))
                .orderBy(asc(institutionalUnits.id)),
            db
                .select({
                    id: studentGroups.id,
                    unitId: studentGroups.unitId,
                    name: studentGroups.name,
                    level: studentGroups.level,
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
        ]);

        let groups = allGroups;
        if (!isAdmin) {
            const [staffProf] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (!staffProf) {
                groups = [];
            } else {
                const ctRows = await db
                    .select({ groupId: staffClassAssignments.groupId })
                    .from(staffClassAssignments)
                    .where(eq(staffClassAssignments.staffProfileId, staffProf.id));
                const allowedIds = new Set(ctRows.map((r) => r.groupId));
                groups = allGroups.filter((g) => allowedIds.has(g.id));
            }
        }

        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;

        return {
            success: true,
            isAdmin,
            units,
            groups,
            sessions,
            activeSessionId: activeSession?.id || 6,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load broadsheet options." };
    }
}

/**
 * Generates the Master Broadsheet for either a single Class Arm (e.g. JSS 1A)
 * or an entire Class Level combined (e.g. all JSS 1 arms together).
 */
export async function generateK12Broadsheet(params: {
    unitId: number;
    scope: "arm" | "level";
    groupId?: number;
    level?: number;
    sessionId: number;
    mode: BroadsheetMode;
    passMark?: number;
    promoMinAvg?: number;
    requireEngMath?: boolean;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated." };

        const isAdmin = isAdminUser(session?.user);
        const passMark = Number(params.passMark ?? 40);
        const promoMinAvg = Number(params.promoMinAvg ?? 45);
        const requireEngMath = params.requireEngMath !== false;

        // Resolve target group IDs
        let targetGroups: Array<{ id: number; name: string; level: number | null; unitId: number | null }> = [];
        if (params.scope === "level" && params.level !== undefined) {
            if (!isAdmin) {
                return { success: false, error: "Only administrators can generate combined whole-level broadsheets." };
            }
            targetGroups = await db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                })
                .from(studentGroups)
                .where(and(eq(studentGroups.unitId, params.unitId), eq(studentGroups.level, params.level)))
                .orderBy(asc(studentGroups.name));
        } else if (params.groupId) {
            // Verify Class Teacher / Assistant Class Teacher access if not Admin
            if (!isAdmin) {
                const [staffProf] = await db
                    .select({ id: staffProfiles.id })
                    .from(staffProfiles)
                    .where(eq(staffProfiles.userId, userId))
                    .limit(1);
                if (!staffProf) {
                    return { success: false, error: "Access denied." };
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
                        error: "Access denied: Only the assigned Class Teacher, Assistant Class Teacher, or Admin can view this class broadsheet.",
                    };
                }
            }

            targetGroups = await db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                })
                .from(studentGroups)
                .where(eq(studentGroups.id, params.groupId))
                .limit(1);
        }

        if (targetGroups.length === 0) {
            return { success: false, error: "No matching class arm found for broadsheet." };
        }

        const groupIds = targetGroups.map((g) => g.id);
        const groupNameById = new Map(targetGroups.map((g) => [g.id, g.name]));
        const resolvedUnitId = targetGroups[0].unitId || params.unitId;

        const [[unitRow], [sessionRow]] = await Promise.all([
            db
                .select({ id: institutionalUnits.id, name: institutionalUnits.name, code: institutionalUnits.code })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.id, resolvedUnitId))
                .limit(1),
            db
                .select({ id: academicSessions.id, name: academicSessions.name })
                .from(academicSessions)
                .where(eq(academicSessions.id, params.sessionId))
                .limit(1),
        ]);

        // Load all active students in target group(s)
        const classStudents = await db
            .select({
                id: students.id,
                name: users.name,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                gender: students.gender,
                groupId: students.groupId,
                currentLevel: students.currentLevel,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(and(inArray(students.groupId, groupIds), isNull(students.deletedAt)))
            .orderBy(asc(users.name));

        const scopeLabel =
            params.scope === "level"
                ? `${targetGroups.map((g) => g.name).join(" + ")} (Combined Level)`
                : targetGroups[0].name;

        if (classStudents.length === 0) {
            return {
                success: true,
                meta: {
                    unitName: unitRow?.name || "Minaret School",
                    scopeLabel,
                    sessionName: sessionRow?.name || "2026/2027",
                    mode: params.mode,
                    passMark,
                    promoMinAvg,
                    requireEngMath,
                    level: targetGroups[0].level || 7,
                },
                subjects: [] as BroadsheetSubjectMeta[],
                rows: [] as BroadsheetStudentRow[],
                subjectSummaries: [] as BroadsheetSubjectSummary[],
                analytics: {
                    totalStudents: 0,
                    scoredStudents: 0,
                    classAverage: 0,
                    overallPassRate: 0,
                    topStudent: null as { name: string; average: number } | null,
                    bestSubject: null as { name: string; average: number } | null,
                    atRiskCount: 0,
                    promotedCount: 0,
                    trialCount: 0,
                    repeatCount: 0,
                },
            };
        }

        const studentIds = classStudents.map((s) => s.id);
        const isAnnual = params.mode === "annual";
        const termInt = isAnnual ? 3 : parseInt(params.mode, 10) || 1;

        const rawResults = await db
            .select({
                studentId: enrollments.studentId,
                courseId: courses.id,
                courseCode: courses.code,
                courseName: courses.name,
                isGroupSubject: courses.isGroupSubject,
                parentCourseId: courses.parentCourseId,
                semester: enrollments.semester,
                caScore: results.caScore,
                examScore: results.examScore,
                totalScore: results.totalScore,
            })
            .from(enrollments)
            .innerJoin(results, eq(results.enrollmentId, enrollments.id))
            .innerJoin(courses, eq(enrollments.courseId, courses.id))
            .where(
                and(
                    inArray(enrollments.studentId, studentIds),
                    eq(enrollments.sessionId, params.sessionId),
                    isAnnual ? inArray(enrollments.semester, [1, 2, 3]) : eq(enrollments.semester, termInt)
                )
            );

        // Keep only records with an actual CA and/or Exam score so subjects where
        // no student took the test or exam never appear or distort averages.
        const scoredResults = rawResults.filter(
            (r) =>
                Number(r.caScore || 0) > 0 ||
                Number(r.examScore || 0) > 0 ||
                Number(r.totalScore || 0) > 0
        );

        // Exclude raw child subjects when grouped parent subject exists
        const parentIdsPresent = new Set(
            scoredResults.filter((r) => r.isGroupSubject).map((r) => r.courseId)
        );
        const filtered = scoredResults.filter(
            (r) => !(r.parentCourseId && parentIdsPresent.has(r.parentCourseId))
        );

        // Unique subjects sorted alphabetically
        const subjectMap = new Map<number, BroadsheetSubjectMeta>();
        for (const r of filtered) {
            if (!subjectMap.has(r.courseId)) {
                const shortCode = r.courseCode.split("-")[0] || r.courseCode.slice(0, 4);
                subjectMap.set(r.courseId, {
                    id: r.courseId,
                    code: r.courseCode,
                    name: r.courseName,
                    shortCode: shortCode.toUpperCase(),
                });
            }
        }
        const subjects = Array.from(subjectMap.values()).sort((a, b) => a.name.localeCompare(b.name));

        // Index scores per studentId:courseId
        const cellBucket = new Map<
            string,
            {
                t1?: number;
                t2?: number;
                t3?: number;
                ca: number;
                exam: number;
                total: number;
            }
        >();

        for (const r of filtered) {
            if (!r.studentId) continue;
            const k = `${r.studentId}:${r.courseId}`;
            if (!cellBucket.has(k)) {
                cellBucket.set(k, { ca: 0, exam: 0, total: 0 });
            }
            const b = cellBucket.get(k)!;
            const tot = Number(r.totalScore || 0);
            if (r.semester === 1) b.t1 = tot;
            else if (r.semester === 2) b.t2 = tot;
            else if (r.semester === 3) b.t3 = tot;

            if (!isAnnual || r.semester === 3) {
                b.ca = Number(r.caScore || 0);
                b.exam = Number(r.examScore || 0);
                b.total = tot;
            }
        }

        // Build student rows
        const rows: BroadsheetStudentRow[] = classStudents.map((stu) => {
            const subjCells: Record<number, BroadsheetStudentSubjectCell> = {};
            let totalScore = 0;
            let subjectsOffered = 0;
            let passedCount = 0;
            let failedCount = 0;
            let englishPassed: boolean | null = null;
            let mathPassed: boolean | null = null;

            for (const sub of subjects) {
                const b = cellBucket.get(`${stu.id}:${sub.id}`);
                if (!b) continue;

                let finalTotal = b.total;
                if (isAnnual) {
                    const termsPresent = [b.t1, b.t2, b.t3].filter(
                        (v): v is number => typeof v === "number"
                    );
                    if (termsPresent.length === 0) continue;
                    finalTotal = round2(
                        termsPresent.reduce((a, c) => a + c, 0) / termsPresent.length
                    );
                }

                const meta = computeGradeMeta(finalTotal);
                subjCells[sub.id] = {
                    ca: round2(b.ca),
                    exam: round2(b.exam),
                    total: round2(finalTotal),
                    grade: meta.grade,
                    t1: b.t1,
                    t2: b.t2,
                    t3: b.t3,
                };

                subjectsOffered++;
                totalScore += finalTotal;
                const passed = finalTotal >= passMark;
                if (passed) passedCount++;
                else failedCount++;

                const lowerName = sub.name.toLowerCase();
                if (lowerName.includes("english") && !lowerName.includes("literature")) {
                    englishPassed = passed;
                }
                if (lowerName === "mathematics" || (lowerName.includes("mathematics") && !lowerName.includes("further"))) {
                    mathPassed = passed;
                }
            }

            const obtainable = subjectsOffered * 100;
            const average = subjectsOffered > 0 ? round2(totalScore / subjectsOffered) : 0;

            // Promotion logic
            let promotionStatus: BroadsheetStudentRow["promotionStatus"] = "Pending";
            if (subjectsOffered > 0) {
                const coreOk =
                    !requireEngMath ||
                    ((englishPassed === null || englishPassed) && (mathPassed === null || mathPassed));
                if (average >= promoMinAvg && coreOk) {
                    promotionStatus = "Promoted";
                } else if (average >= Math.max(35, promoMinAvg - 7)) {
                    promotionStatus = "Promoted on Trial";
                } else {
                    promotionStatus = "Repeat";
                }
            }

            return {
                studentId: stu.id,
                admissionNumber: stu.admissionNumber || stu.matricNumber || "",
                name: stu.name,
                gender: stu.gender ? (stu.gender.toLowerCase() === "male" ? "M" : "F") : "—",
                classArm: groupNameById.get(stu.groupId || 0) || "",
                currentLevel: stu.currentLevel || targetGroups[0].level || 7,
                subjects: subjCells,
                subjectsOffered,
                totalScore: round2(totalScore),
                obtainable,
                average,
                position: "—",
                positionNum: 9999,
                passedCount,
                failedCount,
                englishPassed,
                mathPassed,
                promotionStatus,
            };
        });

        // Rank students by average (standard competition ranking)
        const ranked = rows
            .filter((r) => r.subjectsOffered > 0)
            .sort((a, b) => b.average - a.average || b.totalScore - a.totalScore);

        let prevAvg = -1;
        let currentRank = 0;
        const rankMap = new Map<number, { label: string; num: number }>();
        ranked.forEach((r, idx) => {
            if (r.average !== prevAvg) {
                currentRank = idx + 1;
                prevAvg = r.average;
            }
            rankMap.set(r.studentId, { label: formatOrdinalPos(currentRank), num: currentRank });
        });

        for (const r of rows) {
            const rk = rankMap.get(r.studentId);
            if (rk) {
                r.position = rk.label;
                r.positionNum = rk.num;
            }
        }

        // Per-subject analytics
        const subjectSummaries: BroadsheetSubjectSummary[] = subjects.map((sub) => {
            const scores: number[] = [];
            const gradeDist: Record<string, number> = {
                A1: 0,
                B2: 0,
                B3: 0,
                C4: 0,
                C5: 0,
                C6: 0,
                D7: 0,
                E8: 0,
                F9: 0,
            };
            let passCount = 0;
            let failCount = 0;

            for (const r of rows) {
                const cell = r.subjects[sub.id];
                if (!cell) continue;
                scores.push(cell.total);
                if (cell.total >= passMark) passCount++;
                else failCount++;
                if (gradeDist[cell.grade] !== undefined) {
                    gradeDist[cell.grade]++;
                }
            }

            const sat = scores.length;
            const highest = sat > 0 ? Math.max(...scores) : 0;
            const lowest = sat > 0 ? Math.min(...scores) : 0;
            const average = sat > 0 ? round2(scores.reduce((a, b) => a + b, 0) / sat) : 0;
            const passRate = sat > 0 ? Math.round((passCount / sat) * 100) : 0;

            return {
                subjectId: sub.id,
                code: sub.code,
                name: sub.name,
                sat,
                highest,
                lowest,
                average,
                passCount,
                failCount,
                passRate,
                gradeDist,
            };
        });

        // Overall class analytics
        const scoredRows = rows.filter((r) => r.subjectsOffered > 0);
        const classAverage =
            scoredRows.length > 0
                ? round2(scoredRows.reduce((a, b) => a + b.average, 0) / scoredRows.length)
                : 0;
        const promotedCount = scoredRows.filter((r) => r.promotionStatus === "Promoted").length;
        const trialCount = scoredRows.filter((r) => r.promotionStatus === "Promoted on Trial").length;
        const repeatCount = scoredRows.filter((r) => r.promotionStatus === "Repeat").length;
        const overallPassRate =
            scoredRows.length > 0
                ? Math.round(((promotedCount + trialCount) / scoredRows.length) * 100)
                : 0;

        const topStudent = ranked[0] ? { name: ranked[0].name, average: ranked[0].average } : null;
        const bestSubjRow = [...subjectSummaries]
            .filter((s) => s.sat > 0)
            .sort((a, b) => b.average - a.average)[0];
        const bestSubject = bestSubjRow ? { name: bestSubjRow.name, average: bestSubjRow.average } : null;

        return {
            success: true,
            meta: {
                unitName: unitRow?.name || "Minaret School",
                scopeLabel,
                sessionName: sessionRow?.name || "2026/2027",
                mode: params.mode,
                passMark,
                promoMinAvg,
                requireEngMath,
                level: targetGroups[0].level || 7,
            },
            subjects,
            rows,
            subjectSummaries,
            analytics: {
                totalStudents: rows.length,
                scoredStudents: scoredRows.length,
                classAverage,
                overallPassRate,
                topStudent,
                bestSubject,
                atRiskCount: repeatCount,
                promotedCount,
                trialCount,
                repeatCount,
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to generate broadsheet." };
    }
}

/**
 * Admin-only 1-click promotion for eligible students directly from the Annual Broadsheet.
 * Advances current_level by +1 (or marks SSS 3 level 12 students as graduated).
 */
export async function promoteEligibleStudentsFromBroadsheet(params: {
    studentIds: number[];
    currentLevel: number;
}) {
    try {
        const session = await auth();
        if (!session?.user || !isAdminUser(session.user)) {
            return { success: false, error: "Unauthorized: Admin access required to promote students." };
        }
        if (!params.studentIds || params.studentIds.length === 0) {
            return { success: false, error: "No eligible students selected for promotion." };
        }

        if (params.currentLevel >= 12) {
            await db
                .update(students)
                .set({ status: "graduated", graduatedAt: new Date() })
                .where(inArray(students.id, params.studentIds));
            revalidatePath("/admin/k12/broadsheet");
            return {
                success: true,
                count: params.studentIds.length,
                message: `Marked ${params.studentIds.length} SSS 3 student(s) as Graduated.`,
            };
        }

        const nextLevel = params.currentLevel + 1;
        await db
            .update(students)
            .set({ currentLevel: nextLevel })
            .where(inArray(students.id, params.studentIds));

        await notifyStudentsAndParents({
            studentIds: params.studentIds,
            title: "Academic Promotion Confirmed",
            message: `Congratulations! Based on the Master Broadsheet review, you have been promoted to the next class level (Level ${nextLevel}).`,
            type: "success",
            studentLink: "/student/results",
            parentLink: "/parent/dashboard",
        });

        revalidatePath("/admin/k12/broadsheet");
        revalidatePath("/admin/k12/setup");
        return {
            success: true,
            count: params.studentIds.length,
            message: `Promoted ${params.studentIds.length} eligible student(s) to Level ${nextLevel}.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Promotion failed." };
    }
}
