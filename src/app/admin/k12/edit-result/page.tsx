"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    Edit3,
    Lock,
    Unlock,
    Save,
    Eye,
    EyeOff,
    FileText,
    BookOpen,
    RefreshCw,
    CheckCircle2,
    ShieldAlert,
} from "lucide-react";
import {
    getResultGovernanceBootstrap,
    getClassSubmittedResultsForAdmin,
    adminSaveEditedSubjectResults,
    convertClassResultsToPdf,
    revertClassResultsToNormal,
    toggleStudentResultVisibility,
} from "@/actions/k12-result-governance";
import { BranchActivityBanner } from "@/components/BranchActivityBanner";

export default function EditResultPage() {
    const [loadingInit, setLoadingInit] = useState(true);
    const [groups, setGroups] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);
    const [groupId, setGroupId] = useState<number>(0);
    const [sessionId, setSessionId] = useState<number>(0);
    const [term, setTerm] = useState<number>(1);
    const [courseId, setCourseId] = useState<number>(0);

    const [loadingData, setLoadingData] = useState(false);
    const [publication, setPublication] = useState<{
        mode: "normal" | "converted_pdf";
        isVisibleToStudents: boolean;
        convertedAt: string | null;
    }>({ mode: "normal", isVisibleToStudents: false, convertedAt: null });
    const [totalStudents, setTotalStudents] = useState(0);
    const [subjectsOverview, setSubjectsOverview] = useState<any[]>([]);
    const [rows, setRows] = useState<
        Array<{
            studentId: number;
            studentName: string;
            matricNumber: string;
            caScore: number;
            examScore: number;
            totalScore: number;
            grade: string;
            position: string;
            remark: string;
        }>
    >([]);

    const [saving, setSaving] = useState(false);
    const [busyAction, setBusyAction] = useState(false);

    useEffect(() => {
        getResultGovernanceBootstrap().then((res) => {
            if (res.success) {
                setGroups(res.groups || []);
                setSessions(res.sessions || []);
                const defSess = res.activeSession?.id || res.sessions?.[0]?.id || 6;
                setSessionId(defSess);
                const firstSec = (res.groups || []).find((g: any) => (g.level || 0) >= 7) || res.groups?.[0];
                if (firstSec) setGroupId(firstSec.id);
            } else {
                toast.error(res.error || "Failed to load result editor.");
            }
            setLoadingInit(false);
        });
    }, []);

    const loadClassData = useCallback(
        async (targetCourseId?: number) => {
            if (!groupId || !sessionId) return;
            setLoadingData(true);
            try {
                const res = await getClassSubmittedResultsForAdmin({
                    groupId,
                    sessionId,
                    term,
                    courseId: targetCourseId ?? (courseId || undefined),
                });
                if (res.success) {
                    setPublication(res.publication as any);
                    setTotalStudents(res.totalStudents || 0);
                    setSubjectsOverview(res.subjectsOverview || []);
                    setCourseId(res.activeCourseId || 0);
                    setRows(res.scoreRows || []);
                } else {
                    toast.error(res.error || "Failed to load class records.");
                }
            } finally {
                setLoadingData(false);
            }
        },
        [groupId, sessionId, term, courseId]
    );

    useEffect(() => {
        if (groupId && sessionId) {
            loadClassData(0);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [groupId, sessionId, term]);

    const handleFieldChange = (studentId: number, field: "caScore" | "examScore" | "remark", val: string) => {
        setRows((prev) =>
            prev.map((r) => {
                if (r.studentId !== studentId) return r;
                if (field === "remark") return { ...r, remark: val };
                const num = Math.max(0, Math.min(field === "caScore" ? 40 : 60, Number(val) || 0));
                const nextCa = field === "caScore" ? num : r.caScore;
                const nextExam = field === "examScore" ? num : r.examScore;
                const tot = Math.round((nextCa + nextExam) * 100) / 100;
                return { ...r, [field]: num, totalScore: tot };
            })
        );
    };

    const handleSaveAdminEdits = async () => {
        if (!groupId || !courseId || !sessionId) return;
        setSaving(true);
        try {
            const res = await adminSaveEditedSubjectResults({
                groupId,
                courseId,
                sessionId,
                term,
                rows: rows.map((r) => ({
                    studentId: r.studentId,
                    caScore: r.caScore,
                    examScore: r.examScore,
                    remark: r.remark,
                })),
            });
            if (res.success) {
                toast.success(res.message || "Admin edits saved!");
                await loadClassData(courseId);
            } else {
                toast.error(res.error || "Failed to save edits.");
            }
        } finally {
            setSaving(false);
        }
    };

    const handleConvertToPdf = async () => {
        setBusyAction(true);
        try {
            const res = await convertClassResultsToPdf({ groupId, sessionId, term });
            if (res.success) {
                toast.success(res.message);
                await loadClassData(courseId);
            } else {
                toast.error(res.error || "Conversion failed.");
            }
        } finally {
            setBusyAction(false);
        }
    };

    const handleRevertToNormal = async () => {
        setBusyAction(true);
        try {
            const res = await revertClassResultsToNormal({ groupId, sessionId, term });
            if (res.success) {
                toast.success(res.message);
                await loadClassData(courseId);
            } else {
                toast.error(res.error || "Failed to revert.");
            }
        } finally {
            setBusyAction(false);
        }
    };

    const handleToggleVisibility = async () => {
        setBusyAction(true);
        try {
            const next = !publication.isVisibleToStudents;
            const res = await toggleStudentResultVisibility({ groupId, sessionId, term, visible: next });
            if (res.success) {
                toast.success(res.message);
                setPublication((p) => ({ ...p, isVisibleToStudents: next }));
            } else {
                toast.error(res.error || "Failed to toggle visibility.");
            }
        } finally {
            setBusyAction(false);
        }
    };

    const isLocked = publication.mode === "converted_pdf";

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-800 text-white p-5 sm:p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
                        <Edit3 className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                            Edit Result (Admin Review &amp; Governance)
                        </h1>
                        <p className="text-xs sm:text-sm text-blue-100 mt-1">
                            Inspect and edit subject teacher records class-by-class, convert results to immutable PDF (blocking teacher edits), and control when students can view results.
                        </p>
                    </div>
                </div>
                <Link
                    href="/admin/k12/view-result"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-900 hover:bg-blue-50 px-4 py-2 text-xs sm:text-sm font-extrabold shadow-sm self-start lg:self-center"
                >
                    <FileText className="h-4 w-4" />
                    Go to View &amp; Print Result (PDF)
                </Link>
            </div>

            {/* Recording Deadline & Calendar Banner (Admin can edit deadline inline) */}
            <BranchActivityBanner />

            {/* Class, Session, Term Selector + Governance Controls */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Class Arm</label>
                        <select
                            value={groupId}
                            onChange={(e) => setGroupId(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                        >
                            {groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Session</label>
                        <select
                            value={sessionId}
                            onChange={(e) => setSessionId(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                        >
                            {sessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Term</label>
                        <select
                            value={term}
                            onChange={(e) => setTerm(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                        >
                            <option value={1}>First Term (Term 1)</option>
                            <option value={2}>Second Term (Term 2)</option>
                            <option value={3}>Third Term (Term 3)</option>
                        </select>
                    </div>
                </div>

                {/* Result Mode (Normal vs Converted to PDF) + Student Visibility Switch */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                                isLocked
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                        >
                            {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                            Mode: {isLocked ? "CONVERTED TO PDF (Locked — Teacher Edits Blocked)" : "NORMAL (Teacher Edits Reflect Live)"}
                        </span>

                        {isLocked ? (
                            <button
                                disabled={busyAction}
                                onClick={handleRevertToNormal}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 px-3.5 py-1.5 text-xs font-bold"
                            >
                                <Unlock className="h-3.5 w-3.5" />
                                Revert to Normal
                            </button>
                        ) : (
                            <button
                                disabled={busyAction}
                                onClick={handleConvertToPdf}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 text-xs font-bold shadow-xs"
                            >
                                <Lock className="h-3.5 w-3.5" />
                                Convert to PDF (Freeze &amp; Lock)
                            </button>
                        )}
                    </div>

                    {/* Admin Switch: Allow Result to Display to Students */}
                    <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleToggleVisibility}
                        className={`inline-flex items-center gap-2.5 rounded-xl px-4 py-2 text-xs font-extrabold border transition-all ${
                            publication.isVisibleToStudents
                                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                                : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                        }`}
                    >
                        {publication.isVisibleToStudents ? (
                            <>
                                <Eye className="h-4 w-4" />
                                Display to Students: ON
                            </>
                        ) : (
                            <>
                                <EyeOff className="h-4 w-4" />
                                Display to Students: OFF (Hidden)
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Subject Teacher Submissions Strip */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                    <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-blue-600" />
                        Subjects in Class Arm ({subjectsOverview.length}) — Click any subject to view &amp; edit submitted scores
                    </h2>
                    <button
                        onClick={() => loadClassData(courseId)}
                        className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`} /> Refresh
                    </button>
                </div>
                <div className="flex flex-wrap gap-2">
                    {subjectsOverview.length === 0 ? (
                        <p className="text-xs text-slate-400">No subjects assigned or submitted for this class arm yet.</p>
                    ) : (
                        subjectsOverview.map((sub) => {
                            const active = sub.courseId === courseId;
                            const complete = totalStudents > 0 && sub.submittedCount >= totalStudents;
                            return (
                                <button
                                    key={sub.courseId}
                                    onClick={() => {
                                        setCourseId(sub.courseId);
                                        loadClassData(sub.courseId);
                                    }}
                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                        active
                                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300"
                                    }`}
                                >
                                    <span>{sub.courseName}</span>
                                    <span
                                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                                            complete
                                                ? active
                                                    ? "bg-emerald-400 text-slate-950"
                                                    : "bg-emerald-100 text-emerald-800"
                                                : sub.submittedCount > 0
                                                ? active
                                                    ? "bg-amber-300 text-slate-950"
                                                    : "bg-amber-100 text-amber-800"
                                                : active
                                                ? "bg-white/20 text-white"
                                                : "bg-slate-200 text-slate-600"
                                        }`}
                                    >
                                        {sub.submittedCount}/{totalStudents}
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>

            {isLocked && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-emerald-900 text-xs sm:text-sm font-semibold">
                    <ShieldAlert className="h-5 w-5 text-emerald-700 shrink-0" />
                    <span>
                        This class arm is in <strong>Converted to PDF</strong> mode. Teacher updates are blocked and printed PDFs use the frozen official snapshot. Click <strong>Revert to Normal</strong> above if you need to unlock editing.
                    </span>
                </div>
            )}

            {/* Editable Student Scores Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                        Student Scores ({rows.length} Students)
                    </h3>
                    <button
                        disabled={saving || isLocked || !courseId}
                        onClick={handleSaveAdminEdits}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold shadow-xs"
                    >
                        <Save className="h-4 w-4" />
                        {saving ? "Saving..." : "Save Admin Edits"}
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                                <th className="py-3 px-4">#</th>
                                <th className="py-3 px-4">Student</th>
                                <th className="py-3 px-4 w-28">C.A. (40)</th>
                                <th className="py-3 px-4 w-28">Exam (60)</th>
                                <th className="py-3 px-4 w-24 text-center">Total (100)</th>
                                <th className="py-3 px-4 w-20 text-center">Grade</th>
                                <th className="py-3 px-4">Remark</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                            {loadingInit || loadingData ? (
                                <tr>
                                    <td colSpan={7} className="py-10 text-center text-slate-400">
                                        Loading student scores...
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-10 text-center text-slate-400">
                                        Select a class arm and subject to view records.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((r, idx) => (
                                    <tr key={r.studentId} className="hover:bg-blue-50/30">
                                        <td className="py-2.5 px-4 text-slate-400 font-bold">{idx + 1}</td>
                                        <td className="py-2.5 px-4">
                                            <div className="font-bold text-slate-900">{r.studentName}</div>
                                            <div className="text-[11px] font-mono text-slate-400">{r.matricNumber}</div>
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <input
                                                type="number"
                                                step="0.5"
                                                min={0}
                                                max={40}
                                                disabled={isLocked}
                                                value={r.caScore}
                                                onChange={(e) => handleFieldChange(r.studentId, "caScore", e.target.value)}
                                                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-center disabled:bg-slate-100"
                                            />
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <input
                                                type="number"
                                                step="0.5"
                                                min={0}
                                                max={60}
                                                disabled={isLocked}
                                                value={r.examScore}
                                                onChange={(e) => handleFieldChange(r.studentId, "examScore", e.target.value)}
                                                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-center disabled:bg-slate-100"
                                            />
                                        </td>
                                        <td className="py-2.5 px-4 text-center font-black text-blue-900">
                                            {r.totalScore > 0 ? r.totalScore.toFixed(1) : "—"}
                                        </td>
                                        <td className="py-2.5 px-4 text-center font-extrabold text-slate-700">
                                            {r.grade}
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <input
                                                type="text"
                                                disabled={isLocked}
                                                value={r.remark}
                                                onChange={(e) => handleFieldChange(r.studentId, "remark", e.target.value)}
                                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs disabled:bg-slate-100"
                                            />
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
