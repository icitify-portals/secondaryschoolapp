"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
    getAssignmentSubmissionsForGrading,
    gradeAssignmentSubmission,
} from "@/actions/k12-assignments";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    ExternalLink,
    FileText,
    Loader2,
    Save,
    AlertCircle,
    User,
} from "lucide-react";
import { toast } from "sonner";

export default function TeacherGradeAssignmentPage() {
    const params = useParams();
    const assignmentId = parseInt(params.assignmentId as string, 10);

    const [loading, setLoading] = useState(true);
    const [assignment, setAssignment] = useState<any>(null);
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [notSubmitted, setNotSubmitted] = useState<any[]>([]);
    const [grades, setGrades] = useState<Record<number, { score: string; feedback: string }>>({});
    const [savingId, setSavingId] = useState<number | null>(null);

    useEffect(() => {
        if (assignmentId) load();
    }, [assignmentId]);

    const load = async () => {
        setLoading(true);
        const res = await getAssignmentSubmissionsForGrading(assignmentId);
        if (res.success) {
            setAssignment(res.assignment);
            const subs = res.submissions || [];
            setSubmissions(subs);
            setNotSubmitted(res.notSubmitted || []);
            const initial: Record<number, { score: string; feedback: string }> = {};
            for (const s of subs) {
                initial[s.submissionId] = {
                    score: s.score !== null && s.score !== undefined ? String(s.score) : "",
                    feedback: s.feedback || "",
                };
            }
            setGrades(initial);
        } else {
            toast.error(res.error || "Failed to load assignment submissions");
        }
        setLoading(false);
    };

    const handleSaveGrade = async (submissionId: number) => {
        const entry = grades[submissionId];
        if (!entry || entry.score === "") {
            return toast.error("Enter a numeric score before saving");
        }
        const scoreNum = parseFloat(entry.score);
        if (!Number.isFinite(scoreNum)) {
            return toast.error("Invalid score value");
        }

        setSavingId(submissionId);
        const res = await gradeAssignmentSubmission({
            submissionId,
            score: scoreNum,
            feedback: entry.feedback,
        });
        if (res.success) {
            toast.success("Grade & feedback saved!");
            await load();
        } else {
            toast.error(res.error || "Failed to save grade");
        }
        setSavingId(null);
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    if (!assignment) {
        return <div className="p-8 text-center text-rose-600 font-bold">Assignment not found.</div>;
    }

    return (
        <div className="p-6 md:p-8 max-w-[1400px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1">
                    <Link
                        href="/staff/assignments"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:underline"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to Assignments Hub
                    </Link>
                    <div className="flex items-center gap-2 pt-1">
                        <Badge className="bg-indigo-100 text-indigo-700 border-none text-xs font-bold">
                            {assignment.courseName} ({assignment.courseCode})
                        </Badge>
                        <Badge variant="outline" className="text-xs font-bold">
                            Max Score: {assignment.maxScore || 100}
                        </Badge>
                    </div>
                    <h1 className="text-2xl md:text-3xl font-black text-slate-900">{assignment.title}</h1>
                    <p className="text-sm text-slate-600 max-w-3xl whitespace-pre-line">
                        {assignment.description}
                    </p>
                    <p className="text-xs text-slate-500 font-semibold flex items-center gap-2 pt-1">
                        <Clock className="w-3.5 h-3.5" />
                        Due: {assignment.dueDate ? new Date(assignment.dueDate).toLocaleString() : "No deadline"}
                        {assignment.attachmentUrl && (
                            <a
                                href={assignment.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-indigo-600 underline ml-3"
                            >
                                <ExternalLink className="w-3 h-3" /> Teacher Attachment
                            </a>
                        )}
                    </p>
                </div>

                <div className="flex gap-3 shrink-0">
                    <div className="px-4 py-3 bg-white rounded-2xl border border-slate-200 text-center">
                        <div className="text-[10px] font-black uppercase text-slate-400">Submitted</div>
                        <div className="text-2xl font-black text-indigo-600">{submissions.length}</div>
                    </div>
                    <div className="px-4 py-3 bg-white rounded-2xl border border-slate-200 text-center">
                        <div className="text-[10px] font-black uppercase text-slate-400">Not Submitted</div>
                        <div className="text-2xl font-black text-slate-500">{notSubmitted.length}</div>
                    </div>
                </div>
            </div>

            {/* Submissions List with Inline Grading */}
            <div className="space-y-4">
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-500">
                    Student Submissions ({submissions.length})
                </h2>

                {submissions.length === 0 ? (
                    <Card className="rounded-2xl border-dashed border-slate-300">
                        <CardContent className="py-12 text-center text-slate-500">
                            <FileText className="w-9 h-9 mx-auto mb-2 opacity-40" />
                            <p className="font-bold">No students have submitted this assignment yet.</p>
                        </CardContent>
                    </Card>
                ) : (
                    submissions.map((sub) => {
                        const entry = grades[sub.submissionId] || { score: "", feedback: "" };
                        const isGraded = sub.score !== null && sub.score !== undefined;
                        return (
                            <Card key={sub.submissionId} className="rounded-2xl border-slate-200 overflow-hidden">
                                <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">
                                            {(sub.studentName || "S")[0]}
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-black text-slate-900">
                                                {sub.studentName}
                                            </CardTitle>
                                            <CardDescription className="text-xs font-mono">
                                                {sub.admissionNumber || sub.matricNumber || `Student #${sub.studentId}`} •
                                                Submitted {sub.submittedAt ? new Date(sub.submittedAt).toLocaleString() : ""}
                                            </CardDescription>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {sub.status === "late" && (
                                            <Badge className="bg-rose-100 text-rose-700 border-none text-[10px]">
                                                Late Submission
                                            </Badge>
                                        )}
                                        {isGraded ? (
                                            <Badge className="bg-emerald-100 text-emerald-700 border-none text-xs font-black">
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                Graded: {sub.score} / {assignment.maxScore || 100}
                                            </Badge>
                                        ) : (
                                            <Badge className="bg-amber-100 text-amber-700 border-none text-xs font-bold">
                                                Awaiting Grade
                                            </Badge>
                                        )}
                                    </div>
                                </CardHeader>

                                <CardContent className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
                                    {/* Student's Answer */}
                                    <div className="lg:col-span-7 space-y-3">
                                        <p className="text-[11px] font-black uppercase text-slate-400">
                                            Student&apos;s Submission
                                        </p>
                                        {sub.onlineText ? (
                                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-wrap">
                                                {sub.onlineText}
                                            </div>
                                        ) : (
                                            <p className="text-xs italic text-slate-400">No text answer entered.</p>
                                        )}

                                        <div className="flex flex-wrap gap-2">
                                            {sub.fileUrl && (
                                                <a
                                                    href={sub.fileUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
                                                >
                                                    <FileText className="w-3.5 h-3.5" />
                                                    Open Uploaded File
                                                    <ExternalLink className="w-3 h-3" />
                                                </a>
                                            )}
                                            {sub.externalLinks?.map((lnk: any, i: number) => (
                                                <a
                                                    key={i}
                                                    href={lnk.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                    {lnk.title || lnk.url}
                                                </a>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Teacher Grading Panel */}
                                    <div className="lg:col-span-5 bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
                                        <p className="text-[11px] font-black uppercase text-slate-500">
                                            Grade &amp; Feedback
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                type="number"
                                                min={0}
                                                max={assignment.maxScore || 100}
                                                placeholder={`Score (0 - ${assignment.maxScore || 100})`}
                                                value={entry.score}
                                                onChange={(e) =>
                                                    setGrades({
                                                        ...grades,
                                                        [sub.submissionId]: { ...entry, score: e.target.value },
                                                    })
                                                }
                                                className="bg-white rounded-xl font-black text-base w-36"
                                            />
                                            <span className="text-xs font-bold text-slate-500">
                                                / {assignment.maxScore || 100} pts
                                            </span>
                                        </div>
                                        <Textarea
                                            rows={3}
                                            placeholder="Write constructive feedback for the student..."
                                            value={entry.feedback}
                                            onChange={(e) =>
                                                setGrades({
                                                    ...grades,
                                                    [sub.submissionId]: { ...entry, feedback: e.target.value },
                                                })
                                            }
                                            className="bg-white rounded-xl text-xs"
                                        />
                                        <Button
                                            onClick={() => handleSaveGrade(sub.submissionId)}
                                            disabled={savingId === sub.submissionId}
                                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl gap-2 text-xs"
                                        >
                                            {savingId === sub.submissionId ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <Save className="w-4 h-4" />
                                            )}
                                            {isGraded ? "Update Grade" : "Save Grade"}
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })
                )}
            </div>

            {/* Not Yet Submitted */}
            {notSubmitted.length > 0 && (
                <Card className="rounded-2xl border-slate-200">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-black uppercase text-slate-500 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-500" />
                            Not Yet Submitted ({notSubmitted.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {notSubmitted.map((st) => (
                            <div
                                key={st.studentId}
                                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                            >
                                <User className="w-4 h-4 text-slate-400" />
                                <div>
                                    <div className="font-bold text-slate-800">{st.studentName}</div>
                                    <div className="text-[10px] font-mono text-slate-400">
                                        {st.admissionNumber || st.matricNumber || `ID #${st.studentId}`}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
