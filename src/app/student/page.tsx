import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/db/db";
import { eq, and, desc, sql } from "drizzle-orm";
import {
    academicSessions,
    institutionalUnits,
    notifications,
    studentBills,
    studentGroups,
    students,
} from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    ArrowRight,
    Award,
    Bell,
    BrainCircuit,
    Calendar,
    ClipboardList,
    FileText,
    GraduationCap,
    MessageSquare,
    Shield,
    User,
    Wallet,
} from "lucide-react";
import { PushSubscriptionToggle } from "@/components/notifications/PushSubscriptionToggle";

export const dynamic = "force-dynamic";

function formatClassLabel(groupName?: string | null, level?: number | null): string {
    if (groupName && groupName.trim()) return groupName.trim();
    const lv = Number(level || 0);
    if (lv >= 7 && lv <= 9) return `JSS ${lv - 6}`;
    if (lv >= 10 && lv <= 12) return `SSS ${lv - 9}`;
    if (lv >= 1 && lv <= 6) return `Primary ${lv}`;
    return "Assigned Class Pending";
}

function fmtNaira(n: number): string {
    return `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function StudentDashboard() {
    const session = await auth();
    if (!session?.user) {
        redirect("/login");
    }

    const userRole = String((session.user as any).role || "").toLowerCase();
    const userId = Number((session.user as any).id || 0);

    // Non-students should go to their own role dashboard
    if (userRole !== "student") {
        redirect("/dashboard");
    }

    const [studentRow] = await db
        .select({
            id: students.id,
            admissionNumber: students.admissionNumber,
            matricNumber: students.matricNumber,
            currentLevel: students.currentLevel,
            groupId: students.groupId,
            unitId: students.unitId,
            imageUrl: students.imageUrl,
            isFinanciallyLocked: students.isFinanciallyLocked,
            groupName: studentGroups.name,
            unitName: institutionalUnits.name,
        })
        .from(students)
        .leftJoin(studentGroups, eq(students.groupId, studentGroups.id))
        .leftJoin(institutionalUnits, eq(students.unitId, institutionalUnits.id))
        .where(eq(students.userId, userId))
        .limit(1);

    const [activeSession] = await db
        .select({ id: academicSessions.id, name: academicSessions.name })
        .from(academicSessions)
        .where(eq(academicSessions.isCurrent, true))
        .limit(1);

    let totalOutstanding = 0;
    let totalBillsCount = 0;
    let paidBillsCount = 0;

    if (studentRow?.id) {
        const bills = await db
            .select({
                totalAmount: studentBills.totalAmount,
                amountPaid: studentBills.amountPaid,
                status: studentBills.status,
            })
            .from(studentBills)
            .where(eq(studentBills.studentId, studentRow.id))
            .orderBy(desc(studentBills.id));

        totalBillsCount = bills.length;
        for (const b of bills) {
            const tot = Number(b.totalAmount || 0);
            const paid = Number(b.amountPaid || 0);
            totalOutstanding += Math.max(0, tot - paid);
            if (b.status === "paid" || paid >= tot) paidBillsCount++;
        }
    }

    let unreadNotifCount = 0;
    try {
        const [cnt] = await db
            .select({ c: sql<number>`COUNT(*)` })
            .from(notifications)
            .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
        unreadNotifCount = Number(cnt?.c || 0);
    } catch {
        // non-blocking
    }

    const admissionNo = studentRow?.admissionNumber || studentRow?.matricNumber || "PENDING";
    const classArmLabel = formatClassLabel(studentRow?.groupName, studentRow?.currentLevel);
    const schoolBranch = studentRow?.unitName || "Minaret Comprehensive High School";
    const sessionName = activeSession?.name || "2026/2027";
    const studentName = session.user.name || "Student";

    const quickModules = [
        {
            title: "My Term Report Card",
            desc: "View and download your official term results when released by the school.",
            href: "/student/report-card",
            icon: Award,
            tint: "bg-amber-50 text-amber-700 border-amber-200 hover:border-amber-400",
            iconBg: "bg-amber-600 text-white",
        },
        {
            title: "School Fees & Receipts",
            desc: "View itemized school bills, pay via Paystack/Remita/Flutterwave/OPay or Direct Transfer & print receipts.",
            href: "/student/fees",
            icon: Wallet,
            tint: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-400",
            iconBg: "bg-emerald-600 text-white",
        },
        {
            title: "Assignments",
            desc: "View homework posted by your subject teachers and submit your answers.",
            href: "/student/assignments",
            icon: FileText,
            tint: "bg-blue-50 text-blue-700 border-blue-200 hover:border-blue-400",
            iconBg: "bg-blue-600 text-white",
        },
        {
            title: "CBT & Quizzes",
            desc: "Take online tests, objective quizzes, and practice exercises.",
            href: "/student/cbt",
            icon: BrainCircuit,
            tint: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:border-indigo-400",
            iconBg: "bg-indigo-600 text-white",
        },
        {
            title: "Weekly Timetable",
            desc: "Check your daily class periods and subject schedule.",
            href: "/student/timetable",
            icon: Calendar,
            tint: "bg-sky-50 text-sky-700 border-sky-200 hover:border-sky-400",
            iconBg: "bg-sky-600 text-white",
        },
        {
            title: "E-Attendance & QR Pass",
            desc: "View your school attendance record and personal QR gate pass.",
            href: "/student/e-attendance",
            icon: ClipboardList,
            tint: "bg-teal-50 text-teal-700 border-teal-200 hover:border-teal-400",
            iconBg: "bg-teal-600 text-white",
        },
        {
            title: "Notifications",
            desc: "Read school announcements, bill alerts, and result release updates.",
            href: "/notifications",
            icon: Bell,
            tint: "bg-violet-50 text-violet-700 border-violet-200 hover:border-violet-400",
            iconBg: "bg-violet-600 text-white",
        },
        {
            title: "Complaint / Help Box",
            desc: "Send a message or complaint directly to School Administration and track replies.",
            href: "/complaints",
            icon: MessageSquare,
            tint: "bg-rose-50 text-rose-700 border-rose-200 hover:border-rose-400",
            iconBg: "bg-rose-600 text-white",
        },
        {
            title: "Digital Student ID Card",
            desc: "View and print your official student identification card.",
            href: "/student/id-card",
            icon: Shield,
            tint: "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400",
            iconBg: "bg-slate-700 text-white",
        },
        {
            title: "My Profile & Password",
            desc: "Update your personal details and change your portal password.",
            href: "/profile",
            icon: User,
            tint: "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400",
            iconBg: "bg-blue-800 text-white",
        },
    ];

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
            {/* Clean Student Welcome Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-800 text-white p-6 sm:p-8 shadow-xl relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white/30 bg-white/15 flex items-center justify-center overflow-hidden shrink-0">
                            {studentRow?.imageUrl ? (
                                <img src={studentRow.imageUrl} alt={studentName} className="w-full h-full object-cover" />
                            ) : (
                                <GraduationCap className="w-9 h-9 text-sky-200" />
                            )}
                        </div>
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/15 text-sky-200 text-[11px] font-bold uppercase tracking-wider">
                                {schoolBranch} · {sessionName}
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                                Welcome, {studentName}
                            </h1>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-blue-100">
                                <span>
                                    Admission No: <strong className="font-mono text-white">{admissionNo}</strong>
                                </span>
                                <span>
                                    Class / Class Arm: <strong className="text-white">{classArmLabel}</strong>
                                </span>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <PushSubscriptionToggle />
                    </div>
                </div>
            </div>

            {/* 4 Clean Student KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="rounded-2xl border-slate-200 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Class &amp; Arm</div>
                            <div className="text-lg font-extrabold text-slate-900 mt-0.5">{classArmLabel}</div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">{admissionNo}</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                            <GraduationCap className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Link href="/student/fees" className="block">
                    <Card className="rounded-2xl border-slate-200 shadow-sm hover:border-emerald-300 transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">School Fees Balance</div>
                                <div className={`text-lg font-extrabold mt-0.5 ${totalOutstanding > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                                    {fmtNaira(totalOutstanding)}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                    {totalBillsCount === 0
                                        ? "No bills issued yet"
                                        : `${paidBillsCount}/${totalBillsCount} bill(s) settled`}
                                </div>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                                <Wallet className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>

                <Link href="/student/report-card" className="block">
                    <Card className="rounded-2xl border-slate-200 shadow-sm hover:border-amber-300 transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Report Card</div>
                                <div className="text-lg font-extrabold text-slate-900 mt-0.5">Term Results</div>
                                <div className="text-[11px] text-amber-700 font-semibold mt-0.5">View &amp; Download PDF →</div>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                                <Award className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>

                <Link href="/notifications" className="block">
                    <Card className="rounded-2xl border-slate-200 shadow-sm hover:border-violet-300 transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Notifications</div>
                                <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                                    {unreadNotifCount} Unread
                                </div>
                                <div className="text-[11px] text-violet-700 font-semibold mt-0.5">View Inbox →</div>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
                                <Bell className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>
            </div>

            {studentRow?.isFinanciallyLocked && (
                <Card className="rounded-2xl border-rose-300 bg-rose-50">
                    <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs sm:text-sm text-rose-900 font-semibold">
                            Your account currently has a financial hold due to unpaid school fees. Please settle your school bill to restore full access.
                        </div>
                        <Link
                            href="/student/fees"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shrink-0"
                        >
                            Pay School Fees <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </CardContent>
                </Card>
            )}

            {/* Student Modules Grid */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-base font-extrabold text-slate-900">Student Portal Modules</CardTitle>
                            <CardDescription className="text-xs">
                                Everything you need for your classes, assignments, CBT tests, fees, and results.
                            </CardDescription>
                        </div>
                        <Badge className="bg-blue-100 text-blue-800">{sessionName}</Badge>
                    </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {quickModules.map((mod) => {
                        const Icon = mod.icon;
                        return (
                            <Link
                                key={mod.title}
                                href={mod.href}
                                className={`group rounded-2xl border p-4 transition-all hover:shadow-md flex items-start gap-3.5 ${mod.tint}`}
                            >
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${mod.iconBg}`}>
                                    <Icon className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="font-extrabold text-sm text-slate-900 group-hover:text-blue-800 flex items-center justify-between gap-2">
                                        <span>{mod.title}</span>
                                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0 transition-transform group-hover:translate-x-0.5" />
                                    </div>
                                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{mod.desc}</p>
                                </div>
                            </Link>
                        );
                    })}
                </CardContent>
            </Card>
        </div>
    );
}
