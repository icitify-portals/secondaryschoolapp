"use server";

import { db } from "@/db/db";
import {
    courses,
    enrollments,
    results,
    systemConfig,
    students,
    institutionalUnits,
    academicSessions,
} from "@/db/schema";
import { eq, and, inArray, asc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasPermission, hasRole } from "@/lib/rbac";
import {
    computeGradeFromBands,
    formatOrdinal,
    getDefaultCurriculumForSection,
    type BranchCurriculumConfig,
} from "@/lib/report-templates-config";

const GROUP_WEIGHTS_KEY = "system.subject_group_weights";

type GroupWeightsStore = Record<string, Record<string, number>>; // parentCourseId -> { childCourseId: weightPct }

function parseJsonSafe<T = any>(raw: string | null | undefined, fallback: T): T {
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

async function getWeightsStore(): Promise<GroupWeightsStore> {
    const [row] = await db
        .select()
        .from(systemConfig)
        .where(eq(systemConfig.key, GROUP_WEIGHTS_KEY))
        .limit(1);
    return parseJsonSafe<GroupWeightsStore>(row?.value, {});
}

async function saveWeightsStore(store: GroupWeightsStore) {
    const [row] = await db
        .select({ id: systemConfig.id })
        .from(systemConfig)
        .where(eq(systemConfig.key, GROUP_WEIGHTS_KEY))
        .limit(1);

    if (row) {
        await db
            .update(systemConfig)
            .set({ value: JSON.stringify(store) })
            .where(eq(systemConfig.id, row.id));
    } else {
        await db.insert(systemConfig).values({
            key: GROUP_WEIGHTS_KEY,
            value: JSON.stringify(store),
            configGroup: "system",
        });
    }
}

/* ============================================================================
 * 1. LIST ALL GROUPED SUBJECTS & THEIR CHILDREN + WEIGHTS
 * ============================================================================ */
export async function listSubjectGroups() {
    try {
        const [allCourses, weightsStore] = await Promise.all([
            db
                .select({
                    id: courses.id,
                    name: courses.name,
                    code: courses.code,
                    description: courses.description,
                    isGroupSubject: courses.isGroupSubject,
                    parentCourseId: courses.parentCourseId,
                })
                .from(courses)
                .orderBy(asc(courses.name)),
            getWeightsStore(),
        ]);

        const parents = allCourses.filter((c) => c.isGroupSubject);
        const groups = parents.map((p) => {
            const children = allCourses.filter((c) => c.parentCourseId === p.id);
            const savedWeights = weightsStore[String(p.id)] || {};
            const equalWeight = children.length > 0 ? Math.round((100 / children.length) * 100) / 100 : 0;

            return {
                ...p,
                children: children.map((ch) => ({
                    ...ch,
                    weight: savedWeights[String(ch.id)] ?? equalWeight,
                })),
            };
        });

        const availableChildren = allCourses.filter((c) => !c.isGroupSubject);

        return { success: true, groups, availableChildren };
    } catch (error: any) {
        return { success: false, groups: [], availableChildren: [], error: error?.message };
    }
}

/* ============================================================================
 * 2. CREATE OR UPDATE A GROUPED SUBJECT (e.g. National Values = Social Studies + Civic Ed)
 * ============================================================================ */
export async function saveSubjectGroup(data: {
    parentId?: number;
    name: string;
    code: string;
    description?: string;
    children: Array<{ courseId: number; weight: number }>;
    attachToUnitIds?: number[];
}) {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) return { success: false, error: "Unauthorized: Admin access required" };

        const name = data.name.trim();
        const code = data.code.trim().toUpperCase();
        if (!name || !code) return { success: false, error: "Group subject name and code are required." };
        if (!data.children || data.children.length < 2) {
            return { success: false, error: "Select at least 2 component subjects to form a grouped subject." };
        }

        const totalWeight = Math.round(
            data.children.reduce((sum, c) => sum + Number(c.weight || 0), 0) * 100
        ) / 100;
        if (Math.abs(totalWeight - 100) > 0.5) {
            return {
                success: false,
                error: `Component weights must total 100% (currently ${totalWeight}%).`,
            };
        }

        let parentId = data.parentId;
        if (parentId) {
            await db
                .update(courses)
                .set({
                    name,
                    code,
                    description: data.description?.trim() || `${name} (Grouped Subject)`,
                    isGroupSubject: true,
                    parentCourseId: null,
                })
                .where(eq(courses.id, parentId));

            // Clear old children links for this parent first
            await db
                .update(courses)
                .set({ parentCourseId: null })
                .where(eq(courses.parentCourseId, parentId));
        } else {
            const [existing] = await db
                .select({ id: courses.id })
                .from(courses)
                .where(eq(courses.code, code))
                .limit(1);

            if (existing) {
                parentId = existing.id;
                await db
                    .update(courses)
                    .set({
                        name,
                        description: data.description?.trim() || `${name} (Grouped Subject)`,
                        isGroupSubject: true,
                        parentCourseId: null,
                    })
                    .where(eq(courses.id, parentId));
            } else {
                const [res]: any = await db.insert(courses).values({
                    name,
                    code,
                    creditUnits: 1,
                    description: data.description?.trim() || `${name} (Grouped Subject)`,
                    isGroupSubject: true,
                    parentCourseId: null,
                });
                parentId = res.insertId;
            }
        }

        // Link child subjects
        const childIds = data.children.map((c) => c.courseId).filter((id) => id !== parentId);
        if (childIds.length > 0 && parentId) {
            await db
                .update(courses)
                .set({ parentCourseId: parentId, isGroupSubject: false })
                .where(inArray(courses.id, childIds));
        }

        // Save weights
        if (parentId) {
            const store = await getWeightsStore();
            const map: Record<string, number> = {};
            for (const c of data.children) {
                map[String(c.courseId)] = Number(c.weight);
            }
            store[String(parentId)] = map;
            await saveWeightsStore(store);

            // Optionally attach parent group subject to branch curriculum
            if (Array.isArray(data.attachToUnitIds) && data.attachToUnitIds.length > 0) {
                for (const uId of data.attachToUnitIds) {
                    const [unit] = await db
                        .select({ id: institutionalUnits.id, settings: institutionalUnits.settings })
                        .from(institutionalUnits)
                        .where(eq(institutionalUnits.id, uId))
                        .limit(1);
                    if (!unit) continue;
                    const settings = parseJsonSafe<Record<string, any>>(unit.settings, {});
                    const curr = settings.curriculum || {};
                    const ids: number[] = Array.isArray(curr.subjectIds) ? curr.subjectIds : [];
                    if (!ids.includes(parentId)) {
                        ids.push(parentId);
                        settings.curriculum = { ...curr, subjectIds: ids };
                        await db
                            .update(institutionalUnits)
                            .set({ settings: JSON.stringify(settings) })
                            .where(eq(institutionalUnits.id, uId));
                    }
                }
            }
        }

        revalidatePath("/admin/k12/setup");
        revalidatePath("/staff/results");
        return { success: true, parentId };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save grouped subject" };
    }
}

export async function ungroupSubject(parentId: number) {
    try {
        const allowed =
            (await hasPermission("academic.manage")) ||
            (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
        if (!allowed) return { success: false, error: "Unauthorized" };

        await db
            .update(courses)
            .set({ parentCourseId: null })
            .where(eq(courses.parentCourseId, parentId));
        await db
            .update(courses)
            .set({ isGroupSubject: false })
            .where(eq(courses.id, parentId));

        const store = await getWeightsStore();
        delete store[String(parentId)];
        await saveWeightsStore(store);

        revalidatePath("/admin/k12/setup");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to ungroup subject" };
    }
}

/* ============================================================================
 * 3. CUMULATION ENGINE: CUMULATE CHILD SUBJECT SCORES INTO 100% PARENT SCORE
 * ============================================================================ */
export async function recalculateGroupSubjectResults(params: {
    parentCourseId: number;
    sessionId: number;
    term?: "1" | "2" | "3";
    unitId?: number;
    studentIds?: number[];
}) {
    try {
        const session = await auth();
        const editorId = session?.user?.id ? parseInt(session.user.id, 10) : null;

        const children = await db
            .select({ id: courses.id, name: courses.name, code: courses.code })
            .from(courses)
            .where(eq(courses.parentCourseId, params.parentCourseId));

        if (children.length === 0) {
            return { success: true, updatedCount: 0, message: "No child subjects linked." };
        }

        const weightsStore = await getWeightsStore();
        const savedWeights = weightsStore[String(params.parentCourseId)] || {};
        const equalW = 100 / children.length;
        const weightOf = (childId: number) => Number(savedWeights[String(childId)] ?? equalW);

        // Fetch grade bands from unit settings if available
        let gradeBands = getDefaultCurriculumForSection("secondary").gradeBands;
        if (params.unitId) {
            const [unit] = await db
                .select({ settings: institutionalUnits.settings })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.id, params.unitId))
                .limit(1);
            const settings = parseJsonSafe<Record<string, any>>(unit?.settings, {});
            const curr: Partial<BranchCurriculumConfig> = settings.curriculum || {};
            if (Array.isArray(curr.gradeBands) && curr.gradeBands.length > 0) {
                gradeBands = curr.gradeBands;
            }
        }

        const termInt = parseInt(params.term || "1", 10) || 1;
        const [sessionRow] = await db
            .select({ name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.id, params.sessionId))
            .limit(1);
        const academicYearLabel = sessionRow?.name || "2026/2027";

        const childIds = children.map((c) => c.id);
        const childRows = await db
            .select({
                studentId: enrollments.studentId,
                courseId: enrollments.courseId,
                caScore: results.caScore,
                examScore: results.examScore,
                totalScore: results.totalScore,
                teacherRemark: results.teacherRemark,
            })
            .from(enrollments)
            .innerJoin(results, eq(results.enrollmentId, enrollments.id))
            .where(
                and(
                    inArray(enrollments.courseId, childIds),
                    eq(enrollments.sessionId, params.sessionId),
                    eq(enrollments.semester, termInt),
                    ...(params.studentIds && params.studentIds.length > 0
                        ? [inArray(enrollments.studentId, params.studentIds)]
                        : [])
                )
            );

        // Group child results by studentId
        const byStudent = new Map<
            number,
            Array<{
                courseId: number;
                caScore: number;
                examScore: number;
                totalScore: number;
                breakdown: Record<string, number>;
            }>
        >();

        for (const r of childRows) {
            if (!byStudent.has(r.studentId)) byStudent.set(r.studentId, []);
            const meta = parseJsonSafe<Record<string, any>>(r.teacherRemark, {});
            byStudent.get(r.studentId)!.push({
                courseId: r.courseId,
                caScore: Number(r.caScore || 0),
                examScore: Number(r.examScore || 0),
                totalScore: Number(r.totalScore || 0),
                breakdown: meta.__breakdown || {},
            });
        }

        // Compute cumulated 100% score for each student
        const computedList: Array<{
            studentId: number;
            caTotal: number;
            examTotal: number;
            total: number;
            breakdown: Record<string, number>;
            childSummary: Array<{ code: string; name: string; score: number; weight: number }>;
            grade: string;
            point: number;
            remark: string;
        }> = [];

        for (const [studentId, items] of byStudent.entries()) {
            let caTotal = 0;
            let examTotal = 0;
            let total = 0;
            const mergedBreakdown: Record<string, number> = {};
            const childSummary: Array<{ code: string; name: string; score: number; weight: number }> = [];

            for (const ch of children) {
                const w = weightOf(ch.id);
                const factor = w / 100;
                const found = items.find((x) => x.courseId === ch.id);
                const scoreVal = found ? found.totalScore : 0;

                caTotal += (found ? found.caScore : 0) * factor;
                examTotal += (found ? found.examScore : 0) * factor;
                total += scoreVal * factor;

                if (found?.breakdown) {
                    for (const [k, v] of Object.entries(found.breakdown)) {
                        mergedBreakdown[k] = Math.round(((mergedBreakdown[k] || 0) + Number(v || 0) * factor) * 100) / 100;
                    }
                }

                childSummary.push({
                    code: ch.code,
                    name: ch.name,
                    score: Math.round(scoreVal * 100) / 100,
                    weight: w,
                });
            }

            const cleanCa = Math.round(caTotal * 100) / 100;
            const cleanExam = Math.round(examTotal * 100) / 100;
            const cleanTotal = Math.min(100, Math.round(total * 100) / 100);
            const graded = computeGradeFromBands(cleanTotal, gradeBands);

            computedList.push({
                studentId,
                caTotal: cleanCa,
                examTotal: cleanExam,
                total: cleanTotal,
                breakdown: mergedBreakdown,
                childSummary,
                grade: graded.grade,
                point: graded.point,
                remark: graded.remark,
            });
        }

        // Compute parent subject positions
        const sortedTotals = [...computedList].map((c) => c.total).sort((a, b) => b - a);
        const outOf = computedList.length;

        for (const item of computedList) {
            let enrollmentId = 0;
            const [existingEnr] = await db
                .select({ id: enrollments.id })
                .from(enrollments)
                .where(
                    and(
                        eq(enrollments.studentId, item.studentId),
                        eq(enrollments.courseId, params.parentCourseId),
                        eq(enrollments.sessionId, params.sessionId),
                        eq(enrollments.semester, termInt)
                    )
                )
                .limit(1);

            if (existingEnr) {
                enrollmentId = existingEnr.id;
            } else {
                const [enrRes]: any = await db.insert(enrollments).values({
                    studentId: item.studentId,
                    courseId: params.parentCourseId,
                    sessionId: params.sessionId,
                    academicYear: academicYearLabel,
                    semester: termInt,
                    status: "approved",
                });
                enrollmentId = enrRes.insertId;
            }

            const rank = sortedTotals.indexOf(item.total) + 1;
            const rankClass = `${formatOrdinal(rank)} / ${outOf}`;
            const remarkJson = JSON.stringify({
                __breakdown: item.breakdown,
                __groupChildren: item.childSummary,
                term: params.term || "1",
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
                        ...(editorId ? { lastEditedBy: editorId } : {}),
                        lastEditedAt: new Date(),
                    })
                    .where(eq(results.id, existingRes.id));
            } else {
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
                    status: "pending",
                    ...(editorId ? { lastEditedBy: editorId } : {}),
                    lastEditedAt: new Date(),
                });
            }
        }

        return { success: true, updatedCount: computedList.length };
    } catch (error: any) {
        console.error("recalculateGroupSubjectResults failed:", error);
        return { success: false, updatedCount: 0, error: error?.message };
    }
}
