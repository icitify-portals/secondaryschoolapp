"use client";

import React, { useEffect, useState, useRef } from "react";
import { Scanner } from "@yudiel/react-qr-scanner";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    CartesianGrid,
} from "recharts";
import { getK12OpsBootstrap } from "@/actions/k12-school-ops";
import {
    recordEAttendanceEvent,
    bulkClassRollCall,
    getEAttendanceAnalytics,
} from "@/actions/e-attendance";
import StudentQrPassCard from "@/components/attendance/StudentQrPassCard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    QrCode,
    Camera,
    Keyboard,
    Users,
    BarChart3,
    LogIn,
    LogOut,
    Bell,
    CheckCircle2,
    Loader2,
    Download,
    RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function AdminEAttendancePage() {
    const [loading, setLoading] = useState(true);
    const [units, setUnits] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [selectedUnitId, setSelectedUnitId] = useState<number>(0);
    const [selectedGroupId, setSelectedGroupId] = useState<number>(0);

    // Terminal state
    const [inputMode, setInputMode] = useState<"camera" | "usb" | "rollcall">("usb");
    const [actionMode, setActionMode] = useState<"auto" | "in" | "out">("auto");
    const [lateCutoff, setLateCutoff] = useState<string>("08:00");
    const [manualCode, setManualCode] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [lastEvent, setLastEvent] = useState<any>(null);
    const [recentFeed, setRecentFeed] = useState<any[]>([]);
    const lastScanRef = useRef<{ code: string; ts: number }>({ code: "", ts: 0 });

    // Analytics state
    const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
    const [anchorDate, setAnchorDate] = useState<string>(new Date().toISOString().slice(0, 10));
    const [analytics, setAnalytics] = useState<any>(null);
    const [loadingAnalytics, setLoadingAnalytics] = useState(false);

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        if (!loading) {
            loadAnalytics();
        }
    }, [period, anchorDate, selectedUnitId, selectedGroupId]);

    const init = async () => {
        setLoading(true);
        const boot = await getK12OpsBootstrap();
        if (boot.success) {
            setUnits(boot.units || []);
            setGroups(boot.groups || []);
            if (boot.units?.length > 0) setSelectedUnitId(boot.units[0].id);
        }
        setLoading(false);
        await loadAnalytics(boot.units?.[0]?.id || 0, 0);
    };

    const loadAnalytics = async (uOverride?: number, gOverride?: number) => {
        setLoadingAnalytics(true);
        const res = await getEAttendanceAnalytics({
            period,
            date: anchorDate,
            unitId: (uOverride !== undefined ? uOverride : selectedUnitId) || undefined,
            groupId: (gOverride !== undefined ? gOverride : selectedGroupId) || undefined,
        });
        if (res.success) setAnalytics(res);
        setLoadingAnalytics(false);
    };

    const processIdentifier = async (
        code: string,
        source: "qr_camera" | "usb_manual" | "class_rollcall",
        overrideMode?: "auto" | "in" | "out"
    ) => {
        if (!code.trim() || submitting) return;
        setSubmitting(true);
        const res = await recordEAttendanceEvent({
            identifier: code,
            mode: overrideMode || actionMode,
            source,
            lateCutoff,
        });
        if (res.success && res.event) {
            setLastEvent(res.event);
            setRecentFeed((prev) => [res.event, ...prev].slice(0, 20));
            toast.success(
                `${res.event.studentName} CLOCKED ${res.event.type.toUpperCase()} (${res.event.time})`
            );
            setManualCode("");
            await loadAnalytics();
        } else {
            toast.error(res.error || "Check-in/out failed");
        }
        setSubmitting(false);
    };

    const handleCameraScan = (detectedCodes: any[]) => {
        const raw = detectedCodes?.[0]?.rawValue;
        if (!raw) return;
        const now = Date.now();
        if (lastScanRef.current.code === raw && now - lastScanRef.current.ts < 4000) {
            return;
        }
        lastScanRef.current = { code: raw, ts: now };
        processIdentifier(raw, "qr_camera");
    };

    const handleBulkRollCall = async (action: "in" | "out") => {
        if (!selectedGroupId) return toast.error("Select a Class Arm first for bulk roll-call");
        setSubmitting(true);
        const res = await bulkClassRollCall({
            groupId: selectedGroupId,
            action,
            lateCutoff,
        });
        if (res.success) {
            toast.success(
                `Bulk Clock-${action.toUpperCase()}: ${res.recorded} recorded, ${res.skipped} skipped.`
            );
            await loadAnalytics();
        } else {
            toast.error(res.error || "Bulk roll-call failed");
        }
        setSubmitting(false);
    };

    const handleExportCsv = () => {
        if (!analytics?.register) return;
        const headers = [
            "Student Name",
            "Admission No",
            "Branch",
            "Class Arm",
            "Status",
            "Clock In",
            "Clock Out",
            "Duration",
            "Mode",
            "Days Present In Period",
            "Days Late In Period",
        ];
        const rows = analytics.register.map((r: any) => [
            `"${r.name}"`,
            `"${r.admissionNumber}"`,
            `"${r.unitName}"`,
            `"${r.groupName}"`,
            r.status,
            r.timeIn || "",
            r.timeOut || "",
            r.duration || "",
            r.source,
            r.daysPresentInPeriod,
            r.daysLateInPeriod,
        ]);
        const csv = [headers.join(","), ...rows.map((r: any[]) => r.join(","))].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `minaret-attendance-${period}-${anchorDate}.csv`;
        a.click();
        URL.revokeObjectURL(url);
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

    const summary = analytics?.summary || {
        totalStudents: 0,
        presentToday: 0,
        absentToday: 0,
        lateToday: 0,
        stillInSchool: 0,
        clockedOutToday: 0,
        attendanceRate: 0,
    };

    return (
        <div className="p-6 md:p-8 max-w-[1600px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-lg shadow-blue-200">
                        <QrCode className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Minaret School E-Attendance Hub
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            QR Code scanning, USB/manual entry, class roll-call, instant parent Clock-In/Out notifications, and Daily/Weekly/Monthly analytics.
                        </p>
                    </div>
                </div>

                {/* Branch & Class Filters */}
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={selectedUnitId}
                        onChange={(e) => {
                            setSelectedUnitId(Number(e.target.value));
                            setSelectedGroupId(0);
                        }}
                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                    >
                        <option value={0}>All Branches</option>
                        {units.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedGroupId}
                        onChange={(e) => setSelectedGroupId(Number(e.target.value))}
                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                    >
                        <option value={0}>All Class Arms</option>
                        {filteredGroups.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <Tabs defaultValue="terminal" className="space-y-6">
                <TabsList className="bg-white p-1.5 rounded-2xl border border-slate-200 h-auto flex flex-wrap gap-2">
                    <TabsTrigger value="terminal" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Camera className="w-4 h-4" />
                        Clock-In / Out Terminal
                    </TabsTrigger>
                    <TabsTrigger value="analytics" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <BarChart3 className="w-4 h-4" />
                        Daily, Weekly &amp; Monthly Analytics
                    </TabsTrigger>
                    <TabsTrigger value="passes" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <QrCode className="w-4 h-4" />
                        Student QR Passes ({analytics?.register?.length || 0})
                    </TabsTrigger>
                </TabsList>

                {/* ================= TAB 1: MULTI-MODE CLOCK-IN / OUT TERMINAL ================= */}
                <TabsContent value="terminal" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-4">
                        <Card className="rounded-2xl border-slate-200">
                            <CardHeader className="pb-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex gap-2">
                                        {(
                                            [
                                                { id: "usb", label: "USB / Manual Entry", icon: Keyboard },
                                                { id: "camera", label: "Camera QR Scan", icon: Camera },
                                                { id: "rollcall", label: "Class Roll-Call", icon: Users },
                                            ] as const
                                        ).map((m) => {
                                            const Icon = m.icon;
                                            return (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => setInputMode(m.id)}
                                                    className={cn(
                                                        "px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all",
                                                        inputMode === m.id
                                                            ? "bg-blue-700 text-white border-blue-700 shadow"
                                                            : "bg-slate-50 text-slate-600 border-slate-200"
                                                    )}
                                                >
                                                    <Icon className="w-3.5 h-3.5" />
                                                    {m.label}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="flex items-center gap-2 text-xs">
                                        <span className="font-bold text-slate-500">Late After:</span>
                                        <Input
                                            type="time"
                                            value={lateCutoff}
                                            onChange={(e) => setLateCutoff(e.target.value)}
                                            className="w-28 h-8 rounded-lg text-xs font-bold"
                                        />
                                    </div>
                                </div>

                                {/* Action Mode Selector */}
                                <div className="flex flex-wrap items-center gap-2 pt-3">
                                    <span className="text-[11px] font-black uppercase text-slate-400">
                                        Clock Mode:
                                    </span>
                                    {(
                                        [
                                            { id: "auto", label: "Auto (1st Scan = In, 2nd = Out)" },
                                            { id: "in", label: "Force Clock In" },
                                            { id: "out", label: "Force Clock Out" },
                                        ] as const
                                    ).map((a) => (
                                        <button
                                            key={a.id}
                                            type="button"
                                            onClick={() => setActionMode(a.id)}
                                            className={cn(
                                                "px-3 py-1 rounded-lg text-[11px] font-bold border",
                                                actionMode === a.id
                                                    ? "bg-blue-100 text-blue-900 border-blue-400"
                                                    : "bg-white text-slate-500 border-slate-200"
                                            )}
                                        >
                                            {a.label}
                                        </button>
                                    ))}
                                </div>
                            </CardHeader>

                            <CardContent className="space-y-4">
                                {inputMode === "usb" && (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            processIdentifier(manualCode, "usb_manual");
                                        }}
                                        className="space-y-3"
                                    >
                                        <p className="text-xs text-slate-500">
                                            Scan a student&apos;s QR Pass with a handheld USB scanner or type their Admission Number (e.g. <code>SEC/2026/0001</code>) and press Enter.
                                        </p>
                                        <div className="flex gap-2">
                                            <Input
                                                autoFocus
                                                placeholder="Scan QR token or enter Admission No..."
                                                value={manualCode}
                                                onChange={(e) => setManualCode(e.target.value)}
                                                className="h-12 rounded-xl font-mono text-sm"
                                            />
                                            <Button
                                                type="submit"
                                                disabled={submitting}
                                                className="h-12 px-6 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl"
                                            >
                                                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Record"}
                                            </Button>
                                        </div>
                                    </form>
                                )}

                                {inputMode === "camera" && (
                                    <div className="space-y-2">
                                        <div className="max-w-md mx-auto rounded-2xl overflow-hidden border-4 border-blue-100">
                                            <Scanner
                                                onScan={handleCameraScan}
                                                onError={(err) => console.warn("Scanner error:", err)}
                                            />
                                        </div>
                                        <p className="text-center text-xs text-slate-500 font-medium">
                                            Hold the student&apos;s QR Pass in front of the camera to automatically Clock In or Clock Out.
                                        </p>
                                    </div>
                                )}

                                {inputMode === "rollcall" && (
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 p-3 rounded-xl border border-blue-100">
                                            <span className="text-xs font-bold text-blue-900">
                                                {selectedGroupId
                                                    ? `Class Roll-Call (${analytics?.register?.length || 0} students)`
                                                    : "Select a specific Class Arm above for bulk Clock-In / Clock-Out"}
                                            </span>
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    disabled={!selectedGroupId || submitting}
                                                    onClick={() => handleBulkRollCall("in")}
                                                    className="bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg text-xs gap-1"
                                                >
                                                    <LogIn className="w-3.5 h-3.5" /> Clock In All
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={!selectedGroupId || submitting}
                                                    onClick={() => handleBulkRollCall("out")}
                                                    className="border-blue-300 text-blue-800 font-bold rounded-lg text-xs gap-1 bg-white"
                                                >
                                                    <LogOut className="w-3.5 h-3.5" /> Clock Out All
                                                </Button>
                                            </div>
                                        </div>

                                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                                            {(analytics?.register || []).map((r: any) => (
                                                <div
                                                    key={r.studentId}
                                                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50"
                                                >
                                                    <div>
                                                        <div className="font-bold text-slate-900">{r.name}</div>
                                                        <div className="text-[10px] text-slate-400">
                                                            {r.admissionNumber} • {r.groupName}
                                                            {r.timeIn ? ` • In: ${r.timeIn}` : ""}
                                                            {r.timeOut ? ` • Out: ${r.timeOut}` : ""}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant={r.timeIn ? "outline" : "default"}
                                                            disabled={submitting || Boolean(r.timeIn)}
                                                            onClick={() =>
                                                                processIdentifier(r.qrPayload, "class_rollcall", "in")
                                                            }
                                                            className="h-7 px-2.5 text-[11px] font-bold rounded-lg"
                                                        >
                                                            In
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={submitting || !r.timeIn || Boolean(r.timeOut)}
                                                            onClick={() =>
                                                                processIdentifier(r.qrPayload, "class_rollcall", "out")
                                                            }
                                                            className="h-7 px-2.5 text-[11px] font-bold rounded-lg border-emerald-300 text-emerald-700"
                                                        >
                                                            Out
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Latest Event + Parent Notification Confirmation */}
                        {lastEvent && (
                            <Card className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50">
                                <CardContent className="p-5 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 font-black text-emerald-900">
                                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                            {lastEvent.studentName} — CLOCKED {lastEvent.type.toUpperCase()} at {lastEvent.time}
                                        </div>
                                        <Badge className="bg-blue-100 text-blue-800 border-none text-[10px]">
                                            {lastEvent.className}
                                        </Badge>
                                    </div>
                                    {lastEvent.duration && (
                                        <p className="text-xs font-bold text-slate-700">
                                            Time Spent in School: {lastEvent.duration}
                                        </p>
                                    )}
                                    <div className="p-3 rounded-xl bg-white border border-emerald-200 text-xs flex items-start gap-2">
                                        <Bell className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-bold text-slate-800">
                                                Parent Alert Dispatched{" "}
                                                {lastEvent.parentAlert?.recipients?.length > 0
                                                    ? `(${lastEvent.parentAlert.recipients.join(", ")})`
                                                    : "(Logged — add guardian email/phone on student profile for external delivery)"}
                                            </p>
                                            <p className="text-slate-600 mt-0.5">{lastEvent.parentAlert?.message}</p>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </div>

                    {/* Right: Live Session Feed */}
                    <Card className="lg:col-span-5 rounded-2xl border-slate-200 h-fit">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-black">Live Gate &amp; Roll-Call Feed</CardTitle>
                            <CardDescription>Real-time clock-in / clock-out events with parent notifications</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2 max-h-[500px] overflow-y-auto">
                            {recentFeed.length === 0 ? (
                                <p className="text-xs text-slate-400 text-center py-10">
                                    Scan a QR pass or clock in a student to see live updates here.
                                </p>
                            ) : (
                                recentFeed.map((ev, idx) => (
                                    <div
                                        key={idx}
                                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                                    >
                                        <div>
                                            <div className="font-bold text-slate-900">{ev.studentName}</div>
                                            <div className="text-[10px] text-slate-500">
                                                {ev.className} • {ev.time} • {ev.source}
                                            </div>
                                        </div>
                                        <Badge
                                            className={
                                                ev.type === "in"
                                                    ? "bg-blue-100 text-blue-800 border-none text-[10px]"
                                                    : "bg-emerald-100 text-emerald-800 border-none text-[10px]"
                                            }
                                        >
                                            {ev.type === "in" ? (ev.isLate ? "IN (LATE)" : "CLOCK IN") : "CLOCK OUT"}
                                        </Badge>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 2: DAILY, WEEKLY & MONTHLY ANALYTICS ================= */}
                <TabsContent value="analytics" className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                        <div className="flex flex-wrap items-center gap-2">
                            {(["daily", "weekly", "monthly"] as const).map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPeriod(p)}
                                    className={cn(
                                        "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                                        period === p
                                            ? "bg-blue-700 text-white shadow"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    )}
                                >
                                    {p}
                                </button>
                            ))}
                            <Input
                                type="date"
                                value={anchorDate}
                                onChange={(e) => setAnchorDate(e.target.value)}
                                className="w-40 h-9 rounded-xl text-xs font-bold ml-2"
                            />
                        </div>

                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => loadAnalytics()}
                                className="rounded-xl text-xs font-bold gap-1.5"
                            >
                                {loadingAnalytics ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                                Refresh
                            </Button>
                            <Button
                                size="sm"
                                onClick={handleExportCsv}
                                className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold gap-1.5"
                            >
                                <Download className="w-3.5 h-3.5" />
                                Export CSV
                            </Button>
                        </div>
                    </div>

                    {/* KPI Strip */}
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                        {[
                            { label: "Total Students", val: summary.totalStudents, cls: "text-slate-900" },
                            { label: "Present", val: summary.presentToday, cls: "text-blue-700" },
                            { label: "Absent", val: summary.absentToday, cls: "text-rose-600" },
                            { label: "Late Arrivals", val: summary.lateToday, cls: "text-amber-600" },
                            { label: "Clocked Out", val: summary.clockedOutToday, cls: "text-emerald-700" },
                            { label: `${period} Rate`, val: `${summary.attendanceRate}%`, cls: "text-blue-900" },
                        ].map((k) => (
                            <Card key={k.label} className="rounded-2xl border-slate-200">
                                <CardContent className="p-4">
                                    <p className="text-[10px] font-black uppercase text-slate-400">{k.label}</p>
                                    <p className={cn("text-2xl font-black mt-1", k.cls)}>{k.val}</p>
                                </CardContent>
                            </Card>
                        ))}
                    </div>

                    {/* Trend Chart */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base font-black capitalize">
                                {period} Attendance Trend ({analytics?.dateRange?.start} → {analytics?.dateRange?.end})
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={analytics?.chartSeries || []}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Legend />
                                    <Bar dataKey="present" name="Present" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                                    <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                                    <Bar dataKey="absent" name="Absent" fill="#ef4444" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>

                    {/* Detailed Register Table */}
                    <Card className="rounded-2xl border-slate-200 overflow-hidden">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-black">
                                Attendance Register ({anchorDate})
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-blue-950 text-white text-[10px] uppercase">
                                    <tr>
                                        <th className="px-4 py-3">Student</th>
                                        <th className="px-3 py-3">Class</th>
                                        <th className="px-3 py-3 text-center">Clock In</th>
                                        <th className="px-3 py-3 text-center">Clock Out</th>
                                        <th className="px-3 py-3 text-center">Duration</th>
                                        <th className="px-3 py-3 text-center">Status</th>
                                        <th className="px-3 py-3 text-center">Days Present ({period})</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(analytics?.register || []).map((r: any) => (
                                        <tr key={r.studentId} className="hover:bg-blue-50/40">
                                            <td className="px-4 py-2.5">
                                                <div className="font-bold text-slate-900">{r.name}</div>
                                                <div className="text-[10px] font-mono text-slate-400">
                                                    {r.admissionNumber}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 font-semibold text-slate-700">{r.groupName}</td>
                                            <td className="px-3 py-2.5 text-center font-bold">{r.timeIn || "—"}</td>
                                            <td className="px-3 py-2.5 text-center font-bold">{r.timeOut || "—"}</td>
                                            <td className="px-3 py-2.5 text-center text-slate-600">{r.duration || "—"}</td>
                                            <td className="px-3 py-2.5 text-center">
                                                <Badge
                                                    className={cn(
                                                        "text-[10px] border-none uppercase",
                                                        r.status === "clocked_out"
                                                            ? "bg-emerald-100 text-emerald-800"
                                                            : r.status === "present"
                                                            ? "bg-blue-100 text-blue-800"
                                                            : r.status === "late"
                                                            ? "bg-amber-100 text-amber-800"
                                                            : "bg-rose-100 text-rose-700"
                                                    )}
                                                >
                                                    {r.status.replace("_", " ")}
                                                </Badge>
                                            </td>
                                            <td className="px-3 py-2.5 text-center font-black text-blue-900">
                                                {r.daysPresentInPeriod}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 3: STUDENT QR PASSES (BULK VIEW / DOWNLOAD) ================= */}
                <TabsContent value="passes">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {(analytics?.register || []).map((r: any) => (
                            <StudentQrPassCard
                                key={r.studentId}
                                studentName={r.name}
                                admissionNumber={r.admissionNumber}
                                classNameLabel={r.groupName}
                                schoolName={r.unitName}
                                qrPayload={r.qrPayload}
                                compact
                            />
                        ))}
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
