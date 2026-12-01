"use client";

import React, { useEffect, useState } from "react";
import {
    getStudentAssignments,
    submitStudentAssignment,
} from "@/actions/k12-assignments";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
    BookOpen,
    Clock,
    CheckCircle2,
    Upload,
    Send,
    Loader2,
    ExternalLink,
    Award,
    FileText,
    X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function StudentAssignmentsPage() {
    const [loading, setLoading] = useState(true);
    const [assignments, setAssignments] = useState<any[]>([]);
    const [filter, setFilter] = useState<"all" | "todo" | "submitted" | "graded">("all");

    // Submission Modal
    const [activeAsg, setActiveAsg] = useState<any>(null);
    const [onlineText, setOnlineText] = useState("");
    const [fileUrl, setFileUrl] = useState("");
    const [linkUrl, setLinkUrl] = useState("");
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        load();
    }, []);

    const load = async () => {
        setLoading(true);
        const res = await getStudentAssignments();
        if (res.success) {
            setAssignments(res.assignments || []);
        } else {
            toast.error(res.error || "Failed to load assignments");
        }
        setLoading(false);
    };

    const openSubmitModal = (asg: any) => {
        setActiveAsg(asg);
        setOnlineText(asg.submission?.onlineText || "");
        setFileUrl(asg.submission?.fileUrl || "");
        setLinkUrl(asg.submission?.externalLinks?.[0]?.url || "");
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/upload", { method: "POST", body: fd });
            const data = await res.json();
            if (res.ok && (data.url || data.fileUrl)) {
                setFileUrl(data.url || data.fileUrl);
                toast.success("File uploaded successfully");
            } else {
                toast.error(data.error || "File upload failed");
            }
        } catch {
            toast.error("File upload failed");
        }
        setUploading(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeAsg) return;
        setSubmitting(true);
        const res = await submitStudentAssignment({
            assignmentId: activeAsg.id,
            onlineText,
            fileUrl,
            linkUrl,
        });
        if (res.success) {
            toast.success(
                res.status === "late"
                    ? "Assignment submitted (marked late)"
                    : "Assignment submitted successfully!"
            );
            setActiveAsg(null);
            await load();
        } else {
            toast.error(res.error || "Failed to submit assignment");
        }
        setSubmitting(false);
    };

    const counts = {
        all: assignments.length,
        todo: assignments.filter((a) => !a.submission).length,
        submitted: assignments.filter((a) => a.submission && a.submission.score === null).length,
        graded: assignments.filter((a) => a.submission && a.submission.score !== null).length,
    };

    const filtered = assignments.filter((a) => {
        if (filter === "todo") return !a.submission;
        if (filter === "submitted") return a.submission && a.submission.score === null;
        if (filter === "graded") return a.submission && a.submission.score !== null;
        return true;
    });

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-8 max-w-[1400px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            <div>
                <h1 className="text-3xl font-black text-slate-900 tracking-tight">My Assignments</h1>
                <p className="text-slate-500 text-sm font-medium">
                    View assignments from your teachers, submit your answers or files, and check your grades &amp; feedback.
                </p>
            </div>

            {/* KPI Filter Strip */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(
                    [
                        { id: "all", label: "All Assigned", val: counts.all, color: "text-slate-900" },
                        { id: "todo", label: "To Do", val: counts.todo, color: "text-amber-600" },
                        { id: "submitted", label: "Submitted", val: counts.submitted, color: "text-indigo-600" },
                        { id: "graded", label: "Graded", val: counts.graded, color: "text-emerald-600" },
                    ] as const
                ).map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => setFilter(item.id)}
                        className={cn(
                            "p-4 rounded-2xl border text-left transition-all",
                            filter === item.id
                                ? "bg-white border-indigo-500 ring-2 ring-indigo-500/15 shadow-sm"
                                : "bg-white border-slate-200 hover:border-slate-300"
                        )}
                    >
                        <p className="text-[10px] font-black uppercase text-slate-400">{item.label}</p>
                        <p className={cn("text-2xl font-black mt-1", item.color)}>{item.val}</p>
                    </button>
                ))}
            </div>

            {/* Assignment Cards */}
            {filtered.length === 0 ? (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">No assignments in this category.</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filtered.map((a) => {
                        const sub = a.submission;
                        const isGraded = sub && sub.score !== null && sub.score !== undefined;
                        return (
                            <Card key={a.id} className="rounded-2xl border-slate-200 flex flex-col justify-between">
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <Badge className="bg-indigo-100 text-indigo-700 border-none text-[10px] font-bold">
                                            {a.courseName} ({a.courseCode})
                                        </Badge>
                                        {isGraded ? (
                                            <Badge className="bg-emerald-100 text-emerald-700 border-none text-xs font-black">
                                                <Award className="w-3.5 h-3.5 mr-1" />
                                                {sub.score} / {a.maxScore || 100}
                                            </Badge>
                                        ) : sub ? (
                                            <Badge className="bg-blue-100 text-blue-700 border-none text-[10px] font-bold">
                                                {sub.status === "late" ? "Submitted Late" : "Submitted — Awaiting Grade"}
                                            </Badge>
                                        ) : (
                                            <Badge className="bg-amber-100 text-amber-700 border-none text-[10px] font-bold">
                                                Pending Submission
                                            </Badge>
                                        )}
                                    </div>
                                    <CardTitle className="text-lg font-black text-slate-900 mt-2">
                                        {a.title}
                                    </CardTitle>
                                    <CardDescription className="text-xs text-slate-600 whitespace-pre-line mt-1">
                                        {a.description}
                                    </CardDescription>
                                </CardHeader>

                                <CardContent className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-semibold">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" />
                                            Due: {a.dueDate ? new Date(a.dueDate).toLocaleString() : "No deadline"}
                                        </span>
                                        <span className="font-bold text-slate-700">Max: {a.maxScore || 100} pts</span>
                                    </div>

                                    {a.attachmentUrl && (
                                        <a
                                            href={a.attachmentUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:underline"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                            Download Teacher&apos;s Worksheet / Resource
                                            <ExternalLink className="w-3 h-3" />
                                        </a>
                                    )}

                                    {isGraded && (
                                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                                            <div className="text-xs font-black text-emerald-800 flex items-center justify-between">
                                                <span>Teacher&apos;s Grade &amp; Feedback</span>
                                                <span>
                                                    {sub.score} / {a.maxScore || 100} (
                                                    {Math.round((sub.score / (a.maxScore || 100)) * 100)}%)
                                                </span>
                                            </div>
                                            <p className="text-xs text-emerald-900">
                                                {sub.feedback || "Good work!"}
                                            </p>
                                        </div>
                                    )}

                                    {!isGraded && (
                                        <Button
                                            onClick={() => openSubmitModal(a)}
                                            className={cn(
                                                "w-full font-bold rounded-xl gap-2 text-xs",
                                                sub
                                                    ? "bg-slate-800 hover:bg-slate-900 text-white"
                                                    : "bg-indigo-600 hover:bg-indigo-700 text-white"
                                            )}
                                        >
                                            <Send className="w-3.5 h-3.5" />
                                            {sub ? "View / Update Submission" : "Submit Assignment"}
                                        </Button>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Student Submit Modal */}
            {activeAsg && (
                <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
                    <Card className="w-full max-w-xl rounded-3xl border-none shadow-2xl my-auto">
                        <CardHeader className="bg-slate-900 text-white rounded-t-3xl flex flex-row items-center justify-between p-6">
                            <div>
                                <Badge className="bg-indigo-500/30 text-indigo-200 border-none text-[10px] mb-1">
                                    {activeAsg.courseName}
                                </Badge>
                                <CardTitle className="text-lg font-black">{activeAsg.title}</CardTitle>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveAsg(null)}
                                className="p-2 rounded-full bg-white/10 hover:bg-white/20"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </CardHeader>
                        <CardContent className="p-6 space-y-4">
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">
                                        Your Written Answer
                                    </label>
                                    <Textarea
                                        rows={5}
                                        placeholder="Type your assignment answer here..."
                                        value={onlineText}
                                        onChange={(e) => setOnlineText(e.target.value)}
                                        className="mt-1 rounded-xl"
                                    />
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">
                                        Upload File (PDF, Word, Image)
                                    </label>
                                    <div className="flex gap-2 mt-1">
                                        <Input
                                            placeholder="Uploaded file URL..."
                                            value={fileUrl}
                                            onChange={(e) => setFileUrl(e.target.value)}
                                            className="rounded-xl text-xs"
                                        />
                                        <label className="inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-bold shrink-0">
                                            {uploading ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                                <Upload className="w-3.5 h-3.5" />
                                            )}
                                            Upload
                                            <input type="file" className="hidden" onChange={handleFileUpload} />
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">
                                        External Link (Optional — Google Doc / Drive)
                                    </label>
                                    <Input
                                        type="url"
                                        placeholder="https://..."
                                        value={linkUrl}
                                        onChange={(e) => setLinkUrl(e.target.value)}
                                        className="mt-1 rounded-xl text-xs"
                                    />
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <Button type="button" variant="ghost" onClick={() => setActiveAsg(null)} className="rounded-xl">
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={submitting}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-6"
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="w-4 h-4" />
                                        )}
                                        Submit Assignment
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
