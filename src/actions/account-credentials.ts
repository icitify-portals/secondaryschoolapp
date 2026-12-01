"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import { users } from "@/db/schema";
import { and, eq, ne, or, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { notifyUsers } from "@/lib/notify";

async function verifyPasswordFlexible(candidate: string, storedHash: string | null | undefined): Promise<boolean> {
    if (!storedHash) return false;
    const raw = String(candidate ?? "");
    if (storedHash.startsWith("$2")) {
        const ok = await bcrypt.compare(raw, storedHash);
        if (ok) return true;
        if (raw.trim() !== raw) {
            return await bcrypt.compare(raw.trim(), storedHash);
        }
        return false;
    }
    if (/^[a-f0-9]{64}$/i.test(storedHash)) {
        const shaExact = crypto.createHash("sha256").update(raw.trim()).digest("hex");
        const shaUpper = crypto.createHash("sha256").update(raw.trim().toUpperCase()).digest("hex");
        return (
            storedHash.toLowerCase() === shaExact.toLowerCase() ||
            storedHash.toLowerCase() === shaUpper.toLowerCase()
        );
    }
    return storedHash === raw || storedHash === raw.trim();
}

export async function getMyLoginCredentials() {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) {
            return { success: false, error: "Not authenticated" };
        }

        const [user] = await db
            .select({
                id: users.id,
                name: users.name,
                email: users.email,
                username: users.schoolPortalId,
                role: users.role,
                phone: users.phone,
            })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            return { success: false, error: "User account not found" };
        }

        return {
            success: true,
            data: {
                id: user.id,
                name: user.name,
                email: user.email,
                username: user.username || "",
                role: user.role || "student",
                phone: user.phone || "",
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load account credentials" };
    }
}

export async function updateMyUsername(rawUsername: string) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) {
            return { success: false, error: "Please sign in to update your username." };
        }

        const trimmed = String(rawUsername ?? "").trim();
        if (trimmed.length < 3) {
            return { success: false, error: "Username must be at least 3 characters long." };
        }
        if (trimmed.length > 60) {
            return { success: false, error: "Username must be 60 characters or fewer." };
        }
        if (/\s/.test(trimmed)) {
            return { success: false, error: "Username cannot contain spaces." };
        }

        const normalized = trimmed.toLowerCase();

        // Ensure no other user already uses this username or email
        const [conflict] = await db
            .select({ id: users.id })
            .from(users)
            .where(
                and(
                    ne(users.id, userId),
                    or(
                        sql`LOWER(${users.schoolPortalId}) = ${normalized}`,
                        sql`LOWER(${users.email}) = ${normalized}`
                    )
                )
            )
            .limit(1);

        if (conflict) {
            return {
                success: false,
                error: "That username is already in use by another account. Please choose a different one.",
            };
        }

        // Save custom username to schoolPortalId; if the user chose an email format and wants it, keep email unique too
        await db
            .update(users)
            .set({ schoolPortalId: trimmed })
            .where(eq(users.id, userId));

        await notifyUsers({
            userIds: [userId],
            title: "Login Username Updated",
            message: `Your portal sign-in username was changed to "${trimmed}". If you did not make this change, contact the school administrator immediately.`,
            type: "info",
            link: "/account",
        });

        revalidatePath("/profile");
        revalidatePath("/account");

        return {
            success: true,
            username: trimmed,
            message: `Username updated to "${trimmed}". You can now sign in with it immediately.`,
        };
    } catch (error: any) {
        return {
            success: false,
            error: error?.message || "Failed to update username.",
        };
    }
}

export async function updateMyPassword(currentPassword: string, newPassword: string) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) {
            return { success: false, error: "Please sign in to change your password." };
        }

        const cleanCurrent = String(currentPassword ?? "");
        const cleanNew = String(newPassword ?? "").trim();

        if (!cleanCurrent) {
            return { success: false, error: "Please enter your current password." };
        }
        if (cleanNew.length < 4) {
            return { success: false, error: "New password must be at least 4 characters long." };
        }
        if (cleanNew.length > 100) {
            return { success: false, error: "New password must be 100 characters or fewer." };
        }

        const [user] = await db
            .select({ id: users.id, password: users.password })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            return { success: false, error: "User account not found." };
        }

        const isCurrentValid = await verifyPasswordFlexible(cleanCurrent, user.password);
        if (!isCurrentValid) {
            return { success: false, error: "Current password is incorrect." };
        }

        const hashedPassword = await bcrypt.hash(cleanNew, 10);

        await db
            .update(users)
            .set({
                password: hashedPassword,
                requiresPasswordChange: false,
                failedLoginAttempts: 0,
                lockoutUntil: null,
            })
            .where(eq(users.id, userId));

        await notifyUsers({
            userIds: [userId],
            title: "Account Password Changed",
            message: "Your portal password was successfully updated. Use your new password on your next sign-in.",
            type: "success",
            link: "/account",
        });

        revalidatePath("/profile");
        revalidatePath("/account");

        return {
            success: true,
            message: "Password updated successfully! Use your new password on your next sign-in.",
        };
    } catch (error: any) {
        return {
            success: false,
            error: error?.message || "Failed to update password.",
        };
    }
}
