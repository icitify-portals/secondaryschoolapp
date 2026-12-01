"use server";

import { db } from "@/db/db";
import {
    users,
    students,
    staffProfiles,
    parents,
    institutionalUnits,
    studentGroups,
} from "@/db/schema";
import { eq, and, notInArray, asc, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import Papa from "papaparse";
import { hasPermission, hasRole } from "@/lib/rbac";

async function ensureAdmin() {
    const allowed =
        (await hasPermission("academic.manage")) ||
        (await hasRole(["admin", "superadmin", "registrar", "ict_manager"]));
    if (!allowed) throw new Error("Unauthorized: Admin access required");
}

function normalizeRowKeys(row: Record<string, any>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(row || {})) {
        const cleanKey = k.trim().toLowerCase().replace(/[\s_-]+/g, "");
        out[cleanKey] = v === null || v === undefined ? "" : String(v).trim();
    }
    return out;
}

function toCsv(rows: Record<string, any>[], columns: string[]): string {
    return Papa.unparse({
        fields: columns,
        data: rows.map((r) => columns.map((c) => (r[c] === null || r[c] === undefined ? "" : r[c]))),
    });
}

/* ============================================================================
 * 1. STUDENTS CSV EXPORT & IMPORT
 * ============================================================================ */
export async function exportStudentsCsv(unitId?: number, groupId?: number) {
    try {
        await ensureAdmin();
        const rows = await db
            .select({
                firstName: students.firstName,
                lastName: students.lastName,
                otherNames: students.otherNames,
                email: users.email,
                admissionNumber: students.admissionNumber,
                branchCode: institutionalUnits.code,
                branchName: institutionalUnits.name,
                className: studentGroups.name,
                gender: students.gender,
                dob: students.dob,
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
            .orderBy(asc(students.lastName), asc(students.firstName));

        const columns = [
            "firstName",
            "lastName",
            "otherNames",
            "email",
            "admissionNumber",
            "branchCode",
            "branchName",
            "className",
            "gender",
            "dob",
            "guardianName",
            "guardianPhone",
            "guardianEmail",
            "status",
        ];

        return {
            success: true,
            filename: `minaret-students-${new Date().toISOString().slice(0, 10)}.csv`,
            csv: toCsv(rows, columns),
            count: rows.length,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to export students CSV" };
    }
}

export async function importStudentsCsv(
    csvText: string,
    defaultUnitId?: number,
    defaultGroupId?: number
) {
    try {
        await ensureAdmin();
        const parsed = Papa.parse<Record<string, any>>(csvText, {
            header: true,
            skipEmptyLines: true,
        });

        const [units, groups] = await Promise.all([
            db.select().from(institutionalUnits),
            db.select().from(studentGroups),
        ]);

        const fallbackUnit =
            units.find((u) => u.id === defaultUnitId) ||
            units.find((u) => u.code === "SEC") ||
            units[0];
        if (!fallbackUnit) return { success: false, error: "No branch configured in the portal." };

        let created = 0;
        let skipped = 0;
        const errors: string[] = [];
        const year = new Date().getFullYear();

        for (let i = 0; i < parsed.data.length; i++) {
            const raw = normalizeRowKeys(parsed.data[i]);
            const rowNum = i + 2;

            let firstName = raw.firstname || "";
            let lastName = raw.lastname || "";
            if (!firstName && !lastName && raw.fullname) {
                const parts = raw.fullname.split(/\s+/);
                firstName = parts[0] || "";
                lastName = parts.slice(1).join(" ") || parts[0] || "";
            } else if (!firstName && !lastName && raw.name) {
                const parts = raw.name.split(/\s+/);
                firstName = parts[0] || "";
                lastName = parts.slice(1).join(" ") || parts[0] || "";
            }

            if (!firstName || !lastName) {
                errors.push(`Row ${rowNum}: Missing firstName or lastName.`);
                skipped++;
                continue;
            }

            // Resolve branch
            const branchHint = (raw.branchcode || raw.branch || raw.branchname || "").toLowerCase();
            const unit =
                units.find(
                    (u) =>
                        u.code.toLowerCase() === branchHint ||
                        u.name.toLowerCase() === branchHint
                ) || fallbackUnit;

            // Resolve class arm
            const classHint = (raw.classname || raw.class || raw.classarm || "").toLowerCase();
            const group =
                groups.find(
                    (g) => g.unitId === unit.id && g.name.toLowerCase() === classHint
                ) ||
                groups.find((g) => g.name.toLowerCase() === classHint) ||
                groups.find((g) => g.id === defaultGroupId) ||
                groups.find((g) => g.unitId === unit.id) ||
                groups[0];

            const suffix = Math.floor(1000 + Math.random() * 9000);
            const email =
                raw.email?.toLowerCase() ||
                `${firstName.toLowerCase().replace(/[^a-z0-9]/g, "")}.${lastName
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "")}.${suffix}@minaretschool.local`;

            const [existing] = await db
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, email))
                .limit(1);

            if (existing) {
                skipped++;
                continue;
            }

            const admNo =
                raw.admissionnumber?.toUpperCase() ||
                raw.matricnumber?.toUpperCase() ||
                `${unit.code}/${year}/${suffix}`;
            const hashedPassword = await bcrypt.hash(raw.password || "student123", 10);
            const fullName = [firstName, raw.othernames, lastName].filter(Boolean).join(" ");

            const [userRes]: any = await db.insert(users).values({
                name: fullName,
                email,
                password: hashedPassword,
                role: "student",
            });

            await db.insert(students).values({
                userId: userRes.insertId,
                firstName,
                lastName,
                otherNames: raw.othernames || null,
                admissionNumber: admNo,
                matricNumber: admNo,
                unitId: unit.id,
                groupId: group?.id ?? null,
                currentLevel: group?.level ?? 7,
                admissionYear: year,
                gender: raw.gender || null,
                dob: raw.dob || null,
                guardianName: raw.guardianname || raw.parentname || null,
                guardianPhone: raw.guardianphone || raw.parentphone || null,
                guardianEmail: raw.guardianemail || raw.parentemail || null,
                status: "active",
            });
            created++;
        }

        revalidatePath("/admin/k12/setup");
        revalidatePath("/admin/students");
        return { success: true, created, skipped, errors };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to import students CSV" };
    }
}

/* ============================================================================
 * 2. TEACHERS CSV EXPORT & IMPORT
 * ============================================================================ */
export async function exportTeachersCsv(unitId?: number) {
    try {
        await ensureAdmin();
        const rows = await db
            .select({
                name: users.name,
                email: users.email,
                staffId: staffProfiles.staffId,
                branchCode: institutionalUnits.code,
                branchName: institutionalUnits.name,
                jobTitle: staffProfiles.jobTitle,
                designation: staffProfiles.designation,
                expertise: staffProfiles.expertise,
                qualification: staffProfiles.qualification,
                gender: staffProfiles.gender,
            })
            .from(staffProfiles)
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .leftJoin(institutionalUnits, eq(staffProfiles.unitId, institutionalUnits.id))
            .where(unitId ? eq(staffProfiles.unitId, unitId) : undefined)
            .orderBy(asc(users.name));

        const columns = [
            "name",
            "email",
            "staffId",
            "branchCode",
            "branchName",
            "jobTitle",
            "designation",
            "expertise",
            "qualification",
            "gender",
        ];

        return {
            success: true,
            filename: `minaret-teachers-${new Date().toISOString().slice(0, 10)}.csv`,
            csv: toCsv(rows, columns),
            count: rows.length,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to export teachers CSV" };
    }
}

export async function importTeachersCsv(csvText: string, defaultUnitId?: number) {
    try {
        await ensureAdmin();
        const parsed = Papa.parse<Record<string, any>>(csvText, {
            header: true,
            skipEmptyLines: true,
        });

        const units = await db.select().from(institutionalUnits);
        const fallbackUnit =
            units.find((u) => u.id === defaultUnitId) ||
            units.find((u) => u.code === "SEC") ||
            units[0];

        let created = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (let i = 0; i < parsed.data.length; i++) {
            const raw = normalizeRowKeys(parsed.data[i]);
            const rowNum = i + 2;
            const name =
                raw.name ||
                raw.fullname ||
                [raw.firstname, raw.lastname].filter(Boolean).join(" ");
            const email = raw.email?.toLowerCase() || "";

            if (!name || !email) {
                errors.push(`Row ${rowNum}: Missing name or email.`);
                skipped++;
                continue;
            }

            const [existing] = await db
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, email))
                .limit(1);
            if (existing) {
                skipped++;
                continue;
            }

            const branchHint = (raw.branchcode || raw.branch || raw.branchname || "").toLowerCase();
            const unit =
                units.find(
                    (u) =>
                        u.code.toLowerCase() === branchHint ||
                        u.name.toLowerCase() === branchHint
                ) || fallbackUnit;

            const staffCode =
                raw.staffid?.toUpperCase() ||
                `TCH/${unit?.code || "SEC"}/${Math.floor(100 + Math.random() * 900)}`;
            const hashedPassword = await bcrypt.hash(raw.password || "teacher123", 10);

            const [userRes]: any = await db.insert(users).values({
                name,
                email,
                password: hashedPassword,
                role: "staff",
            });

            await db.insert(staffProfiles).values({
                userId: userRes.insertId,
                staffId: staffCode,
                unitId: unit?.id ?? null,
                jobTitle: raw.jobtitle || "Teacher",
                designation: raw.designation || "Class / Subject Teacher",
                expertise: raw.expertise || null,
                qualification: raw.qualification || null,
                gender: raw.gender || null,
                staffCategory: "academic",
                isActive: true,
            });
            created++;
        }

        revalidatePath("/admin/k12/setup");
        return { success: true, created, skipped, errors };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to import teachers CSV" };
    }
}

/* ============================================================================
 * 3. OTHER USERS CSV EXPORT & IMPORT (PARENTS, ADMINS, BURSARS, REGISTRARS, ETC.)
 * ============================================================================ */
const ALLOWED_OTHER_ROLES = [
    "parent",
    "admin",
    "superadmin",
    "bursar",
    "registrar",
    "librarian",
    "security",
    "staff",
    "applicant",
] as const;

export async function exportOtherUsersCsv(roleFilter = "other") {
    try {
        await ensureAdmin();
        let rows: any[];
        if (roleFilter === "all") {
            rows = await db
                .select({
                    id: users.id,
                    name: users.name,
                    email: users.email,
                    role: users.role,
                    createdAt: users.createdAt,
                })
                .from(users)
                .orderBy(desc(users.id))
                .limit(2000);
        } else if (roleFilter === "other") {
            rows = await db
                .select({
                    id: users.id,
                    name: users.name,
                    email: users.email,
                    role: users.role,
                    createdAt: users.createdAt,
                })
                .from(users)
                .where(notInArray(users.role, ["student", "staff"]))
                .orderBy(desc(users.id))
                .limit(2000);
        } else {
            rows = await db
                .select({
                    id: users.id,
                    name: users.name,
                    email: users.email,
                    role: users.role,
                    createdAt: users.createdAt,
                })
                .from(users)
                .where(eq(users.role, roleFilter as any))
                .orderBy(desc(users.id))
                .limit(2000);
        }

        const columns = ["id", "name", "email", "role", "createdAt"];
        return {
            success: true,
            filename: `minaret-users-${roleFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
            csv: toCsv(rows, columns),
            count: rows.length,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to export users CSV" };
    }
}

export async function importOtherUsersCsv(csvText: string, defaultRole = "parent") {
    try {
        await ensureAdmin();
        const parsed = Papa.parse<Record<string, any>>(csvText, {
            header: true,
            skipEmptyLines: true,
        });

        let created = 0;
        let skipped = 0;
        const errors: string[] = [];

        for (let i = 0; i < parsed.data.length; i++) {
            const raw = normalizeRowKeys(parsed.data[i]);
            const rowNum = i + 2;
            const name =
                raw.name ||
                raw.fullname ||
                [raw.firstname, raw.lastname].filter(Boolean).join(" ");
            const email = raw.email?.toLowerCase() || "";

            if (!name || !email) {
                errors.push(`Row ${rowNum}: Missing name or email.`);
                skipped++;
                continue;
            }

            const [existing] = await db
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, email))
                .limit(1);
            if (existing) {
                skipped++;
                continue;
            }

            const requestedRole = (raw.role || defaultRole).toLowerCase();
            const safeRole = ALLOWED_OTHER_ROLES.includes(requestedRole as any)
                ? requestedRole
                : defaultRole;
            const hashedPassword = await bcrypt.hash(raw.password || "portal123", 10);

            const [userRes]: any = await db.insert(users).values({
                name,
                email,
                password: hashedPassword,
                role: safeRole as any,
            });

            if (safeRole === "parent") {
                try {
                    await db.insert(parents).values({
                        userId: userRes.insertId,
                        phone: raw.phone || null,
                        occupation: raw.occupation || null,
                        address: raw.address || null,
                    });
                } catch {
                    // parent profile optional if columns differ
                }
            }

            created++;
        }

        revalidatePath("/admin/k12/setup");
        return { success: true, created, skipped, errors };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to import users CSV" };
    }
}
