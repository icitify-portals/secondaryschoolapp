"use server";

import { db } from "@/db/db";
import {
    principalOfficers,
    staffProfiles,
    staffClassAssignments,
    staffSubjectAssignments,
    studentGroups,
    courses,
    userRoles,
    roles,
    users as usersTable,
    institutionalUnits,
} from "@/db/schema";
import { eq, and, asc, desc, ne, sql, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import {
    ensurePrincipalOfficersTable,
    persistSignatureImage,
    getReceiptSignatories,
    getReportCardSignatories,
} from "@/services/SignatureService";

const ADMIN_ROLES = new Set(["superadmin", "super_admin", "admin", "registrar", "ict_manager", "icitify_dev"]);

async function ensureAdminSession() {
    const session = await auth();
    const role = String((session?.user as any)?.role || "").toLowerCase();
    if (!session?.user?.id || !ADMIN_ROLES.has(role)) {
        return { ok: false as const, error: "Administrator access required." };
    }
    return { ok: true as const, userId: Number(session.user.id), role };
}

function revalidateAllSignaturePaths() {
    revalidatePath("/admin/settings/officers");
    revalidatePath("/profile");
    revalidatePath("/admin/k12/view-result");
    revalidatePath("/admin/k12/reports");
    revalidatePath("/student/report-card");
    revalidatePath("/staff/ca-sheet");
}

/**
 * Updates a staff/user's signature (self-service from /profile OR admin override).
 * Safely uploads Base64/File data to storage (`signatures/`) and syncs:
 *   1. staff_profiles.signature_url
 *   2. users.signature_url
 *   3. any linked principal_officers.signature_url
 */
export async function updateOfficerSignature(
    userId: number,
    signatureInput: string,
    isDigital: boolean
) {
    const session = await auth();
    if (!session?.user?.id) return { success: false, error: "Unauthorized" };

    const role = String((session.user as any)?.role || "").toLowerCase();
    const isAdmin = ADMIN_ROLES.has(role);
    const currentUserId = parseInt(session.user.id, 10);
    if (!isAdmin && currentUserId !== userId) {
        return { success: false, error: "Permission denied" };
    }

    try {
        await ensurePrincipalOfficersTable();
        const stored = await persistSignatureImage(signatureInput, `sig_u${userId}`, "signatures");
        if (!stored.success) {
            return { success: false, error: stored.error || "Failed to upload signature" };
        }
        const signatureUrl = stored.url;

        await db
            .update(staffProfiles)
            .set({ signatureUrl, isSignatureDigital: isDigital })
            .where(eq(staffProfiles.userId, userId));

        await db
            .update(usersTable)
            .set({ signatureUrl })
            .where(eq(usersTable.id, userId));

        await db
            .update(principalOfficers)
            .set({
                signatureUrl,
                isSignatureDigital: isDigital,
                updatedBy: currentUserId,
            })
            .where(eq(principalOfficers.userId, userId));

        revalidateAllSignaturePaths();
        return { success: true, signatureUrl };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to update signature" };
    }
}

export async function getReceiptSignatoriesAction(unitId?: number | null) {
    return getReceiptSignatories({ unitId });
}

export async function getReportCardSignatoriesAction(unitId?: number | null, groupId?: number | null) {
    return getReportCardSignatories({ unitId, groupId });
}

export async function clearUserSignature(userId: number) {
    return updateOfficerSignature(userId, "", false);
}

/* ============================================================================
 * OFFICIAL PRINCIPAL OFFICERS DIRECTORY & PER-BRANCH SCHOOL STAMPS
 * ============================================================================ */

export async function getPrincipalOfficersHubData() {
    try {
        await ensurePrincipalOfficersTable();

        const [officerRows, stampRows, units, staffList, classAsgs, subjectAsgs] = await Promise.all([
            db
                .select({
                    id: principalOfficers.id,
                    officeKey: principalOfficers.officeKey,
                    officeTitle: principalOfficers.officeTitle,
                    fullName: principalOfficers.fullName,
                    credentials: principalOfficers.credentials,
                    email: principalOfficers.email,
                    phone: principalOfficers.phone,
                    userId: principalOfficers.userId,
                    unitId: principalOfficers.unitId,
                    signatureUrl: principalOfficers.signatureUrl,
                    stampUrl: principalOfficers.stampUrl,
                    isSignatureDigital: principalOfficers.isSignatureDigital,
                    isActive: principalOfficers.isActive,
                    displayOrder: principalOfficers.displayOrder,
                    unitName: institutionalUnits.name,
                    unitCode: institutionalUnits.code,
                    linkedUserName: usersTable.name,
                    linkedUserEmail: usersTable.email,
                    staffSig: staffProfiles.signatureUrl,
                    userSig: usersTable.signatureUrl,
                })
                .from(principalOfficers)
                .leftJoin(institutionalUnits, eq(principalOfficers.unitId, institutionalUnits.id))
                .leftJoin(usersTable, eq(principalOfficers.userId, usersTable.id))
                .leftJoin(staffProfiles, eq(principalOfficers.userId, staffProfiles.userId))
                .where(ne(principalOfficers.officeKey, "school_stamp"))
                .orderBy(asc(principalOfficers.displayOrder), asc(principalOfficers.id)),
            db
                .select({
                    id: principalOfficers.id,
                    unitId: principalOfficers.unitId,
                    stampUrl: principalOfficers.stampUrl,
                    signatureUrl: principalOfficers.signatureUrl,
                    updatedAt: principalOfficers.updatedAt,
                })
                .from(principalOfficers)
                .where(eq(principalOfficers.officeKey, "school_stamp")),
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
                    userId: usersTable.id,
                    name: usersTable.name,
                    email: usersTable.email,
                    role: usersTable.role,
                    staffProfileId: staffProfiles.id,
                    jobTitle: staffProfiles.jobTitle,
                    unitId: staffProfiles.unitId,
                    staffSig: staffProfiles.signatureUrl,
                    userSig: usersTable.signatureUrl,
                })
                .from(usersTable)
                .leftJoin(staffProfiles, eq(staffProfiles.userId, usersTable.id))
                .where(sql`${usersTable.role} IN ('staff', 'admin', 'superadmin', 'super_admin', 'registrar', 'ict_manager', 'dvc')`)
                .orderBy(asc(usersTable.name)),
            db
                .select({
                    staffProfileId: staffClassAssignments.staffProfileId,
                    groupName: studentGroups.name,
                })
                .from(staffClassAssignments)
                .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id)),
            db
                .select({
                    staffProfileId: staffSubjectAssignments.staffProfileId,
                    groupName: studentGroups.name,
                    courseCode: courses.code,
                    courseName: courses.name,
                })
                .from(staffSubjectAssignments)
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .innerJoin(courses, eq(staffSubjectAssignments.courseId, courses.id)),
        ]);

        const classesByStaff = new Map<number, string[]>();
        for (const c of classAsgs) {
            if (!classesByStaff.has(c.staffProfileId)) classesByStaff.set(c.staffProfileId, []);
            classesByStaff.get(c.staffProfileId)!.push(c.groupName);
        }

        const subjectsByStaff = new Map<number, string[]>();
        for (const s of subjectAsgs) {
            if (!subjectsByStaff.has(s.staffProfileId)) subjectsByStaff.set(s.staffProfileId, []);
            subjectsByStaff.get(s.staffProfileId)!.push(`${s.courseCode} (${s.groupName})`);
        }

        const stampByUnit = new Map<number | null, { id: number; stampUrl: string | null }>();
        for (const st of stampRows) {
            stampByUnit.set(st.unitId ?? null, {
                id: st.id,
                stampUrl: st.stampUrl || st.signatureUrl || null,
            });
        }

        const branchStamps = units.map((u) => ({
            unitId: u.id,
            unitName: u.name,
            unitCode: u.code,
            stampUrl: stampByUnit.get(u.id)?.stampUrl || null,
        }));

        const officers = officerRows.map((o) => ({
            ...o,
            effectiveSignatureUrl: o.signatureUrl || o.staffSig || o.userSig || null,
        }));

        const teachersDirectory = staffList.map((st) => ({
            userId: st.userId,
            name: st.name || "Staff Member",
            email: st.email || "",
            role: st.role || "staff",
            jobTitle: st.jobTitle || "",
            signatureUrl: st.staffSig || st.userSig || null,
            classTeacherOf: st.staffProfileId ? classesByStaff.get(st.staffProfileId) || [] : [],
            subjectTeacherOf: st.staffProfileId ? subjectsByStaff.get(st.staffProfileId) || [] : [],
        }));

        return {
            success: true,
            officers,
            branchStamps,
            units,
            teachersDirectory,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load Principal Officers Hub." };
    }
}

export async function savePrincipalOfficer(payload: {
    id?: number;
    officeKey: string;
    officeTitle: string;
    fullName: string;
    credentials?: string;
    email?: string;
    phone?: string;
    userId?: number | null;
    unitId?: number | null;
    signatureData?: string | null;
    isSignatureDigital?: boolean;
    isActive?: boolean;
    displayOrder?: number;
}) {
    try {
        const guard = await ensureAdminSession();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensurePrincipalOfficersTable();

        const fullName = payload.fullName.trim();
        const officeTitle = payload.officeTitle.trim();
        const officeKey = payload.officeKey.trim().toLowerCase();
        if (!fullName || !officeTitle || !officeKey) {
            return { success: false, error: "Officer Name, Office Role, and Display Title are required." };
        }

        let signatureUrl: string | null | undefined = undefined;
        if (payload.signatureData !== undefined) {
            const stored = await persistSignatureImage(
                payload.signatureData,
                `sig_${officeKey}`,
                "signatures"
            );
            if (!stored.success) {
                return { success: false, error: stored.error || "Failed to upload signature." };
            }
            signatureUrl = stored.url;
        }

        // If linking to a user and no signature was passed, inherit their existing profile signature
        if (signatureUrl === undefined && payload.userId && !payload.id) {
            const [sp] = await db
                .select({ sig: staffProfiles.signatureUrl })
                .from(staffProfiles)
                .where(eq(staffProfiles.userId, payload.userId))
                .limit(1);
            if (sp?.sig) signatureUrl = sp.sig;
        }

        if (payload.id) {
            await db
                .update(principalOfficers)
                .set({
                    officeKey,
                    officeTitle,
                    fullName,
                    credentials: payload.credentials?.trim() || null,
                    email: payload.email?.trim() || null,
                    phone: payload.phone?.trim() || null,
                    userId: payload.userId || null,
                    unitId: payload.unitId || null,
                    ...(signatureUrl !== undefined ? { signatureUrl } : {}),
                    ...(payload.isSignatureDigital !== undefined
                        ? { isSignatureDigital: payload.isSignatureDigital }
                        : {}),
                    isActive: payload.isActive ?? true,
                    displayOrder: payload.displayOrder ?? 0,
                    updatedBy: guard.userId,
                })
                .where(eq(principalOfficers.id, payload.id));
        } else {
            await db.insert(principalOfficers).values({
                officeKey,
                officeTitle,
                fullName,
                credentials: payload.credentials?.trim() || null,
                email: payload.email?.trim() || null,
                phone: payload.phone?.trim() || null,
                userId: payload.userId || null,
                unitId: payload.unitId || null,
                signatureUrl: signatureUrl ?? null,
                isSignatureDigital: Boolean(payload.isSignatureDigital),
                isActive: payload.isActive ?? true,
                displayOrder: payload.displayOrder ?? 0,
                updatedBy: guard.userId,
            });
        }

        // Bidirectional sync to linked staff/user profile when signature was explicitly set
        if (payload.userId && signatureUrl !== undefined) {
            await db
                .update(staffProfiles)
                .set({
                    signatureUrl,
                    isSignatureDigital: Boolean(payload.isSignatureDigital),
                })
                .where(eq(staffProfiles.userId, payload.userId));
            await db
                .update(usersTable)
                .set({ signatureUrl })
                .where(eq(usersTable.id, payload.userId));
        }

        revalidateAllSignaturePaths();
        return { success: true, message: `${fullName} saved as ${officeTitle}.` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save Principal Officer." };
    }
}

export async function deletePrincipalOfficer(id: number) {
    try {
        const guard = await ensureAdminSession();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensurePrincipalOfficersTable();

        await db.delete(principalOfficers).where(eq(principalOfficers.id, id));
        revalidateAllSignaturePaths();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to delete Principal Officer." };
    }
}

export async function saveBranchStamp(params: {
    unitId: number;
    stampData: string | null;
}) {
    try {
        const guard = await ensureAdminSession();
        if (!guard.ok) return { success: false, error: guard.error };
        await ensurePrincipalOfficersTable();

        const stored = await persistSignatureImage(
            params.stampData,
            `stamp_unit${params.unitId}`,
            "stamps"
        );
        if (!stored.success) {
            return { success: false, error: stored.error || "Failed to upload branch stamp." };
        }

        const [unit] = await db
            .select({ name: institutionalUnits.name })
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, params.unitId))
            .limit(1);

        const [existing] = await db
            .select({ id: principalOfficers.id })
            .from(principalOfficers)
            .where(
                and(
                    eq(principalOfficers.officeKey, "school_stamp"),
                    eq(principalOfficers.unitId, params.unitId)
                )
            )
            .limit(1);

        if (existing) {
            await db
                .update(principalOfficers)
                .set({
                    stampUrl: stored.url,
                    signatureUrl: stored.url,
                    isActive: true,
                    updatedBy: guard.userId,
                })
                .where(eq(principalOfficers.id, existing.id));
        } else {
            await db.insert(principalOfficers).values({
                officeKey: "school_stamp",
                officeTitle: "Official School Stamp",
                fullName: `${unit?.name || "Branch"} Official Stamp`,
                unitId: params.unitId,
                stampUrl: stored.url,
                signatureUrl: stored.url,
                isActive: true,
                displayOrder: 999,
                updatedBy: guard.userId,
            });
        }

        revalidateAllSignaturePaths();
        return {
            success: true,
            stampUrl: stored.url,
            message: stored.url
                ? `Official stamp updated for ${unit?.name || "branch"}.`
                : `Official stamp cleared for ${unit?.name || "branch"}.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save branch stamp." };
    }
}

/* ============================================================================
 * LEGACY EXPORTS (Preserved for backward compatibility with CMS Managers / RBAC)
 * ============================================================================ */

export async function assignOfficerRole(userId: number, roleId: number, unitId?: number) {
    const guard = await ensureAdminSession();
    if (!guard.ok) return { success: false, error: guard.error };

    try {
        const [existing] = await db
            .select()
            .from(userRoles)
            .where(
                and(
                    eq(userRoles.userId, userId),
                    eq(userRoles.roleId, roleId),
                    unitId ? eq(userRoles.unitId, unitId) : isNull(userRoles.unitId)
                )
            )
            .limit(1);

        if (existing) {
            return { success: false, error: "Assignment already exists" };
        }

        await db.insert(userRoles).values({
            userId,
            roleId,
            unitId: unitId || null,
        });

        revalidatePath("/admin/settings/officers");
        revalidatePath("/admin/settings/cms-managers");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function removeOfficerRole(assignmentId: number) {
    const guard = await ensureAdminSession();
    if (!guard.ok) return { success: false, error: guard.error };

    try {
        await db.delete(userRoles).where(eq(userRoles.id, assignmentId));
        revalidatePath("/admin/settings/officers");
        revalidatePath("/admin/settings/cms-managers");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getPrincipalOfficers() {
    try {
        const results = await db
            .select({
                assignmentId: userRoles.id,
                user: usersTable,
                role: roles,
                unit: institutionalUnits,
                profile: staffProfiles,
            })
            .from(userRoles)
            .innerJoin(usersTable, eq(userRoles.userId, usersTable.id))
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .leftJoin(institutionalUnits, eq(userRoles.unitId, institutionalUnits.id))
            .leftJoin(staffProfiles, eq(usersTable.id, staffProfiles.userId))
            .where(sql`${roles.name} IN ('Bursar', 'Principal', 'Headteacher', 'Registrar', 'VP Academics', 'Stakeholder')`);

        return { success: true, officers: results };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getStaffUsers() {
    try {
        return await db
            .select({
                id: usersTable.id,
                name: usersTable.name,
                email: usersTable.email,
                role: usersTable.role,
            })
            .from(usersTable)
            .where(sql`${usersTable.role} IN ('staff', 'admin', 'superadmin', 'super_admin')`);
    } catch {
        return [];
    }
}

export async function getAvailableRoles() {
    try {
        return await db.select().from(roles);
    } catch {
        return [];
    }
}

export async function getInstitutionalUnits() {
    try {
        return await db.select().from(institutionalUnits);
    } catch {
        return [];
    }
}

export async function getCmsManagers() {
    try {
        const results = await db
            .select({
                assignmentId: userRoles.id,
                user: usersTable,
                role: roles,
                profile: staffProfiles,
            })
            .from(userRoles)
            .innerJoin(usersTable, eq(userRoles.userId, usersTable.id))
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .leftJoin(staffProfiles, eq(usersTable.id, staffProfiles.userId))
            .where(eq(roles.name, "CMS Manager"));

        return { success: true, managers: results };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
