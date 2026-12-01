"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import { notifications, users, institutionalUnits, studentGroups } from "@/db/schema";
import { eq, and, inArray, desc, sql, or, like } from "drizzle-orm";
import { sendEmail } from "@/lib/mail";
import { config } from "@/lib/config";
import {
    notifyUsers,
    notifyUsersByRole,
    notifyClassStudents,
    type NotificationType,
} from "@/lib/notify";

/**
 * Fetch unread notifications for the currently logged-in user.
 * This is used for populating the bell dropdown and tracking unseen toasts.
 */
export async function getUnreadNotifications() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);

        const items = await db.select()
            .from(notifications)
            .where(
                and(
                    eq(notifications.userId, userId),
                    eq(notifications.isRead, false)
                )
            )
            .orderBy(desc(notifications.createdAt))
            .limit(50); // Limit to recent 50 for performance

        return { success: true, data: items };
    } catch (error) {
        console.error("Failed to fetch unread notifications:", error);
        return { success: false, error: "Internal Server Error" };
    }
}

/**
 * Marks specific notifications as 'toasted' so they don't trigger the toast popup again.
 */
export async function markAsToasted(notificationIds: number[]) {
    if (!notificationIds || notificationIds.length === 0) return { success: true };

    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);

        await db.update(notifications)
            .set({ isToasted: true })
            .where(
                and(
                    eq(notifications.userId, userId),
                    inArray(notifications.id, notificationIds)
                )
            );

        return { success: true };
    } catch (error) {
        console.error("Failed to mark notifications as toasted:", error);
        return { success: false, error: "Internal Server Error" };
    }
}

/**
 * Marks a specific notification as read (e.g., when the user clicks on it in the bell menu).
 */
export async function markAsRead(notificationId: number) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);

        await db.update(notifications)
            .set({ isRead: true })
            .where(
                and(
                    eq(notifications.userId, userId),
                    eq(notifications.id, notificationId)
                )
            );

        return { success: true };
    } catch (error) {
        console.error("Failed to mark notification as read:", error);
        return { success: false, error: "Internal Server Error" };
    }
}

/**
 * Marks all unread notifications as read.
 */
export async function markAllAsRead() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);

        await db.update(notifications)
            .set({ isRead: true })
            .where(
                and(
                    eq(notifications.userId, userId),
                    eq(notifications.isRead, false)
                )
            );

        return { success: true };
    } catch (error) {
        console.error("Failed to mark all as read:", error);
        return { success: false, error: "Internal Server Error" };
    }
}

/**
 * Fetch ALL notifications for the currently logged-in user (for inbox page).
 */
export async function getAllNotifications(page: number = 1, limit: number = 20) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);
        const offset = (page - 1) * limit;

        const items = await db.select()
            .from(notifications)
            .where(eq(notifications.userId, userId))
            .orderBy(desc(notifications.createdAt))
            .limit(limit)
            .offset(offset);

        const [countResult] = await db.select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(eq(notifications.userId, userId));

        return { 
            success: true, 
            data: items, 
            total: countResult?.count || 0,
            page,
            totalPages: Math.ceil((countResult?.count || 0) / limit)
        };
    } catch (error) {
        console.error("Failed to fetch notifications:", error);
        return { success: false, error: "Internal Server Error" };
    }
}

/**
 * Get count of unread notifications for the bell badge.
 */
export async function getUnreadNotificationCount() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: true, count: 0 };

        const userId = parseInt(session.user.id);

        const [result] = await db.select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(
                and(
                    eq(notifications.userId, userId),
                    eq(notifications.isRead, false)
                )
            );

        return { success: true, count: result?.count || 0 };
    } catch (error) {
        return { success: true, count: 0 };
    }
}

/**
 * Utility function to be imported and used by other server actions to trigger an in-app notification.
 */
export async function sendInAppNotification({
    userId,
    title,
    message,
    type = "info",
    link = null,
    channel = "both"
}: {
    userId: number;
    title: string;
    message: string;
    type?: "info" | "success" | "warning" | "error";
    link?: string | null;
    channel?: "toast" | "email" | "both";
}) {
    try {
        await db.insert(notifications).values({
            userId,
            title,
            message,
            type,
            link,
            channel,
            isRead: false,
            isToasted: false,
        });

        if (channel === "both" || channel === "email") {
            const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
            if (user?.email) {
                const html = `<div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                    <h2 style="color: #1d4ed8;">${title}</h2>
                    <p style="font-size: 16px; color: #374151;">${message}</p>
                    <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;" />
                    <p style="font-size: 12px; color: #9ca3af;">This is an automated alert from Minaret Portal.</p>
                </div>`;
                await sendEmail(user.email, title, html, config.mail.from);
            }
        }

        return { success: true };
    } catch (error) {
        console.error("Failed to send in-app notification:", error);
        return { success: false, error: "Failed to create notification" };
    }
}

/**
 * Rich Notification Inbox query with read/type filters, search, and counts.
 */
export async function getNotificationInbox({
    filter = "all",
    type = "all",
    search = "",
    page = 1,
    limit = 30,
}: {
    filter?: "all" | "unread" | "read";
    type?: "all" | NotificationType;
    search?: string;
    page?: number;
    limit?: number;
} = {}) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };

        const userId = parseInt(session.user.id);
        const offset = Math.max(0, (page - 1) * limit);

        const conds: any[] = [eq(notifications.userId, userId)];
        if (filter === "unread") conds.push(eq(notifications.isRead, false));
        if (filter === "read") conds.push(eq(notifications.isRead, true));
        if (type !== "all") conds.push(eq(notifications.type, type));
        if (search.trim()) {
            const pattern = `%${search.trim()}%`;
            conds.push(or(like(notifications.title, pattern), like(notifications.message, pattern)));
        }

        const [items, totalRow, unreadRow, typeRows] = await Promise.all([
            db
                .select()
                .from(notifications)
                .where(and(...conds))
                .orderBy(desc(notifications.createdAt))
                .limit(limit)
                .offset(offset),
            db
                .select({ count: sql<number>`count(*)` })
                .from(notifications)
                .where(and(...conds)),
            db
                .select({ count: sql<number>`count(*)` })
                .from(notifications)
                .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
            db
                .select({
                    type: notifications.type,
                    count: sql<number>`count(*)`,
                })
                .from(notifications)
                .where(eq(notifications.userId, userId))
                .groupBy(notifications.type),
        ]);

        const countsByType: Record<string, number> = { info: 0, success: 0, warning: 0, error: 0 };
        for (const r of typeRows) {
            if (r.type) countsByType[r.type] = Number(r.count || 0);
        }

        const total = Number(totalRow[0]?.count || 0);
        const unreadCount = Number(unreadRow[0]?.count || 0);

        return {
            success: true,
            data: items,
            total,
            unreadCount,
            countsByType,
            page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        };
    } catch (error) {
        console.error("Failed to fetch notification inbox:", error);
        return { success: false, error: "Failed to load notifications" };
    }
}

/**
 * Delete a single notification owned by the current user.
 */
export async function deleteNotification(notificationId: number) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        const userId = parseInt(session.user.id);

        await db
            .delete(notifications)
            .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));

        return { success: true };
    } catch (error) {
        console.error("Failed to delete notification:", error);
        return { success: false, error: "Failed to delete notification" };
    }
}

/**
 * Clear all already-read notifications for the current user.
 */
export async function clearReadNotifications() {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Unauthorized" };
        const userId = parseInt(session.user.id);

        await db
            .delete(notifications)
            .where(and(eq(notifications.userId, userId), eq(notifications.isRead, true)));

        return { success: true };
    } catch (error) {
        console.error("Failed to clear read notifications:", error);
        return { success: false, error: "Failed to clear read notifications" };
    }
}

/**
 * Get branches & class arms for the Admin/Principal broadcast composer.
 */
export async function getBroadcastAudiences() {
    try {
        const session = await auth();
        const role = (session?.user as any)?.role;
        if (!session?.user?.id || !["super_admin", "admin", "staff", "bursar"].includes(role)) {
            return { success: false, error: "Forbidden" };
        }

        const [units, groups] = await Promise.all([
            db
                .select({
                    id: institutionalUnits.id,
                    name: institutionalUnits.name,
                    code: institutionalUnits.code,
                })
                .from(institutionalUnits),
            db
                .select({
                    id: studentGroups.id,
                    name: studentGroups.name,
                    level: studentGroups.level,
                    unitId: studentGroups.unitId,
                })
                .from(studentGroups),
        ]);

        return { success: true, units, groups };
    } catch (error) {
        console.error("Failed to load broadcast audiences:", error);
        return { success: false, error: "Failed to load audiences" };
    }
}

/**
 * Broadcast an instant in-app notification to a chosen audience.
 */
export async function broadcastInAppNotification({
    audience,
    unitId,
    groupId,
    includeParents = true,
    title,
    message,
    type = "info",
    link = null,
}: {
    audience: "all" | "staff" | "students" | "parents" | "branch_staff" | "branch_students" | "class_arm";
    unitId?: number | null;
    groupId?: number | null;
    includeParents?: boolean;
    title: string;
    message: string;
    type?: NotificationType;
    link?: string | null;
}) {
    try {
        const session = await auth();
        const role = (session?.user as any)?.role;
        if (!session?.user?.id || !["super_admin", "admin", "staff", "bursar"].includes(role)) {
            return { success: false, error: "Only administrators, bursars, or staff can send broadcasts." };
        }

        if (!title.trim() || !message.trim()) {
            return { success: false, error: "Title and message are required." };
        }

        const cleanTitle = title.trim();
        const cleanMessage = message.trim();
        const cleanLink = link?.trim() || "/notifications";
        let sentCount = 0;

        if (audience === "all") {
            const allUsers = await db.select({ id: users.id }).from(users);
            sentCount = await notifyUsers({
                userIds: allUsers.map((u) => u.id),
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "staff") {
            sentCount = await notifyUsersByRole({
                roles: ["staff", "admin", "super_admin", "bursar"],
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "students") {
            sentCount = await notifyUsersByRole({
                roles: ["student"],
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "parents") {
            sentCount = await notifyUsersByRole({
                roles: ["parent"],
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "branch_staff" && unitId) {
            sentCount = await notifyUsersByRole({
                roles: ["staff"],
                unitId,
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "branch_students" && unitId) {
            sentCount = await notifyUsersByRole({
                roles: ["student"],
                unitId,
                title: cleanTitle,
                message: cleanMessage,
                type,
                link: cleanLink,
            });
        } else if (audience === "class_arm" && groupId) {
            sentCount = await notifyClassStudents({
                groupId,
                includeParents,
                title: cleanTitle,
                message: cleanMessage,
                type,
                studentLink: cleanLink,
                parentLink: cleanLink,
            });
        } else {
            return { success: false, error: "Please select a valid target branch or class arm." };
        }

        return { success: true, sentCount };
    } catch (error) {
        console.error("Failed to broadcast notification:", error);
        return { success: false, error: "Failed to broadcast notification" };
    }
}
