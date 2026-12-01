"use client";

import React, { useEffect, useState } from "react";
import { getStudentQrPass } from "@/actions/e-attendance";
import StudentQrPassCard from "@/components/attendance/StudentQrPassCard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Clock, LogIn, LogOut, QrCode } from "lucide-react";
import { toast } from "sonner";

export default function StudentEAttendancePage() {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);

    useEffect(() => {
        load();
    }, []);

    const load = async () => {
        setLoading(true);
        const res = await getStudentQrPass();
        if (res.success) setData(res);
        else toast.error(res.error || "Failed to load your QR Pass");
        setLoading(false);
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }

    if (!data?.student) {
        return <div className="p-8 text-center text-slate-500 font-bold">Student profile not found.</div>;
    }

    const { student, todayStatus, recentLogs } = data;

    return (
        <div className="p-6 md:p-8 max-w-[1200px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            <div className="flex items-center gap-3 print:hidden">
                <div className="w-11 h-11 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-lg shadow-blue-200">
                    <QrCode className="w-6 h-6" />
                </div>
                <div>
                    <h1 className="text-2xl md:text-3xl font-black text-slate-900">
                        My E-Attendance &amp; QR Pass
                    </h1>
                    <p className="text-sm text-slate-500 font-medium">
                        Download or print your personal QR Pass to clock in and clock out at the school gate. Parents receive instant alerts.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5">
                    <StudentQrPassCard
                        studentName={student.name}
                        admissionNumber={student.admissionNumber}
                        classNameLabel={student.groupName || "Student"}
                        schoolName={student.unitName || "Minaret School"}
                        qrPayload={student.qrPayload}
                    />
                </div>

                <div className="lg:col-span-7 space-y-6 print:hidden">
                    {/* Today's Status */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-black flex items-center gap-2">
                                <Clock className="w-4 h-4 text-blue-700" />
                                Today&apos;s Attendance Status
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-4">
                            <div className="p-4 rounded-xl bg-blue-50 border border-blue-100">
                                <div className="text-[10px] font-black uppercase text-blue-600 flex items-center gap-1">
                                    <LogIn className="w-3.5 h-3.5" /> Clock In
                                </div>
                                <div className="text-lg font-black text-blue-950 mt-1">
                                    {todayStatus.timeIn
                                        ? new Date(todayStatus.timeIn).toLocaleTimeString([], {
                                              hour: "2-digit",
                                              minute: "2-digit",
                                          })
                                        : "Not Clocked In"}
                                </div>
                                {todayStatus.clockedIn && (
                                    <Badge
                                        className={
                                            todayStatus.isLate
                                                ? "mt-1 bg-amber-100 text-amber-800 border-none text-[10px]"
                                                : "mt-1 bg-emerald-100 text-emerald-700 border-none text-[10px]"
                                        }
                                    >
                                        {todayStatus.isLate ? "Late Arrival" : "On Time"}
                                    </Badge>
                                )}
                            </div>
                            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                                <div className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1">
                                    <LogOut className="w-3.5 h-3.5" /> Clock Out
                                </div>
                                <div className="text-lg font-black text-slate-900 mt-1">
                                    {todayStatus.timeOut
                                        ? new Date(todayStatus.timeOut).toLocaleTimeString([], {
                                              hour: "2-digit",
                                              minute: "2-digit",
                                          })
                                        : "Still in School / Pending"}
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Recent Logs */}
                    <Card className="rounded-2xl border-slate-200 overflow-hidden">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-black">Recent Clock-In / Clock-Out History</CardTitle>
                            <CardDescription>Your latest 30 gate and roll-call events</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-y border-slate-200 text-[10px] font-black uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-2.5">Date &amp; Time</th>
                                        <th className="px-4 py-2.5">Event</th>
                                        <th className="px-4 py-2.5">Mode</th>
                                        <th className="px-4 py-2.5">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {recentLogs.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                                                No attendance events recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        recentLogs.map((l: any) => (
                                            <tr key={l.id}>
                                                <td className="px-4 py-2.5 font-semibold text-slate-800">
                                                    {l.timestamp ? new Date(l.timestamp).toLocaleString() : "—"}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        className={
                                                            l.type === "in"
                                                                ? "bg-blue-100 text-blue-800 border-none text-[10px] uppercase"
                                                                : "bg-emerald-100 text-emerald-800 border-none text-[10px] uppercase"
                                                        }
                                                    >
                                                        Clock {l.type}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5 text-slate-500">{l.context || "Gate"}</td>
                                                <td className="px-4 py-2.5">
                                                    {l.type === "in" ? (
                                                        l.isLate ? (
                                                            <span className="text-amber-700 font-bold">Late</span>
                                                        ) : (
                                                            <span className="text-emerald-700 font-bold">On Time</span>
                                                        )
                                                    ) : (
                                                        <span className="text-slate-500">Departed</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
