"use server";

import { db } from "@/db/db";
import { auth } from "@/auth";
import { institutionalUnits, users, staffProfiles, students, staffSubjectAssignments, staffClassAssignments, studentGroups } from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { notifyUsersByRole } from "@/lib/notify";

export interface InstitutionalUnitInput {
    name: string;
    code: string;
    type: string;
    academicTier?: "k12" | "tertiary";
    headTitle?: string;
    headUserId?: number | null;
    settings?: string;
    slug?: string;
    isActive?: boolean;
}

function buildSlug(name: string, code: string): string {
    const base = `${name}-${code}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    return base || `branch-${Date.now()}`;
}

export async function getInstitutionalUnits() {
    try {
        const units = await db.select({
            unit: institutionalUnits,
            head: {
                id: users.id,
                name: users.name,
                email: users.email
            }
        })
            .from(institutionalUnits)
            .leftJoin(users, eq(institutionalUnits.headUserId, users.id));
        return units;
    } catch (error) {
        console.error("Failed to fetch units:", error);
        return [];
    }
}

export async function getActiveUnit() {
    try {
        let unitId: number | null = null;
        try {
            const headersList = await headers();
            const headerUnit = headersList.get("x-active-unit-id");
            if (headerUnit && !Number.isNaN(Number(headerUnit))) {
                unitId = Number(headerUnit);
            }
        } catch {
            // Outside request context
        }

        if (!unitId) {
            try {
                const cookieStore = await cookies();
                const cookieUnit = cookieStore.get("activeUnitId")?.value;
                if (cookieUnit && !Number.isNaN(Number(cookieUnit))) {
                    unitId = Number(cookieUnit);
                }
            } catch {
                // Outside request context
            }
        }

        if (unitId) {
            const [unit] = await db
                .select()
                .from(institutionalUnits)
                .where(eq(institutionalUnits.id, unitId))
                .limit(1);
            if (unit) return unit;
        }

        const [firstActive] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.isActive, true))
            .limit(1);

        if (firstActive) return firstActive;

        const [firstAny] = await db.select().from(institutionalUnits).limit(1);
        return firstAny ?? null;
    } catch (error) {
        console.error("Failed to resolve active unit:", error);
        return null;
    }
}

export async function createInstitutionalUnit(data: InstitutionalUnitInput) {
    try {
        const payload = {
            name: data.name.trim(),
            code: data.code.trim().toUpperCase(),
            type: data.type?.trim() || "Secondary",
            academicTier: data.academicTier || "k12",
            headTitle: data.headTitle?.trim() || null,
            headUserId: data.headUserId ?? null,
            settings: data.settings ?? null,
            slug: data.slug?.trim() || buildSlug(data.name, data.code),
            isActive: data.isActive ?? true,
        };
        await db.insert(institutionalUnits).values(payload);
        revalidatePath("/admin/settings/units");
        return { success: true };
    } catch (error: any) {
        console.error("Failed to create unit:", error);
        if (error?.code === "ER_DUP_ENTRY" || error?.errno === 1062) {
            return { success: false, error: "A branch with that code or slug already exists." };
        }
        return { success: false, error: "Branch creation failed." };
    }
}

export async function updateInstitutionalUnit(id: number, data: Partial<InstitutionalUnitInput>) {
    try {
        const updatePayload: Record<string, any> = {};
        if (data.name !== undefined) updatePayload.name = data.name.trim();
        if (data.code !== undefined) updatePayload.code = data.code.trim().toUpperCase();
        if (data.type !== undefined) updatePayload.type = data.type.trim();
        if (data.academicTier !== undefined) updatePayload.academicTier = data.academicTier;
        if (data.headTitle !== undefined) updatePayload.headTitle = data.headTitle?.trim() || null;
        if (data.headUserId !== undefined) updatePayload.headUserId = data.headUserId ?? null;
        if (data.settings !== undefined) updatePayload.settings = data.settings;
        if (data.slug !== undefined) updatePayload.slug = data.slug.trim();
        if (data.isActive !== undefined) updatePayload.isActive = data.isActive;

        await db.update(institutionalUnits)
            .set(updatePayload)
            .where(eq(institutionalUnits.id, id));
        revalidatePath("/admin/settings/units");
        return { success: true };
    } catch (error: any) {
        console.error("Failed to update unit:", error);
        if (error?.code === "ER_DUP_ENTRY" || error?.errno === 1062) {
            return { success: false, error: "A branch with that code or slug already exists." };
        }
        return { success: false, error: "Branch update failed." };
    }
}

export async function updateUnitBranding(
    unitId: number,
    branding: {
        name?: string;
        shortName?: string;
        logoUrl?: string;
        motto?: string;
        address?: string;
        email?: string;
        phone?: string;
        primaryColor?: string;
        secondaryColor?: string;
    }
) {
    try {
        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, unitId))
            .limit(1);
        if (!unit) return { success: false, error: "Branch not found." };

        let parsed: Record<string, any> = {};
        try {
            parsed = unit.settings ? JSON.parse(unit.settings) : {};
        } catch {
            parsed = {};
        }

        const nextBranding = {
            ...(parsed.branding || {}),
            ...branding,
        };
        parsed.branding = nextBranding;

        const updatePayload: Record<string, any> = {
            settings: JSON.stringify(parsed),
        };
        if (branding.name && branding.name.trim()) {
            updatePayload.name = branding.name.trim();
        }

        await db
            .update(institutionalUnits)
            .set(updatePayload)
            .where(eq(institutionalUnits.id, unitId));

        revalidatePath("/admin/settings/units");
        revalidatePath("/");
        return { success: true, branding: nextBranding };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to update branch branding." };
    }
}

export async function updateUnitEnvironmentSettings(
    unitId: number,
    payload: {
        name?: string;
        code?: string;
        type?: string;
        schoolSection?: string;
        headTitle?: string;
        isActive?: boolean;
        branding?: Record<string, any>;
        calendar?: Record<string, any>;
        grading?: Record<string, any>;
        reportCard?: Record<string, any>;
        operations?: Record<string, any>;
    }
) {
    try {
        const [unit] = await db
            .select()
            .from(institutionalUnits)
            .where(eq(institutionalUnits.id, unitId))
            .limit(1);
        if (!unit) return { success: false, error: "Branch not found." };

        let parsed: Record<string, any> = {};
        try {
            parsed = unit.settings ? JSON.parse(unit.settings) : {};
        } catch {
            parsed = {};
        }

        const nextSettings: Record<string, any> = {
            ...parsed,
            ...(payload.schoolSection ? { schoolSection: payload.schoolSection } : {}),
            ...(payload.grading?.caWeight !== undefined ? { caWeight: Number(payload.grading.caWeight) } : {}),
            ...(payload.grading?.examWeight !== undefined ? { examWeight: Number(payload.grading.examWeight) } : {}),
            branding: { ...(parsed.branding || {}), ...(payload.branding || {}) },
            calendar: { ...(parsed.calendar || {}), ...(payload.calendar || {}) },
            grading: { ...(parsed.grading || {}), ...(payload.grading || {}) },
            reportCard: { ...(parsed.reportCard || {}), ...(payload.reportCard || {}) },
            operations: { ...(parsed.operations || {}), ...(payload.operations || {}) },
        };

        if (payload.name && payload.name.trim()) {
            nextSettings.branding.name = payload.name.trim();
        }

        const dbUpdate: Record<string, any> = {
            settings: JSON.stringify(nextSettings),
        };
        if (payload.name !== undefined && payload.name.trim()) dbUpdate.name = payload.name.trim();
        if (payload.code !== undefined && payload.code.trim()) dbUpdate.code = payload.code.trim().toUpperCase();
        if (payload.type !== undefined && payload.type.trim()) dbUpdate.type = payload.type.trim();
        if (payload.headTitle !== undefined) dbUpdate.headTitle = payload.headTitle.trim() || null;
        if (payload.isActive !== undefined) dbUpdate.isActive = payload.isActive;

        await db
            .update(institutionalUnits)
            .set(dbUpdate)
            .where(eq(institutionalUnits.id, unitId));

        if (payload.calendar?.recordingDeadlineDate) {
            const branchTitle = (payload.name?.trim() || unit.name || "School Branch");
            const deadlineLabel = payload.calendar.recordingDeadlineLabel?.trim() || "Score & C.A. Recording Deadline";
            await notifyUsersByRole({
                roles: ["staff"],
                unitId,
                title: `${branchTitle}: ${deadlineLabel} Updated`,
                message: `The recording deadline is set to ${payload.calendar.recordingDeadlineDate}. Please complete all C.A. sheets and score entries before this date.`,
                type: "warning",
                link: "/staff/ca-sheet",
            });
        }

        revalidatePath("/admin/settings/units");
        revalidatePath("/staff/dashboard");
        revalidatePath("/staff/ca-sheet");
        revalidatePath("/staff/results");
        revalidatePath("/admin/k12/reports");
        revalidatePath("/admin/k12/broadsheet");
        revalidatePath("/");

        return { success: true, settings: nextSettings };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save branch environment settings." };
    }
}

export async function deleteInstitutionalUnit(id: number) {
    try {
        await db.delete(institutionalUnits).where(eq(institutionalUnits.id, id));
        revalidatePath("/admin/settings/units");
        return { success: true };
    } catch (error: any) {
        console.error("Failed to delete unit:", error);

        // Handle Foreign Key constraints
        if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
            return {
                success: false,
                error: "Integrity Constraint: This branch contains active students, faculties, or departments and cannot be deleted. Please deactivate it instead or move the data first."
            };
        }

        return { success: false, error: "Branch deletion failed. System error." };
    }
}

/**
 * Returns whether the currently logged-in user is locked to a single assigned school branch.
 * Admins & Bursars can switch branches; Teachers & Students are locked to their assigned branch.
 */
export async function getMyAssignedUnitId(): Promise<{ locked: boolean; unitId: number | null }> {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "").toLowerCase();
        if (!userId) return { locked: false, unitId: null };

        const multiBranchRoles = new Set([
            "admin",
            "superadmin",
            "super_admin",
            "bursar",
            "bursary",
            "registrar",
            "dvc",
            "icitify_dev",
            "parent",
        ]);
        if (multiBranchRoles.has(role)) {
            return { locked: false, unitId: null };
        }

        if (role === "student") {
            const [stu] = await db
                .select({ unitId: students.unitId })
                .from(students)
                .where(eq(students.userId, userId))
                .limit(1);
            return { locked: true, unitId: stu?.unitId || 1 };
        }

        // Teachers / Staff: resolve from staff_profiles.unit_id, or from their assigned class/subject group
        const [sp] = await db
            .select({ id: staffProfiles.id, unitId: staffProfiles.unitId })
            .from(staffProfiles)
            .where(eq(staffProfiles.userId, userId))
            .limit(1);

        if (sp?.unitId) {
            return { locked: true, unitId: sp.unitId };
        }

        if (sp?.id) {
            const [subjGrp] = await db
                .select({ unitId: studentGroups.unitId })
                .from(staffSubjectAssignments)
                .innerJoin(studentGroups, eq(staffSubjectAssignments.groupId, studentGroups.id))
                .where(eq(staffSubjectAssignments.staffProfileId, sp.id))
                .limit(1);
            if (subjGrp?.unitId) return { locked: true, unitId: subjGrp.unitId };

            const [clsGrp] = await db
                .select({ unitId: studentGroups.unitId })
                .from(staffClassAssignments)
                .innerJoin(studentGroups, eq(staffClassAssignments.groupId, studentGroups.id))
                .where(eq(staffClassAssignments.staffProfileId, sp.id))
                .limit(1);
            if (clsGrp?.unitId) return { locked: true, unitId: clsGrp.unitId };
        }

        return { locked: true, unitId: 1 };
    } catch {
        return { locked: false, unitId: null };
    }
}
