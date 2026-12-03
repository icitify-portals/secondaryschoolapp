"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    AlertCircle,
    ArrowUpRight,
    BookOpen,
    BrainCircuit,
    Calculator,
    Calendar,
    ClipboardCheck,
    FileSpreadsheet,
    GraduationCap,
    KeyRound,
    Loader2,
    NotebookPen,
    QrCode,
    User,
    Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getMinaretTeacherDashboard } from "@/actions/teacher-dashboard";
import { useBranch } from "@/providers/BranchProvider";
import { BranchActivityBanner } from "@/components/BranchActivityBanner";

interface DashboardData {
    teacher: {
        name: string;
        email: string;
        role: string;
        staffId: string;
        title: string;
        jobTitle: string;
        qualification: string;
        expertise: string;
    };
    session: {
        id: number;
        name: string;
        term: number;
    };
    stats: {
        assignedSubjectClasses: number;
        uniqueSubjects: number;
        uniqueClasses: number;
        classTeacherArmsCount: number;
        totalStudents: number;
    };
    subjectAssignments: Array<{
        courseId: number;
        courseCode: string;
        courseName: string;
        groupId: number;
        groupName: string;
        level: number | null;
        studentCount: number;
    }>;
    classTeacherArms: Array<{
        groupId: number;
        groupName: string;
        level: number | null;
        studentCount: number;
    }>;
}

const TERM_NAME: Record<number, string> = {
    1: "First Term",
    2: "Second Term",
    3: "Third Term",
};

export default function StaffDashboardPage() {
    const { branchBranding } = useBranch();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<DashboardData | null>(null);

    useEffect(() => {
        let mounted = true;
        getMinaretTeacherDashboard().then((res: any) => {
            if (!mounted) return;
            if (res.success) {
                setData(res);
            } else {
                setError(res.error || "Unable to load teacher dashboard.");
            }
            setLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading Minaret Teacher Workspace...
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm font-medium">{error || "Failed to load dashboard."}</span>
            </div>
        );
    }

    const { teacher, session, stats, subjectAssignments, classTeacherArms } = data;

    const kpiCards = [
        {
            title: "Digital C.A. Sheet",
            value: stats.assignedSubjectClasses,
            subtitle: `${stats.uniqueSubjects} subject(s) across ${stats.uniqueClasses} class arm(s)`,
            href: "/staff/ca-sheet",
            icon: Calculator,
            cardClass: "bg-gradient-to-br from-blue-700 via-blue-800 to-indigo-900 text-white border-transparent shadow-blue-900/20",
            iconClass: "bg-white/20 text-white ring-1 ring-white/30 shadow-inner",
            isPrimary: true,
        },
        {
            title: "Students Taught",
            value: stats.totalStudents,
            subtitle: "Enter scores & view class results",
            href: "/staff/results",
            icon: Users,
            cardClass: "bg-gradient-to-br from-white to-sky-50/80 border-sky-200/80 text-slate-900",
            iconClass: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/30",
            isPrimary: false,
        },
        {
            title: "Class Teacher Arms",
            value: stats.classTeacherArmsCount,
            subtitle: "Attendance, affective & dossier comments",
            href: "/staff/class-dossier",
            icon: ClipboardCheck,
            cardClass: "bg-gradient-to-br from-white to-amber-50/80 border-amber-200/80 text-slate-900",
            iconClass: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/30",
            isPrimary: false,
        },
        {
            title: "Assignments",
            value: "Manage",
            subtitle: "Create homework & grade submissions",
            href: "/staff/assignments",
            icon: NotebookPen,
            cardClass: "bg-gradient-to-br from-white to-indigo-50/80 border-indigo-200/80 text-slate-900",
            iconClass: "bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30",
            isPrimary: false,
        },
    ];

    const quickModules = [
        {
            title: "Digital C.A. Sheet",
            description: "Record Quiz, Practical, Project, Class-Work, Assignment, 1st/2nd C.A., Exam 60% & export Landscape PDF.",
            href: "/staff/ca-sheet",
            icon: FileSpreadsheet,
            badge: "Primary",
            iconClass: "bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-600/30",
            badgeClass: "bg-blue-100 text-blue-800",
            cardTint: "hover:border-blue-300 bg-gradient-to-br from-white to-blue-50/40",
        },
        {
            title: "Result Grading",
            description: "Quick score sheet entry and class broadsheet overview per term.",
            href: "/staff/results",
            icon: GraduationCap,
            badge: "Results",
            iconClass: "bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/30",
            badgeClass: "bg-sky-100 text-sky-800",
            cardTint: "hover:border-sky-300 bg-gradient-to-br from-white to-sky-50/40",
        },
        {
            title: "Master Broadsheet",
            description: "Whole-class result matrix, subject averages, grade analytics & Landscape PDF/Excel export.",
            href: "/admin/k12/broadsheet",
            icon: FileSpreadsheet,
            badge: "Broadsheet",
            iconClass: "bg-gradient-to-br from-blue-700 to-sky-600 text-white shadow-md shadow-blue-600/30",
            badgeClass: "bg-blue-100 text-blue-800",
            cardTint: "hover:border-blue-300 bg-gradient-to-br from-white to-blue-50/50",
        },
        {
            title: "Class Teacher Dossier",
            description: "Grade affective/psychomotor traits, attendance summary & class teacher remarks.",
            href: "/staff/class-dossier",
            icon: ClipboardCheck,
            badge: "Class Teacher",
            iconClass: "bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/30",
            badgeClass: "bg-amber-100 text-amber-800",
            cardTint: "hover:border-amber-300 bg-gradient-to-br from-white to-amber-50/40",
        },
        {
            title: "Assignments",
            description: "Post class assignments, set deadlines, and grade student submissions.",
            href: "/staff/assignments",
            icon: NotebookPen,
            badge: "Homework",
            iconClass: "bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30",
            badgeClass: "bg-indigo-100 text-indigo-800",
            cardTint: "hover:border-indigo-300 bg-gradient-to-br from-white to-indigo-50/40",
        },
        {
            title: "Lesson Notes",
            description: "Upload and organize lesson notes and learning materials for your subjects.",
            href: "/staff/courses",
            icon: BookOpen,
            badge: "Curriculum",
            iconClass: "bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-md shadow-cyan-500/30",
            badgeClass: "bg-cyan-100 text-cyan-800",
            cardTint: "hover:border-cyan-300 bg-gradient-to-br from-white to-cyan-50/40",
        },
        {
            title: "Weekly Timetable",
            description: "View your teaching periods across JSS and SSS class arms.",
            href: "/staff/timetable",
            icon: Calendar,
            badge: "Schedule",
            iconClass: "bg-gradient-to-br from-blue-500 to-cyan-600 text-white shadow-md shadow-blue-500/30",
            badgeClass: "bg-blue-100 text-blue-800",
            cardTint: "hover:border-blue-300 bg-gradient-to-br from-white to-blue-50/40",
        },
        {
            title: "CBT Quizzes",
            description: "Create objective tests and practice quizzes for students.",
            href: "/staff/quizzes",
            icon: BrainCircuit,
            badge: "Assessment",
            iconClass: "bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-500/30",
            badgeClass: "bg-violet-100 text-violet-800",
            cardTint: "hover:border-violet-300 bg-gradient-to-br from-white to-violet-50/40",
        },
        {
            title: "E-Attendance Terminal",
            description: "View daily attendance records and QR clock-in/clock-out analytics.",
            href: "/admin/e-attendance",
            icon: QrCode,
            badge: "Attendance",
            iconClass: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30",
            badgeClass: "bg-emerald-100 text-emerald-800",
            cardTint: "hover:border-emerald-300 bg-gradient-to-br from-white to-emerald-50/40",
        },
        {
            title: "Username & Password",
            description: "Customize your portal login username and password anytime.",
            href: "/account",
            icon: KeyRound,
            badge: "Account",
            iconClass: "bg-gradient-to-br from-slate-700 to-blue-800 text-white shadow-md shadow-slate-600/30",
            badgeClass: "bg-slate-200 text-slate-800",
            cardTint: "hover:border-slate-400 bg-gradient-to-br from-white to-slate-50/70",
        },
        {
            title: "My Staff Profile",
            description: "View and update your personal details, photo, and digital signature.",
            href: "/profile",
            icon: User,
            badge: "Profile",
            iconClass: "bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/30",
            badgeClass: "bg-rose-100 text-rose-800",
            cardTint: "hover:border-rose-300 bg-gradient-to-br from-white to-rose-50/40",
        },
    ];

    return (
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Hero Welcome Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 p-6 sm:p-8 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-sky-200 text-xs font-bold tracking-wide">
                        <GraduationCap className="w-3.5 h-3.5" />
                        {branchBranding?.name || "Minaret Portal"} · {session.name} · {TERM_NAME[session.term] || `Term ${session.term}`}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                        Welcome, {teacher.title ? `${teacher.title} ` : ""}{teacher.name}
                    </h1>
                    <p className="text-sm text-blue-100">
                        {teacher.jobTitle}
                        {teacher.staffId ? ` · ${teacher.staffId}` : ""}
                        {teacher.qualification ? ` · ${teacher.qualification}` : ""}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                        href="/staff/ca-sheet"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-blue-900 font-bold text-sm hover:bg-sky-50 transition-all shadow"
                    >
                        <Calculator className="w-4 h-4" />
                        Open C.A. Sheet
                        <ArrowUpRight className="w-4 h-4" />
                    </Link>
                    <Link
                        href="/account"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition-all"
                    >
                        <KeyRound className="w-4 h-4" />
                        Change Login
                    </Link>
                </div>
            </div>

            {/* Clickable Top KPI Cards */}
            <BranchActivityBanner />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {kpiCards.map((card) => {
                    const Icon = card.icon;
                    const isPrimary = card.isPrimary;
                    return (
                        <Link key={card.title} href={card.href} className="group block">
                            <Card
                                className={`h-full rounded-2xl border shadow-sm transition-all duration-200 group-hover:shadow-lg group-hover:-translate-y-1 ${card.cardClass}`}
                            >
                                <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                                    <div className="flex items-center justify-between">
                                        <div
                                            className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${card.iconClass}`}
                                        >
                                            <Icon className="w-6 h-6" />
                                        </div>
                                        <ArrowUpRight
                                            className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                                                isPrimary ? "text-sky-200" : "text-slate-400 group-hover:text-blue-700"
                                            }`}
                                        />
                                    </div>
                                    <div>
                                        <div className={`text-xs font-bold uppercase tracking-wider ${isPrimary ? "text-sky-200" : "text-slate-500"}`}>
                                            {card.title}
                                        </div>
                                        <div className="text-2xl font-extrabold mt-0.5">{card.value}</div>
                                        <p className={`text-xs mt-1 ${isPrimary ? "text-blue-100" : "text-slate-500"}`}>
                                            {card.subtitle}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    );
                })}
            </div>

            {/* My Assigned Classes & Subjects (Every card clicks straight into Digital C.A. Sheet) */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <CardTitle className="text-lg font-extrabold text-slate-900 flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-sm shadow-blue-600/30">
                                <BookOpen className="w-4 h-4" />
                            </span>
                            My Assigned Classes &amp; Subjects
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500 mt-1">
                            Click any assigned class below to jump directly to the Digital C.A. Sheet or Result Entry.
                        </CardDescription>
                    </div>
                    <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 self-start sm:self-center">
                        {subjectAssignments.length} Assigned Class-Subject{subjectAssignments.length === 1 ? "" : "s"}
                    </Badge>
                </CardHeader>
                <CardContent>
                    {subjectAssignments.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                            No subject-class assignments found yet for your account. Contact the school admin or open{" "}
                            <Link href="/staff/ca-sheet" className="text-blue-700 font-semibold hover:underline">
                                Digital C.A. Sheet
                            </Link>{" "}
                            to browse classes.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {subjectAssignments.map((item) => {
                                const isScience = item.groupName.toLowerCase().includes("science");
                                const isHumanity = item.groupName.toLowerCase().includes("humanity");
                                const isBusiness = item.groupName.toLowerCase().includes("business");
                                const badgeGrad = isScience
                                    ? "from-blue-600 to-indigo-700 shadow-blue-500/25"
                                    : isHumanity
                                    ? "from-sky-500 to-blue-600 shadow-sky-500/25"
                                    : isBusiness
                                    ? "from-teal-500 to-emerald-600 shadow-teal-500/25"
                                    : "from-indigo-600 to-blue-700 shadow-indigo-500/25";
                                const recorded = Number((item as any).recordedCount || 0);
                                const totalStu = Number(item.studentCount || 0);
                                const isComplete = totalStu > 0 && recorded >= totalStu;
                                const pct = totalStu > 0 ? Math.min(100, Math.round((recorded / totalStu) * 100)) : 0;
                                return (
                                    <Link
                                        key={`${item.groupId}:${item.courseId}`}
                                        href={`/staff/ca-sheet?groupId=${item.groupId}&courseId=${item.courseId}`}
                                        className="group rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 hover:from-white hover:to-blue-50/70 hover:border-blue-300 hover:shadow-md p-4 transition-all flex flex-col gap-3"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div
                                                    className={`w-11 h-11 rounded-xl bg-gradient-to-br ${badgeGrad} text-white flex items-center justify-center shrink-0 shadow-md transition-transform duration-200 group-hover:scale-105`}
                                                >
                                                    <GraduationCap className="w-5 h-5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold">
                                                            {item.groupName}
                                                        </span>
                                                        <span
                                                            className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                                                isComplete
                                                                    ? "bg-emerald-100 text-emerald-800"
                                                                    : recorded > 0
                                                                    ? "bg-amber-100 text-amber-800"
                                                                    : "bg-slate-100 text-slate-600"
                                                            }`}
                                                        >
                                                            {recorded}/{totalStu} {isComplete ? "✓ Complete" : "Recorded"}
                                                        </span>
                                                    </div>
                                                    <div className="font-bold text-slate-900 text-sm mt-1 truncate group-hover:text-blue-800">
                                                        {item.courseName}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 font-mono">
                                                        {item.courseCode}
                                                    </div>
                                                </div>
                                            </div>
                                            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all ${
                                                    isComplete ? "bg-emerald-500" : recorded > 0 ? "bg-blue-600" : "bg-slate-300"
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Class Teacher Arms (if assigned) */}
            {classTeacherArms.length > 0 && (
                <Card className="rounded-2xl border-amber-200 bg-amber-50/40 shadow-sm">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base font-extrabold text-amber-950 flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm shadow-amber-500/30">
                                <ClipboardCheck className="w-4 h-4" />
                            </span>
                            My Class Teacher (Form Teacher) Assignments
                        </CardTitle>
                        <CardDescription className="text-xs text-amber-900/80">
                            Manage Attendance, Neatness, Attitude, Excursion, Field Trip &amp; End-of-Term Remarks for your class arm.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {classTeacherArms.map((arm) => (
                                <Link
                                    key={arm.groupId}
                                    href="/staff/ca-sheet"
                                    className="group rounded-xl border border-amber-200 bg-white hover:border-amber-400 hover:shadow-md p-4 flex items-center justify-between transition-all"
                                >
                                    <div>
                                        <div className="font-extrabold text-slate-900 text-sm">{arm.groupName}</div>
                                        <div className="text-xs text-slate-500 mt-0.5">{arm.studentCount} students · Affective &amp; Attendance</div>
                                    </div>
                                    <ArrowUpRight className="w-4 h-4 text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                                </Link>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Quick Modules Grid — Every Card Clicks to Its Proper Module */}
            <div className="space-y-3">
                <h2 className="text-base font-extrabold text-slate-900">Portal Modules</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                    {quickModules.map((mod) => {
                        const Icon = mod.icon;
                        return (
                            <Link key={mod.title} href={mod.href} className="group block">
                                <Card
                                    className={`h-full rounded-2xl border-slate-200 hover:shadow-lg transition-all duration-200 group-hover:-translate-y-1 ${mod.cardTint}`}
                                >
                                    <CardContent className="p-4 flex flex-col justify-between h-full gap-3.5">
                                        <div className="flex items-center justify-between">
                                            <div
                                                className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${mod.iconClass}`}
                                            >
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${mod.badgeClass}`}
                                            >
                                                {mod.badge}
                                            </span>
                                        </div>
                                        <div>
                                            <div className="font-bold text-slate-900 text-sm group-hover:text-blue-700 flex items-center justify-between">
                                                <span>{mod.title}</span>
                                                <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                                            </div>
                                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                                {mod.description}
                                            </p>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
