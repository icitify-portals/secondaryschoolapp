"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { notifyUsers, notifyUsersByRole } from "@/lib/notify";

export type ComplaintStatus = "open" | "in_review" | "resolved" | "closed";
export type ComplaintPriority = "normal" | "high" | "urgent";

const ADMIN_ROLES = new Set(["admin", "superadmin", "super_admin", "registrar", "dvc", "icitify_dev"]);

function isAdminRole(role?: string | null): boolean {
    return ADMIN_ROLES.has(String(role || "").toLowerCase());
}

async function ensureComplaintTables() {
    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS portal_complaints (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ticket_code VARCHAR(40) NOT NULL UNIQUE,
            user_id INT NOT NULL,
            sender_role VARCHAR(40) NOT NULL,
            unit_id INT NULL,
            category VARCHAR(80) NOT NULL DEFAULT 'General',
            priority ENUM('normal','high','urgent') NOT NULL DEFAULT 'normal',
            subject VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            status ENUM('open','in_review','resolved','closed') NOT NULL DEFAULT 'open',
            is_anonymous TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_complaints_user (user_id),
            INDEX idx_complaints_status (status),
            INDEX idx_complaints_role (sender_role)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.execute(sql`
        CREATE TABLE IF NOT EXISTS portal_complaint_replies (
            id INT AUTO_INCREMENT PRIMARY KEY,
            complaint_id INT NOT NULL,
            user_id INT NOT NULL,
            sender_role VARCHAR(40) NOT NULL,
            message TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_replies_complaint (complaint_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

export async function submitComplaint(params: {
    category: string;
    priority?: ComplaintPriority;
    subject: string;
    message: string;
    isAnonymous?: boolean;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "student").toLowerCase();
        if (!userId) return { success: false, error: "Please sign in to submit a complaint." };

        const subject = params.subject?.trim() || "";
        const message = params.message?.trim() || "";
        const category = params.category?.trim() || "General";
        const priority: ComplaintPriority = ["normal", "high", "urgent"].includes(String(params.priority))
            ? (params.priority as ComplaintPriority)
            : "normal";

        if (subject.length < 3 || message.length < 5) {
            return { success: false, error: "Please enter a clear subject and complaint details." };
        }

        await ensureComplaintTables();

        const ticketCode = `CMP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const isAnon = params.isAnonymous ? 1 : 0;

        const [insRes]: any = await db.execute(sql`
            INSERT INTO portal_complaints (
                ticket_code, user_id, sender_role, category, priority, subject, message, status, is_anonymous
            ) VALUES (
                ${ticketCode}, ${userId}, ${role}, ${category}, ${priority}, ${subject}, ${message}, 'open', ${isAnon}
            )
        `);

        const complaintId = Number(insRes?.insertId || 0);
        const senderLabel = isAnon
            ? `Anonymous (${role === "staff" ? "Teacher" : "Student"})`
            : `${session?.user?.name || "Portal User"} (${role === "staff" ? "Teacher" : role})`;

        await notifyUsersByRole({
            roles: ["admin", "superadmin"],
            title: `New Complaint (${ticketCode}): ${subject}`,
            message: `${senderLabel} submitted a ${priority.toUpperCase()} complaint under "${category}". Open the Complaint Box to review and reply.`,
            type: priority === "urgent" ? "error" : priority === "high" ? "warning" : "info",
            link: "/complaints",
            excludeUserId: userId,
        });

        revalidatePath("/complaints");
        return {
            success: true,
            complaintId,
            ticketCode,
            message: `Complaint ${ticketCode} submitted successfully. School administration has been notified.`,
        };
    } catch (error: any) {
        console.error("[submitComplaint] Error:", error);
        return { success: false, error: error?.message || "Failed to submit complaint." };
    }
}

export async function getComplaintsList(filters?: {
    status?: string;
    roleFilter?: string;
    search?: string;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "").toLowerCase();
        if (!userId) return { success: false, error: "Unauthorized" };

        await ensureComplaintTables();
        const isAdmin = isAdminRole(role);

        const whereParts: any[] = [];
        if (!isAdmin) {
            whereParts.push(sql`c.user_id = ${userId}`);
        } else if (filters?.roleFilter && filters.roleFilter !== "all") {
            whereParts.push(sql`c.sender_role = ${filters.roleFilter}`);
        }

        if (filters?.status && filters.status !== "all") {
            whereParts.push(sql`c.status = ${filters.status}`);
        }
        if (filters?.search?.trim()) {
            const pat = `%${filters.search.trim()}%`;
            whereParts.push(sql`(c.subject LIKE ${pat} OR c.message LIKE ${pat} OR c.ticket_code LIKE ${pat} OR u.name LIKE ${pat})`);
        }

        const whereClause =
            whereParts.length > 0
                ? sql`WHERE ${sql.join(whereParts, sql` AND `)}`
                : sql``;

        const [rowsRes, statsRes]: any = await Promise.all([
            db.execute(sql`
                SELECT
                    c.id,
                    c.ticket_code,
                    c.user_id,
                    c.sender_role,
                    c.category,
                    c.priority,
                    c.subject,
                    c.message,
                    c.status,
                    c.is_anonymous,
                    c.created_at,
                    c.updated_at,
                    u.name AS sender_name,
                    u.email AS sender_email,
                    (SELECT COUNT(*) FROM portal_complaint_replies r WHERE r.complaint_id = c.id) AS reply_count
                FROM portal_complaints c
                LEFT JOIN users u ON u.id = c.user_id
                ${whereClause}
                ORDER BY
                    FIELD(c.status, 'open', 'in_review', 'resolved', 'closed'),
                    c.updated_at DESC
                LIMIT 100
            `),
            isAdmin
                ? db.execute(sql`
                    SELECT
                        COUNT(*) AS total,
                        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_cnt,
                        SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END) AS review_cnt,
                        SUM(CASE WHEN status IN ('resolved','closed') THEN 1 ELSE 0 END) AS resolved_cnt
                    FROM portal_complaints
                `)
                : db.execute(sql`
                    SELECT
                        COUNT(*) AS total,
                        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_cnt,
                        SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END) AS review_cnt,
                        SUM(CASE WHEN status IN ('resolved','closed') THEN 1 ELSE 0 END) AS resolved_cnt
                    FROM portal_complaints
                    WHERE user_id = ${userId}
                `),
        ]);

        const items = ((rowsRes as any[]) || []).map((r: any) => ({
            id: Number(r.id),
            ticketCode: String(r.ticket_code),
            userId: Number(r.user_id),
            senderRole: String(r.sender_role),
            senderName: Number(r.is_anonymous) === 1 && !isAdmin
                ? "Anonymous"
                : Number(r.is_anonymous) === 1
                ? "Anonymous (Hidden Identity)"
                : String(r.sender_name || "Portal User"),
            senderEmail: Number(r.is_anonymous) === 1 ? "" : String(r.sender_email || ""),
            category: String(r.category),
            priority: String(r.priority) as ComplaintPriority,
            subject: String(r.subject),
            message: String(r.message),
            status: String(r.status) as ComplaintStatus,
            isAnonymous: Number(r.is_anonymous) === 1,
            replyCount: Number(r.reply_count || 0),
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }));

        const sRow = ((statsRes as any[]) || [])[0] || {};
        return {
            success: true,
            isAdmin,
            items,
            stats: {
                total: Number(sRow.total || 0),
                open: Number(sRow.open_cnt || 0),
                inReview: Number(sRow.review_cnt || 0),
                resolved: Number(sRow.resolved_cnt || 0),
            },
        };
    } catch (error: any) {
        console.error("[getComplaintsList] Error:", error);
        return { success: false, error: error?.message || "Failed to load complaints." };
    }
}

export async function getComplaintThread(complaintId: number) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "").toLowerCase();
        if (!userId) return { success: false, error: "Unauthorized" };

        await ensureComplaintTables();
        const isAdmin = isAdminRole(role);

        const [cRows]: any = await db.execute(sql`
            SELECT
                c.*,
                u.name AS sender_name,
                u.email AS sender_email
            FROM portal_complaints c
            LEFT JOIN users u ON u.id = c.user_id
            WHERE c.id = ${complaintId}
            LIMIT 1
        `);

        const c = (cRows as any[])?.[0];
        if (!c) return { success: false, error: "Complaint not found." };
        if (!isAdmin && Number(c.user_id) !== userId) {
            return { success: false, error: "You do not have permission to view this complaint." };
        }

        const [rRows]: any = await db.execute(sql`
            SELECT
                r.id,
                r.complaint_id,
                r.user_id,
                r.sender_role,
                r.message,
                r.created_at,
                u.name AS author_name
            FROM portal_complaint_replies r
            LEFT JOIN users u ON u.id = r.user_id
            WHERE r.complaint_id = ${complaintId}
            ORDER BY r.created_at ASC
        `);

        return {
            success: true,
            isAdmin,
            complaint: {
                id: Number(c.id),
                ticketCode: String(c.ticket_code),
                userId: Number(c.user_id),
                senderRole: String(c.sender_role),
                senderName: Number(c.is_anonymous) === 1 ? "Anonymous" : String(c.sender_name || "Portal User"),
                senderEmail: Number(c.is_anonymous) === 1 ? "" : String(c.sender_email || ""),
                category: String(c.category),
                priority: String(c.priority) as ComplaintPriority,
                subject: String(c.subject),
                message: String(c.message),
                status: String(c.status) as ComplaintStatus,
                isAnonymous: Number(c.is_anonymous) === 1,
                createdAt: c.created_at,
                updatedAt: c.updated_at,
            },
            replies: ((rRows as any[]) || []).map((r: any) => ({
                id: Number(r.id),
                userId: Number(r.user_id),
                senderRole: String(r.sender_role),
                authorName: isAdminRole(r.sender_role)
                    ? `${r.author_name || "Administrator"} (Admin)`
                    : Number(c.is_anonymous) === 1 && Number(r.user_id) === Number(c.user_id)
                    ? "Anonymous"
                    : String(r.author_name || "User"),
                isFromAdmin: isAdminRole(r.sender_role),
                message: String(r.message),
                createdAt: r.created_at,
            })),
        };
    } catch (error: any) {
        console.error("[getComplaintThread] Error:", error);
        return { success: false, error: error?.message || "Failed to load complaint thread." };
    }
}

export async function replyToComplaint(complaintId: number, rawMessage: string) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "").toLowerCase();
        if (!userId) return { success: false, error: "Unauthorized" };

        const message = rawMessage?.trim() || "";
        if (message.length < 2) return { success: false, error: "Reply message cannot be empty." };

        await ensureComplaintTables();
        const isAdmin = isAdminRole(role);

        const [cRows]: any = await db.execute(sql`
            SELECT id, ticket_code, user_id, subject, status
            FROM portal_complaints
            WHERE id = ${complaintId}
            LIMIT 1
        `);
        const c = (cRows as any[])?.[0];
        if (!c) return { success: false, error: "Complaint not found." };
        if (!isAdmin && Number(c.user_id) !== userId) {
            return { success: false, error: "Unauthorized to reply to this complaint." };
        }

        await db.execute(sql`
            INSERT INTO portal_complaint_replies (complaint_id, user_id, sender_role, message)
            VALUES (${complaintId}, ${userId}, ${role}, ${message})
        `);

        // Automatically move 'open' complaint to 'in_review' when Admin replies
        if (isAdmin && c.status === "open") {
            await db.execute(sql`
                UPDATE portal_complaints SET status = 'in_review', updated_at = NOW() WHERE id = ${complaintId}
            `);
        } else {
            await db.execute(sql`
                UPDATE portal_complaints SET updated_at = NOW() WHERE id = ${complaintId}
            `);
        }

        if (isAdmin) {
            await notifyUsers({
                userIds: [Number(c.user_id)],
                title: `Admin Replied to Your Complaint (${c.ticket_code})`,
                message: `${session?.user?.name || "School Admin"} replied on "${c.subject}": ${message.slice(0, 140)}`,
                type: "info",
                link: "/complaints",
                excludeUserId: userId,
            });
        } else {
            await notifyUsersByRole({
                roles: ["admin", "superadmin"],
                title: `New Reply on Complaint (${c.ticket_code})`,
                message: `Follow-up reply posted on "${c.subject}": ${message.slice(0, 140)}`,
                type: "info",
                link: "/complaints",
                excludeUserId: userId,
            });
        }

        revalidatePath("/complaints");
        return { success: true };
    } catch (error: any) {
        console.error("[replyToComplaint] Error:", error);
        return { success: false, error: error?.message || "Failed to send reply." };
    }
}

export async function updateComplaintStatus(complaintId: number, status: ComplaintStatus) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        const role = String((session?.user as any)?.role || "").toLowerCase();
        if (!userId || !isAdminRole(role)) {
            return { success: false, error: "Only administrators can update complaint status." };
        }

        await ensureComplaintTables();

        const [cRows]: any = await db.execute(sql`
            SELECT id, ticket_code, user_id, subject FROM portal_complaints WHERE id = ${complaintId} LIMIT 1
        `);
        const c = (cRows as any[])?.[0];
        if (!c) return { success: false, error: "Complaint not found." };

        await db.execute(sql`
            UPDATE portal_complaints SET status = ${status}, updated_at = NOW() WHERE id = ${complaintId}
        `);

        await notifyUsers({
            userIds: [Number(c.user_id)],
            title: `Complaint ${c.ticket_code} Marked ${status.replace("_", " ").toUpperCase()}`,
            message: `Your complaint "${c.subject}" status has been updated to ${status.replace("_", " ")}.`,
            type: status === "resolved" ? "success" : "info",
            link: "/complaints",
            excludeUserId: userId,
        });

        revalidatePath("/complaints");
        return { success: true };
    } catch (error: any) {
        console.error("[updateComplaintStatus] Error:", error);
        return { success: false, error: error?.message || "Failed to update status." };
    }
}
