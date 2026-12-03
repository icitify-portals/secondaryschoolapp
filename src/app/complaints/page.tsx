"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
    MessageSquareWarning,
    Send,
    Plus,
    RefreshCw,
    Search,
    CheckCircle2,
    Clock,
    AlertTriangle,
    ShieldCheck,
    User,
    X,
    MessageCircle,
} from "lucide-react";
import {
    submitComplaint,
    getComplaintsList,
    getComplaintThread,
    replyToComplaint,
    updateComplaintStatus,
    type ComplaintStatus,
    type ComplaintPriority,
} from "@/actions/complaints";

const CATEGORIES = [
    "Academic & Results",
    "Fees & Bursary",
    "Facility / Classroom",
    "Welfare & Discipline",
    "Technical / Portal Issue",
    "Staff / Administrative",
    "Other",
];

interface ComplaintSummary {
    id: number;
    ticketCode: string;
    userId: number;
    senderRole: string;
    senderName: string;
    senderEmail: string;
    category: string;
    priority: ComplaintPriority;
    subject: string;
    message: string;
    status: ComplaintStatus;
    isAnonymous: boolean;
    replyCount: number;
    createdAt: string | Date;
    updatedAt: string | Date;
}

interface ReplyItem {
    id: number;
    userId: number;
    senderRole: string;
    authorName: string;
    isFromAdmin: boolean;
    message: string;
    createdAt: string | Date;
}

export default function ComplaintBoxPage() {
    const { data: session } = useSession();
    const role = String((session?.user as any)?.role || "").toLowerCase();

    const [isAdmin, setIsAdmin] = useState(false);
    const [items, setItems] = useState<ComplaintSummary[]>([]);
    const [stats, setStats] = useState({ total: 0, open: 0, inReview: 0, resolved: 0 });
    const [loading, setLoading] = useState(true);

    const [statusFilter, setStatusFilter] = useState("all");
    const [roleFilter, setRoleFilter] = useState("all");
    const [search, setSearch] = useState("");

    // New Complaint Form
    const [showNewForm, setShowNewForm] = useState(false);
    const [category, setCategory] = useState(CATEGORIES[0]);
    const [priority, setPriority] = useState<ComplaintPriority>("normal");
    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [isAnonymous, setIsAnonymous] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Selected Thread
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [threadComplaint, setThreadComplaint] = useState<ComplaintSummary | null>(null);
    const [threadReplies, setThreadReplies] = useState<ReplyItem[]>([]);
    const [threadLoading, setThreadLoading] = useState(false);
    const [replyText, setReplyText] = useState("");
    const [sendingReply, setSendingReply] = useState(false);

    const loadList = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getComplaintsList({
                status: statusFilter,
                roleFilter,
                search,
            });
            if (res.success) {
                setIsAdmin(Boolean(res.isAdmin));
                setItems((res.items as ComplaintSummary[]) || []);
                if (res.stats) setStats(res.stats);
            } else {
                toast.error(res.error || "Failed to load complaints.");
            }
        } finally {
            setLoading(false);
        }
    }, [statusFilter, roleFilter, search]);

    useEffect(() => {
        loadList();
    }, [loadList]);

    const openThread = async (id: number) => {
        setSelectedId(id);
        setThreadLoading(true);
        try {
            const res = await getComplaintThread(id);
            if (res.success && res.complaint) {
                setThreadComplaint(res.complaint as any);
                setThreadReplies((res.replies as ReplyItem[]) || []);
            } else {
                toast.error(res.error || "Failed to open complaint.");
            }
        } finally {
            setThreadLoading(false);
        }
    };

    const handleSubmitComplaint = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!subject.trim() || !message.trim()) {
            toast.error("Please provide both subject and message.");
            return;
        }
        setSubmitting(true);
        try {
            const res = await submitComplaint({
                category,
                priority,
                subject,
                message,
                isAnonymous,
            });
            if (res.success) {
                toast.success(res.message || "Complaint submitted!");
                setSubject("");
                setMessage("");
                setIsAnonymous(false);
                setShowNewForm(false);
                await loadList();
                if (res.complaintId) openThread(res.complaintId);
            } else {
                toast.error(res.error || "Failed to submit complaint.");
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedId || !replyText.trim()) return;
        setSendingReply(true);
        try {
            const res = await replyToComplaint(selectedId, replyText);
            if (res.success) {
                toast.success("Reply sent!");
                setReplyText("");
                await openThread(selectedId);
                await loadList();
            } else {
                toast.error(res.error || "Failed to send reply.");
            }
        } finally {
            setSendingReply(false);
        }
    };

    const handleStatusChange = async (newStatus: ComplaintStatus) => {
        if (!selectedId) return;
        const res = await updateComplaintStatus(selectedId, newStatus);
        if (res.success) {
            toast.success(`Status updated to ${newStatus.replace("_", " ")}.`);
            await openThread(selectedId);
            await loadList();
        } else {
            toast.error(res.error || "Failed to update status.");
        }
    };

    const statusBadge = (s: ComplaintStatus) => {
        if (s === "open") return "bg-amber-100 text-amber-800 border-amber-200";
        if (s === "in_review") return "bg-blue-100 text-blue-800 border-blue-200";
        if (s === "resolved") return "bg-emerald-100 text-emerald-800 border-emerald-200";
        return "bg-slate-100 text-slate-700 border-slate-200";
    };

    const priorityBadge = (p: ComplaintPriority) => {
        if (p === "urgent") return "bg-red-100 text-red-700";
        if (p === "high") return "bg-orange-100 text-orange-700";
        return "bg-slate-100 text-slate-600";
    };

    return (
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero Banner */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white p-5 sm:p-6 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                            <MessageSquareWarning className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                                {isAdmin ? "Admin Complaint Box & Helpdesk" : "Teacher & Student Complaint Box"}
                            </h1>
                            <p className="text-xs sm:text-sm text-blue-100 mt-1">
                                {isAdmin
                                    ? "Review complaints from teachers and students, track resolution status, and send direct replies."
                                    : "Submit complaints, concerns, or suggestions directly to school administration and receive official replies here."}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {!isAdmin && (
                            <button
                                onClick={() => setShowNewForm((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 px-4 py-2 text-xs sm:text-sm font-bold shadow-sm transition-colors"
                            >
                                <Plus className="h-4 w-4" />
                                {showNewForm ? "Close Form" : "New Complaint"}
                            </button>
                        )}
                        <button
                            onClick={loadList}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs sm:text-sm font-semibold transition-colors"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { label: "Total Complaints", val: stats.total, color: "text-slate-900", bg: "bg-white border-slate-200" },
                    { label: "Open / New", val: stats.open, color: "text-amber-700", bg: "bg-amber-50/70 border-amber-200" },
                    { label: "In Review", val: stats.inReview, color: "text-blue-700", bg: "bg-blue-50/70 border-blue-200" },
                    { label: "Resolved", val: stats.resolved, color: "text-emerald-700", bg: "bg-emerald-50/70 border-emerald-200" },
                ].map((k) => (
                    <div key={k.label} className={`rounded-2xl border p-4 shadow-xs ${k.bg}`}>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
                        <p className={`text-2xl font-black mt-1 ${k.color}`}>{k.val}</p>
                    </div>
                ))}
            </div>

            {/* New Complaint Form (Teachers, Students, Parents) */}
            {!isAdmin && showNewForm && (
                <form
                    onSubmit={handleSubmitComplaint}
                    className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm space-y-4"
                >
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900">Submit a Complaint to School Administration</h2>
                        <button type="button" onClick={() => setShowNewForm(false)} className="text-slate-400 hover:text-slate-600">
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                            <select
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                            >
                                {CATEGORIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
                            <select
                                value={priority}
                                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                            >
                                <option value="normal">Normal</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                        <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Brief summary of your complaint..."
                            required
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">Details</label>
                        <textarea
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Describe the issue clearly so the school administration can assist promptly..."
                            required
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isAnonymous}
                                onChange={(e) => setIsAnonymous(e.target.checked)}
                                className="rounded border-slate-300 text-blue-600"
                            />
                            Hide my name from the display (you will still receive Admin replies in your inbox)
                        </label>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-bold shadow-sm"
                        >
                            <Send className="h-4 w-4" />
                            {submitting ? "Submitting..." : "Submit Complaint"}
                        </button>
                    </div>
                </form>
            )}

            {/* Main Split View: Complaints List + Conversation Thread */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column: List & Filters */}
                <div className="lg:col-span-5 space-y-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-xs">
                        <div className="relative">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search ticket, subject, or sender..."
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {["all", "open", "in_review", "resolved", "closed"].map((st) => (
                                <button
                                    key={st}
                                    onClick={() => setStatusFilter(st)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize ${
                                        statusFilter === st
                                            ? "bg-blue-600 text-white"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    }`}
                                >
                                    {st.replace("_", " ")}
                                </button>
                            ))}
                        </div>
                        {isAdmin && (
                            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                                {[
                                    { id: "all", label: "All Senders" },
                                    { id: "staff", label: "Teachers" },
                                    { id: "student", label: "Students" },
                                    { id: "parent", label: "Parents" },
                                ].map((rf) => (
                                    <button
                                        key={rf.id}
                                        onClick={() => setRoleFilter(rf.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                            roleFilter === rf.id
                                                ? "bg-slate-900 text-white"
                                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                        }`}
                                    >
                                        {rf.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
                        {loading ? (
                            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                                Loading complaints...
                            </div>
                        ) : items.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                                <MessageCircle className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                                <p className="text-sm font-bold text-slate-700">No complaints yet</p>
                                <p className="text-xs text-slate-500 mt-1">
                                    {isAdmin
                                        ? "Complaints submitted by teachers and students will appear here."
                                        : 'Click "New Complaint" above to send a message to school administration.'}
                                </p>
                            </div>
                        ) : (
                            items.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => openThread(item.id)}
                                    className={`w-full text-left rounded-2xl border p-3.5 transition-all ${
                                        selectedId === item.id
                                            ? "border-blue-500 bg-blue-50/50 shadow-sm ring-1 ring-blue-500/30"
                                            : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/60"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-mono font-bold text-blue-700">
                                            {item.ticketCode}
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadge(
                                                item.status
                                            )}`}
                                        >
                                            {item.status.replace("_", " ")}
                                        </span>
                                    </div>
                                    <h3 className="text-sm font-bold text-slate-900 mt-1 line-clamp-1">
                                        {item.subject}
                                    </h3>
                                    <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{item.message}</p>
                                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-slate-400">
                                        <span className="truncate">
                                            {item.senderName} ({item.senderRole === "staff" ? "Teacher" : item.senderRole})
                                        </span>
                                        <span className="shrink-0 font-semibold text-slate-500">
                                            {item.replyCount} {item.replyCount === 1 ? "reply" : "replies"}
                                        </span>
                                    </div>
                                </button>
                            ))
                        )}
                    </div>
                </div>

                {/* Right Column: Thread Detail & Reply Box */}
                <div className="lg:col-span-7">
                    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs min-h-[420px] flex flex-col">
                        {!selectedId ? (
                            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
                                <MessageSquareWarning className="h-10 w-10 mb-2 text-slate-300" />
                                <p className="text-sm font-semibold text-slate-600">
                                    Select a complaint to view details and replies
                                </p>
                            </div>
                        ) : threadLoading || !threadComplaint ? (
                            <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-500">
                                Loading conversation...
                            </div>
                        ) : (
                            <>
                                {/* Thread Header */}
                                <div className="p-4 sm:p-5 border-b border-slate-100 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg">
                                                {threadComplaint.ticketCode}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${priorityBadge(threadComplaint.priority)}`}>
                                                {threadComplaint.priority}
                                            </span>
                                            <span className="text-xs font-semibold text-slate-500">
                                                {threadComplaint.category}
                                            </span>
                                        </div>

                                        {isAdmin ? (
                                            <select
                                                value={threadComplaint.status}
                                                onChange={(e) => handleStatusChange(e.target.value as ComplaintStatus)}
                                                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                                            >
                                                <option value="open">Status: Open</option>
                                                <option value="in_review">Status: In Review</option>
                                                <option value="resolved">Status: Resolved</option>
                                                <option value="closed">Status: Closed</option>
                                            </select>
                                        ) : (
                                            <span
                                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border ${statusBadge(
                                                    threadComplaint.status
                                                )}`}
                                            >
                                                {threadComplaint.status.replace("_", " ")}
                                            </span>
                                        )}
                                    </div>
                                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                                        {threadComplaint.subject}
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        Submitted by <span className="font-semibold text-slate-700">{threadComplaint.senderName}</span>{" "}
                                        ({threadComplaint.senderRole === "staff" ? "Teacher" : threadComplaint.senderRole}) ·{" "}
                                        {formatDistanceToNow(new Date(threadComplaint.createdAt), { addSuffix: true })}
                                    </p>
                                </div>

                                {/* Messages */}
                                <div className="flex-1 p-4 sm:p-5 space-y-3 max-h-[45vh] overflow-y-auto bg-slate-50/50">
                                    {/* Original Complaint */}
                                    <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
                                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-1.5">
                                            <User className="h-3.5 w-3.5 text-blue-600" />
                                            {threadComplaint.senderName}
                                        </div>
                                        <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                                            {threadComplaint.message}
                                        </p>
                                    </div>

                                    {/* Replies */}
                                    {threadReplies.map((r) => (
                                        <div
                                            key={r.id}
                                            className={`rounded-2xl border p-3.5 ${
                                                r.isFromAdmin
                                                    ? "bg-blue-50 border-blue-200 ml-4"
                                                    : "bg-white border-slate-200 mr-4"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                                    {r.isFromAdmin ? (
                                                        <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                                                    ) : (
                                                        <User className="h-3.5 w-3.5 text-slate-500" />
                                                    )}
                                                    {r.authorName}
                                                </span>
                                                <span className="text-[10px] text-slate-400">
                                                    {formatDistanceToNow(new Date(r.createdAt), { addSuffix: true })}
                                                </span>
                                            </div>
                                            <p className="text-sm text-slate-800 whitespace-pre-wrap">{r.message}</p>
                                        </div>
                                    ))}
                                </div>

                                {/* Reply Composer */}
                                <form onSubmit={handleSendReply} className="p-3.5 border-t border-slate-200 bg-white rounded-b-2xl">
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={replyText}
                                            onChange={(e) => setReplyText(e.target.value)}
                                            placeholder={
                                                isAdmin
                                                    ? "Write an official admin reply..."
                                                    : "Write a follow-up message..."
                                            }
                                            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        />
                                        <button
                                            type="submit"
                                            disabled={sendingReply || !replyText.trim()}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 text-xs sm:text-sm font-bold"
                                        >
                                            <Send className="h-4 w-4" />
                                            Send
                                        </button>
                                    </div>
                                </form>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
