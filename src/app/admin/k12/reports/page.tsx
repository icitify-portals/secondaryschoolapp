"use client";

import React, { useEffect, useState } from "react";
import { getK12OpsBootstrap } from "@/actions/k12-school-ops";
import { collateClassTermResults } from "@/actions/result-collation";
import { K12ReportCard } from "@/components/exams-records/ResultTemplates";
import { REPORT_TEMPLATE_CATALOG, type ReportTemplateCode } from "@/lib/report-templates-config";
import {
    downloadStudentReportPdf,
    downloadAllClassReportCardsPdf,
    downloadClassBroadsheetPdf,
} from "@/lib/k12-pdf-export";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    FileSpreadsheet,
    Loader2,
    Printer,
    ChevronLeft,
    Users,
    Award,
    RefreshCw,
    Download,
    Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function CollatedClassReportsPage() {
    const [loading, setLoading] = useState(true);
    const [collating, setCollating] = useState(false);

    const [units, setUnits] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);

    const [selectedUnitId, setSelectedUnitId] = useState<number>(0);
    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);
    const [selectedSessionId, setSelectedSessionId] = useState<number>(0);
    const [selectedTerm, setSelectedTerm] = useState<"1" | "2" | "3">("1");
    const [viewMode, setViewMode] = useState<"term" | "session">("term");

    const [collated, setCollated] = useState<any>(null);
    const [activeStudentReport, setActiveStudentReport] = useState<any>(null);
    const [printAllMode, setPrintAllMode] = useState(false);
    const [templateOverride, setTemplateOverride] = useState<ReportTemplateCode>("");

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        if (selectedGroupId && selectedSessionId) {
            runCollation();
        }
    }, [selectedGroupId, selectedSessionId, selectedTerm, viewMode]);

    const init = async () => {
        setLoading(true);
        const boot = await getK12OpsBootstrap();
        if (boot.success) {
            const uList = boot.units || [];
            const gList = boot.groups || [];
            const sList = boot.sessions || [];
            setUnits(uList);
            setGroups(gList);
            setSessions(sList);
            if (boot.activeSession) setSelectedSessionId(boot.activeSession.id);
            if (uList.length > 0) {
                setSelectedUnitId(uList[0].id);
                const firstG = gList.find((g: any) => g.unitId === uList[0].id) || gList[0];
                if (firstG) setSelectedGroupId(firstG.id);
            }
        }
        setLoading(false);
    };

    const runCollation = async () => {
        if (!selectedGroupId || !selectedSessionId) return;
        setCollating(true);
        setActiveStudentReport(null);
        setPrintAllMode(false);
        const effectiveTerm = viewMode === "session" ? "3" : selectedTerm;
        const res = await collateClassTermResults(selectedGroupId, selectedSessionId, effectiveTerm);
        if (res.success) {
            setCollated(res);
            setTemplateOverride(
                (viewMode === "session"
                    ? "annual_progress"
                    : res.templateCode || "secondary_standard") as ReportTemplateCode
            );
        } else {
            toast.error(res.error || "Failed to collate class results");
        }
        setCollating(false);
    };

    const filteredGroups = selectedUnitId
        ? groups.filter((g) => g.unitId === selectedUnitId)
        : groups;

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }

    // Print All Students in Class Mode
    if (printAllMode && collated?.students?.length > 0) {
        return (
            <div className="p-6 max-w-[1200px] mx-auto space-y-8 bg-slate-50 min-h-screen print:bg-white print:p-0">
                <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 print:hidden">
                    <Button variant="ghost" onClick={() => setPrintAllMode(false)} className="gap-2 font-bold">
                        <ChevronLeft className="w-4 h-4" />
                        Back to Broadsheet
                    </Button>
                    <div className="flex items-center gap-3">
                        <Badge className="bg-blue-100 text-blue-800 border-none">
                            {collated.students.length} Report Cards Ready
                        </Badge>
                        <Button onClick={() => window.print()} className="bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl gap-2">
                            <Printer className="w-4 h-4" />
                            Print All ({collated.students.length})
                        </Button>
                    </div>
                </div>
                {collated.students.map((st: any) => (
                    <div key={st.student.id} className="break-after-page">
                        <K12ReportCard
                            data={st.reportCardData}
                            term={selectedTerm}
                            templateCode={templateOverride || collated.templateCode}
                            customTemplates={collated.customTemplates || []}
                        />
                    </div>
                ))}
            </div>
        );
    }

    // Single Student Report Card View
    if (activeStudentReport && collated) {
        return (
            <div className="p-6 max-w-[1200px] mx-auto space-y-6 bg-slate-50 min-h-screen print:bg-white print:p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 print:hidden">
                    <Button variant="ghost" onClick={() => setActiveStudentReport(null)} className="gap-2 font-bold">
                        <ChevronLeft className="w-4 h-4" />
                        Back to Class Broadsheet
                    </Button>
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={templateOverride}
                            onChange={(e) => setTemplateOverride(e.target.value as ReportTemplateCode)}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                        >
                            {REPORT_TEMPLATE_CATALOG.map((t) => (
                                <option key={t.code} value={t.code}>
                                    {t.name}
                                </option>
                            ))}
                            {(collated.customTemplates || []).map((t: any) => (
                                <option key={t.code} value={t.code}>
                                    ★ {t.name}
                                </option>
                            ))}
                        </select>
                        <Button
                            variant="outline"
                            onClick={() => downloadStudentReportPdf(activeStudentReport, collated, viewMode)}
                            className="border-blue-300 text-blue-800 hover:bg-blue-50 font-bold rounded-xl gap-2"
                        >
                            <Download className="w-4 h-4" />
                            Download PDF
                        </Button>
                        <Button onClick={() => window.print()} className="bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl gap-2">
                            <Printer className="w-4 h-4" />
                            Print Report Card
                        </Button>
                    </div>
                </div>

                <K12ReportCard
                    data={activeStudentReport.reportCardData}
                    term={selectedTerm}
                    templateCode={templateOverride || collated.templateCode}
                    customTemplates={collated.customTemplates || []}
                />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-8 max-w-[1600px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-lg shadow-blue-200">
                        <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Collated Class Results &amp; Report Cards
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Automatically collates all subject teachers&apos; scores per term — <strong>3rd Term is automatically Cumulative</strong> across 1st, 2nd &amp; 3rd Terms.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
                        <button
                            type="button"
                            onClick={() => setViewMode("term")}
                            className={cn(
                                "px-3 py-1.5 rounded-lg text-xs font-black transition-all",
                                viewMode === "term"
                                    ? "bg-blue-700 text-white shadow"
                                    : "text-slate-600 hover:text-slate-900"
                            )}
                        >
                            Term by Term
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("session")}
                            className={cn(
                                "px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1",
                                viewMode === "session"
                                    ? "bg-blue-700 text-white shadow"
                                    : "text-slate-600 hover:text-slate-900"
                            )}
                        >
                            <Calendar className="w-3.5 h-3.5" />
                            Session by Session
                        </button>
                    </div>

                    <Button
                        variant="outline"
                        onClick={runCollation}
                        disabled={collating}
                        className="rounded-xl text-xs font-bold gap-2 bg-white"
                    >
                        {collating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        Refresh
                    </Button>
                    {collated?.students?.length > 0 && (
                        <>
                            <Button
                                variant="outline"
                                onClick={() => downloadClassBroadsheetPdf(collated, viewMode)}
                                className="rounded-xl text-xs font-bold gap-2 bg-white border-blue-200 text-blue-800 hover:bg-blue-50"
                            >
                                <Download className="w-4 h-4" />
                                Broadsheet PDF
                            </Button>
                            <Button
                                onClick={() => downloadAllClassReportCardsPdf(collated, viewMode)}
                                className="bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl gap-2 text-xs"
                            >
                                <Download className="w-4 h-4" />
                                All Report Cards PDF ({collated.students.length})
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => setPrintAllMode(true)}
                                className="rounded-xl text-xs font-bold gap-2 bg-white"
                            >
                                <Printer className="w-4 h-4" />
                                Print All
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* Filter Bar */}
            <Card className="rounded-2xl border-slate-200">
                <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                        <label className="text-[10px] font-black uppercase text-slate-400">Branch</label>
                        <select
                            value={selectedUnitId}
                            onChange={(e) => {
                                const uId = Number(e.target.value);
                                setSelectedUnitId(uId);
                                const firstG = groups.find((g) => g.unitId === uId);
                                if (firstG) setSelectedGroupId(firstG.id);
                            }}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-black uppercase text-slate-400">Class Arm</label>
                        <select
                            value={selectedGroupId}
                            onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {filteredGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-black uppercase text-slate-400">Academic Session</label>
                        <select
                            value={selectedSessionId}
                            onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                        >
                            {sessions.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-black uppercase text-slate-400">
                            {viewMode === "session" ? "Scope" : "Term"}
                        </label>
                        {viewMode === "session" ? (
                            <div className="mt-1 h-10 rounded-xl border border-blue-200 bg-blue-50 px-3 flex items-center text-xs font-black text-blue-900">
                                Full Session (1st + 2nd + 3rd Term)
                            </div>
                        ) : (
                            <select
                                value={selectedTerm}
                                onChange={(e) => setSelectedTerm(e.target.value as "1" | "2" | "3")}
                                className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                            >
                                <option value="1">1st Term</option>
                                <option value="2">2nd Term</option>
                                <option value="3">3rd Term (Cumulative Annual)</option>
                            </select>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Collated Broadsheet Table */}
            <Card className="rounded-2xl border-slate-200 overflow-hidden">
                <CardHeader className="bg-slate-50 border-b border-slate-200 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-lg font-black flex items-center gap-2">
                            <Award className="w-5 h-5 text-blue-700" />
                            {collated?.group?.name || "Class"} —{" "}
                            {viewMode === "session"
                                ? `Full Session Annual Broadsheet (${collated?.sessionName || ""})`
                                : selectedTerm === "3"
                                ? "3rd Term Cumulative Broadsheet"
                                : `Term ${selectedTerm} Collated Broadsheet`}
                        </CardTitle>
                        <CardDescription>
                            {collated?.subjects?.length || 0} subject(s) collated across{" "}
                            {collated?.students?.length || 0} student(s)
                        </CardDescription>
                    </div>
                    {(viewMode === "session" || selectedTerm === "3") && (
                        <Badge className="bg-blue-100 text-blue-800 border-none font-bold">
                            Cumulative Mode Active (1st + 2nd + 3rd Term)
                        </Badge>
                    )}
                </CardHeader>

                <CardContent className="p-0 overflow-x-auto">
                    {collating ? (
                        <div className="py-16 flex justify-center">
                            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                        </div>
                    ) : !collated || collated.students.length === 0 ? (
                        <div className="py-16 text-center text-slate-400">
                            <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
                            <p className="font-bold">No students enrolled in this class arm yet.</p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-blue-950 text-white text-[10px] uppercase">
                                    <th className="px-4 py-3 min-w-[180px]">Student</th>
                                    {collated.subjects.map((sub: any) => (
                                        <th key={sub.id} className="px-2 py-3 text-center whitespace-nowrap">
                                            {sub.code}
                                        </th>
                                    ))}
                                    {viewMode === "session" || selectedTerm === "3" ? (
                                        <>
                                            <th className="px-2 py-3 text-center">1st Avg</th>
                                            <th className="px-2 py-3 text-center">2nd Avg</th>
                                            <th className="px-2 py-3 text-center">3rd Avg</th>
                                            <th className="px-3 py-3 text-center bg-blue-800">Cum. Avg</th>
                                        </>
                                    ) : (
                                        <>
                                            <th className="px-3 py-3 text-center">Total</th>
                                            <th className="px-3 py-3 text-center bg-blue-800">Avg %</th>
                                        </>
                                    )}
                                    {collated.curriculum?.showClassPosition !== false && (
                                        <th className="px-3 py-3 text-center">Class Pos</th>
                                    )}
                                    <th className="px-4 py-3 text-right">Report Card</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {collated.students.map((st: any) => (
                                    <tr key={st.student.id} className="hover:bg-blue-50/40">
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-slate-900">{st.student.name}</div>
                                            <div className="text-[10px] font-mono text-slate-400">
                                                {st.student.admissionNumber || st.student.matricNumber}
                                            </div>
                                        </td>
                                        {collated.subjects.map((sub: any) => {
                                            const r = st.results.find((x: any) => x.courseId === sub.id);
                                            const val =
                                                viewMode === "session" || selectedTerm === "3"
                                                    ? r?.cumulativeScore
                                                    : r?.totalScore;
                                            return (
                                                <td key={sub.id} className="px-2 py-3 text-center font-bold">
                                                    {val !== undefined && val !== null ? val : "—"}
                                                </td>
                                            );
                                        })}
                                        {viewMode === "session" || selectedTerm === "3" ? (
                                            <>
                                                <td className="px-2 py-3 text-center text-slate-600">
                                                    {st.term1Average ?? "—"}
                                                </td>
                                                <td className="px-2 py-3 text-center text-slate-600">
                                                    {st.term2Average ?? "—"}
                                                </td>
                                                <td className="px-2 py-3 text-center text-slate-600">
                                                    {st.term3Average ?? "—"}
                                                </td>
                                                <td className="px-3 py-3 text-center font-black text-blue-900 bg-blue-50/60">
                                                    {st.cumulativeAverage}%
                                                </td>
                                            </>
                                        ) : (
                                            <>
                                                <td className="px-3 py-3 text-center font-bold">
                                                    {st.termTotal}
                                                </td>
                                                <td className="px-3 py-3 text-center font-black text-blue-900 bg-blue-50/60">
                                                    {st.termAverage}%
                                                </td>
                                            </>
                                        )}
                                        {collated.curriculum?.showClassPosition !== false && (
                                            <td className="px-3 py-3 text-center font-black text-emerald-700">
                                                {st.classPosition}
                                            </td>
                                        )}
                                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => downloadStudentReportPdf(st, collated, viewMode)}
                                                className="border-blue-200 text-blue-800 hover:bg-blue-50 font-bold rounded-lg text-[11px] h-8 px-2.5 gap-1"
                                            >
                                                <Download className="w-3.5 h-3.5" />
                                                PDF
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={() => setActiveStudentReport(st)}
                                                className="bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg text-[11px] h-8 px-3"
                                            >
                                                View / Print
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
