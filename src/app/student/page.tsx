import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/db/db";
import { eq, and, sql } from "drizzle-orm";
import {
    academicSessions,
    institutionalUnits,
    notifications,
    studentBills,
    studentGroups,
    students,
} from "@/db/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    ArrowUpRight,
    Award,
    Bell,
    BrainCircuit,
    Calendar,
    ClipboardList,
    FileText,
    GraduationCap,
    KeyRound,
    MessageSquare,
    Shield,
    Sparkles,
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

    if (userRole !== "student") {
        redirect("/dashboard");
    }

    // Run independent base queries in parallel for fast SSR
    const [studentRows, sessionRows, notifRows] = await Promise.all([
        db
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
            .limit(1),
        db
            .select({ id: academicSessions.id, name: academicSessions.name })
            .from(academicSessions)
            .where(eq(academicSessions.isCurrent, true))
            .limit(1),
        db
            .select({ c: sql<number>`COUNT(*)` })
            .from(notifications)
            .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
            .catch(() => [{ c: 0 }]),
    ]);

    const studentRow = studentRows[0];
    const activeSession = sessionRows[0];
    const unreadNotifCount = Number(notifRows?.[0]?.c || 0);

    // Parallel aggregate queries for bills & report card release status
    let totalOutstanding = 0;
    let totalBillsCount = 0;
    let paidBillsCount = 0;
    let reportCardReleased = false;

    if (studentRow?.id) {
        const [billAgg, pubCheck] = await Promise.all([
            db
                .select({
                    totalCount: sql<number>`COUNT(*)`,
                    paidCount: sql<number>`SUM(CASE WHEN ${studentBills.status} = 'paid' OR ${studentBills.amountPaid} >= ${studentBills.totalAmount} THEN 1 ELSE 0 END)`,
                    outstanding: sql<number>`COALESCE(SUM(GREATEST(0, COALESCE(${studentBills.totalAmount}, 0) - COALESCE(${studentBills.amountPaid}, 0))), 0)`,
                })
                .from(studentBills)
                .where(eq(studentBills.studentId, studentRow.id))
                .catch(() => []),
            studentRow.groupId && activeSession?.id
                ? db
                      .execute(
                          sql`SELECT is_visible_to_students FROM k12_result_publications WHERE group_id = ${studentRow.groupId} AND session_id = ${activeSession.id} AND is_visible_to_students = 1 LIMIT 1`
                      )
                      .catch(() => [[]])
                : Promise.resolve([[]]),
        ]);

        if (billAgg?.[0]) {
            totalBillsCount = Number(billAgg[0].totalCount || 0);
            paidBillsCount = Number(billAgg[0].paidCount || 0);
            totalOutstanding = Number(billAgg[0].outstanding || 0);
        }
        const pubRows = Array.isArray(pubCheck) ? (Array.isArray(pubCheck[0]) ? pubCheck[0] : pubCheck) : [];
        reportCardReleased = pubRows.length > 0;
    }

    const admissionNo = studentRow?.admissionNumber || studentRow?.matricNumber || "PENDING";
    const classArmLabel = formatClassLabel(studentRow?.groupName, studentRow?.currentLevel);
    const schoolBranch = studentRow?.unitName || "Minaret School";
    const sessionName = activeSession?.name || "2026/2027";
    const studentName = session.user.name || "Student";
    const initials = studentName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("");

    // Cards mirroring every Student left-sidebar menu item
    const menuCards = [
        {
            title: "Report Card",
            subtitle: "Academic Results & PDF",
            desc: "View your official terminal report card, subject grades, teacher & principal comments, and download PDF.",
            href: "/student/report-card",
            icon: Award,
            accent: "from-indigo-600 to-blue-600",
            ring: "hover:border-indigo-300 hover:shadow-indigo-100/80",
            badge: reportCardReleased ? "Released" : "Check Status",
            badgeClass: reportCardReleased
                ? "bg-indigo-100 text-indigo-700"
                : "bg-slate-100 text-slate-600",
        },
        {
            title: "School Fees & Receipts",
            subtitle: "Billing & Payments",
            desc: "View itemized school fee bills, pay securely online or via transfer, and download official bursary receipts.",
            href: "/student/fees",
            icon: Wallet,
            accent: "from-blue-600 to-sky-600",
            ring: "hover:border-blue-300 hover:shadow-blue-100/80",
            badge: totalOutstanding > 0 ? fmtNaira(totalOutstanding) : "Cleared",
            badgeClass:
                totalOutstanding > 0
                    ? "bg-rose-100 text-rose-700"
                    : "bg-blue-100 text-blue-700",
        },
        {
            title: "Assignments",
            subtitle: "Classwork & Homework",
            desc: "Access homework posted by your subject teachers, submit answers, and track graded feedback.",
            href: "/student/assignments",
            icon: FileText,
            accent: "from-sky-600 to-cyan-600",
            ring: "hover:border-sky-300 hover:shadow-sky-100/80",
            badge: "Active",
            badgeClass: "bg-sky-100 text-sky-700",
        },
        {
            title: "CBT & Quizzes",
            subtitle: "Online Assessments",
            desc: "Take computer-based tests, timed objective quizzes, and interactive practice assessments.",
            href: "/student/cbt",
            icon: BrainCircuit,
            accent: "from-violet-600 to-indigo-600",
            ring: "hover:border-violet-300 hover:shadow-violet-100/80",
            badge: "Exam Hall",
            badgeClass: "bg-violet-100 text-violet-700",
        },
        {
            title: "E-Attendance & QR Pass",
            subtitle: "Daily Gate & Class Log",
            desc: "Check your daily attendance record, punctuality summary, and personal QR pass.",
            href: "/student/e-attendance",
            icon: ClipboardList,
            accent: "from-blue-700 to-indigo-700",
            ring: "hover:border-blue-300 hover:shadow-blue-100/80",
            badge: "QR Pass",
            badgeClass: "bg-blue-100 text-blue-700",
        },
        {
            title: "Weekly Timetable",
            subtitle: "Class Schedule",
            desc: "View your daily subject periods, lesson times, and assigned subject teachers.",
            href: "/student/timetable",
            icon: Calendar,
            accent: "from-indigo-500 to-purple-600",
            ring: "hover:border-indigo-300 hover:shadow-indigo-100/80",
            badge: classArmLabel,
            badgeClass: "bg-indigo-50 text-indigo-700",
        },
        {
            title: "Digital ID Card",
            subtitle: "Official School Identity",
            desc: "Preview and print your official digital student identity card with admission number.",
            href: "/student/id-card",
            icon: Shield,
            accent: "from-slate-700 to-slate-900",
            ring: "hover:border-slate-300 hover:shadow-slate-200/80",
            badge: "Official ID",
            badgeClass: "bg-slate-100 text-slate-700",
        },
        {
            title: "Complaint Box",
            subtitle: "Student Support Desk",
            desc: "Send a question or message directly to School Administration and track responses.",
            href: "/complaints",
            icon: MessageSquare,
            accent: "from-rose-600 to-pink-600",
            ring: "hover:border-rose-300 hover:shadow-rose-100/80",
            badge: "Help Desk",
            badgeClass: "bg-rose-100 text-rose-700",
        },
        {
            title: "Notifications",
            subtitle: "Announcements & Alerts",
            desc: "Read school announcements, result release alerts, fee updates, and teacher notices.",
            href: "/notifications",
            icon: Bell,
            accent: "from-amber-500 to-orange-600",
            ring: "hover:border-amber-300 hover:shadow-amber-100/80",
            badge: unreadNotifCount > 0 ? `${unreadNotifCount} Unread` : "All Read",
            badgeClass:
                unreadNotifCount > 0
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600",
        },
        {
            title: "Username & Password",
            subtitle: "Account Security",
            desc: "Manage your login credentials and update your student portal password anytime.",
            href: "/account",
            icon: KeyRound,
            accent: "from-blue-800 to-slate-800",
            ring: "hover:border-blue-300 hover:shadow-blue-100/80",
            badge: "Security",
            badgeClass: "bg-slate-100 text-slate-700",
        },
        {
            title: "My Profile & Settings",
            subtitle: "Personal Biodata",
            desc: "View and update your profile photo, contact details, and personal student information.",
            href: "/profile",
            icon: User,
            accent: "from-indigo-700 to-blue-800",
            ring: "hover:border-indigo-300 hover:shadow-indigo-100/80",
            badge: "Profile",
            badgeClass: "bg-indigo-100 text-indigo-700",
        },
    ];

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
            {/* Hero Welcome Banner */}
            <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 text-white p-6 sm:p-8 shadow-xl relative overflow-hidden">
                <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
                <div className="absolute -left-16 -bottom-16 w-56 h-56 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
                    <div className="flex items-center gap-4 sm:gap-5">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white/25 bg-white/10 backdrop-blur-sm flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
                            {studentRow?.imageUrl ? (
                                <img src={studentRow.imageUrl} alt={studentName} className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-2xl font-black text-sky-200">{initials || <GraduationCap className="w-9 h-9" />}</span>
                            )}
                        </div>
                        <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 text-sky-200 text-[11px] font-bold uppercase tracking-wider">
                                <Sparkles className="w-3 h-3" />
                                {schoolBranch} · {sessionName}
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                                Welcome back, {studentName}
                            </h1>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-blue-100/90">
                                <span>
                                    Admission No: <strong className="font-mono text-white">{admissionNo}</strong>
                                </span>
                                <span className="hidden sm:inline text-white/30">•</span>
                                <span>
                                    Class Arm: <strong className="text-white">{classArmLabel}</strong>
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {reportCardReleased && (
                            <Link
                                href="/student/report-card"
                                className="inline-flex items-center gap-2 rounded-xl bg-white text-blue-950 hover:bg-blue-50 px-4 py-2.5 text-xs sm:text-sm font-extrabold shadow-md transition-all"
                            >
                                <Award className="w-4 h-4 text-indigo-600" />
                                Open My Report Card
                                <ArrowUpRight className="w-4 h-4" />
                            </Link>
                        )}
                        <PushSubscriptionToggle />
                    </div>
                </div>
            </div>

            {/* 4 Crisp KPI Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="rounded-2xl border-slate-200/90 bg-white shadow-xs">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Class &amp; Arm</p>
                            <p className="text-lg font-black text-slate-900 mt-0.5">{classArmLabel}</p>
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">{admissionNo}</p>
                        </div>
                        <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <GraduationCap className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Link href="/student/report-card" className="block group">
                    <Card className="rounded-2xl border-slate-200/90 bg-white shadow-xs group-hover:border-indigo-300 group-hover:shadow-md transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Term Report Card</p>
                                <p className="text-lg font-black text-slate-900 mt-0.5">
                                    {reportCardReleased ? "Available Now" : "Pending Release"}
                                </p>
                                <p className="text-[11px] text-indigo-600 font-bold mt-0.5">View &amp; Print PDF →</p>
                            </div>
                            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                <Award className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>

                <Link href="/student/fees" className="block group">
                    <Card className="rounded-2xl border-slate-200/90 bg-white shadow-xs group-hover:border-blue-300 group-hover:shadow-md transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">School Fees</p>
                                <p className={`text-lg font-black mt-0.5 ${totalOutstanding > 0 ? "text-rose-700" : "text-blue-700"}`}>
                                    {fmtNaira(totalOutstanding)}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    {totalBillsCount === 0
                                        ? "No bills issued yet"
                                        : `${paidBillsCount}/${totalBillsCount} bill(s) settled`}
                                </p>
                            </div>
                            <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
                                <Wallet className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>

                <Link href="/notifications" className="block group">
                    <Card className="rounded-2xl border-slate-200/90 bg-white shadow-xs group-hover:border-amber-300 group-hover:shadow-md transition-all h-full">
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Notifications</p>
                                <p className="text-lg font-black text-slate-900 mt-0.5">{unreadNotifCount} Unread</p>
                                <p className="text-[11px] text-amber-700 font-bold mt-0.5">Open Inbox →</p>
                            </div>
                            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                <Bell className="w-5 h-5" />
                            </div>
                        </CardContent>
                    </Card>
                </Link>
            </div>

            {studentRow?.isFinanciallyLocked && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm text-rose-900 font-semibold">
                        Your account currently has a financial hold due to unpaid school fees. Please settle your bill to restore full access.
                    </p>
                    <Link
                        href="/student/fees"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shrink-0"
                    >
                        Pay School Fees <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            )}

            {/* Quick Access Menu Cards (1-to-1 with Left Sidebar Menu) */}
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                            Quick Access Menu
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500">
                            Select any module below to jump straight into your classes, results, fees, and portal tools.
                        </p>
                    </div>
                    <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold w-fit">
                        {sessionName} Academic Session
                    </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {menuCards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <Link
                                key={card.title}
                                href={card.href}
                                className={`group relative rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex flex-col justify-between gap-4 ${card.ring}`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div
                                        className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${card.accent} text-white flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform`}
                                    >
                                        <Icon className="w-6 h-6" />
                                    </div>
                                    <span
                                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${card.badgeClass}`}
                                    >
                                        {card.badge}
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-base font-black text-slate-900 group-hover:text-indigo-700 transition-colors">
                                            {card.title}
                                        </h3>
                                        <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                                    </div>
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                        {card.subtitle}
                                    </p>
                                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                                        {card.desc}
                                    </p>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
