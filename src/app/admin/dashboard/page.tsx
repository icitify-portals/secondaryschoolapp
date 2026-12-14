import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
    Users,
    BookOpen,
    GraduationCap,
    AlertCircle,
    UserCheck,
    Shield,
    Brain,
    Wallet,
    Calendar,
    Settings2,
    ClipboardList,
    BookMarked,
    Activity,
    Building2,
    Layers,
    FileSpreadsheet,
    FileText,
    Bell,
    QrCode,
    Award,
    UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { db } from "@/db/db";
import {
    users,
    courses,
    students,
    studentGroups,
    staffProfiles,
    academicSessions,
    institutionalUnits,
    studentBills,
    notifications,
} from "@/db/schema";
import { count, eq, desc, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redis } from "@/lib/redis";
import ActiveStudentsModal from "./_components/ActiveStudentsModal";

export const dynamic = "force-dynamic";

// Short in-memory fallback cache (30s) on top of Redis (45s) so repeated clicks
// on Admin Dashboard avoid running 11 live aggregate SQL queries every time.
const adminDashMemCache = new Map<string, { data: any; expiresAt: number }>();

export default async function AdminDashboardPage() {
    const cookieStore = await cookies();
    const activeUnitIdStr = cookieStore.get("activeUnitId")?.value;
    const activeUnitId = activeUnitIdStr ? Number(activeUnitIdStr) : null;

    let activeBranchName = "Minaret School";
    let activeBranchSection = "Secondary School";
    let isSecondaryOnly = true;
    let activeAcademicSession: any = null;

    let totalStudents = 0;
    let totalTeachers = 0;
    let totalClassArms = 0;
    let totalSubjects = 0;
    let totalBranches = 0;
    let totalParents = 0;
    let totalCollectedNgn = 0;
    let pendingBillsCount = 0;
    let classArmBreakdown: { programme: string; student_count: number }[] = [];
    let branchSummary: { id: number; name: string; code: string; type: string; studentCount: number; classCount: number }[] = [];
    let recentNotifs: { id: number; title: string; message: string; type: string; createdAt: Date | null }[] = [];

    const cacheKey = `cache:admin_dashboard:${activeUnitId || "all"}`;
    try {
        let cachedPayload: any = null;
        const memHit = adminDashMemCache.get(cacheKey);
        if (memHit && Date.now() < memHit.expiresAt) {
            cachedPayload = memHit.data;
        } else {
            try {
                const raw = await redis.get(cacheKey);
                if (raw) {
                    cachedPayload = JSON.parse(raw);
                    adminDashMemCache.set(cacheKey, { data: cachedPayload, expiresAt: Date.now() + 30_000 });
                }
            } catch {
                // Redis unavailable — fall through to DB
            }
        }

        if (cachedPayload) {
            activeBranchName = cachedPayload.activeBranchName;
            activeBranchSection = cachedPayload.activeBranchSection;
            isSecondaryOnly = cachedPayload.isSecondaryOnly;
            activeAcademicSession = cachedPayload.activeAcademicSession;
            totalStudents = cachedPayload.totalStudents;
            totalTeachers = cachedPayload.totalTeachers;
            totalClassArms = cachedPayload.totalClassArms;
            totalSubjects = cachedPayload.totalSubjects;
            totalBranches = cachedPayload.totalBranches;
            totalParents = cachedPayload.totalParents;
            totalCollectedNgn = cachedPayload.totalCollectedNgn;
            pendingBillsCount = cachedPayload.pendingBillsCount;
            classArmBreakdown = cachedPayload.classArmBreakdown || [];
            branchSummary = cachedPayload.branchSummary || [];
            recentNotifs = (cachedPayload.recentNotifs || []).map((n: any) => ({
                ...n,
                createdAt: n.createdAt ? new Date(n.createdAt) : null,
            }));
        } else {
        const [
            sessionRows,
            allUnits,
            studentCountRows,
            teacherCountRows,
            classCountRows,
            subjectCountRows,
            parentCountRows,
            bursaryRows,
            breakdownRaw,
            branchStatsRaw,
            notifRows,
        ] = await Promise.all([
            db.select().from(academicSessions).where(eq(academicSessions.isCurrent, true)).limit(1),
            db.select().from(institutionalUnits).where(eq(institutionalUnits.isActive, true)),
            activeUnitId
                ? db.select({ value: count() }).from(students).where(eq(students.unitId, activeUnitId))
                : db.select({ value: count() }).from(students),
            db.select({ value: count() }).from(staffProfiles),
            activeUnitId
                ? db.select({ value: count() }).from(studentGroups).where(eq(studentGroups.unitId, activeUnitId))
                : db.select({ value: count() }).from(studentGroups),
            db.select({ code: courses.code }).from(courses),
            db.select({ value: count() }).from(users).where(eq(users.role, "parent" as any)),
            db.execute(sql`
                SELECT
                    COALESCE(SUM(amount_paid), 0) AS total_collected,
                    SUM(CASE WHEN status IN ('unpaid', 'partial') THEN 1 ELSE 0 END) AS pending_bills
                FROM student_bills
            `),
            activeUnitId
                ? db.execute(sql`
                    SELECT COALESCE(sg.name, 'Unassigned') AS programme, COUNT(s.id) AS student_count
                    FROM students s
                    LEFT JOIN student_groups sg ON s.group_id = sg.id
                    WHERE s.unit_id = ${activeUnitId}
                    GROUP BY sg.id, sg.name
                    ORDER BY COALESCE(sg.level, 999) ASC, sg.name ASC
                `)
                : db.execute(sql`
                    SELECT COALESCE(sg.name, 'Unassigned') AS programme, COUNT(s.id) AS student_count
                    FROM students s
                    LEFT JOIN student_groups sg ON s.group_id = sg.id
                    GROUP BY sg.id, sg.name
                    ORDER BY COALESCE(sg.level, 999) ASC, sg.name ASC
                `),
            db.execute(sql`
                SELECT
                    iu.id,
                    iu.name,
                    iu.code,
                    iu.type,
                    (SELECT COUNT(*) FROM students s WHERE s.unit_id = iu.id) AS student_count,
                    (SELECT COUNT(*) FROM student_groups sg WHERE sg.unit_id = iu.id) AS class_count
                FROM institutional_units iu
                WHERE iu.is_active = 1
                ORDER BY iu.id ASC
            `),
            db
                .select({
                    id: notifications.id,
                    title: notifications.title,
                    message: notifications.message,
                    type: notifications.type,
                    createdAt: notifications.createdAt,
                })
                .from(notifications)
                .orderBy(desc(notifications.createdAt))
                .limit(6),
        ]);

        activeAcademicSession = sessionRows[0] || null;
        totalBranches = allUnits.length;

        if (activeUnitId) {
            const matched = allUnits.find((u) => u.id === activeUnitId);
            if (matched) {
                activeBranchName = matched.name;
                activeBranchSection = matched.type || "School Branch";
                isSecondaryOnly = `${matched.type || ""} ${matched.name || ""}`.toLowerCase().includes("secondary");
            }
        } else {
            isSecondaryOnly = true;
        }

        totalStudents = Number(studentCountRows[0]?.value || 0);
        totalTeachers = Number(teacherCountRows[0]?.value || 0);
        totalClassArms = Number(classCountRows[0]?.value || 0);
        const allCourseCodes = (subjectCountRows as { code: string }[]) || [];
        totalSubjects = isSecondaryOnly
            ? allCourseCodes.filter((c) => {
                  const u = String(c.code || "").toUpperCase();
                  return !u.includes("-PRY") && !u.includes("-NUR");
              }).length
            : allCourseCodes.filter((c) => {
                  const u = String(c.code || "").toUpperCase();
                  return u.includes("-PRY") || u.includes("-NUR");
              }).length;
        totalParents = Number(parentCountRows[0]?.value || 0);

        const bursaryRow = (bursaryRows[0] as any[])?.[0];
        totalCollectedNgn = Number(bursaryRow?.total_collected || 0);
        pendingBillsCount = Number(bursaryRow?.pending_bills || 0);

        classArmBreakdown = ((breakdownRaw[0] as any[]) || []).map((r) => ({
            programme: String(r.programme || "Unassigned"),
            student_count: Number(r.student_count || 0),
        }));

        branchSummary = ((branchStatsRaw[0] as any[]) || []).map((r) => ({
            id: Number(r.id),
            name: String(r.name),
            code: String(r.code),
            type: String(r.type || "School Branch"),
            studentCount: Number(r.student_count || 0),
            classCount: Number(r.class_count || 0),
        }));

        recentNotifs = notifRows as any[];

        const toCache = {
            activeBranchName,
            activeBranchSection,
            isSecondaryOnly,
            activeAcademicSession,
            totalStudents,
            totalTeachers,
            totalClassArms,
            totalSubjects,
            totalBranches,
            totalParents,
            totalCollectedNgn,
            pendingBillsCount,
            classArmBreakdown,
            branchSummary,
            recentNotifs,
        };
        adminDashMemCache.set(cacheKey, { data: toCache, expiresAt: Date.now() + 30_000 });
        try {
            await redis.set(cacheKey, JSON.stringify(toCache), "EX", 45);
        } catch {
            // Non-blocking
        }
        }
    } catch (error) {
        console.error("Admin dashboard stats fetch error:", error);
    }

    const adminStats = [
        {
            name: "Total Students",
            subtitle: "Click for Class Arm breakdown",
            value: totalStudents.toLocaleString(),
            icon: Users,
            bg: "bg-gradient-to-br from-blue-600 to-indigo-600",
            href: "/admin/k12/setup",
            modal: true,
        },
        {
            name: "Teaching Staff",
            subtitle: "Subject & Class Teachers",
            value: totalTeachers.toLocaleString(),
            icon: UserCheck,
            bg: "bg-gradient-to-br from-emerald-500 to-teal-600",
            href: "/admin/k12/setup",
        },
        {
            name: "Class Arms",
            subtitle: isSecondaryOnly ? "JSS 1–3 & SSS 1–3 Arms" : "Nursery & Primary Arms",
            value: totalClassArms.toLocaleString(),
            icon: Layers,
            bg: "bg-gradient-to-br from-indigo-500 to-violet-600",
            href: "/admin/k12/setup",
        },
        {
            name: isSecondaryOnly ? "Secondary Subjects" : "Nursery/Primary Subjects",
            subtitle: isSecondaryOnly ? "JSS & SSS Curriculum" : "Nursery & Primary Curriculum",
            value: totalSubjects.toLocaleString(),
            icon: BookOpen,
            bg: "bg-gradient-to-br from-sky-500 to-blue-600",
            href: "/admin/k12/setup",
        },
        {
            name: "School Branches",
            subtitle: "Minaret & Arafat Campuses",
            value: totalBranches.toLocaleString(),
            icon: Building2,
            bg: "bg-gradient-to-br from-cyan-600 to-blue-700",
            href: "/admin/settings/units",
        },
        {
            name: "Parents / Guardians",
            subtitle: "Linked Portal Accounts",
            value: totalParents.toLocaleString(),
            icon: GraduationCap,
            bg: "bg-gradient-to-br from-amber-500 to-orange-600",
            href: "/admin/users",
        },
        {
            name: "Fees Collected",
            subtitle: `${pendingBillsCount.toLocaleString()} open bill(s)`,
            value: `₦${totalCollectedNgn.toLocaleString()}`,
            icon: Wallet,
            bg: "bg-gradient-to-br from-emerald-600 to-green-700",
            href: "/admin/k12/bursary",
            colSpan: "sm:col-span-2",
        },
    ];

    const managementTools = [
        {
            title: "School Setup & Classes",
            desc: "Students, Teachers, Subjects & Class Arms",
            href: "/admin/k12/setup",
            icon: Layers,
            color: "bg-blue-600",
        },
        {
            title: "Staff & Subjects List",
            desc: "All Teachers, Login IDs & Assigned Subjects",
            href: "/admin/k12/staff-directory",
            icon: UserCheck,
            color: "bg-indigo-600",
        },
        {
            title: "Students Directory",
            desc: "Copy Usernames, QR Passes, Locks & Class Arms",
            href: "/admin/k12/students-directory",
            icon: Users,
            color: "bg-sky-600",
        },
        {
            title: "All Users Hub",
            desc: "Tabs for Teachers, Students, Admins & Others",
            href: "/admin/k12/users-hub",
            icon: Shield,
            color: "bg-slate-800",
        },
        {
            title: "Branch Settings & Deadlines",
            desc: "Logos, Term Dates & Recording Deadlines",
            href: "/admin/settings/units",
            icon: Building2,
            color: "bg-indigo-600",
        },
        {
            title: "Bursary & School Fees",
            desc: "Billing, Receipts, Discounts, Payroll & Gateways",
            href: "/admin/k12/bursary",
            icon: Wallet,
            color: "bg-emerald-600",
        },
        {
            title: "Edit Result",
            desc: "Review & Edit Subject Teacher Records Class by Class",
            href: "/admin/k12/edit-result",
            icon: ClipboardList,
            color: "bg-blue-700",
        },
        {
            title: "View Result (PDF)",
            desc: "Convert to Locked PDF, Print & Toggle Student Display",
            href: "/admin/k12/view-result",
            icon: FileText,
            color: "bg-emerald-700",
        },
        {
            title: "Master Broadsheet",
            desc: "A1–F9 Analytics, PDF/Excel & Promotions",
            href: "/admin/k12/broadsheet",
            icon: FileSpreadsheet,
            color: "bg-violet-600",
        },
        {
            title: "Report Cards & Dossiers",
            desc: "Termly Report Sheets & Custom Templates",
            href: "/admin/k12/reports",
            icon: FileText,
            color: "bg-sky-600",
        },
        {
            title: "Digital C.A. Sheet",
            desc: "Subject Scores & Affective Domain Marks",
            href: "/staff/ca-sheet",
            icon: ClipboardList,
            color: "bg-cyan-600",
        },
        {
            title: "E-Attendance (QR)",
            desc: "Live Clock-In/Out Scanner & Parent Alerts",
            href: "/admin/e-attendance",
            icon: QrCode,
            color: "bg-teal-600",
        },
        {
            title: "Notification Center",
            desc: "In-App Alerts & School-Wide Broadcasts",
            href: "/notifications",
            icon: Bell,
            color: "bg-amber-600",
        },
        {
            title: "Complaint Box",
            desc: "Review & Reply to Teacher & Student Complaints",
            href: "/complaints",
            icon: AlertCircle,
            color: "bg-rose-600",
        },
        {
            title: "CBT & Quizzes",
            desc: "Online Tests & Automated Grading",
            href: "/admin/cbt",
            icon: Brain,
            color: "bg-purple-600",
        },
        {
            title: "Admissions Desk",
            desc: "New Pupil Applications & Screening",
            href: "/admin/admission",
            icon: UserPlus,
            color: "bg-rose-600",
        },
        {
            title: "User Management",
            desc: "Manage Staff, Students, Parents & Bulk Import",
            href: "/admin/users",
            icon: Users,
            color: "bg-slate-700",
        },
        {
            title: "Timetable & Calendar",
            desc: "Class Timetables & Academic Sessions",
            href: "/admin/academics/timetable",
            icon: Calendar,
            color: "bg-orange-500",
        },
        {
            title: "Grading & Honours",
            desc: "Primary & Secondary WAEC A1–F9 Scales",
            href: "/admin/settings/grading",
            icon: Award,
            color: "bg-blue-700",
        },
        {
            title: "RBAC Permissions",
            desc: "Roles & Staff Access Control",
            href: "/admin/rbac",
            icon: Shield,
            color: "bg-slate-900",
        },
        {
            title: "Portal Settings",
            desc: "General Site & Security Configuration",
            href: "/admin/settings/portal",
            icon: Settings2,
            color: "bg-slate-600",
        },
        {
            title: "Subject Manager",
            desc: "Manage Primary & Secondary Subjects",
            href: "/admin/courses",
            icon: BookMarked,
            color: "bg-indigo-500",
        },
    ];

    return (
        <div className="p-4 md:p-6 max-w-[1600px] w-full mx-auto space-y-6">
            {!activeAcademicSession && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-4 text-rose-700 shadow-sm">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <div>
                        <p className="font-black uppercase text-xs tracking-widest">
                            System Notice: No Active Academic Session
                        </p>
                        <p className="text-sm font-medium">
                            Please set the current academic session in{" "}
                            <Link href="/admin/settings/portal" className="underline font-black">
                                Portal Settings
                            </Link>
                            .
                        </p>
                    </div>
                </div>
            )}

            {/* Header Banner */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 p-6 md:p-8 rounded-3xl shadow-xl text-white">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold mb-2">
                        <Building2 className="w-3.5 h-3.5" />
                        {activeBranchName} · {activeBranchSection}
                    </div>
                    <h2 className="text-2xl md:text-4xl font-black tracking-tight">
                        School Admin Command Center
                    </h2>
                    <p className="text-slate-300 font-medium text-xs md:text-sm mt-1 max-w-xl leading-relaxed">
                        Nursery, Primary &amp; Secondary operations — live enrollment, class arms, teaching staff, bursary collections, and branch oversight.
                    </p>
                </div>
                <div className="flex flex-wrap md:flex-col gap-2.5">
                    {activeAcademicSession && (
                        <div className="px-4 py-2 bg-blue-500/20 text-blue-200 rounded-2xl border border-blue-400/30 flex items-center gap-2">
                            <Calendar className="w-4 h-4" />
                            <span className="text-xs font-black uppercase tracking-wider">
                                Session: {activeAcademicSession.name}
                            </span>
                        </div>
                    )}
                    <div className="px-4 py-2 bg-white/10 backdrop-blur-md text-emerald-300 rounded-2xl border border-white/10 flex items-center gap-2">
                        <Activity className="w-4 h-4 animate-pulse" />
                        <span className="text-xs font-black uppercase tracking-wider">
                            Portal Online &amp; Synced
                        </span>
                    </div>
                </div>
            </div>

            {/* K-12 Overview Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {adminStats.map((stat) => {
                    const CardElement = (
                        <Card className="border border-slate-100 shadow-sm hover:shadow-lg transition-all duration-200 h-full w-full overflow-hidden relative group rounded-2xl bg-white">
                            <div
                                className={cn(
                                    "absolute inset-0 opacity-[0.03] group-hover:opacity-10 transition-opacity z-0",
                                    stat.bg
                                )}
                            />
                            <CardContent className="p-5 h-full flex items-center gap-4 relative z-10">
                                <div className={cn("p-3.5 rounded-2xl shadow-sm text-white shrink-0", stat.bg)}>
                                    <stat.icon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-black text-slate-400 tracking-wider uppercase">
                                        {stat.name}
                                    </p>
                                    <h3 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight truncate">
                                        {stat.value}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                                        {stat.subtitle}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    );

                    return stat.modal ? (
                        <div key={stat.name} className={stat.colSpan || ""}>
                            <ActiveStudentsModal breakdown={classArmBreakdown}>
                                {CardElement}
                            </ActiveStudentsModal>
                        </div>
                    ) : (
                        <Link
                            key={stat.name}
                            href={stat.href}
                            className={cn("block group active:scale-95 transition-transform", stat.colSpan || "")}
                        >
                            {CardElement}
                        </Link>
                    );
                })}
            </div>

            {/* Main Grid: Management Tools + Branch & Activity Sidebar */}
            <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
                <div className="xl:col-span-3 space-y-4">
                    <div className="flex items-center gap-3 px-1">
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-500">
                            School Management Modules
                        </h3>
                        <div className="h-px bg-slate-200 flex-1" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {managementTools.map((tool) => (
                            <Link
                                key={tool.title}
                                href={tool.href}
                                className="active:scale-95 transition-transform"
                            >
                                <Card className="border border-slate-100 shadow-sm hover:shadow-lg transition-all group overflow-hidden bg-white h-full rounded-2xl">
                                    <CardContent className="p-4 flex flex-col justify-between h-full gap-3">
                                        <div
                                            className={cn(
                                                "w-10 h-10 rounded-xl text-white shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform",
                                                tool.color
                                            )}
                                        >
                                            <tool.icon className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-black text-slate-900 tracking-tight leading-tight mb-0.5">
                                                {tool.title}
                                            </h4>
                                            <p className="text-[11px] font-medium text-slate-500 leading-snug">
                                                {tool.desc}
                                            </p>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        ))}
                    </div>
                </div>

                {/* Right Column: School Branches + Live Recent Activity */}
                <div className="xl:col-span-1 space-y-4">
                    <Card className="border-none shadow-sm bg-slate-900 text-white rounded-3xl overflow-hidden">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-blue-300 flex items-center justify-between">
                                <span>School Branches</span>
                                <Link
                                    href="/admin/settings/units"
                                    className="text-[11px] text-white/70 hover:text-white underline font-semibold normal-case"
                                >
                                    Configure
                                </Link>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2.5">
                            {branchSummary.length > 0 ? (
                                branchSummary.map((b) => (
                                    <Link
                                        key={b.id}
                                        href="/admin/settings/units"
                                        className="block p-3.5 rounded-2xl bg-white/10 hover:bg-white/15 transition-colors"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold truncate">{b.name}</span>
                                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-500/30 text-blue-200 shrink-0">
                                                {b.code}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-slate-300 mt-1.5">
                                            <span>{b.studentCount.toLocaleString()} students</span>
                                            <span>{b.classCount} class arms</span>
                                        </div>
                                    </Link>
                                ))
                            ) : (
                                <p className="text-xs text-slate-400">No active branches configured.</p>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border border-blue-100 shadow-sm bg-blue-50/60 text-slate-900 rounded-3xl flex flex-col">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs font-black uppercase tracking-widest text-blue-800 flex items-center justify-between">
                                <span>Recent Portal Activity</span>
                                <Link
                                    href="/notifications"
                                    className="text-[11px] text-blue-600 hover:underline font-semibold normal-case"
                                >
                                    View all
                                </Link>
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 max-h-[320px] overflow-y-auto">
                            {recentNotifs.length > 0 ? (
                                recentNotifs.map((n) => (
                                    <div
                                        key={n.id}
                                        className="flex gap-2.5 p-2.5 rounded-xl bg-white border border-blue-100/70"
                                    >
                                        <div className="p-1.5 bg-blue-100 text-blue-600 rounded-lg h-fit shrink-0">
                                            <Bell className="w-3.5 h-3.5" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-900 truncate">
                                                {n.title}
                                            </p>
                                            <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                                                {n.message}
                                            </p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-slate-500 py-4 text-center">
                                    No recent activity yet.
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
