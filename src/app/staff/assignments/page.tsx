"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
    getTeacherAssignmentsWorkspace,
    createTeacherAssignment,
    deleteTeacherAssignment,
} from "@/actions/k12-assignments";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
    BookOpen,
    Clock,
    Plus,
    Trash2,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Search,
    X,
    FileText,
    ArrowRight,
    Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function TeacherAssignmentsHubPage() {
    const [loading, setLoading] = useState(true);
    const [courses, setCourses] = useState<Array<{ id: number; name: string; code: string }>>([]);
    const [assignments, setAssignments] = useState<any[]>([]);
    const [search, setSearch] = useState("");
    const [courseFilter, setCourseFilter] = useState<number>(0);

    // Create modal
    const [showCreate, setShowCreate] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [courseId, setCourseId] = useState<number>(0);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [maxScore, setMaxScore] = useState<number>(20);
    const [dueDate, setDueDate] = useState("");
    const [cutOffDate, setCutOffDate] = useState("");
    const [attachmentUrl, setAttachmentUrl] = useState("");
    const [submissionTypes, setSubmissionTypes] = useState<string[]>(["text", "file", "link"]);
    const [includeInCa, setIncludeInCa] = useState(true);
    const [allowResubmission, setAllowResubmission] = useState(true);

    useEffect(() => {
        load();
    }, []);

    const load = async () => {
        setLoading(true);
        const res = await getTeacherAssignmentsWorkspace();
        if (res.success) {
            const cList = res.courses || [];
            setCourses(cList);
            setAssignments(res.assignments || []);
            if (cList.length > 0 && !courseId) {
                setCourseId(cList[0].id);
            }
        } else {
            toast.error(res.error || "Failed to load assignments");
        }
        setLoading(false);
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
                setAttachmentUrl(data.url || data.fileUrl);
                toast.success("Attachment uploaded");
            } else {
                toast.error(data.error || "Upload failed");
            }
        } catch {
            toast.error("File upload failed");
        }
        setUploading(false);
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const res = await createTeacherAssignment({
            courseId,
            title,
            description,
            dueDate: dueDate || undefined,
            cutOffDate: cutOffDate || undefined,
            maxScore,
            attachmentUrl: attachmentUrl || undefined,
            submissionTypes,
            includeInCa,
            allowResubmission,
        });
        if (res.success) {
            toast.success("Assignment published to students!");
            setShowCreate(false);
            setTitle("");
            setDescription("");
            setDueDate("");
            setCutOffDate("");
            setAttachmentUrl("");
            await load();
        } else {
            toast.error(res.error || "Failed to create assignment");
        }
        setSaving(false);
    };

    const handleDelete = async (id: number, asgTitle: string) => {
        if (!confirm(`Delete assignment "${asgTitle}" and all its submissions?`)) return;
        const res = await deleteTeacherAssignment(id);
        if (res.success) {
            toast.success("Assignment deleted");
            await load();
        } else {
            toast.error(res.error || "Failed to delete");
        }
    };

    const toggleSubType = (t: string) => {
        setSubmissionTypes((prev) =>
            prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
        );
    };

    const filtered = assignments.filter((a) => {
        if (courseFilter && a.courseId !== courseFilter) return false;
        if (
            search &&
            !a.title.toLowerCase().includes(search.toLowerCase()) &&
            !a.courseName.toLowerCase().includes(search.toLowerCase())
        ) {
            return false;
        }
        return true;
    });

    const totalSubmissions = assignments.reduce((s, a) => s + a.totalSubmissions, 0);
    const totalPending = assignments.reduce((s, a) => s + a.pendingCount, 0);
    const totalGraded = assignments.reduce((s, a) => s + a.gradedCount, 0);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-8 max-w-[1600px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                        Assignments Hub
                    </h1>
                    <p className="text-slate-500 font-medium text-sm">
                        Create assignments for your subjects, review student submissions, and grade with feedback.
                    </p>
                </div>
                <Button
                    onClick={() => setShowCreate(true)}
                    disabled={courses.length === 0}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-5 h-11 shadow-lg shadow-indigo-200"
                >
                    <Plus className="w-4 h-4" />
                    Give New Assignment
                </Button>
            </div>

            {/* KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-5">
                        <p className="text-[11px] font-black uppercase text-slate-400">Assignments Given</p>
                        <p className="text-3xl font-black text-slate-900 mt-1">{assignments.length}</p>
                    </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-5">
                        <p className="text-[11px] font-black uppercase text-slate-400">Total Submissions</p>
                        <p className="text-3xl font-black text-indigo-600 mt-1">{totalSubmissions}</p>
                    </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-5">
                        <p className="text-[11px] font-black uppercase text-slate-400">Awaiting Grading</p>
                        <p className="text-3xl font-black text-amber-600 mt-1">{totalPending}</p>
                    </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-5">
                        <p className="text-[11px] font-black uppercase text-slate-400">Graded</p>
                        <p className="text-3xl font-black text-emerald-600 mt-1">{totalGraded}</p>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                        placeholder="Search assignments..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-9 w-64 bg-white rounded-xl"
                    />
                </div>
                <select
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(Number(e.target.value))}
                    className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                >
                    <option value={0}>All Subjects ({courses.length})</option>
                    {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                        </option>
                    ))}
                </select>
            </div>

            {/* Assignments Grid */}
            {courses.length === 0 ? (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">No subjects assigned to your account yet.</p>
                        <p className="text-xs mt-1">Ask an admin to assign subjects to you in the School Operations Hub.</p>
                    </CardContent>
                </Card>
            ) : filtered.length === 0 ? (
                <Card className="rounded-2xl border-dashed border-slate-300">
                    <CardContent className="py-16 text-center text-slate-500">
                        <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
                        <p className="font-bold">No assignments created yet.</p>
                        <p className="text-xs mt-1">Click &quot;Give New Assignment&quot; to publish your first assignment.</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map((a) => (
                        <Card key={a.id} className="rounded-2xl border-slate-200 hover:shadow-md transition-all flex flex-col">
                            <CardHeader className="pb-3 bg-slate-50/60 border-b border-slate-100">
                                <div className="flex items-start justify-between gap-2">
                                    <Badge className="bg-indigo-100 text-indigo-700 border-none text-[10px] font-bold">
                                        {a.courseName} ({a.courseCode})
                                    </Badge>
                                    <div className="flex items-center gap-1">
                                        {a.pendingCount > 0 ? (
                                            <Badge className="bg-amber-100 text-amber-700 border-none text-[10px]">
                                                {a.pendingCount} To Grade
                                            </Badge>
                                        ) : (
                                            <Badge className="bg-emerald-100 text-emerald-700 border-none text-[10px]">
                                                All Graded
                                            </Badge>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(a.id, a.title)}
                                            className="p-1 text-slate-400 hover:text-rose-600"
                                            title="Delete assignment"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <CardTitle className="text-base font-black text-slate-900 mt-2 line-clamp-1">
                                    {a.title}
                                </CardTitle>
                                <CardDescription className="text-xs line-clamp-2 mt-1">
                                    {a.description}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-5 flex-1 flex flex-col justify-between space-y-4">
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" />
                                            Due: {a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-GB") : "No deadline"}
                                        </span>
                                        <span className="font-black text-slate-800">Max: {a.maxScore || 100} pts</span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl text-center">
                                        <div>
                                            <div className="text-[10px] font-bold uppercase text-slate-400">Submitted</div>
                                            <div className="text-base font-black text-slate-900">{a.totalSubmissions}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-bold uppercase text-slate-400">Pending</div>
                                            <div className="text-base font-black text-amber-600">{a.pendingCount}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] font-bold uppercase text-slate-400">Graded</div>
                                            <div className="text-base font-black text-emerald-600">{a.gradedCount}</div>
                                        </div>
                                    </div>
                                </div>

                                <Link href={`/staff/assignments/${a.id}`}>
                                    <Button className="w-full bg-slate-900 hover:bg-indigo-600 text-white font-bold rounded-xl gap-2 text-xs">
                                        View &amp; Grade Submissions
                                        <ArrowRight className="w-4 h-4" />
                                    </Button>
                                </Link>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Create Assignment Modal */}
            {showCreate && (
                <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
                    <Card className="w-full max-w-xl rounded-3xl border-none shadow-2xl my-auto">
                        <CardHeader className="bg-slate-900 text-white rounded-t-3xl flex flex-row items-center justify-between p-6">
                            <div>
                                <CardTitle className="text-xl font-black">Give New Assignment</CardTitle>
                                <CardDescription className="text-slate-300 text-xs mt-1">
                                    Students enrolled in this subject will see and submit it from their Assignments portal.
                                </CardDescription>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreate(false)}
                                className="p-2 rounded-full bg-white/10 hover:bg-white/20"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </CardHeader>
                        <CardContent className="p-6 max-h-[75vh] overflow-y-auto">
                            <form onSubmit={handleCreate} className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Subject *</label>
                                    <select
                                        required
                                        value={courseId}
                                        onChange={(e) => setCourseId(Number(e.target.value))}
                                        className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                    >
                                        {courses.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name} ({c.code})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Assignment Title *</label>
                                    <Input
                                        required
                                        placeholder="e.g. Week 3 Algebra Practice Questions"
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        className="mt-1 rounded-xl"
                                    />
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Instructions / Questions *</label>
                                    <Textarea
                                        required
                                        rows={4}
                                        placeholder="Write clear instructions or questions for students..."
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="mt-1 rounded-xl"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Max Score</label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={maxScore}
                                            onChange={(e) => setMaxScore(parseInt(e.target.value, 10) || 20)}
                                            className="mt-1 rounded-xl font-bold"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Due Date</label>
                                        <Input
                                            type="datetime-local"
                                            value={dueDate}
                                            onChange={(e) => setDueDate(e.target.value)}
                                            className="mt-1 rounded-xl text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Hard Cut-Off</label>
                                        <Input
                                            type="datetime-local"
                                            value={cutOffDate}
                                            onChange={(e) => setCutOffDate(e.target.value)}
                                            className="mt-1 rounded-xl text-xs"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1.5">
                                        Allowed Student Submission Methods
                                    </label>
                                    <div className="flex gap-2">
                                        {[
                                            { id: "text", label: "Online Text" },
                                            { id: "file", label: "File Upload" },
                                            { id: "link", label: "External Link" },
                                        ].map((t) => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => toggleSubType(t.id)}
                                                className={cn(
                                                    "px-3 py-1.5 rounded-xl text-xs font-bold border",
                                                    submissionTypes.includes(t.id)
                                                        ? "bg-indigo-600 text-white border-indigo-600"
                                                        : "bg-slate-50 text-slate-600 border-slate-200"
                                                )}
                                            >
                                                {t.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">
                                        Worksheet / Resource Attachment (Optional)
                                    </label>
                                    <div className="flex gap-2 mt-1">
                                        <Input
                                            placeholder="Paste URL or upload a file..."
                                            value={attachmentUrl}
                                            onChange={(e) => setAttachmentUrl(e.target.value)}
                                            className="rounded-xl text-xs"
                                        />
                                        <label className="inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-bold shrink-0">
                                            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                                            Upload
                                            <input type="file" className="hidden" onChange={handleFileUpload} />
                                        </label>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-4 pt-1 text-xs font-bold text-slate-700">
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={includeInCa}
                                            onChange={(e) => setIncludeInCa(e.target.checked)}
                                            className="w-4 h-4 accent-indigo-600"
                                        />
                                        Include in Continuous Assessment (CA)
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={allowResubmission}
                                            onChange={(e) => setAllowResubmission(e.target.checked)}
                                            className="w-4 h-4 accent-indigo-600"
                                        />
                                        Allow Resubmission Before Grading
                                    </label>
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <Button type="button" variant="ghost" onClick={() => setShowCreate(false)} className="rounded-xl">
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={saving}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-6"
                                    >
                                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                        Publish Assignment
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
