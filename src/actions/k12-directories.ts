"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import {
    courses,
    institutionalUnits,
    staffClassAssignments,
    staffProfiles,
    staffSubjectAssignments,
    studentGroups,
    students,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

const ADMIN_ROLES = new Set(["admin", "superadmin", "super_admin", "registrar", "dvc", "icitify_dev", "bursar"]);

async function ensureAdmin() {
    const session = await auth();
    const role = String((session?.user as any)?.role || "").toLowerCase();
    if (!session?.user?.id || !ADMIN_ROLES.has(role)) {
        return { ok: false, error: "Administrator access required." };
    }
    return { ok: true, userId: Number(session.user.id), role };
}

/* ============================================================================
 * 1. STAFF & ASSIGNED SUBJECTS DIRECTORY
 * ============================================================================ */
export async function getStaffDirectoryData(params?: { unitId?: number | null; search?: string }) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const [units, staffRows, classAsgs, subjAsgs] = await Promise.all([
            db
                .select({
                    id: institutionalUnits.id,
                    name: institutionalUnits.name,
                    code: institutionalUnits.code,
                    type: institutionalUnits.type,
                })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.isActive, true))
                .orderBy(asc(institutionalUnits.id)),
            db
                .select({
                    staffProfileId: staffProfiles.id,
                    userId: users.id,
                    staffId: staffProfiles.staffId,
                    name: users.name,
                    email: users.email,
                    username: users.schoolPortalId,
                    status: users.status,
                    jobTitle: staffProfiles.jobTitle,
                    qualification: staffProfiles.qualification,
                    unitId: staffProfiles.unitId,
                    unitName: institutionalUnits.name,
                })
                .from(staffProfiles)
                .innerJoin(users, eq(staffProfiles.userId, users.id))
                .leftJoin(institutionalUnits, eq(staffProfiles.unitId, institutionalUnits.id))
                .orderBy(asc(staffProfiles.staffId), asc(users.name)),
            db
                .select({
                    staffProfileId: staffClassAssignments.staffProfileId,
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                    role: staffClassAssignments.role,
                })
                .from(staffClassAssignments)
                .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id)),
            db
                .select({
                    staffProfileId: staffSubjectAssignments.staffProfileId,
                    courseId: courses.id,
                    courseCode: courses.code,
                    courseName: courses.name,
                    groupId: studentGroups.id,
                    groupName: studentGroups.name,
                })
                .from(staffSubjectAssignments)
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .orderBy(asc(courses.name), asc(studentGroups.level), asc(studentGroups.name)),
        ]);

        const classMap = new Map<number, Array<{ groupId: number; groupName: string; role: string }>>();
        for (const c of classAsgs) {
            if (!classMap.has(c.staffProfileId)) classMap.set(c.staffProfileId, []);
            const arr = classMap.get(c.staffProfileId)!;
            if (!arr.some((x) => x.groupId === c.groupId)) {
                arr.push({ groupId: c.groupId, groupName: c.groupName, role: String(c.role || "class_teacher") });
            }
        }

        // Group subject assignments per staff by subject name -> list of class arms
        const subjMap = new Map<number, Map<number, { courseId: number; courseCode: string; courseName: string; classes: string[] }>>();
        for (const s of subjAsgs) {
            if (!subjMap.has(s.staffProfileId)) subjMap.set(s.staffProfileId, new Map());
            const byCourse = subjMap.get(s.staffProfileId)!;
            if (!byCourse.has(s.courseId)) {
                byCourse.set(s.courseId, {
                    courseId: s.courseId,
                    courseCode: s.courseCode,
                    courseName: s.courseName,
                    classes: [],
                });
            }
            const entry = byCourse.get(s.courseId)!;
            if (!entry.classes.includes(s.groupName)) entry.classes.push(s.groupName);
        }

        const q = (params?.search || "").trim().toLowerCase();
        const filtered = staffRows
            .filter((s) => !params?.unitId || s.unitId === params.unitId)
            .map((s) => {
                const subjects = Array.from(subjMap.get(s.staffProfileId)?.values() || []);
                const classRoles = classMap.get(s.staffProfileId) || [];
                const totalClassSubjects = subjects.reduce((acc, sub) => acc + sub.classes.length, 0);
                return {
                    ...s,
                    loginUsername: s.username || s.staffId || s.email,
                    classRoles,
                    subjects,
                    totalClassSubjects,
                };
            })
            .filter((s) => {
                if (!q) return true;
                return (
                    (s.name || "").toLowerCase().includes(q) ||
                    (s.staffId || "").toLowerCase().includes(q) ||
                    (s.email || "").toLowerCase().includes(q) ||
                    s.subjects.some(
                        (sub) =>
                            sub.courseName.toLowerCase().includes(q) ||
                            sub.classes.some((cl) => cl.toLowerCase().includes(q))
                    ) ||
                    s.classRoles.some((cr) => cr.groupName.toLowerCase().includes(q))
                );
            });

        return {
            success: true,
            units,
            staff: filtered,
            summary: {
                totalStaff: filtered.length,
                withClassRole: filtered.filter((s) => s.classRoles.length > 0).length,
                withSubjects: filtered.filter((s) => s.subjects.length > 0).length,
                totalSubjectPairs: filtered.reduce((acc, s) => acc + s.totalClassSubjects, 0),
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load staff directory." };
    }
}

/* ============================================================================
 * 2. ENHANCED STUDENT DIRECTORY (Copyable Username, QR Code, Permissions, Profile)
 * ============================================================================ */
export async function getStudentDirectoryData(params?: {
    unitId?: number | null;
    groupId?: number | null;
    search?: string;
    page?: number;
    pageSize?: number;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const page = Math.max(1, Number(params?.page || 1));
        const pageSize = Math.min(100, Math.max(10, Number(params?.pageSize || 25)));
        const offset = (page - 1) * pageSize;

        const [units, groups] = await Promise.all([
            db
                .select({
                    id: institutionalUnits.id,
                    name: institutionalUnits.name,
                    code: institutionalUnits.code,
                    type: institutionalUnits.type,
                    settings: institutionalUnits.settings,
                })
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
        ]);

        const whereParts: any[] = [sql`s.deleted_at IS NULL`];
        if (params?.unitId) whereParts.push(sql`s.unit_id = ${params.unitId}`);
        if (params?.groupId) whereParts.push(sql`s.group_id = ${params.groupId}`);
        if (params?.search?.trim()) {
            const pat = `%${params.search.trim()}%`;
            whereParts.push(
                sql`(u.name LIKE ${pat} OR s.matric_number LIKE ${pat} OR u.email LIKE ${pat} OR u.school_portal_id LIKE ${pat})`
            );
        }
        const whereClause = sql`WHERE ${sql.join(whereParts, sql` AND `)}`;

        const [rowsRes, countRes]: any = await Promise.all([
            db.execute(sql`
                SELECT
                    s.id,
                    s.user_id,
                    u.name,
                    u.email,
                    u.school_portal_id,
                    s.matric_number,
                    s.gender,
                    s.status,
                    s.is_financially_locked,
                    s.current_level,
                    s.group_id,
                    s.unit_id,
                    COALESCE(sg.name, 'Unassigned') AS class_arm,
                    COALESCE(iu.name, 'Minaret School') AS branch_name
                FROM students s
                JOIN users u ON u.id = s.user_id
                LEFT JOIN student_groups sg ON sg.id = s.group_id
                LEFT JOIN institutional_units iu ON iu.id = s.unit_id
                ${whereClause}
                ORDER BY COALESCE(sg.level, 999) ASC, sg.name ASC, u.name ASC
                LIMIT ${pageSize} OFFSET ${offset}
            `),
            db.execute(sql`
                SELECT COUNT(*) AS cnt
                FROM students s
                JOIN users u ON u.id = s.user_id
                ${whereClause}
            `),
        ]);

        const total = Number(((countRes as any[])?.[0])?.cnt || 0);
        const list = ((rowsRes as any[]) || []).map((r: any) => ({
            id: Number(r.id),
            userId: Number(r.user_id),
            name: String(r.name || ""),
            email: String(r.email || ""),
            matricNumber: String(r.matric_number || ""),
            loginUsername: String(r.school_portal_id || r.matric_number || r.email || ""),
            gender: String(r.gender || ""),
            status: String(r.status || "active"),
            isFinanciallyLocked: Boolean(r.is_financially_locked),
            classArm: String(r.class_arm || "Unassigned"),
            branchName: String(r.branch_name || ""),
            qrPayload: `MINARET-ATT:${r.matric_number || r.id}`,
        }));

        return {
            success: true,
            units,
            groups,
            students: list,
            total,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(total / pageSize)),
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load student directory." };
    }
}

/* ============================================================================
 * 3. AGGREGATED ALL-USERS DIRECTORY (Tabs: All, Teachers, Students, Admins, Others)
 * ============================================================================ */
export async function getAllUsersDirectory(params?: {
    tab?: "all" | "teachers" | "students" | "admins" | "others";
    search?: string;
    page?: number;
    pageSize?: number;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const tab = params?.tab || "all";
        const page = Math.max(1, Number(params?.page || 1));
        const pageSize = Math.min(100, Math.max(10, Number(params?.pageSize || 30)));
        const offset = (page - 1) * pageSize;

        const whereParts: any[] = [];
        if (tab === "teachers") {
            whereParts.push(sql`(u.role = 'staff' AND EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id = u.id))`);
        } else if (tab === "students") {
            whereParts.push(sql`(u.role = 'student' AND EXISTS (SELECT 1 FROM students s WHERE s.user_id = u.id AND s.deleted_at IS NULL))`);
        } else if (tab === "admins") {
            whereParts.push(sql`u.role IN ('admin','superadmin','super_admin','registrar','dvc','icitify_dev')`);
        } else if (tab === "others") {
            whereParts.push(
                sql`u.role NOT IN ('student','admin','superadmin','super_admin','registrar','dvc','icitify_dev') AND NOT (u.role = 'staff' AND EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id = u.id))`
            );
        }

        if (params?.search?.trim()) {
            const pat = `%${params.search.trim()}%`;
            whereParts.push(
                sql`(u.name LIKE ${pat} OR u.email LIKE ${pat} OR u.school_portal_id LIKE ${pat})`
            );
        }

        const whereClause = whereParts.length > 0 ? sql`WHERE ${sql.join(whereParts, sql` AND `)}` : sql``;

        const [rowsRes, countRes, tabCountsRes]: any = await Promise.all([
            db.execute(sql`
                SELECT
                    u.id,
                    u.name,
                    u.email,
                    u.role,
                    u.status,
                    u.school_portal_id,
                    u.created_at,
                    sp.staff_id,
                    s.id AS student_id,
                    s.matric_number,
                    COALESCE(sg.name, sp.job_title, u.role) AS subtitle
                FROM users u
                LEFT JOIN staff_profiles sp ON sp.user_id = u.id
                LEFT JOIN students s ON s.user_id = u.id AND s.deleted_at IS NULL
                LEFT JOIN student_groups sg ON sg.id = s.group_id
                ${whereClause}
                ORDER BY u.id DESC
                LIMIT ${pageSize} OFFSET ${offset}
            `),
            db.execute(sql`SELECT COUNT(*) AS cnt FROM users u ${whereClause}`),
            db.execute(sql`
                SELECT
                    COUNT(*) AS all_cnt,
                    SUM(CASE WHEN u.role = 'staff' AND EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id = u.id) THEN 1 ELSE 0 END) AS teachers_cnt,
                    SUM(CASE WHEN u.role = 'student' AND EXISTS (SELECT 1 FROM students s WHERE s.user_id = u.id AND s.deleted_at IS NULL) THEN 1 ELSE 0 END) AS students_cnt,
                    SUM(CASE WHEN u.role IN ('admin','superadmin','super_admin','registrar','dvc','icitify_dev') THEN 1 ELSE 0 END) AS admins_cnt
                FROM users u
            `),
        ]);

        const tc = ((tabCountsRes as any[])?.[0]) || {};
        const allCnt = Number(tc.all_cnt || 0);
        const teachersCnt = Number(tc.teachers_cnt || 0);
        const studentsCnt = Number(tc.students_cnt || 0);
        const adminsCnt = Number(tc.admins_cnt || 0);
        const othersCnt = Math.max(0, allCnt - teachersCnt - studentsCnt - adminsCnt);

        const total = Number(((countRes as any[])?.[0])?.cnt || 0);
        const items = ((rowsRes as any[]) || []).map((r: any) => ({
            id: Number(r.id),
            name: String(r.name || ""),
            email: String(r.email || ""),
            role: String(r.role || ""),
            status: String(r.status || "active"),
            loginUsername: String(r.school_portal_id || r.matric_number || r.staff_id || r.email || ""),
            studentId: r.student_id ? Number(r.student_id) : null,
            subtitle: String(r.subtitle || ""),
            createdAt: r.created_at,
        }));

        return {
            success: true,
            items,
            total,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(total / pageSize)),
            counts: {
                all: allCnt,
                teachers: teachersCnt,
                students: studentsCnt,
                admins: adminsCnt,
                others: othersCnt,
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load users." };
    }
}

/* ============================================================================
 * 4. CUSTOMIZABLE CLASS ARMS (JUNIOR) & DEPARTMENTS (SENIOR) NOMENCLATURE
 * ============================================================================ */
export async function saveBranchClassNomenclature(params: {
    unitId: number;
    juniorPrefix?: string; // e.g. "JSS"
    juniorArms: string[];  // e.g. ["A", "B"] or ["Gold", "Silver"]
    seniorPrefix?: string; // e.g. "SSS"
    seniorDepartments: string[]; // e.g. ["Science", "Business", "Humanities"] or ["Science", "Commercial", "Arts"]
    autoGenerateGroups?: boolean;
}) {
    try {
        const guard = await ensureAdmin();
        if (!guard.ok) return { success: false, error: guard.error };

        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, params.unitId))
            .limit(1);
        if (!unit) return { success: false, error: "School branch not found." };

        const juniorPrefix = (params.juniorPrefix || "JSS").trim() || "JSS";
        const seniorPrefix = (params.seniorPrefix || "SSS").trim() || "SSS";
        const juniorArms = params.juniorArms.map((a) => a.trim()).filter(Boolean);
        const seniorDepartments = params.seniorDepartments.map((d) => d.trim()).filter(Boolean);

        let parsed: Record<string, any> = {};
        try {
            parsed = unit.settings ? JSON.parse(unit.settings) : {};
        } catch {
            parsed = {};
        }

        const nextSettings = {
            ...parsed,
            classNomenclature: {
                juniorPrefix,
                juniorArms,
                seniorPrefix,
                seniorDepartments,
            },
        };

        await db
            .update(institutionalUnits)
            .set({ settings: JSON.stringify(nextSettings) })
            .where(eq(institutionalUnits.id, params.unitId));

        let createdGroups = 0;
        if (params.autoGenerateGroups) {
            const existing = await db
                .select({ name: studentGroups.name })
                .from(studentGroups)
                .where(eq(studentGroups.unitId, params.unitId));
            const existingNames = new Set(existing.map((e) => e.name.toLowerCase()));

            // Junior Secondary (Levels 7, 8, 9)
            for (const [lvlOffset, num] of [[7, 1], [8, 2], [9, 3]] as const) {
                for (const arm of juniorArms) {
                    const name = arm.length <= 2 ? `${juniorPrefix} ${num}${arm}` : `${juniorPrefix} ${num} ${arm}`;
                    if (!existingNames.has(name.toLowerCase())) {
                        await db.insert(studentGroups).values({
                            unitId: params.unitId,
                            name,
                            level: lvlOffset,
                            description: `${unit.name} Junior Secondary (${arm})`,
                        });
                        existingNames.add(name.toLowerCase());
                        createdGroups++;
                    }
                }
            }

            // Senior Secondary Departments (Levels 10, 11, 12)
            for (const [lvlOffset, num] of [[10, 1], [11, 2], [12, 3]] as const) {
                for (const dept of seniorDepartments) {
                    const name = `${seniorPrefix} ${num} ${dept}`;
                    if (!existingNames.has(name.toLowerCase())) {
                        await db.insert(studentGroups).values({
                            unitId: params.unitId,
                            name,
                            level: lvlOffset,
                            description: `${unit.name} Senior Secondary — ${dept} Department`,
                        });
                        existingNames.add(name.toLowerCase());
                        createdGroups++;
                    }
                }
            }
        }

        revalidatePath("/admin/settings/units");
        revalidatePath("/admin/k12/setup");
        revalidatePath("/admin/k12/students-directory");

        return {
            success: true,
            createdGroups,
            message:
                createdGroups > 0
                    ? `Saved class nomenclature and generated ${createdGroups} new class arm(s) / senior department(s).`
                    : "Saved school class arm & senior department nomenclature.",
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save class nomenclature." };
    }
}
