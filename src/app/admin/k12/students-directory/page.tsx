"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    Users,
    Copy,
    Check,
    Search,
    QrCode,
    Lock,
    Unlock,
    User,
    RefreshCw,
    Layers,
    ChevronLeft,
    ChevronRight,
    X,
    Settings2,
} from "lucide-react";
import { getStudentDirectoryData, saveBranchClassNomenclature } from "@/actions/k12-directories";
import { toggleStudentFinancialLock } from "@/actions/k12-bursary";

interface StudentDirItem {
    id: number;
    userId: number;
    name: string;
    email: string;
    matricNumber: string;
    loginUsername: string;
    gender: string;
    status: string;
    isFinanciallyLocked: boolean;
    classArm: string;
    branchName: string;
    qrPayload: string;
}

export default function StudentsDirectoryPage() {
    const [loading, setLoading] = useState(true);
    const [units, setUnits] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [students, setStudents] = useState<StudentDirItem[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [unitId, setUnitId] = useState("");
    const [groupId, setGroupId] = useState("");
    const [search, setSearch] = useState("");
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    // QR Code Modal
    const [qrStudent, setQrStudent] = useState<StudentDirItem | null>(null);

    // Class Arm & Senior Department Nomenclature Modal
    const [showNomenclature, setShowNomenclature] = useState(false);
    const [nomUnitId, setNomUnitId] = useState("1");
    const [juniorPrefix, setJuniorPrefix] = useState("JSS");
    const [juniorArmsText, setJuniorArmsText] = useState("A, B");
    const [seniorPrefix, setSeniorPrefix] = useState("SSS");
    const [seniorDeptsText, setSeniorDeptsText] = useState("Science, Business, Humanities");
    const [autoGen, setAutoGen] = useState(true);
    const [savingNom, setSavingNom] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getStudentDirectoryData({
                unitId: unitId ? Number(unitId) : null,
                groupId: groupId ? Number(groupId) : null,
                search,
                page,
                pageSize: 25,
            });
            if (res.success) {
                setUnits(res.units || []);
                setGroups(res.groups || []);
                setStudents((res.students as StudentDirItem[]) || []);
                setTotal(res.total || 0);
                setTotalPages(res.totalPages || 1);
            } else {
                toast.error(res.error || "Failed to load students.");
            }
        } finally {
            setLoading(false);
        }
    }, [unitId, groupId, search, page]);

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

    const handleToggleLock = async (stu: StudentDirItem) => {
        const next = !stu.isFinanciallyLocked;
        const res = await toggleStudentFinancialLock(stu.id, next);
        if (res.success) {
            toast.success(next ? `Locked ${stu.name}'s portal access.` : `Unlocked ${stu.name}'s portal access.`);
            setStudents((prev) => prev.map((s) => (s.id === stu.id ? { ...s, isFinanciallyLocked: next } : s)));
        } else {
            toast.error(res.error || "Failed to update permission.");
        }
    };

    const handleSaveNomenclature = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingNom(true);
        try {
            const res = await saveBranchClassNomenclature({
                unitId: Number(nomUnitId),
                juniorPrefix,
                juniorArms: juniorArmsText.split(",").map((s) => s.trim()).filter(Boolean),
                seniorPrefix,
                seniorDepartments: seniorDeptsText.split(",").map((s) => s.trim()).filter(Boolean),
                autoGenerateGroups: autoGen,
            });
            if (res.success) {
                toast.success(res.message || "Class arms & departments saved!");
                setShowNomenclature(false);
                load();
            } else {
                toast.error(res.error || "Failed to save nomenclature.");
            }
        } finally {
            setSavingNom(false);
        }
    };

    const visibleGroups = unitId ? groups.filter((g) => String(g.unitId) === unitId) : groups;

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-sky-700 text-white p-5 sm:p-6 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
                            <Users className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                                Students Directory ({total.toLocaleString()})
                            </h1>
                            <p className="text-xs sm:text-sm text-blue-100 mt-1">
                                Copy student login usernames in 1 click, view E-Attendance QR passes, manage access permissions, and configure Junior Arms &amp; Senior Departments.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={() => setShowNomenclature(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs sm:text-sm font-extrabold shadow-sm"
                        >
                            <Layers className="h-4 w-4" />
                            Class Arms &amp; Senior Depts
                        </button>
                        <Link
                            href="/admin/students"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-800 hover:bg-blue-50 px-3.5 py-2 text-xs sm:text-sm font-bold shadow-sm"
                        >
                            <Settings2 className="h-4 w-4" />
                            Add / Remove Students
                        </Link>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="relative sm:col-span-2">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Search student name, admission no., username, or email..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                </div>
                <select
                    value={unitId}
                    onChange={(e) => {
                        setUnitId(e.target.value);
                        setGroupId("");
                        setPage(1);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700"
                >
                    <option value="">All Branches</option>
                    {units.map((u) => (
                        <option key={u.id} value={u.id}>
                            {u.name}
                        </option>
                    ))}
                </select>
                <select
                    value={groupId}
                    onChange={(e) => {
                        setGroupId(e.target.value);
                        setPage(1);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700"
                >
                    <option value="">All Class Arms / Departments</option>
                    {visibleGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                            {g.name}
                        </option>
                    ))}
                </select>
            </div>

            {/* Students Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                                <th className="py-3 px-4">Student</th>
                                <th className="py-3 px-4">Username (Copyable)</th>
                                <th className="py-3 px-4">Class Arm / Dept</th>
                                <th className="py-3 px-4">Portal Access</th>
                                <th className="py-3 px-4 text-right">Quick Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="py-10 text-center text-slate-400">
                                        Loading students...
                                    </td>
                                </tr>
                            ) : students.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-10 text-center text-slate-400">
                                        No students found.
                                    </td>
                                </tr>
                            ) : (
                                students.map((stu) => (
                                    <tr key={stu.id} className="hover:bg-blue-50/30 transition-colors">
                                        <td className="py-3 px-4">
                                            <div className="font-bold text-slate-900">{stu.name}</div>
                                            <div className="text-[11px] text-slate-500">{stu.email}</div>
                                        </td>
                                        <td className="py-3 px-4">
                                            <button
                                                onClick={() => copyText(stu.loginUsername, `s-${stu.id}`)}
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-800 hover:text-blue-800 px-2.5 py-1 text-xs font-mono font-bold transition-colors"
                                                title="Click to copy login username"
                                            >
                                                {stu.loginUsername}
                                                {copiedKey === `s-${stu.id}` ? (
                                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                ) : (
                                                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                                                )}
                                            </button>
                                        </td>
                                        <td className="py-3 px-4">
                                            <span className="inline-block rounded-lg bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-0.5 text-xs font-bold">
                                                {stu.classArm}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                                    stu.isFinanciallyLocked
                                                        ? "bg-rose-100 text-rose-700"
                                                        : "bg-emerald-100 text-emerald-700"
                                                }`}
                                            >
                                                {stu.isFinanciallyLocked ? "Locked" : "Active / Unlocked"}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    onClick={() => setQrStudent(stu)}
                                                    title="View E-Attendance QR Code"
                                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 px-2.5 py-1 text-xs font-bold text-slate-700"
                                                >
                                                    <QrCode className="h-3.5 w-3.5 text-blue-600" />
                                                    QR
                                                </button>
                                                <button
                                                    onClick={() => handleToggleLock(stu)}
                                                    title={stu.isFinanciallyLocked ? "Unlock Portal Access" : "Lock Portal Access"}
                                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                                                        stu.isFinanciallyLocked
                                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                            : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                                    }`}
                                                >
                                                    {stu.isFinanciallyLocked ? (
                                                        <>
                                                            <Unlock className="h-3.5 w-3.5" /> Unlock
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Lock className="h-3.5 w-3.5" /> Lock
                                                        </>
                                                    )}
                                                </button>
                                                <Link
                                                    href={`/admin/students/${stu.id}`}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800"
                                                >
                                                    <User className="h-3.5 w-3.5" />
                                                    Profile
                                                </Link>
                                            </div>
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
                        Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total.toLocaleString()} students)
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

            {/* QR Code Pass Modal */}
            {qrStudent && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-extrabold text-slate-900 text-base">Student E-Attendance QR Pass</h3>
                            <button onClick={() => setQrStudent(null)} className="text-slate-400 hover:text-slate-700">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="rounded-2xl bg-gradient-to-br from-blue-900 to-indigo-800 text-white p-5 text-center space-y-3">
                            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-200">
                                {qrStudent.branchName}
                            </p>
                            <div className="bg-white p-3 rounded-xl inline-block">
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                                        qrStudent.qrPayload
                                    )}`}
                                    alt="Student QR Code"
                                    className="w-40 h-40"
                                />
                            </div>
                            <div>
                                <p className="font-extrabold text-base">{qrStudent.name}</p>
                                <p className="text-xs font-mono text-sky-200 mt-0.5">{qrStudent.loginUsername}</p>
                                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                                    {qrStudent.classArm}
                                </span>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                onClick={() => copyText(qrStudent.qrPayload, "qr-code")}
                                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                                Copy QR Code String
                            </button>
                            <button
                                onClick={() => setQrStudent(null)}
                                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Class Arms (Junior) & Departments (Senior) Nomenclature Modal */}
            {showNomenclature && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <form
                        onSubmit={handleSaveNomenclature}
                        className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-extrabold text-slate-900 text-base">
                                    Class Arms &amp; Senior School Departments
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Customize Junior arms (A, B, C / Gold, Silver) &amp; Senior departments (Science, Business, Humanities / Arts, Commercial) per school branch.
                                </p>
                            </div>
                            <button type="button" onClick={() => setShowNomenclature(false)} className="text-slate-400 hover:text-slate-700">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-600 mb-1">School Branch</label>
                            <select
                                value={nomUnitId}
                                onChange={(e) => setNomUnitId(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                            >
                                {units.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} ({u.type})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">Junior Prefix</label>
                                <input
                                    type="text"
                                    value={juniorPrefix}
                                    onChange={(e) => setJuniorPrefix(e.target.value)}
                                    placeholder="JSS"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-600 mb-1">
                                    Junior Class Arms (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={juniorArmsText}
                                    onChange={(e) => setJuniorArmsText(e.target.value)}
                                    placeholder="A, B, C (or Gold, Silver)"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">Senior Prefix</label>
                                <input
                                    type="text"
                                    value={seniorPrefix}
                                    onChange={(e) => setSeniorPrefix(e.target.value)}
                                    placeholder="SSS"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-600 mb-1">
                                    Senior School Departments (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={seniorDeptsText}
                                    onChange={(e) => setSeniorDeptsText(e.target.value)}
                                    placeholder="Science, Business, Humanities"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoGen}
                                onChange={(e) => setAutoGen(e.target.checked)}
                                className="rounded border-slate-300 text-blue-600"
                            />
                            Auto-create any missing JSS 1–3 Arms &amp; SSS 1–3 Departments in the database
                        </label>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowNomenclature(false)}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingNom}
                                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 text-xs font-bold"
                            >
                                {savingNom ? "Saving..." : "Save & Generate"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
