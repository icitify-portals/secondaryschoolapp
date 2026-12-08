"use server";

import { db } from "@/db/db";
import { notifyUsers } from "@/lib/notify";
import {
    users,
    students,
    staffProfiles,
    courses,
    studentGroups,
    institutionalUnits,
    academicSessions,
    staffClassAssignments,
    staffSubjectAssignments,
    courseLecturers,
    affectiveTraits,
    behavioralScores,
    reportRemarks,
    enrollments,
    results,
} from "@/db/schema";
import { eq, and, asc, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { hasPermission, hasRole } from "@/lib/rbac";

function parseJsonSafe(raw: string | null | undefined): Record<string, any> {
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

async function ensureAdminOrStaff(allowStaff = false) {
    const isAdmin =
        (await hasPermission("academic.manage")) ||
        (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
    if (isAdmin) return { authorized: true, isAdmin: true };
    if (allowStaff && (await hasRole("staff"))) {
        return { authorized: true, isAdmin: false };
    }
    return { authorized: false, isAdmin: false };
}

/* ============================================================================
 * 1. BOOTSTRAP / LOOKUP DATA
 * ============================================================================ */
export async function getK12OpsBootstrap() {
    try {
        const [units, groups, sessions] = await Promise.all([
            db.select().from(institutionalUnits).orderBy(asc(institutionalUnits.name)),
            db.select().from(studentGroups).orderBy(asc(studentGroups.level), asc(studentGroups.name)),
            db.select().from(academicSessions).orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id)),
        ]);
        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;
        return { success: true, units, groups, sessions, activeSession };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load setup data" };
    }
}

function detectUnitSection(unit?: { type?: string | null; name?: string | null; settings?: string | null } | null): "secondary" | "nursery_primary" | "primary" | "nursery" | "all" {
    if (!unit) return "all";
    const settings = parseJsonSafe(unit.settings);
    const explicit = String(settings?.schoolSection || "").toLowerCase().trim();
    if (explicit === "secondary") return "secondary";
    if (explicit === "nursery_primary") return "nursery_primary";
    if (explicit === "primary") return "primary";
    if (explicit === "nursery") return "nursery";

    const combined = `${unit.type || ""} ${unit.name || ""}`.toLowerCase();
    if (combined.includes("secondary") || combined.includes("high school") || combined.includes("college")) return "secondary";
    if (combined.includes("nursery") && combined.includes("primary")) return "nursery_primary";
    if (combined.includes("primary")) return "primary";
    if (combined.includes("nursery")) return "nursery";
    return "all";
}

function isSubjectAllowedForSection(code: string | null | undefined, section: "secondary" | "nursery_primary" | "primary" | "nursery" | "all"): boolean {
    if (section === "all") return true;
    const upper = String(code || "").toUpperCase();
    const isPry = upper.includes("-PRY") || upper.endsWith("PRY");
    const isNur = upper.includes("-NUR") || upper.endsWith("NUR");
    const isSec = upper.includes("-SEC") || upper.includes("-JSS") || upper.includes("-SSS");

    if (section === "secondary") {
        // Secondary schools (e.g. Minaret) ONLY see Secondary subjects, never Primary/Nursery
        return !isPry && !isNur;
    }
    if (section === "nursery_primary") {
        return isPry || isNur || !isSec;
    }
    if (section === "primary") {
        return isPry || (!isNur && !isSec);
    }
    if (section === "nursery") {
        return isNur || (!isPry && !isSec);
    }
    return true;
}

/* ============================================================================
 * 2. SUBJECTS MANAGEMENT
 * ============================================================================ */
export async function listK12Subjects(unitId?: number) {
    try {
        const allCourses = await db
            .select({
                id: courses.id,
                name: courses.name,
                code: courses.code,
                creditUnits: courses.creditUnits,
                description: courses.description,
                isPractical: courses.isPractical,
            })
            .from(courses)
            .orderBy(asc(courses.name));

        let branchSubjectIds: number[] = [];
        let filteredCourses = allCourses;

        if (unitId) {
            const [unit] = await db
                .select({
                    name: institutionalUnits.name,
                    type: institutionalUnits.type,
                    settings: institutionalUnits.settings,
                })
                .from(institutionalUnits)
                .where(eq(institutionalUnits.id, unitId))
                .limit(1);
            const settings = parseJsonSafe(unit?.settings);
            branchSubjectIds = Array.isArray(settings?.curriculum?.subjectIds)
                ? settings.curriculum.subjectIds
                : [];
            const section = detectUnitSection(unit);
            filteredCourses = allCourses.filter((c) => isSubjectAllowedForSection(c.code, section));
        }

        return { success: true, subjects: filteredCourses, branchSubjectIds };
    } catch (error: any) {
        return { success: false, subjects: [], branchSubjectIds: [], error: error?.message };
    }
}

export async function createOrUpdateK12Subject(data: {
    id?: number;
    name: string;
    code: string;
    description?: string;
    creditUnits?: number;
    isPractical?: boolean;
    attachToUnitIds?: number[];
}) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized: Admin access required" };

        const name = data.name.trim();
        const code = data.code.trim().toUpperCase();
        if (!name || !code) return { success: false, error: "Subject name and code are required." };

        let subjectId = data.id;
        if (subjectId) {
            await db
                .update(courses)
                .set({
                    name,
                    code,
                    description: data.description?.trim() || null,
                    creditUnits: data.creditUnits || 1,
                    isPractical: Boolean(data.isPractical),
                })
                .where(eq(courses.id, subjectId));
        } else {
            const [existing] = await db
                .select({ id: courses.id })
                .from(courses)
                .where(eq(courses.code, code))
                .limit(1);
            if (existing) {
                return { success: false, error: `A subject with code "${code}" already exists.` };
            }
            const [res]: any = await db.insert(courses).values({
                name,
                code,
                description: data.description?.trim() || `${name} Subject`,
                creditUnits: data.creditUnits || 1,
                isPractical: Boolean(data.isPractical),
            });
            subjectId = res.insertId;
        }

        // Attach to selected branches' curriculum subjectIds
        if (subjectId && Array.isArray(data.attachToUnitIds) && data.attachToUnitIds.length > 0) {
            for (const uId of data.attachToUnitIds) {
                const [unit] = await db
                    .select({ id: institutionalUnits.id, settings: institutionalUnits.settings })
                    .from(institutionalUnits)
                    .where(eq(institutionalUnits.id, uId))
                    .limit(1);
                if (!unit) continue;
                const settings = parseJsonSafe(unit.settings);
                const curr = settings.curriculum || {};
                const ids: number[] = Array.isArray(curr.subjectIds) ? curr.subjectIds : [];
                if (!ids.includes(subjectId)) {
                    ids.push(subjectId);
                    settings.curriculum = { ...curr, subjectIds: ids };
                    await db
                        .update(institutionalUnits)
                        .set({ settings: JSON.stringify(settings) })
                        .where(eq(institutionalUnits.id, uId));
                }
            }
        }

        revalidatePath("/admin/k12/setup");
        revalidatePath("/admin/academic/report-templates");
        return { success: true, subjectId };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save subject" };
    }
}

export async function deleteK12Subject(courseId: number) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized" };
        await db.delete(courses).where(eq(courses.id, courseId));
        revalidatePath("/admin/k12/setup");
        return { success: true };
    } catch (error: any) {
        if (error?.errno === 1451 || error?.code === "ER_ROW_IS_REFERENCED_2") {
            return {
                success: false,
                error: "This subject is already assigned to classes or results and cannot be deleted.",
            };
        }
        return { success: false, error: error?.message || "Failed to delete subject" };
    }
}

/* ============================================================================
 * 3. STUDENTS MANAGEMENT
 * ============================================================================ */
export async function listK12Students(unitId?: number, groupId?: number) {
    try {
        const rows = await db
            .select({
                id: students.id,
                userId: students.userId,
                firstName: students.firstName,
                lastName: students.lastName,
                otherNames: students.otherNames,
                name: users.name,
                email: users.email,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                gender: students.gender,
                dob: students.dob,
                currentLevel: students.currentLevel,
                unitId: students.unitId,
                unitName: institutionalUnits.name,
                groupId: students.groupId,
                groupName: studentGroups.name,
                guardianName: students.guardianName,
                guardianPhone: students.guardianPhone,
                guardianEmail: students.guardianEmail,
                status: students.status,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .leftJoin(institutionalUnits, eq(students.unitId, institutionalUnits.id))
            .leftJoin(studentGroups, eq(students.groupId, studentGroups.id))
            .where(
                and(
                    ...(unitId ? [eq(students.unitId, unitId)] : []),
                    ...(groupId ? [eq(students.groupId, groupId)] : [])
                )
            )
            .orderBy(desc(students.id))
            .limit(200);

        return { success: true, students: rows };
    } catch (error: any) {
        return { success: false, students: [], error: error?.message };
    }
}

export async function createK12Student(data: {
    firstName: string;
    lastName: string;
    otherNames?: string;
    email?: string;
    password?: string;
    admissionNumber?: string;
    unitId: number;
    groupId: number;
    gender?: string;
    dob?: string;
    guardianName?: string;
    guardianPhone?: string;
    guardianEmail?: string;
}) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized: Admin access required" };

        const firstName = data.firstName.trim();
        const lastName = data.lastName.trim();
        const fullName = [firstName, data.otherNames?.trim(), lastName].filter(Boolean).join(" ");
        if (!firstName || !lastName) {
            return { success: false, error: "First name and last name are required." };
        }

        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, data.unitId))
            .limit(1);
        const [group] = await db
            .select()
            .from(studentGroups)
            .where(eq(studentGroups.id, data.groupId))
            .limit(1);

        if (!unit || !group) {
            return { success: false, error: "Please select a valid Branch and Class Arm." };
        }

        const year = new Date().getFullYear();
        const suffix = Math.floor(1000 + Math.random() * 9000);
        const admNo =
            data.admissionNumber?.trim().toUpperCase() ||
            `${unit.code}/${year}/${suffix}`;
        const email =
            data.email?.trim().toLowerCase() ||
            `${firstName.toLowerCase().replace(/[^a-z0-9]/g, "")}.${lastName
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "")}.${suffix}@student.school.local`;

        const [existingUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
            .limit(1);
        if (existingUser) {
            return { success: false, error: `A user with email "${email}" already exists.` };
        }

        const hashedPassword = await bcrypt.hash(data.password?.trim() || "student123", 10);

        const [userRes]: any = await db.insert(users).values({
            name: fullName,
            email,
            password: hashedPassword,
            role: "student",
        });

        const [studentRes]: any = await db.insert(students).values({
            userId: userRes.insertId,
            firstName,
            lastName,
            otherNames: data.otherNames?.trim() || null,
            admissionNumber: admNo,
            matricNumber: admNo,
            unitId: unit.id,
            groupId: group.id,
            currentLevel: group.level,
            admissionYear: year,
            gender: data.gender || null,
            dob: data.dob || null,
            guardianName: data.guardianName?.trim() || null,
            guardianPhone: data.guardianPhone?.trim() || null,
            guardianEmail: data.guardianEmail?.trim() || null,
            status: "active",
        });

        revalidatePath("/admin/k12/setup");
        revalidatePath("/admin/students");
        return {
            success: true,
            studentId: studentRes.insertId,
            admissionNumber: admNo,
            email,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to add student" };
    }
}

/* ============================================================================
 * 4. TEACHERS MANAGEMENT & ASSIGNMENTS (SUBJECT TEACHER / CLASS TEACHER / BOTH)
 * ============================================================================ */
export async function listK12Teachers(unitId?: number, sessionId?: number) {
    try {
        const teacherRows = await db
            .select({
                id: staffProfiles.id,
                userId: staffProfiles.userId,
                staffId: staffProfiles.staffId,
                name: users.name,
                email: users.email,
                unitId: staffProfiles.unitId,
                unitName: institutionalUnits.name,
                jobTitle: staffProfiles.jobTitle,
                designation: staffProfiles.designation,
                expertise: staffProfiles.expertise,
                qualification: staffProfiles.qualification,
                gender: staffProfiles.gender,
                isActive: staffProfiles.isActive,
            })
            .from(staffProfiles)
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .leftJoin(institutionalUnits, eq(staffProfiles.unitId, institutionalUnits.id))
            .where(unitId ? eq(staffProfiles.unitId, unitId) : undefined)
            .orderBy(desc(staffProfiles.id));

        const classAsg = await db
            .select({
                id: staffClassAssignments.id,
                staffProfileId: staffClassAssignments.staffProfileId,
                groupId: staffClassAssignments.groupId,
                groupName: studentGroups.name,
                groupLevel: studentGroups.level,
                unitId: studentGroups.unitId,
                sessionId: staffClassAssignments.sessionId,
                role: staffClassAssignments.role,
            })
            .from(staffClassAssignments)
            .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id))
            .where(sessionId ? eq(staffClassAssignments.sessionId, sessionId) : undefined);

        const subjectAsg = await db
            .select({
                id: staffSubjectAssignments.id,
                staffProfileId: staffSubjectAssignments.staffProfileId,
                courseId: staffSubjectAssignments.courseId,
                courseName: courses.name,
                courseCode: courses.code,
                groupId: staffSubjectAssignments.groupId,
                groupName: studentGroups.name,
                sessionId: staffSubjectAssignments.sessionId,
            })
            .from(staffSubjectAssignments)
            .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id))
            .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
            .where(sessionId ? eq(staffSubjectAssignments.sessionId, sessionId) : undefined);

        const enriched = teacherRows.map((t) => ({
            ...t,
            classAssignments: classAsg.filter((c) => c.staffProfileId === t.id),
            subjectAssignments: subjectAsg.filter((s) => s.staffProfileId === t.id),
        }));

        return { success: true, teachers: enriched };
    } catch (error: any) {
        return { success: false, teachers: [], error: error?.message };
    }
}

export async function createK12Teacher(data: {
    name: string;
    email: string;
    password?: string;
    staffId?: string;
    unitId: number;
    jobTitle?: string;
    designation?: string;
    expertise?: string;
    qualification?: string;
    gender?: string;
}) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized: Admin access required" };

        const name = data.name.trim();
        const email = data.email.trim().toLowerCase();
        if (!name || !email) return { success: false, error: "Teacher name and email are required." };

        const [existingUser] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
            .limit(1);
        if (existingUser) {
            return { success: false, error: `A user with email "${email}" already exists.` };
        }

        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, data.unitId))
            .limit(1);

        const staffCode =
            data.staffId?.trim().toUpperCase() ||
            `TCH/${unit?.code || "SCH"}/${Math.floor(100 + Math.random() * 900)}`;

        const hashedPassword = await bcrypt.hash(data.password?.trim() || "teacher123", 10);

        const [userRes]: any = await db.insert(users).values({
            name,
            email,
            password: hashedPassword,
            role: "staff",
        });

        const [staffRes]: any = await db.insert(staffProfiles).values({
            userId: userRes.insertId,
            staffId: staffCode,
            unitId: data.unitId,
            jobTitle: data.jobTitle?.trim() || "Teacher",
            designation: data.designation?.trim() || "Subject / Class Teacher",
            expertise: data.expertise?.trim() || null,
            qualification: data.qualification?.trim() || null,
            gender: data.gender || null,
            staffCategory: "academic",
            isActive: true,
        });

        revalidatePath("/admin/k12/setup");
        return { success: true, staffProfileId: staffRes.insertId, staffId: staffCode };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to add teacher" };
    }
}

export async function assignTeacherRoles(data: {
    staffProfileId: number;
    sessionId: number;
    mode: "subject" | "class" | "both";
    classGroupIds?: number[];
    classRole?: "class_teacher" | "assistant_class_teacher";
    subjectPairs?: Array<{ courseId: number; groupId: number }>;
}) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized: Admin access required" };

        let classCount = 0;
        let subjectCount = 0;
        const resolvedRole = data.classRole === "assistant_class_teacher" ? "assistant_class_teacher" : "class_teacher";

        if ((data.mode === "class" || data.mode === "both") && Array.isArray(data.classGroupIds)) {
            for (const groupId of data.classGroupIds) {
                const [existing] = await db
                    .select({ id: staffClassAssignments.id })
                    .from(staffClassAssignments)
                    .where(
                        and(
                            eq(staffClassAssignments.staffProfileId, data.staffProfileId),
                            eq(staffClassAssignments.groupId, groupId),
                            eq(staffClassAssignments.sessionId, data.sessionId)
                        )
                    )
                    .limit(1);
                if (!existing) {
                    await db.insert(staffClassAssignments).values({
                        staffProfileId: data.staffProfileId,
                        groupId,
                        sessionId: data.sessionId,
                        role: resolvedRole,
                    });
                    classCount++;
                } else {
                    await db
                        .update(staffClassAssignments)
                        .set({ role: resolvedRole })
                        .where(eq(staffClassAssignments.id, existing.id));
                }
            }
        }

        if ((data.mode === "subject" || data.mode === "both") && Array.isArray(data.subjectPairs)) {
            for (const pair of data.subjectPairs) {
                // Enforce branch-section subject compatibility (e.g. only Secondary subjects for Minaret Secondary)
                const [grpUnit] = await db
                    .select({
                        unitName: institutionalUnits.name,
                        unitType: institutionalUnits.type,
                        unitSettings: institutionalUnits.settings,
                    })
                    .from(studentGroups)
                    .innerJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
                    .where(eq(studentGroups.id, pair.groupId))
                    .limit(1);
                const [subjRow] = await db
                    .select({ code: courses.code, name: courses.name })
                    .from(courses)
                    .where(eq(courses.id, pair.courseId))
                    .limit(1);
                if (grpUnit && subjRow) {
                    const sec = detectUnitSection({
                        name: grpUnit.unitName,
                        type: grpUnit.unitType,
                        settings: grpUnit.unitSettings,
                    });
                    if (!isSubjectAllowedForSection(subjRow.code, sec)) {
                        return {
                            success: false,
                            error: `"${subjRow.name} (${subjRow.code})" is not valid for ${grpUnit.unitName} (${grpUnit.unitType}). Please assign only matching section subjects.`,
                        };
                    }
                }

                const [existing] = await db
                    .select({ id: staffSubjectAssignments.id })
                    .from(staffSubjectAssignments)
                    .where(
                        and(
                            eq(staffSubjectAssignments.staffProfileId, data.staffProfileId),
                            eq(staffSubjectAssignments.courseId, pair.courseId),
                            eq(staffSubjectAssignments.groupId, pair.groupId),
                            eq(staffSubjectAssignments.sessionId, data.sessionId)
                        )
                    )
                    .limit(1);

                if (!existing) {
                    await db.insert(staffSubjectAssignments).values({
                        staffProfileId: data.staffProfileId,
                        courseId: pair.courseId,
                        groupId: pair.groupId,
                        sessionId: data.sessionId,
                    });
                    subjectCount++;
                }

                // Also mirror to course_lecturers so staff/results dashboard picks up assigned subjects
                const [lecExists] = await db
                    .select({ id: courseLecturers.id })
                    .from(courseLecturers)
                    .where(
                        and(
                            eq(courseLecturers.staffId, data.staffProfileId),
                            eq(courseLecturers.courseId, pair.courseId),
                            eq(courseLecturers.sessionId, data.sessionId)
                        )
                    )
                    .limit(1);
                if (!lecExists) {
                    await db.insert(courseLecturers).values({
                        staffId: data.staffProfileId,
                        courseId: pair.courseId,
                        sessionId: data.sessionId,
                        semester: "1",
                        role: "main" as any,
                        canGrade: true,
                    });
                }
            }
        }

        if (classCount > 0 || subjectCount > 0) {
            const [sp] = await db
                .select({ userId: staffProfiles.userId })
                .from(staffProfiles)
                .where(eq(staffProfiles.id, data.staffProfileId))
                .limit(1);
            if (sp?.userId) {
                await notifyUsers({
                    userIds: [sp.userId],
                    title: "New Teaching / Class Assignment",
                    message: `You have been assigned ${classCount > 0 ? `${classCount} class teacher role(s)` : ""}${classCount > 0 && subjectCount > 0 ? " and " : ""}${subjectCount > 0 ? `${subjectCount} subject class(es)` : ""}. Visit your Teacher Dashboard to view them.`,
                    type: "info",
                    link: "/staff/dashboard",
                });
            }
        }

        revalidatePath("/admin/k12/setup");
        revalidatePath("/staff/dashboard");
        revalidatePath("/staff/class-dossier");
        return { success: true, classCount, subjectCount };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to assign teacher" };
    }
}

export async function removeClassTeacherAssignment(assignmentId: number) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized" };
        await db.delete(staffClassAssignments).where(eq(staffClassAssignments.id, assignmentId));
        revalidatePath("/admin/k12/setup");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message };
    }
}

export async function removeSubjectTeacherAssignment(assignmentId: number) {
    try {
        const access = await ensureAdminOrStaff(false);
        if (!access.authorized) return { success: false, error: "Unauthorized" };
        await db.delete(staffSubjectAssignments).where(eq(staffSubjectAssignments.id, assignmentId));
        revalidatePath("/admin/k12/setup");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message };
    }
}

/* ============================================================================
 * 5. CLASS TEACHER REPORT CARD DOSSIER (COMMENTS, PSYCHOMOTOR, SPORTS, HEALTH, CONDUCT)
 * ============================================================================ */
export async function getClassTeacherWorkspace() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id, 10);
        const isAdmin = await hasRole(["admin", "superadmin", "registrar", "ict_manager"]);

        const sessions = await db
            .select()
            .from(academicSessions)
            .orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id));
        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;

        const traits = await db
            .select()
            .from(affectiveTraits)
            .where(eq(affectiveTraits.isActive, true))
            .orderBy(asc(affectiveTraits.category), asc(affectiveTraits.name));

        let assignedGroups: any[] = [];
        if (isAdmin) {
            assignedGroups = await db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                    unitName: institutionalUnits.name,
                })
                .from(studentGroups)
                .leftJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
                .orderBy(asc(studentGroups.level), asc(studentGroups.name));
        } else {
            const [staff] = await db
                .select({ id: staffProfiles.id })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, userId))
                .limit(1);

            if (staff) {
                assignedGroups = await db
                    .select({
                        id: studentGroups.id,
                        name: studentGroups.name,
                        level: studentGroups.level,
                        unitId: studentGroups.unitId,
                        unitName: institutionalUnits.name,
                    })
                    .from(staffClassAssignments)
                    .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id))
                    .leftJoin(institutionalUnits, eq(studentGroups.unitId, institutionalUnits.id))
                    .where(eq(staffClassAssignments.staffProfileId, staff.id))
                    .orderBy(asc(studentGroups.level), asc(studentGroups.name));
            }
        }

        return {
            success: true,
            isAdmin,
            sessions,
            activeSession,
            traits,
            assignedGroups,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load class teacher workspace" };
    }
}

export async function getStudentDossierEntry(
    studentId: number,
    sessionId: number,
    term: "1" | "2" | "3"
) {
    try {
        const [remarkRow] = await db
            .select()
            .from(reportRemarks)
            .where(
                and(
                    eq(reportRemarks.studentId, studentId),
                    eq(reportRemarks.sessionId, sessionId),
                    eq(reportRemarks.term, term)
                )
            )
            .limit(1);

        const traitScores = await db
            .select()
            .from(behavioralScores)
            .where(
                and(
                    eq(behavioralScores.studentId, studentId),
                    eq(behavioralScores.sessionId, sessionId),
                    eq(behavioralScores.term, term)
                )
            );

        const scoreMap: Record<number, number> = {};
        for (const row of traitScores) {
            scoreMap[row.traitId] = row.score;
        }

        // Parse extended dossier metadata if stored inside classTeacherComment JSON
        let classTeacherComment = remarkRow?.classTeacherComment || "";
        let extended: Record<string, any> = {};
        if (classTeacherComment.trim().startsWith("{")) {
            try {
                const parsed = JSON.parse(classTeacherComment);
                if (parsed.__dossier) {
                    classTeacherComment = parsed.comment || "";
                    extended = parsed.__dossier || {};
                }
            } catch {
                // plain text comment
            }
        }

        const termInt = parseInt(term, 10) || 1;
        const scoreRows = await db
            .select({
                totalScore: results.totalScore,
            })
            .from(enrollments)
            .innerJoin(results, eq(results.enrollmentId, enrollments.id))
            .where(
                and(
                    eq(enrollments.studentId, studentId),
                    eq(enrollments.sessionId, sessionId),
                    eq(enrollments.semester, termInt)
                )
            );

        const validScores = scoreRows
            .map((r) => Number(r.totalScore || 0))
            .filter((v) => v > 0);
        const totalScore = Math.round(validScores.reduce((a, b) => a + b, 0) * 10) / 10;
        const subjectsCount = validScores.length;
        const averageScore =
            subjectsCount > 0 ? Math.round((totalScore / subjectsCount) * 10) / 10 : 0;

        return {
            success: true,
            performance: {
                averageScore,
                totalScore,
                subjectsCount,
            },
            dossier: {
                daysOpen: remarkRow?.daysOpen ?? 65,
                daysPresent: remarkRow?.daysPresent ?? 0,
                daysAbsent: remarkRow?.daysAbsent ?? 0,
                nextTermStarts: remarkRow?.nextTermStarts
                    ? new Date(remarkRow.nextTermStarts).toISOString().split("T")[0]
                    : "",
                classTeacherComment,
                headTeacherComment: remarkRow?.headTeacherComment || "",
                traitScores: scoreMap,
                anecdote: extended.anecdote || "",
                conduct: extended.conduct || {
                    greenCount: 0,
                    greenDeed: "",
                    redCount: 0,
                    redComment: "",
                },
                vitals: extended.vitals || {
                    height: "",
                    weight: "",
                    illnessDays: 0,
                    natureOfIllness: "",
                    cleanlinessRating: "Good",
                    healthRemarks: "",
                },
                nextTermNeeds: extended.nextTermNeeds || {
                    schoolFees: "",
                    transport: "",
                    textbooks: "",
                    ebooks: "",
                    others: "",
                    total: "",
                },
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load student dossier" };
    }
}

export async function saveStudentDossierEntry(payload: {
    studentId: number;
    sessionId: number;
    term: "1" | "2" | "3";
    daysOpen: number;
    daysPresent: number;
    daysAbsent: number;
    nextTermStarts?: string;
    classTeacherComment: string;
    headTeacherComment?: string;
    traitScores: Record<number, number>;
    anecdote?: string;
    conduct?: {
        greenCount?: number;
        greenDeed?: string;
        redCount?: number;
        redComment?: string;
    };
    vitals?: {
        height?: string;
        weight?: string;
        illnessDays?: number;
        natureOfIllness?: string;
        cleanlinessRating?: string;
        healthRemarks?: string;
    };
    nextTermNeeds?: {
        schoolFees?: string;
        transport?: string;
        textbooks?: string;
        ebooks?: string;
        others?: string;
        total?: string;
    };
}) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };
        const access = await ensureAdminOrStaff(true);
        if (!access.authorized) return { success: false, error: "Unauthorized: Class Teacher or Admin access required" };

        const recordedBy = parseInt(session.user.id, 10);

        // 1. Upsert all Psychomotor, Sports, and Affective trait ratings
        for (const [traitIdStr, rawScore] of Object.entries(payload.traitScores || {})) {
            const traitId = parseInt(traitIdStr, 10);
            const score = Math.max(1, Math.min(5, Number(rawScore)));
            if (!Number.isFinite(traitId) || !Number.isFinite(score) || rawScore <= 0) continue;

            const [existing] = await db
                .select({ id: behavioralScores.id })
                .from(behavioralScores)
                .where(
                    and(
                        eq(behavioralScores.studentId, payload.studentId),
                        eq(behavioralScores.traitId, traitId),
                        eq(behavioralScores.sessionId, payload.sessionId),
                        eq(behavioralScores.term, payload.term)
                    )
                )
                .limit(1);

            if (existing) {
                await db
                    .update(behavioralScores)
                    .set({ score, recordedBy })
                    .where(eq(behavioralScores.id, existing.id));
            } else {
                await db.insert(behavioralScores).values({
                    studentId: payload.studentId,
                    traitId,
                    sessionId: payload.sessionId,
                    term: payload.term,
                    score,
                    recordedBy,
                });
            }
        }

        // 2. Pack extended dossier fields (conduct, vitals, anecdote, nextTermNeeds) alongside comment
        const hasExtended = Boolean(
            payload.anecdote ||
                payload.conduct?.greenDeed ||
                payload.conduct?.redComment ||
                payload.vitals?.height ||
                payload.vitals?.weight ||
                payload.nextTermNeeds?.schoolFees ||
                payload.nextTermNeeds?.total
        );
        const storedComment = hasExtended
            ? JSON.stringify({
                  comment: payload.classTeacherComment || "",
                  __dossier: {
                      anecdote: payload.anecdote || "",
                      conduct: payload.conduct || {},
                      vitals: payload.vitals || {},
                      nextTermNeeds: payload.nextTermNeeds || {},
                  },
              })
            : payload.classTeacherComment || "";

        const [existingRemark] = await db
            .select({ id: reportRemarks.id })
            .from(reportRemarks)
            .where(
                and(
                    eq(reportRemarks.studentId, payload.studentId),
                    eq(reportRemarks.sessionId, payload.sessionId),
                    eq(reportRemarks.term, payload.term)
                )
            )
            .limit(1);

        const nextTermDate = payload.nextTermStarts ? new Date(payload.nextTermStarts) : null;

        if (existingRemark) {
            await db
                .update(reportRemarks)
                .set({
                    classTeacherComment: storedComment,
                    headTeacherComment:
                        payload.headTeacherComment !== undefined
                            ? payload.headTeacherComment.trim() || null
                            : undefined,
                    daysOpen: payload.daysOpen,
                    daysPresent: payload.daysPresent,
                    daysAbsent: payload.daysAbsent,
                    nextTermStarts: nextTermDate,
                    recordedBy,
                })
                .where(eq(reportRemarks.id, existingRemark.id));
        } else {
            await db.insert(reportRemarks).values({
                studentId: payload.studentId,
                sessionId: payload.sessionId,
                term: payload.term,
                classTeacherComment: storedComment,
                headTeacherComment: payload.headTeacherComment?.trim() || null,
                daysOpen: payload.daysOpen,
                daysPresent: payload.daysPresent,
                daysAbsent: payload.daysAbsent,
                nextTermStarts: nextTermDate,
                recordedBy,
            });
        }

        revalidatePath("/staff/class-dossier");
        revalidatePath("/staff/dashboard");
        revalidatePath("/admin/k12/view-result");
        revalidatePath("/admin/k12/reports");
        revalidatePath("/student/report-card");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save report card dossier" };
    }
}
