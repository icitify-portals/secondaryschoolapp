"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    Users,
    BookOpen,
    Copy,
    Check,
    Search,
    RefreshCw,
    GraduationCap,
    Building2,
    Settings2,
    Award,
} from "lucide-react";
import { getStaffDirectoryData } from "@/actions/k12-directories";

interface StaffRow {
    staffProfileId: number;
    userId: number;
    staffId: string | null;
    name: string | null;
    email: string | null;
    loginUsername: string | null;
    status: string | null;
    jobTitle: string | null;
    qualification: string | null;
    unitId: number | null;
    unitName: string | null;
    classRoles: Array<{ groupId: number; groupName: string; role: string }>;
    subjects: Array<{ courseId: number; courseCode: string; courseName: string; classes: string[] }>;
    totalClassSubjects: number;
}

export default function StaffDirectoryPage() {
    const [loading, setLoading] = useState(true);
    const [units, setUnits] = useState<Array<{ id: number; name: string; code: string; type: string }>>([]);
    const [staff, setStaff] = useState<StaffRow[]>([]);
    const [summary, setSummary] = useState({
        totalStaff: 0,
        withClassRole: 0,
        withSubjects: 0,
        totalSubjectPairs: 0,
    });
    const [unitFilter, setUnitFilter] = useState<string>("");
    const [search, setSearch] = useState("");
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getStaffDirectoryData({
                unitId: unitFilter ? Number(unitFilter) : null,
                search,
            });
            if (res.success) {
                setUnits((res.units as any) || []);
                setStaff((res.staff as StaffRow[]) || []);
                if (res.summary) setSummary(res.summary);
            } else {
                toast.error(res.error || "Failed to load staff directory.");
            }
        } finally {
            setLoading(false);
        }
    }, [unitFilter, search]);

    useEffect(() => {
        load();
    }, [load]);

    const copyText = (val: string, key: string) => {
        if (!val) return;
        navigator.clipboard.writeText(val);
        setCopiedKey(key);
        toast.success(`Copied "${val}"`);
        setTimeout(() => setCopiedKey(null), 1500);
    };

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 text-white p-5 sm:p-6 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
                            <GraduationCap className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                                Staff &amp; Assigned Subjects Directory
                            </h1>
                            <p className="text-xs sm:text-sm text-blue-100 mt-1">
                                Complete roster of all teachers, login usernames, class teacher assignments, and every assigned subject &amp; class arm.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href="/admin/k12/setup"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-800 hover:bg-blue-50 px-4 py-2 text-xs sm:text-sm font-bold shadow-sm"
                        >
                            <Settings2 className="h-4 w-4" />
                            Assign / Add Teachers
                        </Link>
                        <button
                            onClick={load}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs sm:text-sm font-semibold"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { label: "Total Staff", val: summary.totalStaff, cls: "text-blue-700 bg-white border-slate-200" },
                    { label: "Class Teachers", val: summary.withClassRole, cls: "text-amber-700 bg-amber-50/70 border-amber-200" },
                    { label: "Subject Teachers", val: summary.withSubjects, cls: "text-emerald-700 bg-emerald-50/70 border-emerald-200" },
                    { label: "Subject-Class Links", val: summary.totalSubjectPairs, cls: "text-indigo-700 bg-indigo-50/70 border-indigo-200" },
                ].map((k) => (
                    <div key={k.label} className={`rounded-2xl border p-4 shadow-xs ${k.cls}`}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
                        <p className="text-2xl font-black mt-1">{k.val}</p>
                    </div>
                ))}
            </div>

            {/* Search & Branch Filter */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by teacher name, staff ID, subject, or class arm..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                </div>
                <select
                    value={unitFilter}
                    onChange={(e) => setUnitFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700"
                >
                    <option value="">All School Branches</option>
                    {units.map((u) => (
                        <option key={u.id} value={u.id}>
                            {u.name} ({u.type})
                        </option>
                    ))}
                </select>
            </div>

            {/* Staff Cards / List */}
            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    Loading staff directory...
                </div>
            ) : staff.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                    No staff matched your search.
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {staff.map((t) => (
                        <div
                            key={t.staffProfileId}
                            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs hover:border-blue-300 transition-all space-y-3"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-base font-extrabold text-slate-900 truncate">
                                            {t.name}
                                        </h3>
                                        {t.unitName && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 text-[10px] font-bold">
                                                <Building2 className="h-3 w-3" />
                                                {t.unitName}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">{t.email}</p>
                                </div>
                                <button
                                    onClick={() => copyText(t.loginUsername || "", `u-${t.staffProfileId}`)}
                                    title="Copy Staff ID / Login Username"
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-blue-100 text-slate-800 hover:text-blue-800 px-2.5 py-1.5 text-xs font-mono font-bold shrink-0 transition-colors"
                                >
                                    {t.loginUsername}
                                    {copiedKey === `u-${t.staffProfileId}` ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                </button>
                            </div>

                            {/* Class Teacher Roles */}
                            {t.classRoles.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {t.classRoles.map((cr) => (
                                        <span
                                            key={cr.groupId}
                                            className="inline-flex items-center gap-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold"
                                        >
                                            <Award className="h-3 w-3" />
                                            {cr.role === "assistant_class_teacher" ? "Asst. Class Teacher" : "Class Teacher"}: {cr.groupName}
                                        </span>
                                    ))}
                                </div>
                            )}

                            {/* Assigned Subjects */}
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                    <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                                    Assigned Subjects ({t.subjects.length})
                                </p>
                                {t.subjects.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic">No subjects assigned yet.</p>
                                ) : (
                                    <div className="space-y-1.5">
                                        {t.subjects.map((sub) => (
                                            <div
                                                key={sub.courseId}
                                                className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-slate-800">
                                                        {sub.courseName}
                                                    </span>
                                                    <span className="text-[10px] font-mono text-slate-400">
                                                        {sub.courseCode}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {sub.classes.map((cl) => (
                                                        <span
                                                            key={cl}
                                                            className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold"
                                                        >
                                                            {cl}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
