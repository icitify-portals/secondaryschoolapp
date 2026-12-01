"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
    Bell,
    CheckCheck,
    CheckCircle2,
    Info,
    AlertTriangle,
    AlertCircle,
    Trash2,
    Search,
    RefreshCw,
    ExternalLink,
    Megaphone,
    Send,
    Check,
    Sparkles,
    X,
} from "lucide-react";
import {
    getNotificationInbox,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearReadNotifications,
    getBroadcastAudiences,
    broadcastInAppNotification,
} from "@/actions/notifications";

interface NotifItem {
    id: number;
    title: string;
    message: string;
    type: "info" | "success" | "warning" | "error";
    isRead: boolean;
    link?: string | null;
    createdAt: string | Date;
}

export default function NotificationsPage() {
    const { data: session } = useSession();
    const router = useRouter();
    const role = (session?.user as any)?.role || "";
    const canBroadcast = ["super_admin", "admin", "staff", "bursar"].includes(role);

    const [items, setItems] = useState<NotifItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
    const [typeFilter, setTypeFilter] = useState<"all" | "info" | "success" | "warning" | "error">("all");
    const [search, setSearch] = useState("");
    const [unreadCount, setUnreadCount] = useState(0);
    const [total, setTotal] = useState(0);
    const [countsByType, setCountsByType] = useState<Record<string, number>>({
        info: 0,
        success: 0,
        warning: 0,
        error: 0,
    });

    // Broadcast composer state
    const [showComposer, setShowComposer] = useState(false);
    const [units, setUnits] = useState<{ id: number; name: string; code: string }[]>([]);
    const [groups, setGroups] = useState<{ id: number; name: string; level: number | null; unitId: number | null }[]>([]);
    const [audience, setAudience] = useState<
        "all" | "staff" | "students" | "parents" | "branch_staff" | "branch_students" | "class_arm"
    >("all");
    const [selectedUnitId, setSelectedUnitId] = useState<string>("");
    const [selectedGroupId, setSelectedGroupId] = useState<string>("");
    const [includeParents, setIncludeParents] = useState(true);
    const [bTitle, setBTitle] = useState("");
    const [bMessage, setBMessage] = useState("");
    const [bType, setBType] = useState<"info" | "success" | "warning" | "error">("info");
    const [bLink, setBLink] = useState("");
    const [sending, setSending] = useState(false);

    const loadInbox = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getNotificationInbox({
                filter,
                type: typeFilter,
                search,
                page: 1,
                limit: 60,
            });
            if (res.success && res.data) {
                setItems(res.data as NotifItem[]);
                setUnreadCount(res.unreadCount || 0);
                setTotal(res.total || 0);
                if (res.countsByType) setCountsByType(res.countsByType);
            }
        } catch {
            toast.error("Failed to load notifications.");
        } finally {
            setLoading(false);
        }
    }, [filter, typeFilter, search]);

    useEffect(() => {
        loadInbox();
    }, [loadInbox]);

    useEffect(() => {
        if (!canBroadcast) return;
        getBroadcastAudiences().then((res) => {
            if (res.success) {
                setUnits(res.units || []);
                setGroups(res.groups || []);
            }
        });
    }, [canBroadcast]);

    const handleMarkRead = async (id: number) => {
        setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
        await markAsRead(id);
    };

    const handleMarkAllRead = async () => {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        const res = await markAllAsRead();
        if (res.success) toast.success("All notifications marked as read.");
    };

    const handleDelete = async (id: number) => {
        const target = items.find((n) => n.id === id);
        setItems((prev) => prev.filter((n) => n.id !== id));
        if (target && !target.isRead) setUnreadCount((c) => Math.max(0, c - 1));
        await deleteNotification(id);
    };

    const handleClearRead = async () => {
        const res = await clearReadNotifications();
        if (res.success) {
            setItems((prev) => prev.filter((n) => !n.isRead));
            toast.success("Cleared read notifications.");
        }
    };

    const handleOpenItem = async (item: NotifItem) => {
        if (!item.isRead) await handleMarkRead(item.id);
        if (item.link) router.push(item.link);
    };

    const handleSendBroadcast = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!bTitle.trim() || !bMessage.trim()) {
            toast.error("Please enter both a title and a message.");
            return;
        }
        setSending(true);
        try {
            const res = await broadcastInAppNotification({
                audience,
                unitId: selectedUnitId ? Number(selectedUnitId) : null,
                groupId: selectedGroupId ? Number(selectedGroupId) : null,
                includeParents,
                title: bTitle,
                message: bMessage,
                type: bType,
                link: bLink || null,
            });
            if (res.success) {
                toast.success(`Broadcast sent to ${res.sentCount} recipient(s)!`);
                setBTitle("");
                setBMessage("");
                setBLink("");
                setShowComposer(false);
                loadInbox();
            } else {
                toast.error(res.error || "Failed to send broadcast.");
            }
        } finally {
            setSending(false);
        }
    };

    const typeBadge = (type: NotifItem["type"]) => {
        if (type === "success")
            return {
                icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
                bg: "bg-emerald-50 border-emerald-200",
                pill: "bg-emerald-100 text-emerald-700",
                label: "Success",
            };
        if (type === "warning")
            return {
                icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
                bg: "bg-amber-50 border-amber-200",
                pill: "bg-amber-100 text-amber-700",
                label: "Alert",
            };
        if (type === "error")
            return {
                icon: <AlertCircle className="h-5 w-5 text-red-600" />,
                bg: "bg-red-50 border-red-200",
                pill: "bg-red-100 text-red-700",
                label: "Urgent",
            };
        return {
            icon: <Info className="h-5 w-5 text-blue-600" />,
            bg: "bg-blue-50 border-blue-200",
            pill: "bg-blue-100 text-blue-700",
            label: "Info",
        };
    };

    return (
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5">
            {/* Hero Header */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 text-white p-5 sm:p-6 shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                            <Bell className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                                    Notification Center
                                </h1>
                                {unreadCount > 0 && (
                                    <span className="rounded-full bg-amber-400 text-slate-900 px-2.5 py-0.5 text-xs font-bold">
                                        {unreadCount} unread
                                    </span>
                                )}
                            </div>
                            <p className="text-xs sm:text-sm text-blue-100 mt-1">
                                Real-time in-app alerts for fees, receipts, C.A. sheets, assignments, promotions, attendance, and school announcements.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {canBroadcast && (
                            <button
                                onClick={() => setShowComposer((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                            >
                                <Megaphone className="h-4 w-4" />
                                {showComposer ? "Close Composer" : "Send Broadcast"}
                            </button>
                        )}
                        <button
                            onClick={loadInbox}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs sm:text-sm font-medium transition-colors"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* Admin / Staff Broadcast Composer */}
            {canBroadcast && showComposer && (
                <form
                    onSubmit={handleSendBroadcast}
                    className="rounded-2xl border border-blue-200 bg-white dark:bg-slate-900 dark:border-slate-800 p-5 shadow-sm space-y-4"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Sparkles className="h-5 w-5 text-blue-600" />
                            <h2 className="font-bold text-slate-900 dark:text-white text-base">
                                Broadcast In-App Notification
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowComposer(false)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Target Audience
                            </label>
                            <select
                                value={audience}
                                onChange={(e) => setAudience(e.target.value as any)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                            >
                                <option value="all">All Portal Users</option>
                                <option value="staff">All Teachers & Staff</option>
                                <option value="students">All Students</option>
                                <option value="parents">All Parents / Guardians</option>
                                <option value="branch_staff">Teachers in a Specific Branch</option>
                                <option value="branch_students">Students in a Specific Branch</option>
                                <option value="class_arm">Specific Class Arm</option>
                            </select>
                        </div>

                        {(audience === "branch_staff" || audience === "branch_students") && (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Select School Branch
                                </label>
                                <select
                                    value={selectedUnitId}
                                    onChange={(e) => setSelectedUnitId(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                                >
                                    <option value="">-- Choose Branch --</option>
                                    {units.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.name} ({u.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {audience === "class_arm" && (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Select Class Arm
                                </label>
                                <select
                                    value={selectedGroupId}
                                    onChange={(e) => setSelectedGroupId(e.target.value)}
                                    required
                                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                                >
                                    <option value="">-- Choose Class Arm --</option>
                                    {groups.map((g) => (
                                        <option key={g.id} value={g.id}>
                                            {g.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Notification Type
                            </label>
                            <select
                                value={bType}
                                onChange={(e) => setBType(e.target.value as any)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                            >
                                <option value="info">Information (Blue)</option>
                                <option value="success">Good News / Confirmation (Green)</option>
                                <option value="warning">Important Reminder / Deadline (Amber)</option>
                                <option value="error">Urgent Alert (Red)</option>
                            </select>
                        </div>
                    </div>

                    {audience === "class_arm" && (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            <input
                                type="checkbox"
                                checked={includeParents}
                                onChange={(e) => setIncludeParents(e.target.checked)}
                                className="rounded border-slate-300 text-blue-600"
                            />
                            Also notify linked parents/guardians of students in this class arm
                        </label>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Title
                            </label>
                            <input
                                type="text"
                                value={bTitle}
                                onChange={(e) => setBTitle(e.target.value)}
                                placeholder="e.g., Mid-Term Break & C.A. Submission Reminder"
                                required
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Optional Link Path
                            </label>
                            <input
                                type="text"
                                value={bLink}
                                onChange={(e) => setBLink(e.target.value)}
                                placeholder="e.g., /staff/ca-sheet or /student/fees"
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Message
                        </label>
                        <textarea
                            rows={3}
                            value={bMessage}
                            onChange={(e) => setBMessage(e.target.value)}
                            placeholder="Write your announcement clearly..."
                            required
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={sending}
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition-colors"
                        >
                            <Send className="h-4 w-4" />
                            {sending ? "Sending..." : "Send In-App Broadcast"}
                        </button>
                    </div>
                </form>
            )}

            {/* Controls Bar */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    {/* Read / Unread Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5">
                        {(["all", "unread", "read"] as const).map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setFilter(tab)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                                    filter === tab
                                        ? "bg-blue-600 text-white shadow-sm"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                                }`}
                            >
                                {tab}
                                {tab === "unread" && unreadCount > 0 ? ` (${unreadCount})` : ""}
                            </button>
                        ))}
                    </div>

                    {/* Search + Bulk Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 sm:w-56">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search alerts..."
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                        </div>
                        {unreadCount > 0 && (
                            <button
                                onClick={handleMarkAllRead}
                                className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-1.5 text-xs font-semibold transition-colors"
                            >
                                <CheckCheck className="h-3.5 w-3.5" />
                                Mark All Read
                            </button>
                        )}
                        <button
                            onClick={handleClearRead}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1.5 text-xs font-semibold transition-colors"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Clear Read
                        </button>
                    </div>
                </div>

                {/* Type Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {(
                        [
                            { key: "all", label: `All (${total})` },
                            { key: "success", label: `Success (${countsByType.success || 0})` },
                            { key: "info", label: `Info (${countsByType.info || 0})` },
                            { key: "warning", label: `Alerts (${countsByType.warning || 0})` },
                            { key: "error", label: `Urgent (${countsByType.error || 0})` },
                        ] as const
                    ).map((t) => (
                        <button
                            key={t.key}
                            onClick={() => setTypeFilter(t.key)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                typeFilter === t.key
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Notification List */}
            <div className="space-y-2.5">
                {loading ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                        Loading your notifications...
                    </div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 dark:bg-slate-800 text-blue-600">
                            <Bell className="h-6 w-6" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            No notifications found
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">
                            {filter === "unread"
                                ? "You have read all your alerts. Switch to 'All' to view history."
                                : "Activity notifications from Bursary, C.A. Sheets, Assignments, Attendance, and School Settings will appear here automatically."}
                        </p>
                    </div>
                ) : (
                    items.map((item) => {
                        const meta = typeBadge(item.type);
                        return (
                            <div
                                key={item.id}
                                className={`group rounded-2xl border p-4 transition-all ${
                                    item.isRead
                                        ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                        : "border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 shadow-sm"
                                }`}
                            >
                                <div className="flex items-start gap-3.5">
                                    <div
                                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.bg}`}
                                    >
                                        {meta.icon}
                                    </div>

                                    <div
                                        className="flex-1 min-w-0 cursor-pointer"
                                        onClick={() => handleOpenItem(item)}
                                    >
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {!item.isRead && (
                                                <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />
                                            )}
                                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                                {item.title}
                                            </h3>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${meta.pill}`}
                                            >
                                                {meta.label}
                                            </span>
                                        </div>
                                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                                            {item.message}
                                        </p>
                                        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                                            <span>
                                                {formatDistanceToNow(new Date(item.createdAt), {
                                                    addSuffix: true,
                                                })}
                                            </span>
                                            {item.link && (
                                                <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                                                    Open module
                                                    <ExternalLink className="h-3 w-3" />
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        {!item.isRead && (
                                            <button
                                                onClick={() => handleMarkRead(item.id)}
                                                title="Mark as read"
                                                className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                                            >
                                                <Check className="h-4 w-4" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleDelete(item.id)}
                                            title="Delete notification"
                                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 transition-colors"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
