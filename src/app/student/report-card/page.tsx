"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Download, Printer, Lock, FileText, RefreshCw, CheckCircle2, Clock, MessageSquare, CalendarCheck, ShieldCheck } from "lucide-react";
import { getMyStudentReportCard, type StudentReportSnapshot } from "@/actions/k12-result-governance";
import { downloadSingleStudentReportPdf } from "@/lib/k12-report-card-pdf";
import { getPerformancePrincipalComment } from "@/lib/report-comments";
import { viewableAssetUrl } from "@/lib/assets";

export default function StudentReportCardPage() {
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState<Array<{ id: number; name: string }>>([]);
    const [sessionId, setSessionId] = useState<number>(0);
    const [term, setTerm] = useState<number>(1);
    const [released, setReleased] = useState(false);
    const [mode, setMode] = useState<"normal" | "converted_pdf">("normal");
    const [message, setMessage] = useState("");
    const [report, setReport] = useState<StudentReportSnapshot | null>(null);

    const load = useCallback(async (sId?: number, t?: number) => {
        setLoading(true);
        try {
            const res = await getMyStudentReportCard({
                sessionId: sId || undefined,
                term: t || term,
            });
            if (res.success) {
                setSessions((res.sessions as any) || []);
                if (res.sessionId) setSessionId(res.sessionId);
                if (res.term) setTerm(res.term);
                setReleased(Boolean(res.released));
                setMode((res.mode as any) || "normal");
                setMessage(res.message || "");
                setReport((res.report as any) || null);
            } else {
                toast.error(res.error || "Unable to load report card.");
            }
        } finally {
            setLoading(false);
        }
    }, [term]);

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Header */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">My Academic Report Card</h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-1">
                        View and download your official terminal report card once released by School Administration.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={sessionId}
                        onChange={(e) => {
                            const nextS = Number(e.target.value);
                            setSessionId(nextS);
                            load(nextS, term);
                        }}
                        className="rounded-xl bg-white/15 border border-white/20 text-white px-3 py-2 text-xs font-bold"
                    >
                        {sessions.map((s) => (
                            <option key={s.id} value={s.id} className="text-slate-900">
                                {s.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={term}
                        onChange={(e) => {
                            const nextT = Number(e.target.value);
                            setTerm(nextT);
                            load(sessionId, nextT);
                        }}
                        className="rounded-xl bg-white/15 border border-white/20 text-white px-3 py-2 text-xs font-bold"
                    >
                        <option value={1} className="text-slate-900">Term 1</option>
                        <option value={2} className="text-slate-900">Term 2</option>
                        <option value={3} className="text-slate-900">Term 3</option>
                    </select>
                    {released && report && (
                        <>
                            <button
                                onClick={() => downloadSingleStudentReportPdf(report, mode === "converted_pdf")}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-900 hover:bg-blue-50 px-3.5 py-2 text-xs font-extrabold shadow-sm"
                            >
                                <Download className="h-4 w-4" />
                                Download PDF
                            </button>
                            <button
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white px-3.5 py-2 text-xs font-bold"
                            >
                                <Printer className="h-4 w-4" />
                                Print
                            </button>
                        </>
                    )}
                </div>
            </div>

            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                    Loading your report card...
                </div>
            ) : !released ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-10 text-center space-y-3">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                        <Clock className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-extrabold text-slate-900">Term {term} Result Not Yet Released</h2>
                    <p className="text-sm text-slate-600 max-w-md mx-auto">
                        {message || "Your report card is currently being finalized by School Administration and will appear here automatically once published."}
                    </p>
                </div>
            ) : !report ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    No subject scores found for Term {term}.
                </div>
            ) : (
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="p-5 sm:p-6 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h2 className="text-lg sm:text-xl font-black text-blue-950 uppercase">{report.branchName}</h2>
                            <p className="text-xs text-slate-500 font-semibold">{report.branchMotto}</p>
                        </div>
                        <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                                mode === "converted_pdf"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-blue-100 text-blue-800"
                            }`}
                        >
                            {mode === "converted_pdf" ? (
                                <>
                                    <Lock className="h-3.5 w-3.5" /> Official Locked Report Card
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Published Report Card
                                </>
                            )}
                        </span>
                    </div>

                    <div className="p-5 sm:p-6 space-y-5">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                <p className="text-[10px] font-bold uppercase text-slate-400">Student</p>
                                <p className="text-sm font-extrabold text-slate-900 truncate">{report.studentName}</p>
                                <p className="text-[11px] font-mono text-slate-500">{report.matricNumber}</p>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                                <p className="text-[10px] font-bold uppercase text-slate-400">Class Arm</p>
                                <p className="text-sm font-extrabold text-slate-900">{report.classArm}</p>
                                <p className="text-[11px] text-slate-500">{report.sessionName} · Term {report.term}</p>
                            </div>
                            <div className="rounded-xl bg-blue-50 p-3 border border-blue-200">
                                <p className="text-[10px] font-bold uppercase text-blue-600">Average Score</p>
                                <p className="text-xl font-black text-blue-900">{report.averageScore.toFixed(1)}%</p>
                            </div>
                            <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                                <p className="text-[10px] font-bold uppercase text-emerald-700">Class Position</p>
                                <p className="text-xl font-black text-emerald-900">
                                    {report.classPosition} <span className="text-xs font-bold">/ {report.classSize}</span>
                                </p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs sm:text-sm">
                                <thead>
                                    <tr className="bg-blue-950 text-white uppercase text-[11px] font-bold">
                                        <th className="py-2.5 px-3">Subject</th>
                                        <th className="py-2.5 px-3 text-center">C.A. (40)</th>
                                        <th className="py-2.5 px-3 text-center">Exam (60)</th>
                                        <th className="py-2.5 px-3 text-center">Total (100)</th>
                                        <th className="py-2.5 px-3 text-center">Grade</th>
                                        <th className="py-2.5 px-3 text-center">Pos.</th>
                                        <th className="py-2.5 px-3">Remark</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {report.subjects.map((s) => (
                                        <tr key={s.courseId} className="hover:bg-slate-50">
                                            <td className="py-2.5 px-3 font-bold text-slate-900">{s.courseName}</td>
                                            <td className="py-2.5 px-3 text-center">{s.caScore.toFixed(1)}</td>
                                            <td className="py-2.5 px-3 text-center">{s.examScore.toFixed(1)}</td>
                                            <td className="py-2.5 px-3 text-center font-black text-blue-800">{s.totalScore.toFixed(1)}</td>
                                            <td className="py-2.5 px-3 text-center font-extrabold">{s.grade}</td>
                                            <td className="py-2.5 px-3 text-center text-slate-600">{s.position}</td>
                                            <td className="py-2.5 px-3 text-slate-600">{s.remark}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Attendance & Behavioral Domains (when recorded by Class Teacher) */}
                        {(report.attendance || (report.behaviors && report.behaviors.length > 0)) && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                                {report.attendance && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                            <CalendarCheck className="h-4 w-4 text-blue-600" />
                                            Attendance &amp; Resumption
                                        </h3>
                                        <div className="grid grid-cols-3 gap-2 text-center">
                                            <div className="rounded-lg bg-white border border-slate-200 p-2">
                                                <p className="text-[10px] font-bold uppercase text-slate-400">Opened</p>
                                                <p className="text-sm font-black text-slate-900">{report.attendance.daysOpen}</p>
                                            </div>
                                            <div className="rounded-lg bg-white border border-emerald-200 p-2">
                                                <p className="text-[10px] font-bold uppercase text-emerald-600">Present</p>
                                                <p className="text-sm font-black text-emerald-800">{report.attendance.daysPresent}</p>
                                            </div>
                                            <div className="rounded-lg bg-white border border-rose-200 p-2">
                                                <p className="text-[10px] font-bold uppercase text-rose-600">Absent</p>
                                                <p className="text-sm font-black text-rose-800">{report.attendance.daysAbsent}</p>
                                            </div>
                                        </div>
                                        {report.attendance.nextTermStarts && (
                                            <p className="text-xs font-semibold text-slate-600 pt-1">
                                                Next Term Begins: <span className="font-black text-slate-900">{report.attendance.nextTermStarts}</span>
                                            </p>
                                        )}
                                    </div>
                                )}

                                {report.behaviors && report.behaviors.length > 0 && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                            Affective &amp; Psychomotor Ratings
                                        </h3>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                            {report.behaviors.map((b, idx) => (
                                                <div key={idx} className="flex items-center justify-between border-b border-slate-200/70 pb-1">
                                                    <span className="font-semibold text-slate-700 truncate pr-2">{b.name}</span>
                                                    <span className="font-black text-blue-800 shrink-0">{b.score}/5</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Official Remarks & Endorsements */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                                <div className="flex items-center justify-between">
                                    <p className="text-[11px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                                        <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                                        Class Teacher&apos;s Comment
                                    </p>
                                    <span className="text-[10px] font-bold text-emerald-700">Class Activities &amp; Behaviour</span>
                                </div>
                                <p className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed italic min-h-[44px]">
                                    &ldquo;{report.classTeacherComment || "Participates well in classroom activities and maintains good conduct."}&rdquo;
                                </p>
                                <div className="pt-2 border-t border-emerald-200/70 flex items-end justify-between gap-3">
                                    <div>
                                        {report.signatories?.classTeacher?.fullName && (
                                            <p className="text-[11px] font-black text-slate-900">
                                                {report.signatories.classTeacher.fullName}
                                            </p>
                                        )}
                                        <span className="text-[10px] font-bold text-slate-500">
                                            Class Teacher Signature &amp; Date
                                        </span>
                                    </div>
                                    {report.signatories?.classTeacher?.signatureUrl ? (
                                        <img
                                            src={viewableAssetUrl(report.signatories.classTeacher.signatureUrl)}
                                            alt="Class Teacher Signature"
                                            className="h-10 max-w-[120px] object-contain"
                                        />
                                    ) : (
                                        <span className="text-[10px] font-bold text-slate-400">__________________</span>
                                    )}
                                </div>
                            </div>

                            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2">
                                <div className="flex items-center justify-between">
                                    <p className="text-[11px] font-black uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                                        <MessageSquare className="h-3.5 w-3.5 text-blue-700" />
                                        {report.signatories?.principal?.officeTitle || "Principal"}&apos;s Comment
                                    </p>
                                    <span className="text-[10px] font-bold text-blue-700">Academic Performance</span>
                                </div>
                                <p className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed italic min-h-[44px]">
                                    &ldquo;{report.principalComment || getPerformancePrincipalComment(report.averageScore, report.term === 3)}&rdquo;
                                </p>
                                <div className="pt-2 border-t border-blue-200/70 flex items-end justify-between gap-3">
                                    <div>
                                        {report.signatories?.principal?.fullName && (
                                            <p className="text-[11px] font-black text-slate-900">
                                                {report.signatories.principal.fullName}
                                            </p>
                                        )}
                                        <span className="text-[10px] font-bold text-slate-500">
                                            {report.signatories?.principal?.officeTitle || "Principal"} Signature &amp; Stamp
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {report.signatories?.principal?.signatureUrl ? (
                                            <img
                                                src={viewableAssetUrl(report.signatories.principal.signatureUrl)}
                                                alt="Principal Signature"
                                                className="h-10 max-w-[120px] object-contain"
                                            />
                                        ) : (
                                            <span className="text-[10px] font-bold text-slate-400">__________________</span>
                                        )}
                                        {report.signatories?.schoolStampUrl && (
                                            <img
                                                src={viewableAssetUrl(report.signatories.schoolStampUrl)}
                                                alt="Official School Stamp"
                                                className="h-12 w-12 object-contain opacity-90"
                                            />
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
