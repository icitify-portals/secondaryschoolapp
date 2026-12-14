"use server";

import { db } from "@/db/db";
import { isClassTermLockedToPdf } from "@/actions/k12-result-governance";
import {
    institutionalUnits,
    courses,
    students,
    studentGroups,
    users,
    enrollments,
    results,
    systemConfig,
    academicSessions,
    staffProfiles,
    staffSubjectAssignments,
    staffClassAssignments,
    courseLecturers,
} from "@/db/schema";
import { eq, and, asc, desc, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasPermission, hasRole } from "@/lib/rbac";
import type { SchoolSection } from "@/lib/levels";
import {
    type BranchCurriculumConfig,
    type CustomReportTemplateDefinition,
    getDefaultCurriculumForSection,
    computeGradeFromBands,
    formatOrdinal,
} from "@/lib/report-templates-config";
import { recalculateGroupSubjectResults } from "./subject-groups";

function parseJsonSafe(raw: string | null | undefined): Record<string, any> {
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

function inferSection(unit: any, settings: Record<string, any>): SchoolSection {
    if (settings.schoolSection) return settings.schoolSection as SchoolSection;
    if (unit?.academicTier !== "k12") return "tertiary";
    const t = String(unit?.type || unit?.name || "").toLowerCase();
    if (t.includes("nursery") || t.includes("creche") || t.includes("pre")) return "nursery";
    if (t.includes("primary")) return "primary";
    if (t.includes("junior")) return "junior_secondary";
    if (t.includes("senior")) return "senior_secondary";
    return "secondary";
}

export async function getBranchCurriculumConfig(unitId: number): Promise<{
    success: boolean;
    unit?: any;
    schoolSection?: SchoolSection;
    config?: BranchCurriculumConfig;
    error?: string;
}> {
    try {
        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, unitId))
            .limit(1);

        if (!unit) {
            return { success: false, error: "Branch not found" };
        }

        const settings = parseJsonSafe(unit.settings);
        const section = inferSection(unit, settings);
        const defaults = getDefaultCurriculumForSection(section);
        const saved: Partial<BranchCurriculumConfig> = settings.curriculum || {};

        const merged: BranchCurriculumConfig = {
            ...defaults,
            ...saved,
            assessments:
                Array.isArray(saved.assessments) && saved.assessments.length > 0
                    ? saved.assessments
                    : defaults.assessments,
            gradeBands:
                Array.isArray(saved.gradeBands) && saved.gradeBands.length > 0
                    ? saved.gradeBands
                    : defaults.gradeBands,
            skillsList:
                Array.isArray(saved.skillsList) && saved.skillsList.length > 0
                    ? saved.skillsList
                    : defaults.skillsList,
            behavioursList:
                Array.isArray(saved.behavioursList) && saved.behavioursList.length > 0
                    ? saved.behavioursList
                    : defaults.behavioursList,
            levelOverrides: saved.levelOverrides || {},
            subjectIds: saved.subjectIds || [],
            levelSubjectIds: saved.levelSubjectIds || {},
        };

        return { success: true, unit, schoolSection: section, config: merged };
    } catch (error: any) {
        console.error("getBranchCurriculumConfig failed:", error);
        return { success: false, error: error?.message || "Failed to load branch curriculum" };
    }
}

export async function saveBranchCurriculumConfig(
    unitId: number,
    config: BranchCurriculumConfig
): Promise<{ success: boolean; error?: string }> {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) {
            return { success: false, error: "Unauthorized: Admin access required" };
        }

        const totalMax = config.assessments.reduce((sum, a) => sum + Number(a.maxScore || 0), 0);
        if (totalMax !== 100) {
            return {
                success: false,
                error: `Assessment weights must total 100% (currently ${totalMax}%).`,
            };
        }

        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, unitId))
            .limit(1);

        if (!unit) return { success: false, error: "Branch not found" };

        const existingSettings = parseJsonSafe(unit.settings);
        const examWeight = config.assessments
            .filter((a) => a.isExam)
            .reduce((s, a) => s + Number(a.maxScore || 0), 0);
        const caWeight = 100 - examWeight;

        const nextSettings = {
            ...existingSettings,
            caWeight,
            examWeight,
            curriculum: config,
        };

        await db
            .update(institutionalUnits)
            .set({ settings: JSON.stringify(nextSettings) })
            .where(eq(institutionalUnits.id, unitId));

        revalidatePath("/admin/academic/report-templates");
        revalidatePath("/admin/settings/units");
        revalidatePath("/staff/results");
        return { success: true };
    } catch (error: any) {
        console.error("saveBranchCurriculumConfig failed:", error);
        return { success: false, error: error?.message || "Failed to save curriculum configuration" };
    }
}

export async function getAllSubjectsForCurriculum() {
    try {
        const list = await db
            .select({
                id: courses.id,
                name: courses.name,
                code: courses.code,
                creditUnits: courses.creditUnits,
                description: courses.description,
            })
            .from(courses)
            .orderBy(asc(courses.name));
        return { success: true, data: list };
    } catch (error: any) {
        return { success: false, data: [], error: error?.message };
    }
}

export async function createCurriculumSubject(data: {
    name: string;
    code: string;
    description?: string;
}) {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) return { success: false, error: "Unauthorized" };

        const cleanCode = data.code.trim().toUpperCase();
        const cleanName = data.name.trim();
        if (!cleanCode || !cleanName) {
            return { success: false, error: "Subject name and code are required." };
        }

        const [existing] = await db
            .select()
            .from(courses)
            .where(eq(courses.code, cleanCode))
            .limit(1);

        if (existing) {
            return { success: true, subject: existing, alreadyExists: true };
        }

        const [res]: any = await db.insert(courses).values({
            name: cleanName,
            code: cleanCode,
            creditUnits: 1,
            description: data.description?.trim() || `${cleanName} Curriculum Subject`,
        });

        revalidatePath("/admin/academic/report-templates");
        return {
            success: true,
            subject: {
                id: res.insertId,
                name: cleanName,
                code: cleanCode,
                creditUnits: 1,
                description: data.description || "",
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to create subject" };
    }
}

/**
 * Loads students + curriculum assessment columns for a teacher's subject/class grading session.
 */
export async function getCurriculumGradebookData(
    courseId: number,
    sessionId: number,
    term: "1" | "2" | "3" = "1",
    groupId?: number
) {
    try {
        let unitId: number | null = null;
        let groupInfo: any = null;

        if (groupId) {
            const [grp] = await db
                .select()
                .from(studentGroups)
                .where(eq(studentGroups.id, groupId))
                .limit(1);
            if (grp) {
                groupInfo = grp;
                unitId = grp.unitId ?? null;
            }
        }

        if (!unitId) {
            const [firstUnit] = await db
                .select()
                .from(institutionalUnits)
                .where(eq(institutionalUnits.isActive, true))
                .limit(1);
            unitId = firstUnit?.id ?? 1;
        }

        const curriculumRes = await getBranchCurriculumConfig(unitId);
        const curriculum =
            curriculumRes.config || getDefaultCurriculumForSection("secondary");

        const [course] = await db
            .select()
            .from(courses)
            .where(eq(courses.id, courseId))
            .limit(1);

        const termInt = parseInt(term, 10) || 1;

        // Fetch students in this group (or enrolled in this course) for this EXACT term
        const enrolledRows = await db
            .select({
                enrollmentId: enrollments.id,
                studentId: students.id,
                studentName: users.name,
                matricNumber: students.matricNumber,
                currentLevel: students.currentLevel,
                groupId: students.groupId,
                caScore: results.caScore,
                examScore: results.examScore,
                totalScore: results.totalScore,
                grade: results.grade,
                teacherRemark: results.teacherRemark,
                resultId: results.id,
            })
            .from(enrollments)
            .innerJoin(students, eq(enrollments.studentId, students.id))
            .innerJoin(users, eq(students.userId, users.id))
            .leftJoin(results, eq(results.enrollmentId, enrollments.id))
            .where(
                and(
                    eq(enrollments.courseId, courseId),
                    eq(enrollments.sessionId, sessionId),
                    eq(enrollments.semester, termInt),
                    ...(groupId ? [eq(students.groupId, groupId)] : [])
                )
            )
            .orderBy(asc(users.name));

        // Always merge ALL students in the class group with any existing enrollment/result rows
        const rowByStudent = new Map<number, any>();
        for (const r of enrolledRows) {
            const meta = parseJsonSafe(r.teacherRemark);
            const breakdown: Record<string, number> = meta.__breakdown || {};

            if (Object.keys(breakdown).length === 0) {
                const caCols = curriculum.assessments.filter((a) => !a.isExam);
                const examCol = curriculum.assessments.find((a) => a.isExam);
                if (caCols.length > 0 && Number(r.caScore || 0) > 0) {
                    breakdown[caCols[0].key] = Number(r.caScore || 0);
                }
                if (examCol && Number(r.examScore || 0) > 0) {
                    breakdown[examCol.key] = Number(r.examScore || 0);
                }
            }

            rowByStudent.set(r.studentId, {
                studentId: r.studentId,
                enrollmentId: r.enrollmentId,
                resultId: r.resultId,
                name: r.studentName || "Unknown Student",
                matricNumber: r.matricNumber || "",
                currentLevel: r.currentLevel,
                breakdown,
                caScore: Number(r.caScore || 0),
                examScore: Number(r.examScore || 0),
                totalScore: Number(r.totalScore || 0),
                grade: r.grade || "",
                remark:
                    typeof meta.remark === "string"
                        ? meta.remark
                        : !meta.__breakdown && r.teacherRemark
                        ? r.teacherRemark
                        : "",
            });
        }

        if (groupId) {
            const groupStudents = await db
                .select({
                    studentId: students.id,
                    studentName: users.name,
                    matricNumber: students.matricNumber,
                    admissionNumber: students.admissionNumber,
                    currentLevel: students.currentLevel,
                })
                .from(students)
                .innerJoin(users, eq(students.userId, users.id))
                .where(eq(students.groupId, groupId))
                .orderBy(asc(users.name));

            for (const s of groupStudents) {
                if (!rowByStudent.has(s.studentId)) {
                    rowByStudent.set(s.studentId, {
                        studentId: s.studentId,
                        enrollmentId: 0,
                        resultId: null,
                        name: s.studentName || "Unknown Student",
                        matricNumber: s.admissionNumber || s.matricNumber || "",
                        currentLevel: s.currentLevel,
                        breakdown: {},
                        caScore: 0,
                        examScore: 0,
                        totalScore: 0,
                        grade: "",
                        remark: "",
                    });
                }
            }
        }

        const rows = Array.from(rowByStudent.values()).sort((a, b) =>
            String(a.name).localeCompare(String(b.name))
        );

        // Compute Overall Class Position across ALL subjects for students in this class/session
        const classPositions: Record<
            number,
            { rank: number; outOf: number; average: number; total: number; label: string }
        > = {};

        const studentIds = rows.map((r) => r.studentId);
        if (studentIds.length > 0 && sessionId) {
            // For 3rd Term, compute cumulative class position across all 3 terms; for Term 1/2, compute for that term
            const allClassResults = await db
                .select({
                    studentId: enrollments.studentId,
                    caScore: results.caScore,
                    examScore: results.examScore,
                    totalScore: results.totalScore,
                })
                .from(enrollments)
                .innerJoin(results, eq(results.enrollmentId, enrollments.id))
                .where(
                    and(
                        inArray(enrollments.studentId, studentIds),
                        eq(enrollments.sessionId, sessionId),
                        ...(termInt < 3 ? [eq(enrollments.semester, termInt)] : [])
                    )
                );

            const agg = new Map<number, { sum: number; count: number }>();
            for (const sid of studentIds) agg.set(sid, { sum: 0, count: 0 });
            for (const cr of allClassResults) {
                const ca = Number(cr.caScore || 0);
                const exam = Number(cr.examScore || 0);
                const tot = Number(cr.totalScore || 0);
                if (ca <= 0 && exam <= 0 && tot <= 0) continue;
                const entry = agg.get(cr.studentId);
                if (entry) {
                    entry.sum += tot;
                    entry.count += 1;
                }
            }

            const ranked = Array.from(agg.entries()).map(([sid, v]) => ({
                studentId: sid,
                total: Math.round(v.sum * 100) / 100,
                average: v.count > 0 ? Math.round((v.sum / v.count) * 10) / 10 : 0,
            }));

            const sortedAvgs = [...ranked].map((x) => x.average).sort((a, b) => b - a);
            const outOf = ranked.length;
            for (const item of ranked) {
                const rank = sortedAvgs.indexOf(item.average) + 1;
                classPositions[item.studentId] = {
                    rank,
                    outOf,
                    average: item.average,
                    total: item.total,
                    label: item.total > 0 ? `${formatOrdinal(rank)} / ${outOf}` : "—",
                };
            }
        }

        let parentGroup: { id: number; name: string; code: string } | null = null;
        if (course?.parentCourseId) {
            const [pg] = await db
                .select({ id: courses.id, name: courses.name, code: courses.code })
                .from(courses)
                .where(eq(courses.id, course.parentCourseId))
                .limit(1);
            if (pg) parentGroup = pg;
        }

        return {
            success: true,
            unit: curriculumRes.unit,
            group: groupInfo,
            course,
            parentGroup,
            curriculum,
            students: rows,
            classPositions,
            term,
        };
    } catch (error: any) {
        console.error("getCurriculumGradebookData failed:", error);
        return { success: false, error: error?.message || "Failed to load gradebook" };
    }
}

export async function saveCurriculumScores(payload: {
    unitId: number;
    courseId: number;
    sessionId: number;
    term: "1" | "2" | "3";
    entries: Array<{
        studentId: number;
        enrollmentId?: number;
        breakdown: Record<string, number>;
        remark?: string;
    }>;
}) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return { success: false, error: "Authentication required" };
        }
        const editorId = parseInt(session.user.id, 10);
        const isAdmin = await hasRole(["admin", "superadmin", "registrar", "ict_manager"]);
        if (!isAdmin) {
            const [staff] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, editorId))
                .limit(1);
            if (!staff) return { success: false, error: "Staff profile not found." };
            const [assigned] = await db
                .select({ id: staffSubjectAssignments.id })
                .from(staffSubjectAssignments)
                .where(
                    and(
                        eq(staffSubjectAssignments.staffProfileId, staff.id),
                        eq(staffSubjectAssignments.courseId, payload.courseId)
                    )
                )
                .limit(1);
            if (!assigned) {
                return { success: false, error: "You can only record scores for subjects assigned to you." };
            }
            // Check if any student's class arm is locked in Converted-to-PDF mode
            const firstStuId = payload.entries?.[0]?.studentId;
            if (firstStuId) {
                const [stuGrp] = await db
                    .select({ groupId: students.groupId })
                    .from(students)
                    .where(eq(students.id, firstStuId))
                    .limit(1);
                if (stuGrp?.groupId) {
                    const locked = await isClassTermLockedToPdf(
                        stuGrp.groupId,
                        payload.sessionId,
                        parseInt(payload.term, 10) || 1
                    );
                    if (locked) {
                        return {
                            success: false,
                            error: "Results for this class & term have been Converted to PDF and locked by Administration. Teacher updates are no longer accepted.",
                        };
                    }
                }
            }
        }

        const curriculumRes = await getBranchCurriculumConfig(payload.unitId);
        const curriculum =
            curriculumRes.config || getDefaultCurriculumForSection("secondary");

        // Pre-compute totals and class positions
        const computed = payload.entries.map((entry) => {
            let caTotal = 0;
            let examTotal = 0;
            const cleanBreakdown: Record<string, number> = {};

            for (const comp of curriculum.assessments) {
                const raw = Number(entry.breakdown[comp.key] ?? 0);
                const clamped = Math.max(0, Math.min(comp.maxScore, Number.isFinite(raw) ? raw : 0));
                cleanBreakdown[comp.key] = clamped;
                if (comp.isExam) {
                    examTotal += clamped;
                } else {
                    caTotal += clamped;
                }
            }

            const total = Math.round((caTotal + examTotal) * 100) / 100;
            const graded = computeGradeFromBands(total, curriculum.gradeBands);

            return {
                ...entry,
                cleanBreakdown,
                caTotal,
                examTotal,
                total,
                grade: graded.grade,
                point: graded.point,
                remark: entry.remark?.trim() || graded.remark,
            };
        });

        // Compute rank within class (only among students who actually have a score)
        const sortedTotals = [...computed]
            .filter((c) => c.caTotal > 0 || c.examTotal > 0 || c.total > 0)
            .map((c) => c.total)
            .sort((a, b) => b - a);
        const totalScoredStudents = sortedTotals.length;
        const termInt = parseInt(payload.term, 10) || 1;

        const [sessionRow] = await db
            .select({ name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, payload.sessionId))
            .limit(1);
        const academicYearLabel = sessionRow?.name || "2026/2027";

        for (const item of computed) {
            const hasScore = item.caTotal > 0 || item.examTotal > 0 || item.total > 0;
            let enrollmentId = item.enrollmentId || 0;

            // Ensure term-specific enrollment exists for K-12 students in this class/subject/term
            if (!enrollmentId) {
                const [existingEnr] = await db
                    .select({ id: enrollments.id })
                    .from(enrollments)
                    .where(
                        and(
                            eq(enrollments.studentId, item.studentId),
                            eq(enrollments.courseId, payload.courseId),
                            eq(enrollments.sessionId, payload.sessionId),
                            eq(enrollments.semester, termInt)
                        )
                    )
                    .limit(1);

                if (existingEnr) {
                    enrollmentId = existingEnr.id;
                } else if (hasScore) {
                    const [enrRes]: any = await db.insert(enrollments).values({
                        studentId: item.studentId,
                        courseId: payload.courseId,
                        sessionId: payload.sessionId,
                        academicYear: academicYearLabel,
                        semester: termInt,
                        status: "approved",
                    });
                    enrollmentId = enrRes.insertId;
                } else {
                    // Student did neither CA nor Exam and has no existing enrollment: skip creating empty 0/0 record
                    continue;
                }
            }

            const rankIdx = hasScore ? sortedTotals.indexOf(item.total) + 1 : 0;
            const rankClass =
                hasScore && rankIdx > 0 && totalScoredStudents > 0
                    ? `${formatOrdinal(rankIdx)} / ${totalScoredStudents}`
                    : null;

            const remarkJson = JSON.stringify({
                __breakdown: item.cleanBreakdown,
                term: payload.term,
                remark: item.remark,
            });

            const [existingRes] = await db
                .select({ id: results.id })
                .from(results)
                .where(eq(results.enrollmentId, enrollmentId))
                .limit(1);

            if (existingRes) {
                await db
                    .update(results)
                    .set({
                        caScore: item.caTotal.toFixed(2),
                        examScore: item.examTotal.toFixed(2),
                        totalScore: item.total.toFixed(2),
                        score: Math.round(item.total),
                        grade: item.grade.slice(0, 2),
                        gradePoint: item.point.toFixed(2),
                        teacherRemark: remarkJson,
                        rankClass,
                        status: "published",
                        isApproved: true,
                        lastEditedBy: editorId,
                        lastEditedAt: new Date(),
                    })
                    .where(eq(results.id, existingRes.id));
            } else if (hasScore) {
                await db.insert(results).values({
                    enrollmentId,
                    caScore: item.caTotal.toFixed(2),
                    examScore: item.examTotal.toFixed(2),
                    totalScore: item.total.toFixed(2),
                    score: Math.round(item.total),
                    grade: item.grade.slice(0, 2),
                    gradePoint: item.point.toFixed(2),
                    teacherRemark: remarkJson,
                    rankClass,
                    status: "published",
                    isApproved: true,
                    lastEditedBy: editorId,
                    lastEditedAt: new Date(),
                });
            }
        }

        // Auto-cumulate into parent grouped subject (e.g. Social Studies + Civic Ed -> National Values 100%)
        let parentGroupName: string | null = null;
        const [savedCourse] = await db
            .select({ parentCourseId: courses.parentCourseId })
            .from(courses)
            .where(eq(courses.id, payload.courseId))
            .limit(1);

        if (savedCourse?.parentCourseId) {
            const [pg] = await db
                .select({ id: courses.id, name: courses.name })
                .from(courses)
                .where(eq(courses.id, savedCourse.parentCourseId))
                .limit(1);

            await recalculateGroupSubjectResults({
                parentCourseId: savedCourse.parentCourseId,
                sessionId: payload.sessionId,
                term: payload.term,
                unitId: payload.unitId,
                studentIds: computed.map((c) => c.studentId),
            });
            parentGroupName = pg?.name || "Grouped Subject";
        }

        revalidatePath("/staff/results");
        return { success: true, savedCount: computed.length, parentGroupName };
    } catch (error: any) {
        console.error("saveCurriculumScores failed:", error);
        return { success: false, error: error?.message || "Failed to save scores" };
    }
}

/* ============================================================================
 * CUSTOM REPORT TEMPLATES (NO-CODE TEMPLATE REGISTRY IN system_config)
 * ============================================================================ */
const CUSTOM_TEMPLATES_CONFIG_KEY = "system.custom_report_templates";

export async function getCustomReportTemplates(): Promise<{
    success: boolean;
    templates: CustomReportTemplateDefinition[];
    error?: string;
}> {
    try {
        const [row] = await db
            .select()
            .from(systemConfig)
            .where(eq(systemConfig.key, CUSTOM_TEMPLATES_CONFIG_KEY))
            .limit(1);

        if (!row?.value) return { success: true, templates: [] };
        const parsed = JSON.parse(row.value);
        return { success: true, templates: Array.isArray(parsed) ? parsed : [] };
    } catch (error: any) {
        return { success: false, templates: [], error: error?.message };
    }
}

export async function saveCustomReportTemplate(
    tpl: Omit<CustomReportTemplateDefinition, "isCustom"> & { isCustom?: true }
): Promise<{ success: boolean; template?: CustomReportTemplateDefinition; error?: string }> {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) return { success: false, error: "Unauthorized: Admin access required" };

        const name = tpl.name.trim();
        if (!name) return { success: false, error: "Template name is required." };

        const code =
            (tpl.code || "")
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_-]+/g, "_")
                .replace(/(^_|_$)/g, "") ||
            `custom_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 28)}`;

        const normalized: CustomReportTemplateDefinition = {
            ...tpl,
            code: code.startsWith("custom_") ? code : `custom_${code}`,
            name,
            shortName: tpl.shortName?.trim() || name.slice(0, 20),
            badge: tpl.badge?.trim() || "Custom Template",
            description: tpl.description?.trim() || `Custom report card template (${tpl.baseLayout})`,
            signatories:
                Array.isArray(tpl.signatories) && tpl.signatories.length > 0
                    ? tpl.signatories.filter((s) => s.trim())
                    : ["Class Teacher", "Head Teacher / Principal"],
            recommendedFor:
                Array.isArray(tpl.recommendedFor) && tpl.recommendedFor.length > 0
                    ? tpl.recommendedFor
                    : ["nursery", "primary", "secondary"],
            isCustom: true,
        };

        const existingRes = await getCustomReportTemplates();
        const current = existingRes.templates || [];
        const idx = current.findIndex((t) => t.code === normalized.code);
        const updated =
            idx >= 0
                ? current.map((t, i) => (i === idx ? normalized : t))
                : [...current, normalized];

        const [row] = await db
            .select({ id: systemConfig.id })
            .from(systemConfig)
            .where(eq(systemConfig.key, CUSTOM_TEMPLATES_CONFIG_KEY))
            .limit(1);

        if (row) {
            await db
                .update(systemConfig)
                .set({ value: JSON.stringify(updated) })
                .where(eq(systemConfig.id, row.id));
        } else {
            await db.insert(systemConfig).values({
                key: CUSTOM_TEMPLATES_CONFIG_KEY,
                value: JSON.stringify(updated),
                configGroup: "system",
            });
        }

        revalidatePath("/admin/academic/report-templates");
        return { success: true, template: normalized };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save custom template" };
    }
}

export async function deleteCustomReportTemplate(code: string): Promise<{
    success: boolean;
    error?: string;
}> {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) return { success: false, error: "Unauthorized" };

        const existingRes = await getCustomReportTemplates();
        const updated = (existingRes.templates || []).filter((t) => t.code !== code);

        await db
            .update(systemConfig)
            .set({ value: JSON.stringify(updated) })
            .where(eq(systemConfig.key, CUSTOM_TEMPLATES_CONFIG_KEY));

        revalidatePath("/admin/academic/report-templates");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to delete custom template" };
    }
}

/* ============================================================================
 * TEACHER RESULT ENTRY BOOTSTRAP (CLASSES, SUBJECTS, SESSIONS)
 * ============================================================================ */
export async function getTeacherResultEntryBootstrap() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };

        const userId = parseInt(session.user.id, 10);
        const isAdmin = await hasRole(["admin", "superadmin", "registrar", "ict_manager"]);

        const sessions = await db
            .select()
            .from(academicSessions)
            .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id));
        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;

        let groupList: Array<{ id: number; name: string; level: number; unitId: number | null; unitName: string | null }> = [];
        let courseList: Array<{ id: number; name: string; code: string }> = [];
        let assignedPairs: Array<{ groupId: number; courseId: number; courseName: string; courseCode: string }> = [];

        if (isAdmin) {
            const [grps, crs] = await Promise.all([
                db
                    .select({
                        id: studentGroups.id,
                        name: studentGroups.name,
                        level: studentGroups.level,
                        unitId: studentGroups.unitId,
                        unitName: institutionalUnits.name,
                    })
                    .from(studentGroups)
                    .leftJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
                    .orderBy(asc(studentGroups.level), asc(studentGroups.name)),
                db
                    .select({ id: courses.id, name: courses.name, code: courses.code })
                    .from(courses)
                    .orderBy(asc(courses.name)),
            ]);
            groupList = grps;
            courseList = crs;
        } else {
            const [staff] = await db
                .select({ id: staffProfiles.id, unitId: staffProfiles.unitId })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (!staff) {
                return { success: false, error: "Staff profile not found." };
            }

            // STRICT: Only subjects explicitly assigned to this teacher in staff_subject_assignments
            const subAsgs = await db
                .select({
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                    unitName: institutionalUnits.name,
                    courseId: courses.id,
                    courseName: courses.name,
                    courseCode: courses.code,
                })
                .from(staffSubjectAssignments)
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .leftJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
                .where(eq(staffSubjectAssignments.staffProfileId, staff.id));

            const gMap = new Map<number, any>();
            const cMap = new Map<number, any>();
            const pairSeen = new Set<string>();

            for (const s of subAsgs) {
                gMap.set(s.groupId, {
                    id: s.groupId,
                    name: s.groupName,
                    level: s.level,
                    unitId: s.unitId,
                    unitName: s.unitName,
                });
                cMap.set(s.courseId, { id: s.courseId, name: s.courseName, code: s.courseCode });
                const key = `${s.groupId}:${s.courseId}`;
                if (!pairSeen.has(key)) {
                    pairSeen.add(key);
                    assignedPairs.push({
                        groupId: s.groupId,
                        courseId: s.courseId,
                        courseName: s.courseName,
                        courseCode: s.courseCode,
                    });
                }
            }
            groupList = Array.from(gMap.values()).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
            courseList = Array.from(cMap.values()).sort((a, b) => a.name.localeCompare(b.name));
        }

        return {
            success: true,
            isAdmin,
            sessions,
            activeSession,
            groups: groupList,
            courses: courseList,
            assignedPairs,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load teacher result entry" };
    }
}
