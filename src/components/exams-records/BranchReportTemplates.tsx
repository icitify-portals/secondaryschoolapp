"use client";

import React from "react";
import { Check } from "lucide-react";
import { levelLabel } from "@/lib/levels";
import {
    type BranchCurriculumConfig,
    type CustomReportTemplateDefinition,
    DEFAULT_WEEKLY_ASSESSMENTS,
    DEFAULT_SECONDARY_ASSESSMENTS,
    DEFAULT_PRIMARY_GRADE_BANDS,
    DEFAULT_SECONDARY_GRADE_BANDS,
    DEFAULT_SKILLS_LIST,
    DEFAULT_BEHAVIOURS_LIST,
    MINISTRY_SKILLS_BEHAVIOURS_COLUMNS,
    computeGradeFromBands,
} from "@/lib/report-templates-config";
import { getPerformancePrincipalComment } from "@/lib/report-comments";
import { viewableAssetUrl } from "@/lib/assets";

function parseBreakdown(result: any): { breakdown: Record<string, number>; remark: string } {
    const out: Record<string, number> = {};
    let remark = "";
    if (result?.breakdown && typeof result.breakdown === "object") {
        Object.assign(out, result.breakdown);
    }
    if (typeof result?.teacherRemark === "string" && result.teacherRemark.trim().startsWith("{")) {
        try {
            const parsed = JSON.parse(result.teacherRemark);
            if (parsed.__breakdown && typeof parsed.__breakdown === "object") {
                Object.assign(out, parsed.__breakdown);
            }
            if (typeof parsed.remark === "string") remark = parsed.remark;
        } catch {
            remark = result.teacherRemark;
        }
    } else if (typeof result?.teacherRemark === "string") {
        remark = result.teacherRemark;
    } else if (typeof result?.remark === "string") {
        remark = result.remark;
    }
    return { breakdown: out, remark };
}

function unpackRemarksAndDossier(data: any) {
    const rawRemarks = data?.remarks || {};
    let classTeacherComment = rawRemarks.classTeacherComment || "";
    let dossier: Record<string, any> = {};
    if (typeof classTeacherComment === "string" && classTeacherComment.trim().startsWith("{")) {
        try {
            const parsed = JSON.parse(classTeacherComment);
            if (parsed.__dossier) {
                classTeacherComment = parsed.comment || "";
                dossier = parsed.__dossier || {};
            }
        } catch {
            // plain text
        }
    }
    // Compute fallback average score for automatic performance-based Principal comment
    const rawResults: any[] = Array.isArray(data?.results) ? data.results : [];
    const avgFromData =
        typeof data?.cumulativeAverage === "number" && data?.isThirdTermCumulative
            ? data.cumulativeAverage
            : rawResults.length > 0
            ? Math.round(
                  (rawResults.reduce((s, r) => s + Number(r?.totalScore ?? r?.score ?? 0), 0) /
                      rawResults.length) *
                      10
              ) / 10
            : 0;

    const headTeacherComment =
        String(rawRemarks.headTeacherComment || "").trim() ||
        getPerformancePrincipalComment(avgFromData, Boolean(data?.isThirdTermCumulative || String(data?.term) === "3"));

    return {
        remarks: {
            ...rawRemarks,
            classTeacherComment,
            headTeacherComment,
            anecdote: rawRemarks.anecdote || dossier.anecdote || "",
        },
        vitals: { ...(dossier.vitals || {}), ...(data?.vitals || {}) },
        conduct: { ...(dossier.conduct || {}), ...(data?.conduct || {}) },
        nextTermNeeds: { ...(dossier.nextTermNeeds || {}), ...(data?.nextTermNeeds || {}) },
    };
}

function getTermHeading(term: string | number): string {
    const t = String(term);
    if (t === "2") return "2ND TERM";
    if (t === "3") return "3RD TERM";
    return "1ST TERM";
}

function lookupTraitRating(behaviors: any[], traitName: string): number {
    if (!Array.isArray(behaviors)) return 0;
    const norm = traitName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = behaviors.find((b) => {
        const bn = String(b?.name || b?.traitName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        return bn === norm || bn.includes(norm) || norm.includes(bn);
    });
    return Number(match?.score || match?.rating || 0);
}

/* ============================================================================
 * TEMPLATE 1: 1ST / 2ND / 3RD TERM PROGRESS REPORT (WEEKLY SUMMARY FORMAT)
 * Matches Uploaded Image 2 — Ideal for Nursery & Primary (or any branch)
 * ============================================================================ */
export const WeeklyProgressReportCard: React.FC<{
    data: any;
    term: string;
    templateCode?: string;
}> = ({ data, term }) => {
    const student = data?.student || {};
    const curriculum: BranchCurriculumConfig | undefined = data?.curriculum;
    const assessments = curriculum?.assessments?.length
        ? curriculum.assessments
        : DEFAULT_WEEKLY_ASSESSMENTS;
    const gradeBands = curriculum?.gradeBands?.length
        ? curriculum.gradeBands
        : DEFAULT_PRIMARY_GRADE_BANDS;
    const skills = curriculum?.skillsList?.length ? curriculum.skillsList : DEFAULT_SKILLS_LIST;
    const behaviours = curriculum?.behavioursList?.length
        ? curriculum.behavioursList
        : DEFAULT_BEHAVIOURS_LIST;

    const termNumber = parseInt(term, 10) || 1;
    const allResults: any[] = data?.results || [];
    const termResults = allResults.filter(
        (r) => !r.semester || Number(r.semester) === termNumber
    );
    const behaviors: any[] = data?.behaviors || [];
    const { remarks } = unpackRemarksAndDossier(data);
    const schoolName = data?.schoolName || student?.unitName || "MINARET SCHOOL";
    const classDisplay =
        student?.groupName ||
        levelLabel(student?.currentLevel ?? student?.level, student?.schoolSection || "primary");

    const ratingSummaries = ["1st Summary", "2nd Summary", "3rd Summary", "Term's Summary"];

    return (
        <div className="bg-white text-slate-900 max-w-[1050px] mx-auto p-6 md:p-8 border-2 border-slate-900 shadow-lg print:shadow-none print:border print:p-4 font-sans text-xs">
            {/* Title Header */}
            <div className="text-center border-b-2 border-slate-900 pb-3 mb-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">
                    {schoolName}
                </p>
                <h1 className="text-xl md:text-2xl font-black uppercase tracking-wide mt-0.5">
                    {getTermHeading(term)} PROGRESS REPORT
                </h1>
                <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-left text-[11px] border-t border-slate-300 pt-2">
                    <div>
                        <span className="font-bold uppercase text-slate-500">Name: </span>
                        <span className="font-extrabold uppercase">{student.name || "—"}</span>
                    </div>
                    <div>
                        <span className="font-bold uppercase text-slate-500">Class: </span>
                        <span className="font-extrabold uppercase">{classDisplay}</span>
                    </div>
                    <div>
                        <span className="font-bold uppercase text-slate-500">Admission No: </span>
                        <span className="font-bold font-mono">
                            {student.admissionNumber || student.matricNumber || "—"}
                        </span>
                    </div>
                    <div>
                        <span className="font-bold uppercase text-slate-500">Session: </span>
                        <span className="font-extrabold">{data?.session || "2026/2027"}</span>
                    </div>
                </div>
            </div>

            {/* A. SUBJECT ACADEMIC TABLE */}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-900 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100">
                            <th
                                rowSpan={2}
                                className="border border-slate-900 px-2 py-1.5 text-left align-bottom min-w-[165px]"
                            >
                                <div className="font-black uppercase text-[11px]">ACADEMIC</div>
                                <div className="font-bold uppercase mt-1">A. SUBJECT</div>
                            </th>
                            {assessments.map((a) => (
                                <th
                                    key={a.key}
                                    colSpan={2}
                                    className="border border-slate-900 px-1 py-1 text-center align-top"
                                >
                                    {a.weekLabel && (
                                        <div className="text-[9px] font-bold border-b border-slate-400 pb-0.5 mb-0.5">
                                            {a.weekLabel}
                                        </div>
                                    )}
                                    <div className="font-black leading-tight">{a.label}</div>
                                    <div className="font-extrabold text-[9px]">{a.maxScore}%</div>
                                </th>
                            ))}
                            <th
                                colSpan={2}
                                className="border border-slate-900 px-1 py-1 text-center font-black"
                            >
                                Summary for the Term
                            </th>
                            <th
                                rowSpan={2}
                                className="border border-slate-900 px-1 py-1 text-center font-black w-14"
                            >
                                CLASS AVERAGE
                            </th>
                            {curriculum?.showSubjectPosition !== false && (
                                <th
                                    rowSpan={2}
                                    className="border border-slate-900 px-1 py-1 text-center font-black w-12"
                                >
                                    POSITION
                                </th>
                            )}
                            <th
                                rowSpan={2}
                                className="border border-slate-900 px-2 py-1 text-center font-black w-20"
                            >
                                REMARKS
                            </th>
                        </tr>
                        <tr className="bg-slate-50 text-[8px] font-bold uppercase">
                            {assessments.map((a) => (
                                <React.Fragment key={`${a.key}-sub`}>
                                    <th className="border border-slate-900 px-1 py-1 text-center">
                                        Mark Obt.ble
                                    </th>
                                    <th className="border border-slate-900 px-1 py-1 text-center">
                                        Mark Obt.ed
                                    </th>
                                </React.Fragment>
                            ))}
                            <th className="border border-slate-900 px-1 py-1 text-center">
                                Mark Obt.ble
                            </th>
                            <th className="border border-slate-900 px-1 py-1 text-center">
                                Mark Obt.ed
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {termResults.map((r, idx) => {
                            const { breakdown, remark } = parseBreakdown(r);
                            const total = Number(r.totalScore ?? r.score ?? 0);
                            const graded = computeGradeFromBands(total, gradeBands);
                            const caSum = Number(r.caScore ?? 0);
                            const examVal = Number(r.examScore ?? 0);
                            const nonExamCols = assessments.filter((a) => !a.isExam);

                            return (
                                <tr key={idx} className="even:bg-slate-50/40">
                                    <td className="border border-slate-900 px-2 py-1 font-bold uppercase">
                                        {r.title || r.courseName || r.subject || "Subject"}
                                    </td>
                                    {assessments.map((a, aIdx) => {
                                        let val: number | string = breakdown[a.key] ?? "";
                                        if (val === "") {
                                            if (a.isExam && examVal > 0) val = examVal;
                                            else if (!a.isExam && aIdx === 0 && nonExamCols.length === 1 && caSum > 0)
                                                val = caSum;
                                        }
                                        return (
                                            <React.Fragment key={`${idx}-${a.key}`}>
                                                <td className="border border-slate-900 px-1 py-1 text-center text-slate-500">
                                                    {a.maxScore}
                                                </td>
                                                <td className="border border-slate-900 px-1 py-1 text-center font-bold">
                                                    {val !== "" ? val : "—"}
                                                </td>
                                            </React.Fragment>
                                        );
                                    })}
                                    <td className="border border-slate-900 px-1 py-1 text-center text-slate-500">
                                        100
                                    </td>
                                    <td className="border border-slate-900 px-1 py-1 text-center font-black">
                                        {total}
                                    </td>
                                    <td className="border border-slate-900 px-1 py-1 text-center">
                                        {r.classAverage ?? "—"}
                                    </td>
                                    {curriculum?.showSubjectPosition !== false && (
                                        <td className="border border-slate-900 px-1 py-1 text-center">
                                            {r.rankClass || r.position || "—"}
                                        </td>
                                    )}
                                    <td className="border border-slate-900 px-1.5 py-1 text-center font-semibold">
                                        {remark || graded.remark}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* B. SKILLS & C. BEHAVIOURS (5-4-3-2-1 TICK MATRIX) */}
            <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-900 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100">
                            <th
                                rowSpan={2}
                                className="border border-slate-900 px-2 py-1 text-left font-black uppercase w-44"
                            >
                                B. SKILLS
                            </th>
                            {ratingSummaries.map((s) => (
                                <th
                                    key={s}
                                    colSpan={5}
                                    className="border border-slate-900 px-1 py-1 text-center font-bold"
                                >
                                    {s}
                                </th>
                            ))}
                        </tr>
                        <tr className="bg-slate-50">
                            {ratingSummaries.map((s) =>
                                [5, 4, 3, 2, 1].map((n) => (
                                    <th
                                        key={`${s}-${n}`}
                                        className="border border-slate-900 px-0.5 py-0.5 text-center font-bold w-5"
                                    >
                                        {n}
                                    </th>
                                ))
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {skills.map((skill) => {
                            const rating = lookupTraitRating(behaviors, skill);
                            return (
                                <tr key={skill}>
                                    <td className="border border-slate-900 px-2 py-1 font-bold uppercase">
                                        {skill}
                                    </td>
                                    {ratingSummaries.map((s, sIdx) =>
                                        [5, 4, 3, 2, 1].map((n) => {
                                            const ticked = sIdx === 3 && rating === n;
                                            return (
                                                <td
                                                    key={`${skill}-${s}-${n}`}
                                                    className="border border-slate-900 text-center py-0.5"
                                                >
                                                    {ticked ? (
                                                        <Check className="w-3 h-3 mx-auto stroke-[3] text-slate-900" />
                                                    ) : null}
                                                </td>
                                            );
                                        })
                                    )}
                                </tr>
                            );
                        })}
                        <tr className="bg-slate-100">
                            <td
                                colSpan={21}
                                className="border border-slate-900 py-1 text-center font-black uppercase tracking-widest"
                            >
                                RATINGS
                            </td>
                        </tr>
                        <tr className="bg-slate-50">
                            <th className="border border-slate-900 px-2 py-1 text-left font-black uppercase">
                                C. BEHAVIOURS
                            </th>
                            {ratingSummaries.map((s) => (
                                <th
                                    key={`beh-${s}`}
                                    colSpan={5}
                                    className="border border-slate-900 px-1 py-1 text-center font-bold uppercase text-[9px]"
                                >
                                    {s}
                                </th>
                            ))}
                        </tr>
                        {behaviours.map((beh) => {
                            const rating = lookupTraitRating(behaviors, beh);
                            return (
                                <tr key={beh}>
                                    <td className="border border-slate-900 px-2 py-1 font-bold uppercase">
                                        {beh}
                                    </td>
                                    {ratingSummaries.map((s, sIdx) =>
                                        [5, 4, 3, 2, 1].map((n) => {
                                            const ticked = sIdx === 3 && rating === n;
                                            return (
                                                <td
                                                    key={`${beh}-${s}-${n}`}
                                                    className="border border-slate-900 text-center py-0.5"
                                                >
                                                    {ticked ? (
                                                        <Check className="w-3 h-3 mx-auto stroke-[3] text-slate-900" />
                                                    ) : null}
                                                </td>
                                            );
                                        })
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* TICK RATING KEY */}
            <div className="border border-slate-900 mt-2 px-3 py-1.5 text-[10px] font-bold flex flex-wrap justify-between gap-2 bg-slate-50">
                <span>TICK RATING (✓) KEY:</span>
                <span>5. EXCELLENT;</span>
                <span>4. GOOD;</span>
                <span>3. FAIR;</span>
                <span>2. POOR;</span>
                <span>1. VERY POOR</span>
            </div>

            {/* COMMENTS FOOTER */}
            <div className="mt-4 space-y-3 text-[11px]">
                <div className="font-black uppercase">COMMENTS:</div>
                <div className="flex flex-col md:flex-row md:items-end gap-2">
                    <span className="font-bold whitespace-nowrap">(I) CLASS TEACHER:</span>
                    <div className="flex-1 border-b border-slate-800 pb-0.5 min-h-[20px] font-medium">
                        {remarks.classTeacherComment || ""}
                    </div>
                    <span className="font-bold whitespace-nowrap ml-2">SIGNATURE:</span>
                    <div className="w-40 border-b border-slate-800 pb-0.5 flex flex-col items-center justify-end min-h-[30px]">
                        {data?.signatories?.classTeacher?.signatureUrl && (
                            <img
                                src={viewableAssetUrl(data.signatories.classTeacher.signatureUrl)}
                                alt="Class Teacher Signature"
                                className="h-8 max-w-full object-contain"
                            />
                        )}
                        {data?.signatories?.classTeacher?.fullName && (
                            <span className="text-[9px] font-bold text-slate-600 leading-none">
                                {data.signatories.classTeacher.fullName}
                            </span>
                        )}
                    </div>
                </div>
                <div className="flex flex-col md:flex-row md:items-end gap-2">
                    <span className="font-bold whitespace-nowrap">
                        (II) {(data?.signatories?.principal?.officeTitle || "HEAD TEACHER").toUpperCase()}:
                    </span>
                    <div className="flex-1 border-b border-slate-800 pb-0.5 min-h-[20px] font-medium">
                        {remarks.headTeacherComment || ""}
                    </div>
                    <span className="font-bold whitespace-nowrap ml-2">SIGNATURE:</span>
                    <div className="w-44 border-b border-slate-800 pb-0.5 flex items-end justify-center gap-1.5 min-h-[34px]">
                        <div className="flex flex-col items-center">
                            {data?.signatories?.principal?.signatureUrl && (
                                <img
                                    src={viewableAssetUrl(data.signatories.principal.signatureUrl)}
                                    alt="Principal Signature"
                                    className="h-8 max-w-[110px] object-contain"
                                />
                            )}
                            {data?.signatories?.principal?.fullName && (
                                <span className="text-[9px] font-bold text-slate-600 leading-none">
                                    {data.signatories.principal.fullName}
                                </span>
                            )}
                        </div>
                        {data?.signatories?.schoolStampUrl && (
                            <img
                                src={viewableAssetUrl(data.signatories.schoolStampUrl)}
                                alt="School Stamp"
                                className="h-10 w-10 object-contain opacity-90"
                            />
                        )}
                    </div>
                </div>
                <div className="flex items-end gap-2 pt-1">
                    <span className="font-bold whitespace-nowrap">(III) NEXT TERM BEGINS:</span>
                    <div className="w-56 border-b border-slate-800 pb-0.5 font-bold">
                        {remarks.nextTermStarts || ""}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * TEMPLATE 2: ANNUAL PROGRESS REPORT
 * Matches Uploaded Image 1 — 1st/2nd/3rd Term + Annual Summary
 * ============================================================================ */
export const AnnualProgressReportCard: React.FC<{
    data: any;
    term: string;
    templateCode?: string;
}> = ({ data }) => {
    const student = data?.student || {};
    const curriculum: BranchCurriculumConfig | undefined = data?.curriculum;
    const gradeBands = curriculum?.gradeBands?.length
        ? curriculum.gradeBands
        : DEFAULT_PRIMARY_GRADE_BANDS;
    const skills = curriculum?.skillsList?.length ? curriculum.skillsList : DEFAULT_SKILLS_LIST;
    const behaviours = curriculum?.behavioursList?.length
        ? curriculum.behavioursList
        : DEFAULT_BEHAVIOURS_LIST;

    const allResults: any[] = data?.results || [];
    const behaviors: any[] = data?.behaviors || [];
    const schoolName = data?.schoolName || student?.unitName || "MINARET SCHOOL";
    const classDisplay =
        student?.groupName ||
        levelLabel(student?.currentLevel ?? student?.level, student?.schoolSection || "primary");

    // Aggregate results by subject across Terms 1, 2, 3
    const subjectMap = new Map<
        string,
        { title: string; t1?: number; t2?: number; t3?: number }
    >();
    for (const r of allResults) {
        const title = r.title || r.courseName || r.subject || "Subject";
        const key = title.toUpperCase();
        if (!subjectMap.has(key)) subjectMap.set(key, { title });
        const entry = subjectMap.get(key)!;
        const score = Number(r.totalScore ?? r.score ?? 0);
        const sem = Number(r.semester || 1);
        if (sem === 1) entry.t1 = score;
        else if (sem === 2) entry.t2 = score;
        else entry.t3 = score;
    }
    const rows = Array.from(subjectMap.values());

    return (
        <div className="bg-white text-slate-900 max-w-[1000px] mx-auto p-6 md:p-8 border-2 border-slate-900 shadow-lg print:shadow-none print:border print:p-4 font-sans text-xs">
            <div className="text-center border-b-2 border-slate-900 pb-3 mb-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">
                    {schoolName}
                </p>
                <h1 className="text-2xl font-black uppercase tracking-wide mt-0.5">
                    ANNUAL PROGRESS REPORT
                </h1>
                <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-left text-[11px] border-t border-slate-300 pt-2">
                    <div>
                        <span className="font-bold text-slate-500">NAME: </span>
                        <span className="font-extrabold uppercase">{student.name || "—"}</span>
                    </div>
                    <div>
                        <span className="font-bold text-slate-500">CLASS: </span>
                        <span className="font-extrabold uppercase">{classDisplay}</span>
                    </div>
                    <div>
                        <span className="font-bold text-slate-500">ADM NO: </span>
                        <span className="font-mono font-bold">
                            {student.admissionNumber || student.matricNumber || "—"}
                        </span>
                    </div>
                    <div>
                        <span className="font-bold text-slate-500">SESSION: </span>
                        <span className="font-extrabold">{data?.session || "2026/2027"}</span>
                    </div>
                </div>
            </div>

            {/* ACADEMIC ANNUAL TABLE */}
            <table className="w-full border-collapse border border-slate-900 text-[11px]">
                <thead>
                    <tr className="bg-slate-100">
                        <th rowSpan={2} className="border border-slate-900 px-3 py-2 text-left font-black uppercase">
                            ACADEMIC
                        </th>
                        <th className="border border-slate-900 px-2 py-1 text-center font-bold">
                            Summary for 1st Term
                        </th>
                        <th className="border border-slate-900 px-2 py-1 text-center font-bold">
                            Summary for 2nd Term
                        </th>
                        <th className="border border-slate-900 px-2 py-1 text-center font-bold">
                            Summary for 3rd Term
                        </th>
                        <th colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-black">
                            Annual Summary
                        </th>
                        <th rowSpan={2} className="border border-slate-900 px-2 py-1 text-center font-black">
                            WEIGHTING
                        </th>
                        <th rowSpan={2} className="border border-slate-900 px-2 py-1 text-center font-black">
                            REMARKS
                        </th>
                    </tr>
                    <tr className="bg-slate-50 text-[9px] font-bold uppercase">
                        <th className="border border-slate-900 px-1 py-1 text-center">Mark Obtained</th>
                        <th className="border border-slate-900 px-1 py-1 text-center">Mark Obtained</th>
                        <th className="border border-slate-900 px-1 py-1 text-center">Mark Obtained</th>
                        <th className="border border-slate-900 px-1 py-1 text-center">Mark Obtainable</th>
                        <th className="border border-slate-900 px-1 py-1 text-center">Mark Obtained</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => {
                        const termsPresent = [row.t1, row.t2, row.t3].filter(
                            (v): v is number => typeof v === "number"
                        );
                        const sum = termsPresent.reduce((a, b) => a + b, 0);
                        const obtainable = Math.max(termsPresent.length, 1) * 100;
                        const avg = termsPresent.length > 0 ? Math.round(sum / termsPresent.length) : 0;
                        const graded = computeGradeFromBands(avg, gradeBands);
                        return (
                            <tr key={i} className="even:bg-slate-50/40">
                                <td className="border border-slate-900 px-3 py-1.5 font-bold uppercase">
                                    {row.title}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center">
                                    {row.t1 ?? "—"}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center">
                                    {row.t2 ?? "—"}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center">
                                    {row.t3 ?? "—"}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center text-slate-500">
                                    {obtainable}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center font-black">
                                    {sum}
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center font-bold">
                                    {avg}%
                                </td>
                                <td className="border border-slate-900 px-2 py-1.5 text-center font-semibold">
                                    {graded.remark}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            {/* SKILLS & BEHAVIOURS ANNUAL SUMMARY */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-9 space-y-4">
                    <table className="w-full border-collapse border border-slate-900 text-[10px]">
                        <thead>
                            <tr className="bg-slate-100 uppercase font-black">
                                <th className="border border-slate-900 px-2 py-1.5 text-left w-48">SKILLS</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">1ST TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">2ND TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">3RD TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">AVERAGE RATING</th>
                            </tr>
                        </thead>
                        <tbody>
                            {skills.map((skill) => {
                                const r = lookupTraitRating(behaviors, skill);
                                return (
                                    <tr key={skill}>
                                        <td className="border border-slate-900 px-2 py-1 font-bold uppercase">
                                            {skill}
                                        </td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">{r || "—"}</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center font-black">
                                            {r || "—"}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    <table className="w-full border-collapse border border-slate-900 text-[10px]">
                        <thead>
                            <tr className="bg-slate-100 uppercase font-black">
                                <th className="border border-slate-900 px-2 py-1.5 text-left w-48">
                                    C. BEHAVIOURS
                                </th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">1ST TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">2ND TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">3RD TERM</th>
                                <th className="border border-slate-900 px-2 py-1.5 text-center">AVERAGE RATING</th>
                            </tr>
                        </thead>
                        <tbody>
                            {behaviours.map((beh) => {
                                const r = lookupTraitRating(behaviors, beh);
                                return (
                                    <tr key={beh}>
                                        <td className="border border-slate-900 px-2 py-1 font-bold uppercase">
                                            {beh}
                                        </td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">{r || "—"}</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                                        <td className="border border-slate-900 px-2 py-1 text-center font-black">
                                            {r || "—"}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="md:col-span-3 border border-slate-900 p-3 bg-slate-50 text-center space-y-2">
                    <p className="font-black uppercase text-xs">NOTE</p>
                    <p className="text-[11px] leading-relaxed font-medium">
                        Enter into the appropriate column the average rating per term for Skills and Behaviour.
                    </p>
                </div>
            </div>

            <div className="border-t-2 border-b-2 border-slate-900 mt-4 py-1.5 text-[10px] font-bold flex flex-wrap justify-between gap-2">
                <span>TICK RATING (✓) KEY:</span>
                <span>5. EXCELLENT;</span>
                <span>4. GOOD;</span>
                <span>3. FAIR;</span>
                <span>2. POOR;</span>
                <span>1. VERY POOR</span>
            </div>

            {/* Annual Class Teacher & Principal Remarks */}
            {(() => {
                const { remarks: annualRemarks } = unpackRemarksAndDossier(data);
                return (
                    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px]">
                        <div className="border border-slate-800 rounded-lg p-3 space-y-1.5 bg-slate-50/50">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase text-slate-800">
                                    Class Teacher&apos;s Comment
                                </span>
                                <span className="text-[9px] font-bold text-slate-500">
                                    Class Activities &amp; Behaviour
                                </span>
                            </div>
                            <p className="min-h-[28px] font-medium italic text-slate-800">
                                {annualRemarks.classTeacherComment || "—"}
                            </p>
                            <div className="border-t border-slate-300 pt-1.5 text-[10px] text-slate-500 flex items-end justify-between gap-2">
                                <div>
                                    {data?.signatories?.classTeacher?.fullName && (
                                        <p className="text-[10px] font-black text-slate-800">{data.signatories.classTeacher.fullName}</p>
                                    )}
                                    <span>Class Teacher Signature &amp; Date</span>
                                </div>
                                {data?.signatories?.classTeacher?.signatureUrl && (
                                    <img
                                        src={viewableAssetUrl(data.signatories.classTeacher.signatureUrl)}
                                        alt="Class Teacher Signature"
                                        className="h-9 max-w-[110px] object-contain"
                                    />
                                )}
                            </div>
                        </div>
                        <div className="border border-slate-800 rounded-lg p-3 space-y-1.5 bg-slate-50/50">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase text-slate-800">
                                    {data?.signatories?.principal?.officeTitle || "Principal / Head Teacher"}&apos;s Comment
                                </span>
                                <span className="text-[9px] font-bold text-slate-500">
                                    Academic Performance
                                </span>
                            </div>
                            <p className="min-h-[28px] font-medium italic text-slate-800">
                                {annualRemarks.headTeacherComment || "—"}
                            </p>
                            <div className="border-t border-slate-300 pt-1.5 text-[10px] text-slate-500 flex items-end justify-between gap-2">
                                <div>
                                    {data?.signatories?.principal?.fullName && (
                                        <p className="text-[10px] font-black text-slate-800">{data.signatories.principal.fullName}</p>
                                    )}
                                    <span>Sign &amp; Stamp · Next Term: {annualRemarks.nextTermStarts || "—"}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {data?.signatories?.principal?.signatureUrl && (
                                        <img
                                            src={viewableAssetUrl(data.signatories.principal.signatureUrl)}
                                            alt="Principal Signature"
                                            className="h-9 max-w-[110px] object-contain"
                                        />
                                    )}
                                    {data?.signatories?.schoolStampUrl && (
                                        <img
                                            src={viewableAssetUrl(data.signatories.schoolStampUrl)}
                                            alt="School Stamp"
                                            className="h-11 w-11 object-contain opacity-90"
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
};

/* ============================================================================
 * TEMPLATE 3: MINISTRY OF EDUCATION COMPREHENSIVE DOSSIER REPORT CARD
 * Matches Uploaded Image 3 — Attendance, Conduct, Physical Health, Performance,
 * 22-Trait Skills & Behaviours Grid, Anecdote & Next Term Needs
 * ============================================================================ */
export const MinistryComprehensiveReportCard: React.FC<{
    data: any;
    term: string;
    templateCode?: string;
}> = ({ data, term }) => {
    const student = data?.student || {};
    const curriculum: BranchCurriculumConfig | undefined = data?.curriculum;
    const gradeBands = curriculum?.gradeBands?.length
        ? curriculum.gradeBands
        : DEFAULT_PRIMARY_GRADE_BANDS;

    const termNumber = parseInt(term, 10) || 1;
    const allResults: any[] = data?.results || [];
    const termResults = allResults.filter(
        (r) => !r.semester || Number(r.semester) === termNumber
    );
    const behaviors: any[] = data?.behaviors || [];
    const { remarks, vitals, conduct, nextTermNeeds } = unpackRemarksAndDossier(data);

    const schoolName = data?.schoolName || student?.unitName || "MINISTRY OF EDUCATION — SCHOOL REPORT";
    const classDisplay =
        student?.groupName ||
        levelLabel(student?.currentLevel ?? student?.level, student?.schoolSection || "primary");

    const totalObtained = termResults.reduce((s, r) => s + Number(r.totalScore ?? r.score ?? 0), 0);
    const totalObtainable = termResults.length * 100;
    const percentage = totalObtainable > 0 ? Math.round((totalObtained / totalObtainable) * 1000) / 10 : 0;
    const overallGrade = computeGradeFromBands(percentage, gradeBands);

    return (
        <div className="bg-white text-slate-900 max-w-[1050px] mx-auto p-6 md:p-8 border-2 border-slate-900 shadow-lg print:shadow-none print:border print:p-4 font-sans text-xs space-y-4">
            {/* Header */}
            <div className="text-center border-b-2 border-slate-900 pb-2">
                <h1 className="text-xl font-black uppercase tracking-wider">{schoolName}</h1>
                <p className="text-sm font-extrabold uppercase tracking-widest mt-0.5">
                    {getTermHeading(term)} ASSESSMENT REPORT
                </p>
                <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-left text-[11px]">
                    <div>
                        <span className="font-bold">NAME: </span>
                        <span className="font-black uppercase">{student.name || "—"}</span>
                    </div>
                    <div>
                        <span className="font-bold">YEAR: </span>
                        <span className="font-bold">{data?.session || "2026/2027"}</span>
                    </div>
                    <div>
                        <span className="font-bold">CLASS: </span>
                        <span className="font-bold uppercase">{classDisplay}</span>
                    </div>
                    <div>
                        <span className="font-bold">DATE: </span>
                        <span className="font-bold">{new Date().toLocaleDateString()}</span>
                    </div>
                </div>
            </div>

            {/* 1. ATTENDANCE */}
            <div>
                <div className="flex justify-between items-center text-[11px] font-black uppercase mb-1">
                    <span>1. ATTENDANCE</span>
                    <span className="font-bold text-slate-600">(Regularity &amp; Punctuality)</span>
                </div>
                <table className="w-full border-collapse border border-slate-900 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100">
                            <th className="border border-slate-900 px-2 py-1 text-left w-1/3" />
                            <th className="border border-slate-900 px-2 py-1 text-center font-black">School</th>
                            <th className="border border-slate-900 px-2 py-1 text-center font-black">
                                Sports &amp; Athletics
                            </th>
                            <th className="border border-slate-900 px-2 py-1 text-center font-black">
                                Other Organized Activities
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td className="border border-slate-900 px-2 py-1 font-bold">
                                No. of times School Opened / Activities held
                            </td>
                            <td className="border border-slate-900 px-2 py-1 text-center font-bold">
                                {remarks.daysOpen ?? "—"}
                            </td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                        </tr>
                        <tr>
                            <td className="border border-slate-900 px-2 py-1 font-bold">No. of times Present</td>
                            <td className="border border-slate-900 px-2 py-1 text-center font-bold">
                                {remarks.daysPresent ?? "—"}
                            </td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                        </tr>
                        <tr>
                            <td className="border border-slate-900 px-2 py-1 font-bold">No. of times Absent</td>
                            <td className="border border-slate-900 px-2 py-1 text-center font-bold">
                                {remarks.daysAbsent ?? "—"}
                            </td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                            <td className="border border-slate-900 px-2 py-1 text-center">—</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            {/* 2. CONDUCT & 3. PHYSICAL DEVELOPMENT */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <div className="text-[11px] font-black uppercase mb-1">
                        2. CONDUCT — Special Reports During The Term
                    </div>
                    <table className="w-full border-collapse border border-slate-900 text-[10px]">
                        <thead>
                            <tr className="bg-slate-100">
                                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-black text-emerald-800">
                                    GREEN for Exemplary Conduct
                                </th>
                                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-black text-rose-800">
                                    RED for Bad Conduct
                                </th>
                            </tr>
                            <tr className="bg-slate-50 font-bold">
                                <th className="border border-slate-900 px-1 py-0.5 text-center w-14">Number</th>
                                <th className="border border-slate-900 px-2 py-0.5 text-left">Deed</th>
                                <th className="border border-slate-900 px-1 py-0.5 text-center w-14">Number</th>
                                <th className="border border-slate-900 px-2 py-0.5 text-left">Comments</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="border border-slate-900 px-1 py-2 text-center">
                                    {conduct.greenCount ?? "0"}
                                </td>
                                <td className="border border-slate-900 px-2 py-2">
                                    {conduct.greenDeed || "—"}
                                </td>
                                <td className="border border-slate-900 px-1 py-2 text-center">
                                    {conduct.redCount ?? "0"}
                                </td>
                                <td className="border border-slate-900 px-2 py-2">
                                    {conduct.redComment || "—"}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div>
                    <div className="text-[11px] font-black uppercase mb-1">
                        3. PHYSICAL DEVELOPMENT, HEALTH AND CLEANLINESS
                    </div>
                    <table className="w-full border-collapse border border-slate-900 text-[10px]">
                        <thead>
                            <tr className="bg-slate-100 font-black">
                                <th className="border border-slate-900 px-1.5 py-1 text-center">HEIGHT (m)</th>
                                <th className="border border-slate-900 px-1.5 py-1 text-center">WEIGHT (kg)</th>
                                <th className="border border-slate-900 px-1.5 py-1 text-center">
                                    Days Absent (Illness)
                                </th>
                                <th className="border border-slate-900 px-1.5 py-1 text-center">Nature of Illness</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="border border-slate-900 px-1.5 py-2 text-center font-bold">
                                    {vitals.height || "—"}
                                </td>
                                <td className="border border-slate-900 px-1.5 py-2 text-center font-bold">
                                    {vitals.weight || "—"}
                                </td>
                                <td className="border border-slate-900 px-1.5 py-2 text-center">
                                    {vitals.illnessDays ?? "0"}
                                </td>
                                <td className="border border-slate-900 px-1.5 py-2 text-center">
                                    {vitals.natureOfIllness || "Nil"}
                                </td>
                            </tr>
                            <tr>
                                <td colSpan={2} className="border border-slate-900 px-2 py-1 font-bold">
                                    Cleanliness Rating: {vitals.cleanlinessRating || "Good"}
                                </td>
                                <td colSpan={2} className="border border-slate-900 px-2 py-1 font-bold">
                                    Remarks: {vitals.healthRemarks || "Fit"}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 4. PERFORMANCE IN SUBJECTS */}
            <div>
                <div className="text-[11px] font-black uppercase mb-1">4. PERFORMANCE IN SUBJECTS</div>
                <table className="w-full border-collapse border border-slate-900 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100 font-black">
                            <th className="border border-slate-900 px-2 py-1.5 text-left">SUBJECT</th>
                            <th className="border border-slate-900 px-1.5 py-1.5 text-center">Max Mk Obt</th>
                            <th className="border border-slate-900 px-1.5 py-1.5 text-center">Cont. Assess.</th>
                            <th className="border border-slate-900 px-1.5 py-1.5 text-center">Sum. Test / Exam</th>
                            <th className="border border-slate-900 px-1.5 py-1.5 text-center">
                                Total (Weighted Avg)
                            </th>
                            <th className="border border-slate-900 px-1.5 py-1.5 text-center">Grade</th>
                            <th className="border border-slate-900 px-2 py-1.5 text-center">Remark</th>
                        </tr>
                    </thead>
                    <tbody>
                        {termResults.map((r, i) => {
                            const { remark } = parseBreakdown(r);
                            const total = Number(r.totalScore ?? r.score ?? 0);
                            const graded = computeGradeFromBands(total, gradeBands);
                            return (
                                <tr key={i} className="even:bg-slate-50/40">
                                    <td className="border border-slate-900 px-2 py-1 font-bold">
                                        {r.title || r.courseName || r.subject}
                                    </td>
                                    <td className="border border-slate-900 px-1.5 py-1 text-center text-slate-500">
                                        100
                                    </td>
                                    <td className="border border-slate-900 px-1.5 py-1 text-center">
                                        {Number(r.caScore ?? 0)}
                                    </td>
                                    <td className="border border-slate-900 px-1.5 py-1 text-center">
                                        {Number(r.examScore ?? 0)}
                                    </td>
                                    <td className="border border-slate-900 px-1.5 py-1 text-center font-black">
                                        {total}
                                    </td>
                                    <td className="border border-slate-900 px-1.5 py-1 text-center font-black">
                                        {r.grade || graded.grade}
                                    </td>
                                    <td className="border border-slate-900 px-2 py-1 text-center">
                                        {remark || graded.remark}
                                    </td>
                                </tr>
                            );
                        })}
                        <tr className="bg-slate-100 font-black">
                            <td className="border border-slate-900 px-2 py-1.5 uppercase">TOTAL / SUMMARY</td>
                            <td className="border border-slate-900 px-1.5 py-1.5 text-center">
                                {totalObtainable}
                            </td>
                            <td colSpan={2} className="border border-slate-900 px-2 py-1.5 text-center">
                                Percentage: {percentage}%
                            </td>
                            <td className="border border-slate-900 px-1.5 py-1.5 text-center">
                                {totalObtained}
                            </td>
                            <td className="border border-slate-900 px-1.5 py-1.5 text-center">
                                {overallGrade.grade}
                            </td>
                            <td className="border border-slate-900 px-2 py-1.5 text-center">
                                {overallGrade.remark}
                            </td>
                        </tr>
                    </tbody>
                </table>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px] font-bold mt-1.5">
                    <div>% Scores: <span className="font-black">{percentage}%</span></div>
                    <div>Class Highest %: <span className="font-black">{data?.classHighestPct ?? "—"}</span></div>
                    <div>Class Lowest %: <span className="font-black">{data?.classLowestPct ?? "—"}</span></div>
                    {curriculum?.showClassPosition !== false && (
                        <div>Position: <span className="font-black">{data?.classPosition ?? "—"}</span></div>
                    )}
                </div>
            </div>

            {/* 3-COLUMN SKILLS & BEHAVIOURS RATING GRID */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {MINISTRY_SKILLS_BEHAVIOURS_COLUMNS.map((col, cIdx) => (
                    <table key={cIdx} className="w-full border-collapse border border-slate-900 text-[10px]">
                        <thead>
                            <tr className="bg-slate-100 font-black uppercase">
                                <th className="border border-slate-900 px-2 py-1 text-left">SKILLS &amp; BEHAVIOURS</th>
                                <th className="border border-slate-900 px-1.5 py-1 text-center w-14">RATING</th>
                            </tr>
                        </thead>
                        <tbody>
                            {col.map((trait) => {
                                const score = lookupTraitRating(behaviors, trait);
                                const letter = score >= 5 ? "A" : score === 4 ? "B" : score === 3 ? "C" : score === 2 ? "D" : score === 1 ? "E" : "—";
                                return (
                                    <tr key={trait}>
                                        <td className="border border-slate-900 px-2 py-0.5 font-medium">{trait}</td>
                                        <td className="border border-slate-900 px-1.5 py-0.5 text-center font-black">
                                            {letter}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                ))}
            </div>

            <div className="text-[10px] font-bold border border-slate-900 px-3 py-1 bg-slate-50 flex flex-wrap justify-between gap-2">
                <span>INTERPRETATION OF GRADES:</span>
                <span>A = Excellent</span>
                <span>B = Good</span>
                <span>C = Average</span>
                <span>D = Below Average</span>
                <span>E = Poor</span>
            </div>

            {/* ANECDOTE, REMARKS & NEXT TERM NEEDS */}
            <div className="space-y-2 text-[11px]">
                <div className="flex gap-2">
                    <span className="font-black uppercase">ANECDOTE:</span>
                    <div className="flex-1 border-b border-slate-700">{remarks.anecdote || ""}</div>
                </div>
                <div className="flex gap-2">
                    <span className="font-black uppercase">TEACHER&apos;S REMARK:</span>
                    <div className="flex-1 border-b border-slate-700">{remarks.classTeacherComment || ""}</div>
                    <span className="font-bold ml-2">Signature:</span>
                    <div className="w-28 border-b border-slate-700" />
                </div>
                <div className="flex gap-2">
                    <span className="font-black uppercase">RECOMMENDATION:</span>
                    <div className="flex-1 border-b border-slate-700">{remarks.headTeacherComment || ""}</div>
                </div>

                <div className="border-t border-slate-400 pt-2 mt-2">
                    <p className="text-center font-black uppercase text-[11px] mb-1.5">NEXT TERM NEEDS</p>
                    <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-[10px] font-bold">
                        <div>SCHOOL FEES: <span className="font-normal">{nextTermNeeds.schoolFees || "________"}</span></div>
                        <div>TRANSPORT: <span className="font-normal">{nextTermNeeds.transport || "________"}</span></div>
                        <div>T/BOOKS: <span className="font-normal">{nextTermNeeds.textbooks || "________"}</span></div>
                        <div>OTHERS: <span className="font-normal">{nextTermNeeds.others || "________"}</span></div>
                        <div>E/BOOKS: <span className="font-normal">{nextTermNeeds.ebooks || "________"}</span></div>
                        <div>TOTAL ₦: <span className="font-black">{nextTermNeeds.total || "________"}</span></div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 text-[11px]">
                    <div className="flex gap-2">
                        <span className="font-black uppercase">TERM BEGINS:</span>
                        <div className="flex-1 border-b border-slate-700 font-bold">
                            {remarks.nextTermStarts || ""}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <span className="font-black uppercase">PARENT&apos;S NAME &amp; SIGNATURE:</span>
                        <div className="flex-1 border-b border-slate-700" />
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * TEMPLATE 4: SECONDARY SCHOOL TERMINAL REPORT SHEET (JSS 1–3 & SSS 1–3)
 * Dynamically adapts to the branch's curriculum CA/Exam columns & WAEC bands
 * ============================================================================ */
export const SecondaryStandardReportCard: React.FC<{
    data: any;
    term: string;
    templateCode?: string;
}> = ({ data, term }) => {
    const student = data?.student || {};
    const curriculum: BranchCurriculumConfig | undefined = data?.curriculum;
    const assessments = curriculum?.assessments?.length
        ? curriculum.assessments
        : DEFAULT_SECONDARY_ASSESSMENTS;
    const gradeBands = curriculum?.gradeBands?.length
        ? curriculum.gradeBands
        : DEFAULT_SECONDARY_GRADE_BANDS;
    const skills = curriculum?.skillsList?.length ? curriculum.skillsList : DEFAULT_SKILLS_LIST;
    const behaviours = curriculum?.behavioursList?.length
        ? curriculum.behavioursList
        : DEFAULT_BEHAVIOURS_LIST;

    const termNumber = parseInt(term, 10) || 1;
    const isCumulative = termNumber === 3 || Boolean(data?.isThirdTermCumulative);
    const allResults: any[] = data?.results || [];
    const termResults = allResults.filter(
        (r) => !r.semester || Number(r.semester) === termNumber
    );
    const behaviors: any[] = data?.behaviors || [];
    const { remarks } = unpackRemarksAndDossier(data);
    const schoolName = data?.schoolName || student?.unitName || "MINARET SCHOOL";
    const classDisplay =
        student?.groupName ||
        levelLabel(student?.currentLevel ?? student?.level, "secondary");

    const totalObtained = termResults.reduce((s, r) => s + Number(r.totalScore ?? r.score ?? 0), 0);
    const average = termResults.length > 0 ? (totalObtained / termResults.length).toFixed(1) : "0.0";
    const cumulativeAvg =
        data?.cumulativeAverage !== undefined && data?.cumulativeAverage !== null
            ? Number(data.cumulativeAverage).toFixed(1)
            : average;

    return (
        <div className="bg-white text-slate-900 max-w-[1050px] mx-auto p-6 md:p-8 border-[3px] border-slate-900 rounded-xl shadow-lg print:shadow-none print:rounded-none print:p-4 font-sans text-xs space-y-5">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-center border-b-2 border-slate-900 pb-4 gap-3">
                <div>
                    <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">
                        {schoolName}
                    </h1>
                    <p className="text-xs font-bold uppercase tracking-widest text-indigo-700 mt-0.5">
                        {getTermHeading(term)} TERMINAL REPORT SHEET — {data?.session || "2026/2027"} SESSION
                    </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="px-3 py-1.5 bg-slate-100 rounded-lg border border-slate-300">
                        <div className="text-[9px] font-bold uppercase text-slate-500">Subjects</div>
                        <div className="text-base font-black">{termResults.length}</div>
                    </div>
                    <div className="px-3 py-1.5 bg-blue-50 rounded-lg border border-blue-200">
                        <div className="text-[9px] font-bold uppercase text-blue-700">
                            {isCumulative ? "Cumulative Avg" : "Term Average"}
                        </div>
                        <div className="text-base font-black text-blue-900">
                            {isCumulative ? cumulativeAvg : average}%
                        </div>
                    </div>
                    {curriculum?.showClassPosition !== false ? (
                        <div className="px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
                            <div className="text-[9px] font-bold uppercase text-emerald-700">Class Position</div>
                            <div className="text-base font-black text-emerald-800">
                                {data?.classPosition || "—"}
                            </div>
                        </div>
                    ) : (
                        <div className="px-3 py-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
                            <div className="text-[9px] font-bold uppercase text-emerald-700">Total</div>
                            <div className="text-base font-black text-emerald-800">{totalObtained}</div>
                        </div>
                    )}
                </div>
            </div>

            {isCumulative && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-center text-[11px]">
                    <div>
                        <span className="text-[9px] font-black uppercase text-blue-600 block">1st Term Avg</span>
                        <span className="font-black text-blue-950">{data?.term1Average ?? "—"}%</span>
                    </div>
                    <div>
                        <span className="text-[9px] font-black uppercase text-blue-600 block">2nd Term Avg</span>
                        <span className="font-black text-blue-950">{data?.term2Average ?? "—"}%</span>
                    </div>
                    <div>
                        <span className="text-[9px] font-black uppercase text-blue-600 block">3rd Term Avg</span>
                        <span className="font-black text-blue-950">{data?.term3Average ?? average}%</span>
                    </div>
                    <div>
                        <span className="text-[9px] font-black uppercase text-blue-700 block">Annual Cumulative</span>
                        <span className="font-black text-blue-900 text-sm">{cumulativeAvg}%</span>
                    </div>
                </div>
            )}

            {/* Student Info */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px]">
                <div>
                    <span className="text-[9px] font-bold uppercase text-slate-500 block">Student Name</span>
                    <span className="font-black uppercase">{student.name || "—"}</span>
                </div>
                <div>
                    <span className="text-[9px] font-bold uppercase text-slate-500 block">Admission No.</span>
                    <span className="font-mono font-bold">
                        {student.admissionNumber || student.matricNumber || "—"}
                    </span>
                </div>
                <div>
                    <span className="text-[9px] font-bold uppercase text-slate-500 block">Class / Stream</span>
                    <span className="font-black uppercase">{classDisplay}</span>
                </div>
                <div>
                    <span className="text-[9px] font-bold uppercase text-slate-500 block">Attendance</span>
                    <span className="font-bold">
                        {remarks.daysPresent ?? "—"} / {remarks.daysOpen ?? "—"} days
                    </span>
                </div>
            </div>

            {/* Academic Table */}
            <table className="w-full border-collapse border border-slate-900 text-[11px]">
                <thead>
                    <tr className="bg-slate-900 text-white text-[10px] uppercase">
                        <th className="border border-slate-700 px-3 py-2 text-left">Subject</th>
                        {assessments.map((a) => (
                            <th key={a.key} className="border border-slate-700 px-2 py-2 text-center">
                                <div>{a.shortLabel}</div>
                                <div className="text-[9px] opacity-80">({a.maxScore})</div>
                            </th>
                        ))}
                        <th className="border border-slate-700 px-2 py-2 text-center">
                            {isCumulative ? "3rd Term" : "Total (100)"}
                        </th>
                        {isCumulative && (
                            <>
                                <th className="border border-slate-700 px-2 py-2 text-center">1st Term</th>
                                <th className="border border-slate-700 px-2 py-2 text-center">2nd Term</th>
                                <th className="border border-slate-700 px-2 py-2 text-center bg-blue-900">
                                    Cum. Avg
                                </th>
                            </>
                        )}
                        <th className="border border-slate-700 px-2 py-2 text-center">Grade</th>
                        {curriculum?.showSubjectPosition !== false && (
                            <th className="border border-slate-700 px-2 py-2 text-center">Position</th>
                        )}
                        <th className="border border-slate-700 px-2 py-2 text-center">Remark</th>
                    </tr>
                </thead>
                <tbody>
                    {termResults.map((r, idx) => {
                        const { breakdown, remark } = parseBreakdown(r);
                        const total = Number(r.totalScore ?? r.score ?? 0);
                        const effectiveScore = isCumulative
                            ? Number(r.cumulativeScore ?? total)
                            : total;
                        const graded = computeGradeFromBands(effectiveScore, gradeBands);
                        return (
                            <tr key={idx} className="even:bg-slate-50">
                                <td className="border border-slate-300 px-3 py-1.5 font-bold">
                                    {r.title || r.courseName || r.subject}
                                </td>
                                {assessments.map((a) => (
                                    <td key={a.key} className="border border-slate-300 px-2 py-1.5 text-center">
                                        {breakdown[a.key] !== undefined
                                            ? breakdown[a.key]
                                            : a.isExam
                                            ? Number(r.examScore ?? 0)
                                            : "—"}
                                    </td>
                                ))}
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-black">
                                    {total}
                                </td>
                                {isCumulative && (
                                    <>
                                        <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">
                                            {r.term1Score ?? "—"}
                                        </td>
                                        <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">
                                            {r.term2Score ?? "—"}
                                        </td>
                                        <td className="border border-slate-300 px-2 py-1.5 text-center font-black text-blue-900 bg-blue-50/60">
                                            {effectiveScore}
                                        </td>
                                    </>
                                )}
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-black text-indigo-700">
                                    {r.grade || graded.grade}
                                </td>
                                {curriculum?.showSubjectPosition !== false && (
                                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                                        {r.rankClass || r.position || "—"}
                                    </td>
                                )}
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                                    {remark || graded.remark}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            {/* Affective & Psychomotor Side-by-Side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100 uppercase font-black">
                            <th className="border border-slate-300 px-2 py-1 text-left">Affective Domain</th>
                            <th className="border border-slate-300 px-2 py-1 text-center w-16">Rating (1-5)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {behaviours.map((b) => (
                            <tr key={b}>
                                <td className="border border-slate-300 px-2 py-1 font-medium">{b}</td>
                                <td className="border border-slate-300 px-2 py-1 text-center font-black">
                                    {lookupTraitRating(behaviors, b) || "—"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                    <thead>
                        <tr className="bg-slate-100 uppercase font-black">
                            <th className="border border-slate-300 px-2 py-1 text-left">Psychomotor Skills</th>
                            <th className="border border-slate-300 px-2 py-1 text-center w-16">Rating (1-5)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {skills.map((s) => (
                            <tr key={s}>
                                <td className="border border-slate-300 px-2 py-1 font-medium">{s}</td>
                                <td className="border border-slate-300 px-2 py-1 text-center font-black">
                                    {lookupTraitRating(behaviors, s) || "—"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Grade Key */}
            <div className="text-[10px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex flex-wrap gap-3 font-semibold">
                <span className="font-black uppercase">Grading Key:</span>
                {gradeBands.map((b) => (
                    <span key={b.grade}>
                        <strong>{b.grade}</strong> ({b.min}–{b.max}: {b.remark})
                    </span>
                ))}
            </div>

            {/* Remarks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-[11px]">
                <div className="border border-emerald-200 bg-emerald-50/30 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="text-[10px] font-black uppercase text-emerald-900">
                            Class / Form Teacher&apos;s Comment
                        </div>
                        <span className="text-[9px] font-bold text-emerald-700">
                            Class Activities &amp; Behaviour
                        </span>
                    </div>
                    <p className="min-h-[34px] font-medium italic text-slate-800 leading-relaxed">
                        {remarks.classTeacherComment || "—"}
                    </p>
                    <div className="border-t border-emerald-200/70 pt-1.5 text-[10px] text-slate-500 flex items-end justify-between gap-2">
                        <div>
                            {data?.signatories?.classTeacher?.fullName && (
                                <p className="text-[10px] font-black text-slate-900">
                                    {data.signatories.classTeacher.fullName}
                                </p>
                            )}
                            <span>Signature &amp; Date</span>
                        </div>
                        {data?.signatories?.classTeacher?.signatureUrl ? (
                            <img
                                src={viewableAssetUrl(data.signatories.classTeacher.signatureUrl)}
                                alt="Class Teacher Signature"
                                className="h-9 max-w-[115px] object-contain"
                            />
                        ) : (
                            <span>__________________</span>
                        )}
                    </div>
                </div>
                <div className="border border-blue-200 bg-blue-50/30 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="text-[10px] font-black uppercase text-blue-950">
                            {data?.signatories?.principal?.officeTitle || "Principal"}&apos;s Comment &amp; Stamp
                        </div>
                        <span className="text-[9px] font-bold text-blue-700">
                            Academic Performance
                        </span>
                    </div>
                    <p className="min-h-[34px] font-medium italic text-slate-800 leading-relaxed">
                        {remarks.headTeacherComment || "—"}
                    </p>
                    <div className="border-t border-blue-200/70 pt-1.5 text-[10px] text-slate-500 flex items-end justify-between gap-2">
                        <div>
                            {data?.signatories?.principal?.fullName && (
                                <p className="text-[10px] font-black text-slate-900">
                                    {data.signatories.principal.fullName}
                                </p>
                            )}
                            <span>Signature &amp; Stamp · Next Term: {remarks.nextTermStarts || "—"}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            {data?.signatories?.principal?.signatureUrl ? (
                                <img
                                    src={viewableAssetUrl(data.signatories.principal.signatureUrl)}
                                    alt="Principal Signature"
                                    className="h-9 max-w-[115px] object-contain"
                                />
                            ) : (
                                <span>__________________</span>
                            )}
                            {data?.signatories?.schoolStampUrl && (
                                <img
                                    src={viewableAssetUrl(data.signatories.schoolStampUrl)}
                                    alt="Official School Stamp"
                                    className="h-11 w-11 object-contain opacity-90"
                                />
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * TEMPLATE 5: ROBUST & FLEXIBLE MID-TERM PROGRESS REPORT CARD
 * Works for Nursery, Primary, Secondary & Custom Branches.
 * Dynamically uses configured Mid-Term / CA assessment columns, normalizes
 * scores to 100%, highlights Strengths & Focus Areas, and shows mid-term
 * attendance, skills, behaviours, and teacher/principal remarks.
 * ============================================================================ */
export const MidtermReportCard: React.FC<{
    data: any;
    term: string;
    templateCode?: string;
}> = ({ data, term }) => {
    const student = data?.student || {};
    const curriculum: BranchCurriculumConfig | undefined = data?.curriculum;
    const allAssessments = curriculum?.assessments?.length
        ? curriculum.assessments
        : DEFAULT_SECONDARY_ASSESSMENTS;

    // Select only Mid-Term / CA columns (admin-selected subset or all non-exam CA columns)
    const midtermColumns = (() => {
        if (curriculum?.midtermAssessmentKeys && curriculum.midtermAssessmentKeys.length > 0) {
            const matched = allAssessments.filter((a) =>
                curriculum.midtermAssessmentKeys!.includes(a.key)
            );
            if (matched.length > 0) return matched;
        }
        const nonExam = allAssessments.filter((a) => !a.isExam);
        return nonExam.length > 0 ? nonExam : allAssessments.slice(0, 2);
    })();

    const maxMidtermObtainable = midtermColumns.reduce(
        (sum, c) => sum + Number(c.maxScore || 0),
        0
    );

    const gradeBands = curriculum?.gradeBands?.length
        ? curriculum.gradeBands
        : DEFAULT_PRIMARY_GRADE_BANDS;
    const skills = curriculum?.skillsList?.length ? curriculum.skillsList : DEFAULT_SKILLS_LIST;
    const behaviours = curriculum?.behavioursList?.length
        ? curriculum.behavioursList
        : DEFAULT_BEHAVIOURS_LIST;

    const termNumber = parseInt(term, 10) || 1;
    const allResults: any[] = data?.results || [];
    const termResults = allResults.filter(
        (r) => !r.semester || Number(r.semester) === termNumber
    );
    const behaviors: any[] = data?.behaviors || [];
    const { remarks } = unpackRemarksAndDossier(data);

    const schoolName = data?.schoolName || student?.unitName || "MINARET SCHOOL";
    const classDisplay =
        student?.groupName ||
        levelLabel(student?.currentLevel ?? student?.level, student?.schoolSection || "secondary");

    // Compute per-subject mid-term rows
    const subjectRows = termResults.map((r) => {
        const { breakdown, remark } = parseBreakdown(r);
        const colScores = midtermColumns.map((col, idx) => {
            let val = breakdown[col.key];
            if (val === undefined && idx === 0 && Number(r.caScore ?? 0) > 0 && Object.keys(breakdown).length === 0) {
                val = Math.min(col.maxScore, Number(r.caScore));
            }
            return Number(val ?? 0);
        });
        const obtained = Math.round(colScores.reduce((a, b) => a + b, 0) * 100) / 100;
        const normalizedPct =
            maxMidtermObtainable > 0
                ? Math.round((obtained / maxMidtermObtainable) * 1000) / 10
                : 0;
        const graded = computeGradeFromBands(normalizedPct, gradeBands);
        const status =
            normalizedPct >= 70
                ? { label: "Strong", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
                : normalizedPct >= 50
                ? { label: "On Track", cls: "bg-blue-50 text-blue-700 border-blue-200" }
                : { label: "Needs Focus", cls: "bg-amber-50 text-amber-800 border-amber-200" };

        return {
            title: r.title || r.courseName || r.subject || "Subject",
            colScores,
            obtained,
            normalizedPct,
            grade: graded.grade,
            remark: remark || graded.remark,
            status,
        };
    });

    const grandObtained = Math.round(subjectRows.reduce((s, r) => s + r.obtained, 0) * 100) / 100;
    const grandObtainable = subjectRows.length * maxMidtermObtainable;
    const overallPct =
        grandObtainable > 0 ? Math.round((grandObtained / grandObtainable) * 1000) / 10 : 0;
    const overallGrade = computeGradeFromBands(overallPct, gradeBands);

    // Diagnostic highlights (Strengths vs Focus Areas)
    const sortedByPct = [...subjectRows].sort((a, b) => b.normalizedPct - a.normalizedPct);
    const strengths = sortedByPct.filter((s) => s.normalizedPct >= 70).slice(0, 3);
    const focusAreas = [...subjectRows]
        .sort((a, b) => a.normalizedPct - b.normalizedPct)
        .filter((s) => s.normalizedPct < 60)
        .slice(0, 3);

    return (
        <div className="bg-white text-slate-900 max-w-[1050px] mx-auto p-6 md:p-8 border-[3px] border-indigo-900 rounded-2xl shadow-lg print:shadow-none print:rounded-none print:p-4 font-sans text-xs space-y-5">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-center border-b-2 border-indigo-900 pb-4 gap-3">
                <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.25em] text-indigo-600">
                        {schoolName}
                    </p>
                    <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 mt-0.5">
                        {getTermHeading(term)} MID-TERM PROGRESS REPORT
                    </h1>
                    <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                        Session: <strong>{data?.session || "2026/2027"}</strong> • Assessment Weight:{" "}
                        <strong>{maxMidtermObtainable}% of Term Total</strong> (Normalized to 100%)
                    </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center shrink-0">
                    <div className="px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="text-[9px] font-black uppercase text-slate-400">Mid-Term Score</div>
                        <div className="text-sm font-black text-slate-900">
                            {grandObtained} / {grandObtainable}
                        </div>
                    </div>
                    <div className="px-3 py-2 bg-indigo-50 rounded-xl border border-indigo-200">
                        <div className="text-[9px] font-black uppercase text-indigo-600">Average</div>
                        <div className="text-base font-black text-indigo-900">{overallPct}%</div>
                    </div>
                    <div className="px-3 py-2 bg-emerald-50 rounded-xl border border-emerald-200">
                        <div className="text-[9px] font-black uppercase text-emerald-700">Standing</div>
                        <div className="text-sm font-black text-emerald-900">
                            {overallGrade.grade} ({overallGrade.remark})
                        </div>
                    </div>
                </div>
            </div>

            {/* Student Metadata */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-[11px]">
                <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Student / Pupil Name</span>
                    <span className="font-black uppercase text-slate-900">{student.name || "—"}</span>
                </div>
                <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Admission No.</span>
                    <span className="font-mono font-bold text-indigo-700">
                        {student.admissionNumber || student.matricNumber || "—"}
                    </span>
                </div>
                <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Class / Arm</span>
                    <span className="font-black uppercase">{classDisplay}</span>
                </div>
                <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Mid-Term Attendance</span>
                    <span className="font-bold">
                        {remarks.daysPresent ?? "—"} / {remarks.daysOpen ?? "—"} days
                    </span>
                </div>
            </div>

            {/* Mid-Term Subject Breakdown Table */}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-900 text-[11px]">
                    <thead>
                        <tr className="bg-indigo-950 text-white text-[10px] uppercase">
                            <th className="border border-indigo-800 px-3 py-2 text-left">Subject</th>
                            {midtermColumns.map((col) => (
                                <th key={col.key} className="border border-indigo-800 px-2 py-2 text-center">
                                    <div>{col.shortLabel}</div>
                                    <div className="text-[9px] opacity-80">
                                        {col.weekLabel ? `${col.weekLabel} • ` : ""}Max {col.maxScore}
                                    </div>
                                </th>
                            ))}
                            <th className="border border-indigo-800 px-2 py-2 text-center">
                                Total ({maxMidtermObtainable})
                            </th>
                            <th className="border border-indigo-800 px-2 py-2 text-center">% (100)</th>
                            <th className="border border-indigo-800 px-2 py-2 text-center">Grade</th>
                            <th className="border border-indigo-800 px-2 py-2 text-center">Progress</th>
                            <th className="border border-indigo-800 px-2 py-2 text-left">Remark</th>
                        </tr>
                    </thead>
                    <tbody>
                        {subjectRows.map((row, i) => (
                            <tr key={i} className="even:bg-slate-50/60">
                                <td className="border border-slate-300 px-3 py-1.5 font-bold">{row.title}</td>
                                {row.colScores.map((val, cIdx) => (
                                    <td key={cIdx} className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                                        {val}
                                    </td>
                                ))}
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-black">
                                    {row.obtained}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-black text-indigo-800">
                                    {row.normalizedPct}%
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-black">
                                    {row.grade}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5 text-center">
                                    <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black border ${row.status.cls}`}>
                                        {row.status.label}
                                    </span>
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5 text-[10px] font-medium">
                                    {row.remark}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Diagnostic Insights: Strengths & Focus Areas + Skills Snapshot */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-3 space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                        Key Strengths (Mid-Term)
                    </p>
                    {strengths.length > 0 ? (
                        <ul className="space-y-1 text-[11px]">
                            {strengths.map((s) => (
                                <li key={s.title} className="flex justify-between font-bold text-slate-800">
                                    <span className="truncate pr-2">{s.title}</span>
                                    <span className="text-emerald-700">{s.normalizedPct}%</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-[11px] text-slate-500 italic">Steady progress across subjects.</p>
                    )}
                </div>

                <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-3 space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                        Focus Areas Before Final Exams
                    </p>
                    {focusAreas.length > 0 ? (
                        <ul className="space-y-1 text-[11px]">
                            {focusAreas.map((s) => (
                                <li key={s.title} className="flex justify-between font-bold text-slate-800">
                                    <span className="truncate pr-2">{s.title}</span>
                                    <span className="text-amber-700">{s.normalizedPct}%</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-[11px] text-emerald-700 font-semibold">
                            No subject below 60% — excellent mid-term standing!
                        </p>
                    )}
                </div>

                <div className="border border-slate-200 bg-slate-50 rounded-xl p-3 space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                        Skills &amp; Behaviour Check-In (1–5)
                    </p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
                        {[...skills.slice(0, 3), ...behaviours.slice(0, 3)].map((trait) => {
                            const r = lookupTraitRating(behaviors, trait);
                            return (
                                <div key={trait} className="flex justify-between">
                                    <span className="truncate text-slate-600">{trait}</span>
                                    <span className="font-black text-indigo-700">{r ? `${r}/5` : "—"}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Mid-Term Remarks & Parent Acknowledgement */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-[11px]">
                <div className="border border-slate-300 rounded-xl p-3 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-500">
                        Class Teacher&apos;s Mid-Term Comment
                    </div>
                    <p className="min-h-[32px] font-medium">{remarks.classTeacherComment || "—"}</p>
                    <div className="border-t border-slate-200 pt-1 text-[10px] text-slate-500">
                        Signature &amp; Date
                    </div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-500">
                        Head Teacher / Principal Remark
                    </div>
                    <p className="min-h-[32px] font-medium">{remarks.headTeacherComment || "—"}</p>
                    <div className="border-t border-slate-200 pt-1 text-[10px] text-slate-500">
                        Signature &amp; Official Stamp
                    </div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-500">
                        Parent / Guardian Acknowledgement
                    </div>
                    <p className="text-[10px] text-slate-500 min-h-[32px]">
                        I have reviewed this Mid-Term Progress Report and noted the focus areas.
                    </p>
                    <div className="border-t border-slate-200 pt-1 text-[10px] text-slate-500">
                        Parent Signature &amp; Date
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * UNIVERSAL CUSTOM CONFIGURABLE REPORT CARD RENDERER
 * Renders any school-created custom template definition with its chosen base
 * layout, accent theme, custom header/subtitle, section toggles, & signatories.
 * ============================================================================ */
const ACCENT_BORDER_MAP: Record<string, { border: string; badge: string; headerText: string }> = {
    indigo: { border: "border-indigo-700", badge: "bg-indigo-50 text-indigo-700 border-indigo-200", headerText: "text-indigo-800" },
    emerald: { border: "border-emerald-700", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", headerText: "text-emerald-800" },
    blue: { border: "border-blue-700", badge: "bg-blue-50 text-blue-700 border-blue-200", headerText: "text-blue-800" },
    rose: { border: "border-rose-700", badge: "bg-rose-50 text-rose-700 border-rose-200", headerText: "text-rose-800" },
    amber: { border: "border-amber-700", badge: "bg-amber-50 text-amber-800 border-amber-200", headerText: "text-amber-800" },
    teal: { border: "border-teal-700", badge: "bg-teal-50 text-teal-700 border-teal-200", headerText: "text-teal-800" },
    slate: { border: "border-slate-800", badge: "bg-slate-100 text-slate-700 border-slate-300", headerText: "text-slate-900" },
};

export const CustomConfigurableReportCard: React.FC<{
    data: any;
    term: string;
    customTemplate: CustomReportTemplateDefinition;
}> = ({ data, term, customTemplate }) => {
    const theme = ACCENT_BORDER_MAP[customTemplate.accentColor] || ACCENT_BORDER_MAP.indigo;
    const enrichedData = {
        ...data,
        schoolName: customTemplate.headerTitle || data?.schoolName || data?.student?.unitName,
    };

    const renderBase = () => {
        switch (customTemplate.baseLayout) {
            case "weekly_progress":
                return <WeeklyProgressReportCard data={enrichedData} term={term} />;
            case "ministry_comprehensive":
                return <MinistryComprehensiveReportCard data={enrichedData} term={term} />;
            case "midterm_report":
                return <MidtermReportCard data={enrichedData} term={term} />;
            case "annual_progress":
                return <AnnualProgressReportCard data={enrichedData} term={term} />;
            case "secondary_standard":
            default:
                return <SecondaryStandardReportCard data={enrichedData} term={term} />;
        }
    };

    return (
        <div className={`max-w-[1070px] mx-auto border-t-[6px] ${theme.border} rounded-t-2xl overflow-hidden bg-white`}>
            {(customTemplate.headerSubtitle || customTemplate.badge) && (
                <div className="px-6 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px]">
                    <span className={`font-black uppercase tracking-widest ${theme.headerText}`}>
                        {customTemplate.headerSubtitle || customTemplate.name}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full border font-bold uppercase ${theme.badge}`}>
                        {customTemplate.badge}
                    </span>
                </div>
            )}
            {renderBase()}
            {customTemplate.signatories && customTemplate.signatories.length > 0 && (
                <div className="px-8 pb-6 pt-3 bg-white grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-slate-200 text-center">
                    {customTemplate.signatories.map((sig, idx) => (
                        <div key={idx} className="pt-4">
                            <div className="border-b border-slate-400 mb-1" />
                            <p className="text-[10px] font-black uppercase text-slate-600">{sig}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
