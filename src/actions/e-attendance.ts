"use server";

import { db } from "@/db/db";
import {
    attendance,
    students,
    users,
    studentGroups,
    institutionalUnits,
    parents,
    parentStudentMappings,
    notifications,
} from "@/db/schema";
import { eq, and, gte, lte, desc, asc, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasRole } from "@/lib/rbac";
import crypto from "crypto";

function buildQrCodeToken(studentId: number, admNo: string, existingBarcode?: string | null): string {
    if (existingBarcode && existingBarcode.startsWith("MINARET-ATT:")) {
        return existingBarcode;
    }
    const cleanAdm = (admNo || `STU${studentId}`).replace(/[^A-Za-z0-9/-]/g, "");
    const hash = crypto
        .createHash("sha256")
        .update(`${studentId}:${cleanAdm}:minaret-e-att`)
        .digest("hex")
        .slice(0, 8)
        .toUpperCase();
    return `MINARET-ATT:${studentId}:${cleanAdm}:${hash}`;
}

function formatTimeShort(d: Date): string {
    return d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
}

function formatDuration(inDate: Date, outDate: Date): string {
    const mins = Math.max(0, Math.round((outDate.getTime() - inDate.getTime()) / 60000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getDayRange(dateStr?: string) {
    const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
    const start = new Date(base);
    start.setHours(0, 0, 0, 0);
    const end = new Date(base);
    end.setHours(23, 59, 59, 999);
    return { start, end };
}

/**
 * Dispatches instant Clock-In / Clock-Out alert to the student's linked parents/guardians.
 */
async function notifyStudentParents(params: {
    studentId: number;
    studentName: string;
    className: string;
    schoolName: string;
    type: "in" | "out";
    timestamp: Date;
    isLate: boolean;
    duration?: string;
    guardianName?: string | null;
    guardianPhone?: string | null;
    guardianEmail?: string | null;
}) {
    const timeText = formatTimeShort(params.timestamp);
    const actionLabel = params.type === "in" ? "CLOCKED IN" : "CLOCKED OUT";
    const statusNote =
        params.type === "in"
            ? params.isLate
                ? " (Late Arrival)"
                : " (On Time)"
            : params.duration
            ? ` (Time in school: ${params.duration})`
            : "";

    const title = `${params.schoolName}: ${params.studentName} ${actionLabel}`;
    const message = `${params.studentName} (${params.className}) ${actionLabel} at ${timeText}${statusNote}.`;

    const notifiedRecipients: string[] = [];

    // 1. In-app notification to all mapped parent user accounts
    try {
        const mappedParents = await db
            .select({
                parentUserId: parents.userId,
                parentEmail: users.email,
                parentName: users.name,
            })
            .from(parentStudentMappings)
            .innerJoin(parents, eq(parentStudentMappings.parentId, parents.id))
            .innerJoin(users, eq(parents.userId, users.id))
            .where(eq(parentStudentMappings.studentId, params.studentId));

        for (const p of mappedParents) {
            await db.insert(notifications).values({
                userId: p.parentUserId,
                title,
                message,
                type: params.type === "in" ? "info" : "success",
                channel: "in_app",
                isRead: false,
                link: `/parent/child/${params.studentId}/attendance-records`,
            });
            notifiedRecipients.push(p.parentName || p.parentEmail || "Parent Account");
        }
    } catch (e) {
        console.warn("Parent in-app notification warning:", e);
    }

    // 2. Email dispatch via Resend if configured and guardian/parent email exists
    const targetEmail = params.guardianEmail?.trim();
    if (targetEmail) {
        notifiedRecipients.push(targetEmail);
        if (process.env.RESEND_API_KEY) {
            try {
                const { Resend } = await import("resend");
                const resend = new Resend(process.env.RESEND_API_KEY);
                await resend.emails.send({
                    from: process.env.RESEND_FROM || "attendance@minaretschool.edu.ng",
                    to: targetEmail,
                    subject: title,
                    html: `<div style="font-family:sans-serif;padding:16px;border:1px solid #dbeafe;border-radius:12px;">
                        <h2 style="color:#1d4ed8;margin:0 0 8px;">${params.schoolName} — E-Attendance Alert</h2>
                        <p style="font-size:15px;color:#0f172a;">${message}</p>
                        <p style="font-size:12px;color:#64748b;">Date: ${params.timestamp.toDateString()}</p>
                    </div>`,
                });
            } catch {
                // Non-blocking email failure
            }
        }
    }

    if (params.guardianPhone?.trim()) {
        notifiedRecipients.push(`SMS: ${params.guardianPhone.trim()}`);
    }

    return {
        sent: notifiedRecipients.length > 0,
        recipients: notifiedRecipients,
        message,
    };
}

/* ============================================================================
 * 1. STUDENT QR PASS & PERSONAL E-ATTENDANCE HISTORY
 * ============================================================================ */
export async function getStudentQrPass(studentIdOverride?: number) {
    try {
        const session = await auth();
        if (!session?.user?.id) return { success: false, error: "Authentication required" };

        const userId = parseInt(session.user.id, 10);
        const query = db
            .select({
                id: students.id,
                userId: students.userId,
                name: users.name,
                email: users.email,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                barcode: students.barcode,
                gender: students.gender,
                imageUrl: students.imageUrl,
                unitName: institutionalUnits.name,
                unitCode: institutionalUnits.code,
                groupName: studentGroups.name,
                guardianName: students.guardianName,
                guardianPhone: students.guardianPhone,
                guardianEmail: students.guardianEmail,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .leftJoin(institutionalUnits, eq(students.unitId, institutionalUnits.id))
            .leftJoin(studentGroups, eq(students.groupId, studentGroups.id));

        const [student] = studentIdOverride
            ? await query.where(eq(students.id, studentIdOverride)).limit(1)
            : await query.where(eq(students.userId, userId)).limit(1);

        if (!student) return { success: false, error: "Student profile not found." };

        const admNo = student.admissionNumber || student.matricNumber || `STU-${student.id}`;
        const qrPayload = buildQrCodeToken(student.id, admNo, student.barcode);

        if (student.barcode !== qrPayload) {
            await db
                .update(students)
                .set({ barcode: qrPayload })
                .where(eq(students.id, student.id));
        }

        // Last 30 attendance events for this student
        const recentLogs = await db
            .select()
            .from(attendance)
            .where(eq(attendance.userId, student.userId))
            .orderBy(desc(attendance.timestamp))
            .limit(30);

        const { start, end } = getDayRange();
        const todayLogs = recentLogs.filter((l) => {
            const t = l.timestamp ? new Date(l.timestamp) : null;
            return t && t >= start && t <= end;
        });

        const todayIn = [...todayLogs].reverse().find((l) => l.type === "in") || null;
        const todayOut = todayLogs.find((l) => l.type === "out") || null;

        return {
            success: true,
            student: {
                ...student,
                admissionNumber: admNo,
                qrPayload,
            },
            todayStatus: {
                clockedIn: Boolean(todayIn),
                clockedOut: Boolean(todayOut),
                timeIn: todayIn?.timestamp || null,
                timeOut: todayOut?.timestamp || null,
                isLate: Boolean(todayIn?.isLate),
            },
            recentLogs,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load student QR pass" };
    }
}

/* ============================================================================
 * 2. MULTI-MODE CLOCK-IN / CLOCK-OUT (QR CAMERA, USB/MANUAL, ROLL-CALL)
 * ============================================================================ */
export async function recordEAttendanceEvent(payload: {
    identifier: string; // QR payload, admissionNumber, matricNumber, or studentId
    mode: "auto" | "in" | "out";
    source: "qr_camera" | "usb_manual" | "class_rollcall";
    lateCutoff?: string; // e.g. "08:00"
    location?: "gate" | "kiosk" | "office";
}) {
    try {
        const session = await auth();
        const loggedBy = session?.user?.id ? parseInt(session.user.id, 10) : null;

        const raw = payload.identifier.trim();
        if (!raw) return { success: false, error: "Please scan a QR code or enter an Admission Number." };

        // Resolve student from QR payload (`MINARET-ATT:<id>:...`), barcode, admissionNumber, or matricNumber
        let studentRow: any = null;
        const baseSelect = () =>
            db
                .select({
                    id: students.id,
                    userId: students.userId,
                    name: users.name,
                    admissionNumber: students.admissionNumber,
                    matricNumber: students.matricNumber,
                    barcode: students.barcode,
                    guardianName: students.guardianName,
                    guardianPhone: students.guardianPhone,
                    guardianEmail: students.guardianEmail,
                    groupName: studentGroups.name,
                    unitName: institutionalUnits.name,
                })
                .from(students)
                .innerJoin(users, eq(students.userId, users.id))
                .leftJoin(studentGroups, eq(students.groupId, studentGroups.id))
                .leftJoin(institutionalUnits, eq(students.unitId, institutionalUnits.id));

        if (raw.startsWith("MINARET-ATT:")) {
            const parts = raw.split(":");
            const parsedId = parseInt(parts[1], 10);
            if (Number.isFinite(parsedId)) {
                const [found] = await baseSelect().where(eq(students.id, parsedId)).limit(1);
                studentRow = found || null;
            }
        }

        if (!studentRow) {
            const [byBarcode] = await baseSelect().where(eq(students.barcode, raw)).limit(1);
            studentRow = byBarcode || null;
        }
        if (!studentRow) {
            const [byAdm] = await baseSelect().where(eq(students.admissionNumber, raw)).limit(1);
            studentRow = byAdm || null;
        }
        if (!studentRow) {
            const [byMatric] = await baseSelect().where(eq(students.matricNumber, raw)).limit(1);
            studentRow = byMatric || null;
        }

        if (!studentRow) {
            return { success: false, error: `No student found matching "${raw}".` };
        }

        const now = new Date();
        const { start, end } = getDayRange();

        const todayLogs = await db
            .select()
            .from(attendance)
            .where(
                and(
                    eq(attendance.userId, studentRow.userId),
                    gte(attendance.timestamp, start),
                    lte(attendance.timestamp, end)
                )
            )
            .orderBy(desc(attendance.timestamp));

        const latest = todayLogs[0] || null;
        const firstIn = [...todayLogs].reverse().find((l) => l.type === "in") || null;

        // Guard against accidental double-scan within 90 seconds in auto mode
        if (payload.mode === "auto" && latest?.timestamp) {
            const diffSec = (now.getTime() - new Date(latest.timestamp).getTime()) / 1000;
            if (diffSec < 90) {
                return {
                    success: false,
                    error: `${studentRow.name} was just clocked ${latest.type.toUpperCase()} ${Math.round(diffSec)}s ago. Please wait before scanning again.`,
                };
            }
        }

        // Determine IN vs OUT
        let eventType: "in" | "out";
        if (payload.mode === "in") {
            if (latest?.type === "in") {
                return {
                    success: false,
                    error: `${studentRow.name} is already Clocked In today (at ${formatTimeShort(new Date(latest.timestamp!))}).`,
                };
            }
            eventType = "in";
        } else if (payload.mode === "out") {
            if (!firstIn) {
                return {
                    success: false,
                    error: `${studentRow.name} has not Clocked In today yet.`,
                };
            }
            if (latest?.type === "out") {
                return {
                    success: false,
                    error: `${studentRow.name} already Clocked Out today (at ${formatTimeShort(new Date(latest.timestamp!))}).`,
                };
            }
            eventType = "out";
        } else {
            // Auto toggle: if not clocked in or last was out -> IN; if last was in -> OUT
            eventType = !latest || latest.type === "out" ? "in" : "out";
        }

        // Compute Late Arrival on Clock-In
        let isLate = false;
        if (eventType === "in") {
            const [cutH, cutM] = (payload.lateCutoff || "08:00").split(":").map((n) => parseInt(n, 10));
            const cutoffDate = new Date(now);
            cutoffDate.setHours(Number.isFinite(cutH) ? cutH : 8, Number.isFinite(cutM) ? cutM : 0, 0, 0);
            isLate = now > cutoffDate;
        }

        const duration =
            eventType === "out" && firstIn?.timestamp
                ? formatDuration(new Date(firstIn.timestamp), now)
                : undefined;

        const contextTag =
            payload.source === "qr_camera"
                ? "QR_Camera"
                : payload.source === "usb_manual"
                ? "USB_Manual"
                : "Class_RollCall";

        await db.insert(attendance).values({
            userId: studentRow.userId,
            type: eventType,
            category: "student",
            location: payload.location || (payload.source === "class_rollcall" ? "office" : "gate"),
            isLate,
            context: contextTag,
            loggedBy,
            timestamp: now,
        });

        // Instant Parent Notification
        const parentAlert = await notifyStudentParents({
            studentId: studentRow.id,
            studentName: studentRow.name || "Student",
            className: studentRow.groupName || "Class",
            schoolName: studentRow.unitName || "Minaret School",
            type: eventType,
            timestamp: now,
            isLate,
            duration,
            guardianName: studentRow.guardianName,
            guardianPhone: studentRow.guardianPhone,
            guardianEmail: studentRow.guardianEmail,
        });

        revalidatePath("/admin/e-attendance");
        revalidatePath("/student/e-attendance");

        return {
            success: true,
            event: {
                studentId: studentRow.id,
                studentName: studentRow.name,
                admissionNumber: studentRow.admissionNumber || studentRow.matricNumber,
                className: studentRow.groupName || "—",
                type: eventType,
                isLate,
                time: formatTimeShort(now),
                duration,
                source: contextTag,
                parentAlert,
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to record attendance" };
    }
}

export async function bulkClassRollCall(payload: {
    groupId: number;
    action: "in" | "out";
    studentIds?: number[];
    lateCutoff?: string;
}) {
    try {
        const allowed = await hasRole(["staff", "admin", "superadmin", "registrar", "ict_manager", "security"]);
        if (!allowed) return { success: false, error: "Unauthorized" };

        const targetStudents = await db
            .select({
                id: students.id,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
            })
            .from(students)
            .where(
                and(
                    eq(students.groupId, payload.groupId),
                    ...(payload.studentIds && payload.studentIds.length > 0
                        ? [inArray(students.id, payload.studentIds)]
                        : [])
                )
            );

        let recorded = 0;
        let skipped = 0;
        for (const s of targetStudents) {
            const identifier = s.admissionNumber || s.matricNumber || `MINARET-ATT:${s.id}`;
            const res = await recordEAttendanceEvent({
                identifier,
                mode: payload.action,
                source: "class_rollcall",
                lateCutoff: payload.lateCutoff,
                location: "office",
            });
            if (res.success) recorded++;
            else skipped++;
        }

        return { success: true, recorded, skipped };
    } catch (error: any) {
        return { success: false, error: error?.message || "Bulk roll-call failed" };
    }
}

/* ============================================================================
 * 3. DAILY, WEEKLY & MONTHLY ATTENDANCE ANALYTICS
 * ============================================================================ */
export async function getEAttendanceAnalytics(params: {
    period: "daily" | "weekly" | "monthly";
    date?: string; // YYYY-MM-DD
    unitId?: number;
    groupId?: number;
}) {
    try {
        const anchor = params.date ? new Date(`${params.date}T00:00:00`) : new Date();
        const end = new Date(anchor);
        end.setHours(23, 59, 59, 999);

        const start = new Date(anchor);
        start.setHours(0, 0, 0, 0);
        if (params.period === "weekly") {
            start.setDate(start.getDate() - 6);
        } else if (params.period === "monthly") {
            start.setDate(start.getDate() - 29);
        }

        // Load students matching Branch / Class filter
        const studentList = await db
            .select({
                id: students.id,
                userId: students.userId,
                name: users.name,
                admissionNumber: students.admissionNumber,
                matricNumber: students.matricNumber,
                barcode: students.barcode,
                unitId: students.unitId,
                unitName: institutionalUnits.name,
                groupId: students.groupId,
                groupName: studentGroups.name,
                guardianName: students.guardianName,
                guardianPhone: students.guardianPhone,
                guardianEmail: students.guardianEmail,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .leftJoin(institutionalUnits, eq(students.unitId, institutionalUnits.id))
            .leftJoin(studentGroups, eq(students.groupId, studentGroups.id))
            .where(
                and(
                    ...(params.unitId ? [eq(students.unitId, params.unitId)] : []),
                    ...(params.groupId ? [eq(students.groupId, params.groupId)] : [])
                )
            )
            .orderBy(asc(users.name));

        const userIds = studentList.map((s) => s.userId);
        const logs =
            userIds.length > 0
                ? await db
                      .select()
                      .from(attendance)
                      .where(
                          and(
                              inArray(attendance.userId, userIds),
                              gte(attendance.timestamp, start),
                              lte(attendance.timestamp, end)
                          )
                      )
                      .orderBy(asc(attendance.timestamp))
                : [];

        // Build per-day buckets for chart
        const dayMap = new Map<
            string,
            { date: string; presentUsers: Set<number>; lateUsers: Set<number>; outUsers: Set<number> }
        >();

        const cursor = new Date(start);
        while (cursor <= end) {
            const key = cursor.toISOString().slice(0, 10);
            dayMap.set(key, {
                date: key,
                presentUsers: new Set(),
                lateUsers: new Set(),
                outUsers: new Set(),
            });
            cursor.setDate(cursor.getDate() + 1);
        }

        // Pair in/out logs per user per day
        const userDayRecords = new Map<
            string,
            {
                userId: number;
                date: string;
                timeIn: Date | null;
                timeOut: Date | null;
                isLate: boolean;
                source: string;
            }
        >();

        for (const l of logs) {
            if (!l.timestamp) continue;
            const dt = new Date(l.timestamp);
            const dayKey = dt.toISOString().slice(0, 10);
            const bucket = dayMap.get(dayKey);
            if (bucket) {
                if (l.type === "in") {
                    bucket.presentUsers.add(l.userId);
                    if (l.isLate) bucket.lateUsers.add(l.userId);
                } else if (l.type === "out") {
                    bucket.outUsers.add(l.userId);
                }
            }

            const udk = `${l.userId}:${dayKey}`;
            if (!userDayRecords.has(udk)) {
                userDayRecords.set(udk, {
                    userId: l.userId,
                    date: dayKey,
                    timeIn: null,
                    timeOut: null,
                    isLate: false,
                    source: l.context || "General",
                });
            }
            const rec = userDayRecords.get(udk)!;
            if (l.type === "in" && !rec.timeIn) {
                rec.timeIn = dt;
                rec.isLate = Boolean(l.isLate);
                rec.source = l.context || rec.source;
            } else if (l.type === "out") {
                rec.timeOut = dt;
            }
        }

        const totalStudents = studentList.length;
        const chartSeries = Array.from(dayMap.values()).map((b) => {
            const present = b.presentUsers.size;
            const late = b.lateUsers.size;
            const absent = Math.max(0, totalStudents - present);
            return {
                date: b.date,
                label: b.date.slice(5), // MM-DD
                present,
                late,
                absent,
                clockedOut: b.outUsers.size,
            };
        });

        // Anchor-day register (for Daily view & roll-call status)
        const anchorKey = anchor.toISOString().slice(0, 10);
        const dailyRegister = studentList.map((st) => {
            const rec = userDayRecords.get(`${st.userId}:${anchorKey}`);
            const admNo = st.admissionNumber || st.matricNumber || `STU-${st.id}`;
            const qrPayload = buildQrCodeToken(st.id, admNo, st.barcode);

            // Count period attendance days for this student
            let daysPresent = 0;
            let daysLate = 0;
            for (const [k, v] of userDayRecords.entries()) {
                if (v.userId === st.userId && v.timeIn) {
                    daysPresent++;
                    if (v.isLate) daysLate++;
                }
            }

            const status = !rec?.timeIn
                ? "absent"
                : rec.timeOut
                ? "clocked_out"
                : rec.isLate
                ? "late"
                : "present";

            return {
                studentId: st.id,
                userId: st.userId,
                name: st.name || "Unknown",
                admissionNumber: admNo,
                qrPayload,
                unitName: st.unitName || "Minaret School",
                groupName: st.groupName || "Unassigned",
                guardianName: st.guardianName || "",
                guardianPhone: st.guardianPhone || "",
                guardianEmail: st.guardianEmail || "",
                timeIn: rec?.timeIn ? formatTimeShort(rec.timeIn) : null,
                timeOut: rec?.timeOut ? formatTimeShort(rec.timeOut) : null,
                duration:
                    rec?.timeIn && rec?.timeOut ? formatDuration(rec.timeIn, rec.timeOut) : null,
                isLate: Boolean(rec?.isLate),
                source: rec?.source || "—",
                status,
                daysPresentInPeriod: daysPresent,
                daysLateInPeriod: daysLate,
            };
        });

        const presentToday = dailyRegister.filter((r) => r.status !== "absent").length;
        const lateToday = dailyRegister.filter((r) => r.isLate).length;
        const clockedOutToday = dailyRegister.filter((r) => r.status === "clocked_out").length;
        const stillInSchool = dailyRegister.filter(
            (r) => r.status === "present" || r.status === "late"
        ).length;
        const absentToday = Math.max(0, totalStudents - presentToday);

        const totalPossibleStudentDays = totalStudents * Math.max(1, chartSeries.length);
        const totalPresentStudentDays = chartSeries.reduce((s, d) => s + d.present, 0);
        const attendanceRate =
            totalPossibleStudentDays > 0
                ? Math.round((totalPresentStudentDays / totalPossibleStudentDays) * 1000) / 10
                : 0;

        return {
            success: true,
            period: params.period,
            dateRange: {
                start: start.toISOString().slice(0, 10),
                end: end.toISOString().slice(0, 10),
            },
            summary: {
                totalStudents,
                presentToday,
                absentToday,
                lateToday,
                stillInSchool,
                clockedOutToday,
                attendanceRate,
            },
            chartSeries,
            register: dailyRegister,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load E-Attendance analytics" };
    }
}
