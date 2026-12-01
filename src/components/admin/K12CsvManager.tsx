"use client";

import React, { useState } from "react";
import {
    exportStudentsCsv,
    importStudentsCsv,
    exportTeachersCsv,
    importTeachersCsv,
    exportOtherUsersCsv,
    importOtherUsersCsv,
} from "@/actions/k12-csv";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Upload, FileSpreadsheet, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

interface Props {
    selectedUnitId?: number;
    selectedGroupId?: number;
    onImported?: () => void;
}

const SAMPLE_TEMPLATES = {
    students: {
        filename: "minaret-students-template.csv",
        content:
            "firstName,lastName,otherNames,email,admissionNumber,branchCode,className,gender,dob,guardianName,guardianPhone,guardianEmail,password\n" +
            "Amina,Yusuf,Bola,amina.yusuf@minaretschool.local,SEC/2026/0001,SEC,JSS 1A,Female,2013-05-14,Alhaji Yusuf,08031234567,yusuf@example.com,student123\n",
    },
    teachers: {
        filename: "minaret-teachers-template.csv",
        content:
            "name,email,staffId,branchCode,jobTitle,designation,expertise,qualification,gender,password\n" +
            "Mrs. Folake Adebayo,folake.adebayo@minaretschool.local,TCH/SEC/101,SEC,Subject Teacher,Senior Teacher,Mathematics,B.Ed,Female,teacher123\n",
    },
    otherUsers: {
        filename: "minaret-other-users-template.csv",
        content:
            "name,email,role,phone,occupation,address,password\n" +
            "Mr. Ibrahim Musa,ibrahim.musa@example.com,parent,08051112222,Engineer,Ibadan,portal123\n" +
            "Mrs. Zainab Bello,bursar@minaretschool.local,bursar,08062223333,Accountant,Ibadan,portal123\n",
    },
};

function triggerBrowserDownload(filename: string, csvText: string) {
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

export default function K12CsvManager({ selectedUnitId, selectedGroupId, onImported }: Props) {
    const [busy, setBusy] = useState<string | null>(null);
    const [otherRoleFilter, setOtherRoleFilter] = useState("other");
    const [otherDefaultRole, setOtherDefaultRole] = useState("parent");
    const [results, setResults] = useState<
        Record<string, { created: number; skipped: number; errors: string[] } | null>
    >({});

    const handleDownload = async (kind: "students" | "teachers" | "otherUsers") => {
        setBusy(`dl-${kind}`);
        let res: any;
        if (kind === "students") {
            res = await exportStudentsCsv(selectedUnitId || undefined, selectedGroupId || undefined);
        } else if (kind === "teachers") {
            res = await exportTeachersCsv(selectedUnitId || undefined);
        } else {
            res = await exportOtherUsersCsv(otherRoleFilter);
        }

        if (res.success && res.csv !== undefined) {
            triggerBrowserDownload(res.filename, res.csv);
            toast.success(`Downloaded ${res.count} record(s) to ${res.filename}`);
        } else {
            toast.error(res.error || "Export failed");
        }
        setBusy(null);
    };

    const handleUpload = async (
        kind: "students" | "teachers" | "otherUsers",
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        setBusy(`ul-${kind}`);
        try {
            const text = await file.text();
            let res: any;
            if (kind === "students") {
                res = await importStudentsCsv(
                    text,
                    selectedUnitId || undefined,
                    selectedGroupId || undefined
                );
            } else if (kind === "teachers") {
                res = await importTeachersCsv(text, selectedUnitId || undefined);
            } else {
                res = await importOtherUsersCsv(text, otherDefaultRole);
            }

            if (res.success) {
                setResults((prev) => ({
                    ...prev,
                    [kind]: {
                        created: res.created || 0,
                        skipped: res.skipped || 0,
                        errors: res.errors || [],
                    },
                }));
                toast.success(`Imported ${res.created} ${kind} (${res.skipped} skipped)`);
                onImported?.();
            } else {
                toast.error(res.error || "Import failed");
            }
        } catch (err: any) {
            toast.error(err?.message || "Could not read CSV file");
        }
        setBusy(null);
    };

    const renderResultBanner = (kind: string) => {
        const r = results[kind];
        if (!r) return null;
        return (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">{r.created} Created</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-600">{r.skipped} Skipped (duplicates/empty)</span>
                </div>
                {r.errors.length > 0 && (
                    <div className="text-rose-600 space-y-0.5 pt-1">
                        {r.errors.slice(0, 4).map((err, i) => (
                            <div key={i} className="flex items-start gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{err}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 1. STUDENTS CSV */}
            <Card className="rounded-2xl border-slate-200 flex flex-col justify-between">
                <CardHeader>
                    <Badge className="w-fit bg-indigo-100 text-indigo-700 border-none text-[10px] mb-1">
                        Students / Pupils
                    </Badge>
                    <CardTitle className="text-lg font-black">Students CSV Import &amp; Export</CardTitle>
                    <CardDescription className="text-xs">
                        Bulk register students into any branch (<code>SEC</code>, <code>PRY</code>, <code>NUR</code>) and class arm (<code>JSS 1A</code>, <code>Primary 4A</code>, etc.) or export current student rosters.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="flex flex-col gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                                triggerBrowserDownload(
                                    SAMPLE_TEMPLATES.students.filename,
                                    SAMPLE_TEMPLATES.students.content
                                )
                            }
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                            Download Blank Students CSV Template
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy === "dl-students"}
                            onClick={() => handleDownload("students")}
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            {busy === "dl-students" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 text-emerald-600" />
                            )}
                            Download Current Students (.csv)
                        </Button>

                        <label className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition-all">
                            {busy === "ul-students" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Upload className="w-4 h-4" />
                            )}
                            Upload Students CSV
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={(e) => handleUpload("students", e)}
                            />
                        </label>
                    </div>
                    {renderResultBanner("students")}
                </CardContent>
            </Card>

            {/* 2. TEACHERS CSV */}
            <Card className="rounded-2xl border-slate-200 flex flex-col justify-between">
                <CardHeader>
                    <Badge className="w-fit bg-emerald-100 text-emerald-700 border-none text-[10px] mb-1">
                        Teachers / Academic Staff
                    </Badge>
                    <CardTitle className="text-lg font-black">Teachers CSV Import &amp; Export</CardTitle>
                    <CardDescription className="text-xs">
                        Bulk upload teachers with Staff IDs, branch codes, designations, qualifications &amp; specializations, or download your current teacher directory.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="flex flex-col gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                                triggerBrowserDownload(
                                    SAMPLE_TEMPLATES.teachers.filename,
                                    SAMPLE_TEMPLATES.teachers.content
                                )
                            }
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                            Download Blank Teachers CSV Template
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy === "dl-teachers"}
                            onClick={() => handleDownload("teachers")}
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            {busy === "dl-teachers" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 text-emerald-600" />
                            )}
                            Download Current Teachers (.csv)
                        </Button>

                        <label className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-all">
                            {busy === "ul-teachers" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Upload className="w-4 h-4" />
                            )}
                            Upload Teachers CSV
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={(e) => handleUpload("teachers", e)}
                            />
                        </label>
                    </div>
                    {renderResultBanner("teachers")}
                </CardContent>
            </Card>

            {/* 3. OTHER USERS CSV (PARENTS, ADMINS, BURSARS, REGISTRARS, LIBRARIANS, SECURITY) */}
            <Card className="rounded-2xl border-slate-200 flex flex-col justify-between">
                <CardHeader>
                    <Badge className="w-fit bg-amber-100 text-amber-800 border-none text-[10px] mb-1">
                        Parents, Admins &amp; Other Users
                    </Badge>
                    <CardTitle className="text-lg font-black">Other Users CSV Import &amp; Export</CardTitle>
                    <CardDescription className="text-xs">
                        Bulk upload or export Parents, Bursars, Admins, Registrars, Librarians, Security officers, or all portal users.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="text-[10px] font-bold uppercase text-slate-400">Export Filter</label>
                            <select
                                value={otherRoleFilter}
                                onChange={(e) => setOtherRoleFilter(e.target.value)}
                                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-2 text-xs font-bold bg-white"
                            >
                                <option value="other">All Non-Student/Staff</option>
                                <option value="parent">Parents Only</option>
                                <option value="admin">Admins Only</option>
                                <option value="bursar">Bursars Only</option>
                                <option value="all">All Users</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold uppercase text-slate-400">Default Upload Role</label>
                            <select
                                value={otherDefaultRole}
                                onChange={(e) => setOtherDefaultRole(e.target.value)}
                                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-2 text-xs font-bold bg-white"
                            >
                                <option value="parent">Parent</option>
                                <option value="admin">Admin</option>
                                <option value="bursar">Bursar</option>
                                <option value="registrar">Registrar</option>
                                <option value="librarian">Librarian</option>
                                <option value="security">Security</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-col gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                                triggerBrowserDownload(
                                    SAMPLE_TEMPLATES.otherUsers.filename,
                                    SAMPLE_TEMPLATES.otherUsers.content
                                )
                            }
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                            Download Blank Other Users CSV Template
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy === "dl-otherUsers"}
                            onClick={() => handleDownload("otherUsers")}
                            className="w-full rounded-xl justify-start gap-2 text-xs font-bold"
                        >
                            {busy === "dl-otherUsers" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4 text-amber-600" />
                            )}
                            Download Current Users (.csv)
                        </Button>

                        <label className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-all">
                            {busy === "ul-otherUsers" ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Upload className="w-4 h-4" />
                            )}
                            Upload Other Users CSV
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={(e) => handleUpload("otherUsers", e)}
                            />
                        </label>
                    </div>
                    {renderResultBanner("otherUsers")}
                </CardContent>
            </Card>
        </div>
    );
}
