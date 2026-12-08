import { db } from "@/db/db";
import {
    principalOfficers,
    staffProfiles,
    staffClassAssignments,
    staffSubjectAssignments,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { storage } from "@/lib/storage";
import crypto from "crypto";

export interface ResolvedSignatory {
    fullName: string;
    officeTitle: string;
    credentials?: string | null;
    signatureUrl: string | null;
    stampUrl?: string | null;
    userId?: number | null;
}

export interface ReportCardSignatories {
    principal: ResolvedSignatory | null;
    classTeacher: ResolvedSignatory | null;
    schoolStampUrl: string | null;
}

export interface ReceiptSignatories {
    bursar: ResolvedSignatory | null;
    schoolStampUrl: string | null;
}

export const OFFICE_KEY_OPTIONS = [
    { key: "principal", label: "Principal / Head Teacher", defaultTitle: "Principal" },
    { key: "bursar", label: "Bursar / Accounts Officer", defaultTitle: "School Bursar" },
    { key: "vice_principal_academics", label: "Vice Principal (Academics)", defaultTitle: "Vice Principal (Academics)" },
    { key: "vice_principal_admin", label: "Vice Principal (Administration)", defaultTitle: "Vice Principal (Admin)" },
    { key: "registrar", label: "Registrar / Exam Officer", defaultTitle: "Registrar / Exam Officer" },
    { key: "proprietor", label: "Proprietor / Chairman", defaultTitle: "Proprietor" },
    { key: "other", label: "Other Principal Officer", defaultTitle: "School Official" },
] as const;

let tableEnsured = false;

export async function ensurePrincipalOfficersTable(): Promise<void> {
    if (tableEnsured) return;
    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS principal_officers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            office_key VARCHAR(64) NOT NULL,
            office_title VARCHAR(120) NOT NULL,
            full_name VARCHAR(160) NOT NULL,
            credentials VARCHAR(120) NULL,
            email VARCHAR(160) NULL,
            phone VARCHAR(40) NULL,
            user_id INT NULL,
            unit_id INT NULL,
            signature_url VARCHAR(255) NULL,
            stamp_url VARCHAR(255) NULL,
            is_signature_digital TINYINT(1) DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            display_order INT NOT NULL DEFAULT 0,
            updated_by INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_po_office_unit (office_key, unit_id, is_active),
            INDEX idx_po_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    tableEnsured = true;
}

/**
 * Converts a Base64 data URL (from canvas or FileReader) into a stored asset URL
 * under `signatures/` so we never attempt to write multi-KB strings into varchar(255).
 * If already a clean URL path (e.g. `/uploads/signatures/...` or `https://...`), returns it as-is.
 */
export async function persistSignatureImage(
    rawInput: string | null | undefined,
    prefix: string = "sig",
    subDir: "signatures" | "stamps" = "signatures"
): Promise<{ success: boolean; url: string | null; error?: string }> {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) return { success: true, url: null };

    if (!trimmed.startsWith("data:image/")) {
        if (trimmed.length > 255) {
            return { success: false, error: "Image URL exceeds 255 characters." };
        }
        return { success: true, url: trimmed };
    }

    const match = trimmed.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/i);
    if (!match) {
        return { success: false, error: "Unsupported image format. Please upload a PNG or JPG image." };
    }

    const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const buffer = Buffer.from(match[3], "base64");

    if (buffer.length > 3 * 1024 * 1024) {
        return { success: false, error: "Signature/stamp image exceeds 3MB limit." };
    }

    const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
    const uploaded = await storage.upload(buffer, filename, subDir, mimeType);
    if (!uploaded.success || !uploaded.url) {
        return { success: false, error: uploaded.error || "Failed to store signature image." };
    }
    return { success: true, url: uploaded.url };
}

/**
 * Resolves the active Principal Officer for a given `officeKey` (e.g. 'principal', 'bursar').
 * Checks branch-specific (`unitId`) first, then falls back to global (`unitId IS NULL`).
 */
export async function getPrincipalOfficerByOffice(
    officeKey: string,
    unitId?: number | null
): Promise<ResolvedSignatory | null> {
    try {
        await ensurePrincipalOfficersTable();

        const fetchForUnit = async (targetUnitId: number | null) => {
            const rows = await db
                .select({
                    fullName: principalOfficers.fullName,
                    officeTitle: principalOfficers.officeTitle,
                    credentials: principalOfficers.credentials,
                    signatureUrl: principalOfficers.signatureUrl,
                    stampUrl: principalOfficers.stampUrl,
                    userId: principalOfficers.userId,
                    staffSig: staffProfiles.signatureUrl,
                    userSig: users.signatureUrl,
                })
                .from(principalOfficers)
                .leftJoin(users, eq(principalOfficers.userId, users.id))
                .leftJoin(staffProfiles, eq(principalOfficers.userId, staffProfiles.userId))
                .where(
                    and(
                        eq(principalOfficers.officeKey, officeKey),
                        eq(principalOfficers.isActive, true),
                        targetUnitId !== null
                            ? eq(principalOfficers.unitId, targetUnitId)
                            : isNull(principalOfficers.unitId)
                    )
                )
                .orderBy(asc(principalOfficers.displayOrder), desc(principalOfficers.id))
                .limit(1);
            return rows[0] || null;
        };

        let row = unitId ? await fetchForUnit(unitId) : null;
        if (!row) {
            row = await fetchForUnit(null);
        }
        if (!row) return null;

        return {
            fullName: row.fullName,
            officeTitle: row.officeTitle,
            credentials: row.credentials,
            signatureUrl: row.signatureUrl || row.staffSig || row.userSig || null,
            stampUrl: row.stampUrl || null,
            userId: row.userId,
        };
    } catch (error) {
        console.error(`getPrincipalOfficerByOffice(${officeKey}) failed:`, error);
        return null;
    }
}

/**
 * Resolves the per-branch Official School Stamp / Seal URL.
 * Priority:
 *  1. Branch-specific `office_key = 'school_stamp'`
 *  2. Branch-specific Principal's `stamp_url`
 *  3. Global `office_key = 'school_stamp'`
 */
export async function getBranchStampUrl(unitId?: number | null): Promise<string | null> {
    try {
        await ensurePrincipalOfficersTable();

        if (unitId) {
            const [branchStamp] = await db
                .select({
                    stampUrl: principalOfficers.stampUrl,
                    signatureUrl: principalOfficers.signatureUrl,
                })
                .from(principalOfficers)
                .where(
                    and(
                        eq(principalOfficers.officeKey, "school_stamp"),
                        eq(principalOfficers.unitId, unitId),
                        eq(principalOfficers.isActive, true)
                    )
                )
                .orderBy(desc(principalOfficers.id))
                .limit(1);

            if (branchStamp?.stampUrl || branchStamp?.signatureUrl) {
                return branchStamp.stampUrl || branchStamp.signatureUrl || null;
            }
        }

        // Fallback to global stamp if configured
        const [globalStamp] = await db
            .select({
                stampUrl: principalOfficers.stampUrl,
                signatureUrl: principalOfficers.signatureUrl,
            })
            .from(principalOfficers)
            .where(
                and(
                    eq(principalOfficers.officeKey, "school_stamp"),
                    isNull(principalOfficers.unitId),
                    eq(principalOfficers.isActive, true)
                )
            )
            .orderBy(desc(principalOfficers.id))
            .limit(1);

        return globalStamp?.stampUrl || globalStamp?.signatureUrl || null;
    } catch (error) {
        console.error("getBranchStampUrl failed:", error);
        return null;
    }
}

/**
 * Resolves the assigned Class Teacher's name & signature for a class arm (`groupId`).
 */
export async function getClassTeacherSignatory(groupId: number): Promise<ResolvedSignatory | null> {
    try {
        if (!groupId) return null;
        const [row] = await db
            .select({
                userId: users.id,
                fullName: users.name,
                staffSig: staffProfiles.signatureUrl,
                userSig: users.signatureUrl,
                jobTitle: staffProfiles.jobTitle,
            })
            .from(staffClassAssignments)
            .innerJoin(staffProfiles, eq(staffClassAssignments.staffProfileId, staffProfiles.id))
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .where(eq(staffClassAssignments.groupId, groupId))
            .orderBy(desc(staffClassAssignments.id))
            .limit(1);

        if (!row) return null;
        return {
            fullName: row.fullName || "Class Teacher",
            officeTitle: "Class Teacher",
            signatureUrl: row.staffSig || row.userSig || null,
            userId: row.userId,
        };
    } catch (error) {
        console.error(`getClassTeacherSignatory(${groupId}) failed:`, error);
        return null;
    }
}

/**
 * Resolves the assigned Subject Teacher's name & signature for `(groupId, courseId)`.
 */
export async function getSubjectTeacherSignatory(
    groupId: number,
    courseId: number
): Promise<ResolvedSignatory | null> {
    try {
        if (!groupId || !courseId) return null;
        const [row] = await db
            .select({
                userId: users.id,
                fullName: users.name,
                staffSig: staffProfiles.signatureUrl,
                userSig: users.signatureUrl,
            })
            .from(staffSubjectAssignments)
            .innerJoin(staffProfiles, eq(staffSubjectAssignments.staffProfileId, staffProfiles.id))
            .innerJoin(users, eq(staffProfiles.userId, users.id))
            .where(
                and(
                    eq(staffSubjectAssignments.groupId, groupId),
                    eq(staffSubjectAssignments.courseId, courseId)
                )
            )
            .orderBy(desc(staffSubjectAssignments.id))
            .limit(1);

        if (!row) return null;
        return {
            fullName: row.fullName || "Subject Teacher",
            officeTitle: "Subject Teacher",
            signatureUrl: row.staffSig || row.userSig || null,
            userId: row.userId,
        };
    } catch (error) {
        console.error(`getSubjectTeacherSignatory(${groupId}, ${courseId}) failed:`, error);
        return null;
    }
}

/**
 * Batch-resolves Principal, Class Teacher & per-branch School Stamp for Report Cards.
 */
export async function getReportCardSignatories(params: {
    unitId?: number | null;
    groupId?: number | null;
}): Promise<ReportCardSignatories> {
    const [principal, classTeacher, branchStamp] = await Promise.all([
        getPrincipalOfficerByOffice("principal", params.unitId),
        params.groupId ? getClassTeacherSignatory(params.groupId) : Promise.resolve(null),
        getBranchStampUrl(params.unitId),
    ]);

    return {
        principal,
        classTeacher,
        schoolStampUrl: branchStamp || principal?.stampUrl || null,
    };
}

/**
 * Batch-resolves Bursar & per-branch School Stamp for Bursary Receipts & Vouchers.
 */
export async function getReceiptSignatories(params?: {
    unitId?: number | null;
}): Promise<ReceiptSignatories> {
    const [bursar, branchStamp] = await Promise.all([
        getPrincipalOfficerByOffice("bursar", params?.unitId),
        getBranchStampUrl(params?.unitId),
    ]);

    return {
        bursar,
        schoolStampUrl: branchStamp || bursar?.stampUrl || null,
    };
}
