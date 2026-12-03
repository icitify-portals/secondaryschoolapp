"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    Users,
    Copy,
    Check,
    Search,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    Shield,
    GraduationCap,
    UserCheck,
    Layers,
} from "lucide-react";
import { getAllUsersDirectory } from "@/actions/k12-directories";

type UserTab = "all" | "teachers" | "students" | "admins" | "others";

interface UserRow {
    id: number;
    name: string;
    email: string;
    role: string;
    status: string;
    loginUsername: string;
    studentId: number | null;
    subtitle: string;
}

export default function AllUsersHubPage() {
    const [tab, setTab] = useState<UserTab>("all");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState<UserRow[]>([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [counts, setCounts] = useState({
        all: 0,
        teachers: 0,
        students: 0,
        admins: 0,
        others: 0,
    });
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAllUsersDirectory({ tab, search, page, pageSize: 30 });
            if (res.success) {
                setItems((res.items as UserRow[]) || []);
                setTotal(res.total || 0);
                setTotalPages(res.totalPages || 1);
                if (res.counts) setCounts(res.counts);
            } else {
                toast.error(res.error || "Failed to load users.");
            }
        } finally {
            setLoading(false);
        }
    }, [tab, search, page]);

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

    const rolePill = (role: string) => {
        const r = role.toLowerCase();
        if (["admin", "superadmin", "super_admin", "registrar"].includes(r))
            return "bg-rose-100 text-rose-800 border-rose-200";
        if (r === "staff") return "bg-indigo-100 text-indigo-800 border-indigo-200";
        if (r === "student") return "bg-blue-100 text-blue-800 border-blue-200";
        if (r === "bursar") return "bg-emerald-100 text-emerald-800 border-emerald-200";
        return "bg-slate-100 text-slate-700 border-slate-200";
    };

    const tabs: Array<{ id: UserTab; label: string; count: number; icon: any }> = [
        { id: "all", label: "All Users", count: counts.all, icon: Layers },
        { id: "teachers", label: "Teachers", count: counts.teachers, icon: GraduationCap },
        { id: "students", label: "Students", count: counts.students, icon: Users },
        { id: "admins", label: "Admins", count: counts.admins, icon: Shield },
        { id: "others", label: "Others (Bursar, Parents, etc.)", count: counts.others, icon: UserCheck },
    ];

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-900 text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                        Portal Users Directory (All Categories)
                    </h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-1">
                        Aggregated directory of every Teachers, Students, Admins, Bursars, Parents, and other accounts on the portal.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link
                        href="/admin/k12/staff-directory"
                        className="rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold"
                    >
                        Staff &amp; Subjects
                    </Link>
                    <Link
                        href="/admin/k12/students-directory"
                        className="rounded-xl bg-white text-blue-900 hover:bg-blue-50 px-3.5 py-2 text-xs font-bold"
                    >
                        Students Directory
                    </Link>
                </div>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-2">
                {tabs.map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                        <button
                            key={t.id}
                            onClick={() => {
                                setTab(t.id);
                                setPage(1);
                            }}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                                active
                                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{t.label}</span>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                                }`}
                            >
                                {t.count.toLocaleString()}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Search */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs flex gap-3">
                <div className="relative flex-1">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Search by full name, username, admission no., staff ID, or email..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                </div>
                <button
                    onClick={load}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            </div>

            {/* Users Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                                <th className="py-3 px-4">User</th>
                                <th className="py-3 px-4">Login Username</th>
                                <th className="py-3 px-4">Category / Role</th>
                                <th className="py-3 px-4">Class / Title</th>
                                <th className="py-3 px-4">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="py-10 text-center text-slate-400">
                                        Loading users...
                                    </td>
                                </tr>
                            ) : items.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-10 text-center text-slate-400">
                                        No users found in this category.
                                    </td>
                                </tr>
                            ) : (
                                items.map((u) => (
                                    <tr key={u.id} className="hover:bg-blue-50/30">
                                        <td className="py-3 px-4">
                                            <div className="font-bold text-slate-900">{u.name}</div>
                                            <div className="text-[11px] text-slate-500">{u.email}</div>
                                        </td>
                                        <td className="py-3 px-4">
                                            <button
                                                onClick={() => copyText(u.loginUsername, `usr-${u.id}`)}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-800 hover:text-blue-800 px-2.5 py-1 text-xs font-mono font-bold"
                                            >
                                                {u.loginUsername}
                                                {copiedKey === `usr-${u.id}` ? (
                                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                ) : (
                                                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                                                )}
                                            </button>
                                        </td>
                                        <td className="py-3 px-4">
                                            <span
                                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${rolePill(
                                                    u.role
                                                )}`}
                                            >
                                                {u.role === "staff" ? "Teacher" : u.role}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-xs text-slate-600 font-medium">{u.subtitle}</td>
                                        <td className="py-3 px-4">
                                            <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                                                {u.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/70 text-xs text-slate-600">
                    <span>
                        Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total.toLocaleString()} users)
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            disabled={page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40"
                        >
                            <ChevronLeft className="h-3.5 w-3.5" /> Prev
                        </button>
                        <button
                            disabled={page >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40"
                        >
                            Next <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
