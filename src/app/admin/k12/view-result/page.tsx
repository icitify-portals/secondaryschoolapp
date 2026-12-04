"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
    FileText,
    Printer,
    Download,
    Lock,
    Unlock,
    Eye,
    EyeOff,
    Edit3,
    RefreshCw,
    X,
    CheckCircle2,
} from "lucide-react";
import {
    getResultGovernanceBootstrap,
    getViewResultsForClass,
    convertClassResultsToPdf,
    revertClassResultsToNormal,
    toggleStudentResultVisibility,
    type StudentReportSnapshot,
} from "@/actions/k12-result-governance";
import {
    downloadSingleStudentReportPdf,
    downloadClassReportsPdfPacket,
} from "@/lib/k12-report-card-pdf";

export default function ViewResultPage() {
    const [groups, setGroups] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);
    const [groupId, setGroupId] = useState<number>(0);
    const [sessionId, setSessionId] = useState<number>(0);
    const [term, setTerm] = useState<number>(1);

    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(false);
    const [publication, setPublication] = useState<{
        mode: "normal" | "converted_pdf";
        isVisibleToStudents: boolean;
        convertedAt: string | null;
    }>({ mode: "normal", isVisibleToStudents: false, convertedAt: null });
    const [reports, setReports] = useState<StudentReportSnapshot[]>([]);
    const [previewReport, setPreviewReport] = useState<StudentReportSnapshot | null>(null);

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
                toast.error(res.error || "Failed to load results.");
            }
        });
    }, []);

    const loadResults = useCallback(async () => {
        if (!groupId || !sessionId) return;
        setLoading(true);
        try {
            const res = await getViewResultsForClass({ groupId, sessionId, term });
            if (res.success) {
                setPublication(res.publication as any);
                setReports(res.reports || []);
            } else {
                toast.error(res.error || "Failed to load class report cards.");
            }
        } finally {
            setLoading(false);
        }
    }, [groupId, sessionId, term]);

    useEffect(() => {
        loadResults();
    }, [loadResults]);

    const handleConvertToPdf = async () => {
        setBusyAction(true);
        try {
            const res = await convertClassResultsToPdf({ groupId, sessionId, term });
            if (res.success) {
                toast.success(res.message);
                await loadResults();
            } else {
                toast.error(res.error || "Failed to convert to PDF.");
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
                await loadResults();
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
                toast.error(res.error || "Failed to update visibility.");
            }
        } finally {
            setBusyAction(false);
        }
    };

    const isFrozenPdf = publication.mode === "converted_pdf";
    const activeClassName = groups.find((g) => g.id === groupId)?.name || "Class";

    return (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero */}
            <div className="rounded-2xl bg-gradient-to-r from-indigo-900 via-blue-800 to-sky-700 text-white p-5 sm:p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
                        <Printer className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                            View &amp; Print Student Results (PDF)
                        </h1>
                        <p className="text-xs sm:text-sm text-blue-100 mt-1">
                            Preview and download official PDF report cards per student or for the entire class. Converted PDF results are frozen and immune to teacher edits.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link
                        href="/admin/k12/edit-result"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs sm:text-sm font-bold"
                    >
                        <Edit3 className="h-4 w-4" />
                        Edit Result
                    </Link>
                    <button
                        disabled={reports.length === 0}
                        onClick={() => downloadClassReportsPdfPacket(reports, activeClassName, term, isFrozenPdf)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-900 hover:bg-blue-50 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-extrabold shadow-sm"
                    >
                        <Download className="h-4 w-4" />
                        Download All Class PDFs ({reports.length})
                    </button>
                </div>
            </div>

            {/* Selectors & Controls */}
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

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                                isFrozenPdf
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                        >
                            {isFrozenPdf ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                            {isFrozenPdf ? "CONVERTED TO PDF (Frozen Official Snapshot)" : "NORMAL (Live Teacher Records)"}
                        </span>

                        {isFrozenPdf ? (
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
                                Convert to PDF &amp; Lock
                            </button>
                        )}
                    </div>

                    <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleToggleVisibility}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold border transition-all ${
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
                                Display to Students: OFF
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Class Student Results Table */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                                <th className="py-3 px-4">Student</th>
                                <th className="py-3 px-4 text-center">Subjects</th>
                                <th className="py-3 px-4 text-center">Total Score</th>
                                <th className="py-3 px-4 text-center">Average %</th>
                                <th className="py-3 px-4 text-center">Position</th>
                                <th className="py-3 px-4 text-right">PDF Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="py-10 text-center text-slate-400">
                                        Loading student report cards...
                                    </td>
                                </tr>
                            ) : reports.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-10 text-center text-slate-400">
                                        No students found in this class arm.
                                    </td>
                                </tr>
                            ) : (
                                reports.map((r) => (
                                    <tr key={r.studentId} className="hover:bg-blue-50/30">
                                        <td className="py-3 px-4">
                                            <div className="font-bold text-slate-900">{r.studentName}</div>
                                            <div className="text-[11px] font-mono text-slate-400">{r.matricNumber}</div>
                                        </td>
                                        <td className="py-3 px-4 text-center font-bold text-slate-700">{r.subjectsCount}</td>
                                        <td className="py-3 px-4 text-center font-bold text-slate-800">{r.totalScore.toFixed(1)}</td>
                                        <td className="py-3 px-4 text-center font-black text-blue-700">{r.averageScore.toFixed(1)}%</td>
                                        <td className="py-3 px-4 text-center font-extrabold text-slate-900">{r.classPosition}</td>
                                        <td className="py-3 px-4">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => setPreviewReport(r)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                                                >
                                                    <Eye className="h-3.5 w-3.5 text-blue-600" />
                                                    Preview
                                                </button>
                                                <button
                                                    onClick={() => downloadSingleStudentReportPdf(r, isFrozenPdf)}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold"
                                                >
                                                    <Download className="h-3.5 w-3.5" />
                                                    Print PDF
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Report Preview Modal */}
            {previewReport && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
                        <div className="p-4 bg-blue-900 text-white flex items-center justify-between">
                            <div>
                                <h3 className="font-extrabold text-base">{previewReport.studentName}</h3>
                                <p className="text-xs text-blue-200">
                                    {previewReport.matricNumber} · {previewReport.classArm} · Term {previewReport.term} ({previewReport.sessionName})
                                </p>
                            </div>
                            <button onClick={() => setPreviewReport(null)} className="text-white/70 hover:text-white">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="p-4 overflow-y-auto flex-1 space-y-4">
                            <div className="grid grid-cols-3 gap-3 text-center">
                                <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                    <p className="text-[10px] font-bold uppercase text-slate-500">Total Score</p>
                                    <p className="text-lg font-black text-slate-900">{previewReport.totalScore.toFixed(1)}</p>
                                </div>
                                <div className="rounded-xl bg-blue-50 p-3 border border-blue-200">
                                    <p className="text-[10px] font-bold uppercase text-blue-600">Average</p>
                                    <p className="text-lg font-black text-blue-800">{previewReport.averageScore.toFixed(1)}%</p>
                                </div>
                                <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                                    <p className="text-[10px] font-bold uppercase text-emerald-700">Position</p>
                                    <p className="text-lg font-black text-emerald-800">
                                        {previewReport.classPosition} / {previewReport.classSize}
                                    </p>
                                </div>
                            </div>

                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-600 uppercase text-[10px] font-black">
                                        <th className="py-2 px-3">Subject</th>
                                        <th className="py-2 px-3 text-center">C.A. (40)</th>
                                        <th className="py-2 px-3 text-center">Exam (60)</th>
                                        <th className="py-2 px-3 text-center">Total</th>
                                        <th className="py-2 px-3 text-center">Grade</th>
                                        <th className="py-2 px-3">Remark</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {previewReport.subjects.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="py-6 text-center text-slate-400">
                                                No subject scores recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        previewReport.subjects.map((s) => (
                                            <tr key={s.courseId}>
                                                <td className="py-2 px-3 font-bold text-slate-800">{s.courseName}</td>
                                                <td className="py-2 px-3 text-center">{s.caScore.toFixed(1)}</td>
                                                <td className="py-2 px-3 text-center">{s.examScore.toFixed(1)}</td>
                                                <td className="py-2 px-3 text-center font-black text-blue-800">{s.totalScore.toFixed(1)}</td>
                                                <td className="py-2 px-3 text-center font-extrabold">{s.grade}</td>
                                                <td className="py-2 px-3 text-slate-600">{s.remark}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
                            <button
                                onClick={() => setPreviewReport(null)}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                            >
                                Close
                            </button>
                            <button
                                onClick={() => downloadSingleStudentReportPdf(previewReport, isFrozenPdf)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold"
                            >
                                <Download className="h-4 w-4" />
                                Download Official PDF
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
