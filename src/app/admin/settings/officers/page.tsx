"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Shield,
    Building2,
    PenTool,
    Upload,
    Search,
    UserPlus,
    Trash2,
    Edit3,
    Stamp,
    Users,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Link2,
} from "lucide-react";
import {
    getPrincipalOfficersHubData,
    savePrincipalOfficer,
    deletePrincipalOfficer,
    saveBranchStamp,
    clearUserSignature,
} from "@/actions/officers";
import { viewableAssetUrl } from "@/lib/assets";

const OFFICE_KEY_OPTIONS = [
    { key: "principal", label: "Principal / Head Teacher", defaultTitle: "Principal" },
    { key: "bursar", label: "Bursar / Accounts Officer", defaultTitle: "School Bursar" },
    { key: "vice_principal_academics", label: "Vice Principal (Academics)", defaultTitle: "Vice Principal (Academics)" },
    { key: "vice_principal_admin", label: "Vice Principal (Administration)", defaultTitle: "Vice Principal (Admin)" },
    { key: "registrar", label: "Registrar / Exam Officer", defaultTitle: "Registrar / Exam Officer" },
    { key: "proprietor", label: "Proprietor / Chairman", defaultTitle: "Proprietor" },
    { key: "other", label: "Other Principal Officer", defaultTitle: "School Official" },
] as const;
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import SignatureCapture from "@/components/lms/SignatureCapture";

export default function PrincipalOfficersHubPage() {
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<"officers" | "stamps" | "teachers">("officers");
    const [officers, setOfficers] = useState<any[]>([]);
    const [branchStamps, setBranchStamps] = useState<any[]>([]);
    const [units, setUnits] = useState<any[]>([]);
    const [teachers, setTeachers] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState("");

    // Add/Edit Officer Modal state
    const [officerModalOpen, setOfficerModalOpen] = useState(false);
    const [savingOfficer, setSavingOfficer] = useState(false);
    const [editingId, setEditingId] = useState<number | undefined>(undefined);
    const [officeKey, setOfficeKey] = useState<string>("principal");
    const [officeTitle, setOfficeTitle] = useState<string>("Principal");
    const [fullName, setFullName] = useState<string>("");
    const [credentials, setCredentials] = useState<string>("");
    const [email, setEmail] = useState<string>("");
    const [phone, setPhone] = useState<string>("");
    const [linkedUserId, setLinkedUserId] = useState<string>("");
    const [unitId, setUnitId] = useState<string>("global");
    const [isActive, setIsActive] = useState<boolean>(true);
    const [displayOrder, setDisplayOrder] = useState<number>(0);

    // Signature capture modal state
    const [sigTarget, setSigTarget] = useState<{
        mode: "officer" | "teacher";
        id: number;
        userId?: number | null;
        name: string;
        subtitle: string;
        currentSignature?: string | null;
        isDigital?: boolean;
        officerPayload?: any;
    } | null>(null);

    // Branch stamp upload busy state
    const [busyStampUnitId, setBusyStampUnitId] = useState<number | null>(null);

    const loadData = async () => {
        setLoading(true);
        const res = await getPrincipalOfficersHubData();
        if (res.success) {
            setOfficers(res.officers || []);
            setBranchStamps(res.branchStamps || []);
            setUnits(res.units || []);
            setTeachers(res.teachersDirectory || []);
        } else {
            toast.error(res.error || "Failed to load Principal Officers Hub.");
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const openCreateOfficer = () => {
        setEditingId(undefined);
        setOfficeKey("principal");
        setOfficeTitle("Principal");
        setFullName("");
        setCredentials("");
        setEmail("");
        setPhone("");
        setLinkedUserId("");
        setUnitId("global");
        setIsActive(true);
        setDisplayOrder(officers.length + 1);
        setOfficerModalOpen(true);
    };

    const openEditOfficer = (o: any) => {
        setEditingId(o.id);
        setOfficeKey(o.officeKey || "principal");
        setOfficeTitle(o.officeTitle || "");
        setFullName(o.fullName || "");
        setCredentials(o.credentials || "");
        setEmail(o.email || "");
        setPhone(o.phone || "");
        setLinkedUserId(o.userId ? String(o.userId) : "");
        setUnitId(o.unitId ? String(o.unitId) : "global");
        setIsActive(o.isActive !== false);
        setDisplayOrder(o.displayOrder ?? 0);
        setOfficerModalOpen(true);
    };

    const handleOfficeKeyChange = (nextKey: string) => {
        setOfficeKey(nextKey);
        const preset = OFFICE_KEY_OPTIONS.find((opt) => opt.key === nextKey);
        if (preset && (!editingId || !officeTitle.trim())) {
            setOfficeTitle(preset.defaultTitle);
        }
    };

    const handleLinkUserChange = (uIdStr: string) => {
        setLinkedUserId(uIdStr);
        if (uIdStr) {
            const match = teachers.find((t) => String(t.userId) === uIdStr);
            if (match) {
                if (!fullName.trim()) setFullName(match.name);
                if (!email.trim()) setEmail(match.email);
            }
        }
    };

    const handleSaveOfficer = async () => {
        if (!fullName.trim() || !officeTitle.trim()) {
            toast.error("Please enter the Officer's Full Name and Official Title.");
            return;
        }
        setSavingOfficer(true);
        try {
            const res = await savePrincipalOfficer({
                id: editingId,
                officeKey,
                officeTitle,
                fullName,
                credentials,
                email,
                phone,
                userId: linkedUserId ? Number(linkedUserId) : null,
                unitId: unitId === "global" ? null : Number(unitId),
                isActive,
                displayOrder,
            });
            if (res.success) {
                toast.success(res.message || "Officer saved successfully.");
                setOfficerModalOpen(false);
                await loadData();
            } else {
                toast.error(res.error || "Failed to save officer.");
            }
        } finally {
            setSavingOfficer(false);
        }
    };

    const handleDeleteOfficer = async (o: any) => {
        if (!confirm(`Remove ${o.fullName} (${o.officeTitle}) from Principal Officers?`)) return;
        const res = await deletePrincipalOfficer(o.id);
        if (res.success) {
            toast.success("Principal Officer removed.");
            await loadData();
        } else {
            toast.error(res.error || "Failed to delete officer.");
        }
    };

    const handleStampUpload = async (targetUnitId: number, file: File) => {
        if (file.size > 3 * 1024 * 1024) {
            toast.error("Stamp image must be 3MB or smaller.");
            return;
        }
        setBusyStampUnitId(targetUnitId);
        try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(new Error("Failed to read file"));
                reader.readAsDataURL(file);
            });
            const res = await saveBranchStamp({ unitId: targetUnitId, stampData: dataUrl });
            if (res.success) {
                toast.success(res.message);
                await loadData();
            } else {
                toast.error(res.error || "Failed to upload branch stamp.");
            }
        } finally {
            setBusyStampUnitId(null);
        }
    };

    const handleClearStamp = async (targetUnitId: number) => {
        if (!confirm("Remove this branch's official stamp?")) return;
        setBusyStampUnitId(targetUnitId);
        try {
            const res = await saveBranchStamp({ unitId: targetUnitId, stampData: null });
            if (res.success) {
                toast.success(res.message);
                await loadData();
            } else {
                toast.error(res.error || "Failed to clear stamp.");
            }
        } finally {
            setBusyStampUnitId(null);
        }
    };

    const filteredOfficers = useMemo(() => {
        const q = searchTerm.toLowerCase().trim();
        if (!q) return officers;
        return officers.filter(
            (o) =>
                String(o.fullName || "").toLowerCase().includes(q) ||
                String(o.officeTitle || "").toLowerCase().includes(q) ||
                String(o.unitName || "global").toLowerCase().includes(q)
        );
    }, [officers, searchTerm]);

    const filteredTeachers = useMemo(() => {
        const q = searchTerm.toLowerCase().trim();
        if (!q) return teachers;
        return teachers.filter(
            (t) =>
                String(t.name || "").toLowerCase().includes(q) ||
                String(t.email || "").toLowerCase().includes(q) ||
                (t.classTeacherOf || []).some((c: string) => c.toLowerCase().includes(q)) ||
                (t.subjectTeacherOf || []).some((s: string) => s.toLowerCase().includes(q))
        );
    }, [teachers, searchTerm]);

    const signedTeachersCount = teachers.filter((t) => Boolean(t.signatureUrl)).length;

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
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-700 text-white flex items-center justify-center shadow-lg shadow-indigo-200">
                        <Shield className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Principal Officers &amp; Official Signatures Hub
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Central registry for Principal, Bursar, Vice Principals, per-branch Official Stamps &amp; Teacher Signatures — pulled automatically onto Report Cards, Receipts &amp; C.A. Sheets.
                        </p>
                    </div>
                </div>

                <Button
                    onClick={openCreateOfficer}
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-2 px-5 h-11 shadow-md"
                >
                    <UserPlus className="w-4 h-4" />
                    Add Principal Officer
                </Button>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-black uppercase text-slate-400">Principal Officers</p>
                            <p className="text-2xl font-black text-slate-900 mt-0.5">{officers.length}</p>
                            <p className="text-xs text-slate-500">
                                {officers.filter((o) => o.effectiveSignatureUrl).length} with signature uploaded
                            </p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <Shield className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-black uppercase text-slate-400">Per-Branch Stamps</p>
                            <p className="text-2xl font-black text-slate-900 mt-0.5">
                                {branchStamps.filter((b) => b.stampUrl).length} / {branchStamps.length}
                            </p>
                            <p className="text-xs text-slate-500">Official seals configured</p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Stamp className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-black uppercase text-slate-400">Teacher Signatures</p>
                            <p className="text-2xl font-black text-slate-900 mt-0.5">
                                {signedTeachersCount} / {teachers.length}
                            </p>
                            <p className="text-xs text-slate-500">Synced with Staff /profile</p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                            <Users className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs & Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
                    <button
                        type="button"
                        onClick={() => setActiveTab("officers")}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2",
                            activeTab === "officers"
                                ? "bg-indigo-600 text-white shadow"
                                : "text-slate-600 hover:text-slate-900"
                        )}
                    >
                        <Shield className="w-3.5 h-3.5" />
                        Principal Officers ({officers.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("stamps")}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2",
                            activeTab === "stamps"
                                ? "bg-indigo-600 text-white shadow"
                                : "text-slate-600 hover:text-slate-900"
                        )}
                    >
                        <Stamp className="w-3.5 h-3.5" />
                        Per-Branch Stamps ({branchStamps.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("teachers")}
                        className={cn(
                            "px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2",
                            activeTab === "teachers"
                                ? "bg-indigo-600 text-white shadow"
                                : "text-slate-600 hover:text-slate-900"
                        )}
                    >
                        <Users className="w-3.5 h-3.5" />
                        Class &amp; Subject Teachers ({teachers.length})
                    </button>
                </div>

                {activeTab !== "stamps" && (
                    <div className="relative w-full md:w-80">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <Input
                            placeholder={
                                activeTab === "officers"
                                    ? "Search officer name, title, branch..."
                                    : "Search teacher, class arm, subject..."
                            }
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 rounded-xl bg-white"
                        />
                    </div>
                )}
            </div>

            {/* TAB 1: PRINCIPAL OFFICERS */}
            {activeTab === "officers" && (
                <Card className="rounded-2xl border-slate-200 overflow-hidden shadow-xs">
                    <CardContent className="p-0 overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                                    <th className="px-6 py-4">Principal Officer</th>
                                    <th className="px-6 py-4">Office &amp; Branch Scope</th>
                                    <th className="px-6 py-4">Official Signature</th>
                                    <th className="px-6 py-4 text-center">Status</th>
                                    <th className="px-6 py-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {filteredOfficers.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-16 text-center text-slate-400">
                                            <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                            <p className="font-bold">No Principal Officers configured yet.</p>
                                            <p className="text-xs mt-1">
                                                Click &ldquo;Add Principal Officer&rdquo; to register your Principal, Bursar, Vice Principals, and upload their signatures.
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredOfficers.map((o) => (
                                        <tr key={o.id} className="hover:bg-slate-50/70">
                                            <td className="px-6 py-4">
                                                <div className="font-bold text-slate-900">
                                                    {o.fullName}
                                                    {o.credentials && (
                                                        <span className="ml-1.5 text-xs font-semibold text-slate-500">
                                                            ({o.credentials})
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                                    {o.email && <span>{o.email}</span>}
                                                    {o.userId && (
                                                        <Badge className="bg-blue-50 text-blue-700 border-none text-[10px] gap-1">
                                                            <Link2 className="w-2.5 h-2.5" /> Synced to Account
                                                        </Badge>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <Badge className="bg-indigo-50 text-indigo-700 border-none text-[11px] font-bold">
                                                    {o.officeTitle}
                                                </Badge>
                                                <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                                                    <Building2 className="w-3.5 h-3.5" />
                                                    <span>{o.unitName || "Global (All Branches)"}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSigTarget({
                                                            mode: "officer",
                                                            id: o.id,
                                                            userId: o.userId,
                                                            name: o.fullName,
                                                            subtitle: o.officeTitle,
                                                            currentSignature: o.effectiveSignatureUrl,
                                                            isDigital: o.isSignatureDigital,
                                                            officerPayload: o,
                                                        })
                                                    }
                                                    className="group relative flex items-center justify-center h-14 w-40 rounded-xl border border-slate-200 bg-white hover:border-indigo-400 overflow-hidden p-1.5 transition-all"
                                                >
                                                    {o.effectiveSignatureUrl ? (
                                                        <>
                                                            <img
                                                                src={viewableAssetUrl(o.effectiveSignatureUrl)}
                                                                alt={`${o.fullName} signature`}
                                                                className="max-h-full max-w-full object-contain"
                                                            />
                                                            <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold gap-1 transition-opacity">
                                                                <PenTool className="w-3.5 h-3.5" /> Change
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <span className="text-[11px] font-bold text-slate-400 group-hover:text-indigo-600 flex items-center gap-1.5">
                                                            <Upload className="w-3.5 h-3.5" /> Upload Signature
                                                        </span>
                                                    )}
                                                </button>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <Badge
                                                    className={cn(
                                                        "border-none text-[10px] font-black uppercase",
                                                        o.isActive
                                                            ? "bg-emerald-100 text-emerald-700"
                                                            : "bg-slate-100 text-slate-500"
                                                    )}
                                                >
                                                    {o.isActive ? "Active" : "Inactive"}
                                                </Badge>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => openEditOfficer(o)}
                                                        className="rounded-lg h-8 text-xs font-bold gap-1"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5" /> Edit
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => handleDeleteOfficer(o)}
                                                        className="rounded-lg h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            )}

            {/* TAB 2: PER-BRANCH OFFICIAL STAMPS */}
            {activeTab === "stamps" && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {branchStamps.map((b) => (
                        <Card key={b.unitId} className="rounded-2xl border-slate-200 shadow-xs">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between">
                                    <Badge className="bg-indigo-50 text-indigo-700 border-none text-[10px] font-black uppercase">
                                        {b.unitCode || `Branch #${b.unitId}`}
                                    </Badge>
                                    {b.stampUrl ? (
                                        <Badge className="bg-emerald-100 text-emerald-700 border-none text-[10px] gap-1">
                                            <CheckCircle2 className="w-3 h-3" /> Active Stamp
                                        </Badge>
                                    ) : (
                                        <Badge className="bg-amber-100 text-amber-700 border-none text-[10px] gap-1">
                                            <AlertCircle className="w-3 h-3" /> Not Uploaded
                                        </Badge>
                                    )}
                                </div>
                                <CardTitle className="text-base font-black text-slate-900 mt-1">
                                    {b.unitName}
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Automatically stamped beside Principal &amp; Bursar signatures on this branch&apos;s report cards &amp; receipts.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="h-36 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 flex items-center justify-center p-4">
                                    {busyStampUnitId === b.unitId ? (
                                        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                                    ) : b.stampUrl ? (
                                        <img
                                            src={viewableAssetUrl(b.stampUrl)}
                                            alt={`${b.unitName} official stamp`}
                                            className="max-h-full max-w-full object-contain"
                                        />
                                    ) : (
                                        <div className="text-center text-slate-400">
                                            <Stamp className="w-8 h-8 mx-auto mb-1 opacity-40" />
                                            <p className="text-xs font-bold">No official stamp uploaded</p>
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <label className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-9 px-3 cursor-pointer">
                                        <Upload className="w-3.5 h-3.5" />
                                        {b.stampUrl ? "Replace Stamp (PNG)" : "Upload Stamp (PNG)"}
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="hidden"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) handleStampUpload(b.unitId, f);
                                                e.target.value = "";
                                            }}
                                        />
                                    </label>
                                    {b.stampUrl && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleClearStamp(b.unitId)}
                                            className="rounded-xl h-9 text-rose-600 border-rose-200 hover:bg-rose-50"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* TAB 3: CLASS & SUBJECT TEACHER SIGNATURES */}
            {activeTab === "teachers" && (
                <Card className="rounded-2xl border-slate-200 overflow-hidden shadow-xs">
                    <CardHeader className="bg-slate-50 border-b border-slate-200 py-3.5 px-6">
                        <CardDescription className="text-xs">
                            Teachers can upload their own signature from <strong>/profile</strong>, or you can upload/update any teacher&apos;s signature below. Class Teacher signatures appear on Report Cards; Subject Teacher signatures appear on C.A. Sheets.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                                    <th className="px-6 py-3.5">Staff / Teacher</th>
                                    <th className="px-6 py-3.5">Class Teacher Of</th>
                                    <th className="px-6 py-3.5">Subject Assignments</th>
                                    <th className="px-6 py-3.5">Signature</th>
                                    <th className="px-6 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                                {filteredTeachers.map((t) => (
                                    <tr key={t.userId} className="hover:bg-slate-50/70">
                                        <td className="px-6 py-3.5">
                                            <div className="font-bold text-slate-900">{t.name}</div>
                                            <div className="text-[11px] text-slate-500">{t.email}</div>
                                        </td>
                                        <td className="px-6 py-3.5">
                                            {t.classTeacherOf.length > 0 ? (
                                                <div className="flex flex-wrap gap-1">
                                                    {t.classTeacherOf.map((g: string, i: number) => (
                                                        <Badge key={i} className="bg-emerald-50 text-emerald-700 border-none text-[10px]">
                                                            {g}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-3.5">
                                            {t.subjectTeacherOf.length > 0 ? (
                                                <div className="flex flex-wrap gap-1 max-w-xs">
                                                    {t.subjectTeacherOf.slice(0, 4).map((s: string, i: number) => (
                                                        <Badge key={i} variant="outline" className="text-[10px] font-semibold">
                                                            {s}
                                                        </Badge>
                                                    ))}
                                                    {t.subjectTeacherOf.length > 4 && (
                                                        <Badge variant="outline" className="text-[10px] text-slate-500">
                                                            +{t.subjectTeacherOf.length - 4} more
                                                        </Badge>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-3.5">
                                            {t.signatureUrl ? (
                                                <div className="h-11 w-32 rounded-lg border border-emerald-200 bg-white p-1 flex items-center justify-center">
                                                    <img
                                                        src={viewableAssetUrl(t.signatureUrl)}
                                                        alt={`${t.name} signature`}
                                                        className="max-h-full max-w-full object-contain"
                                                    />
                                                </div>
                                            ) : (
                                                <Badge className="bg-amber-50 text-amber-700 border-none text-[10px]">
                                                    No Signature Yet
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-6 py-3.5 text-right">
                                            <div className="inline-flex items-center gap-1.5">
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        setSigTarget({
                                                            mode: "teacher",
                                                            id: t.userId,
                                                            userId: t.userId,
                                                            name: t.name,
                                                            subtitle: t.jobTitle || "Teaching Staff",
                                                            currentSignature: t.signatureUrl,
                                                        })
                                                    }
                                                    className="rounded-lg h-8 text-xs font-bold gap-1"
                                                >
                                                    <PenTool className="w-3.5 h-3.5" />
                                                    {t.signatureUrl ? "Update" : "Upload"}
                                                </Button>
                                                {t.signatureUrl && (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={async () => {
                                                            if (!confirm(`Clear signature for ${t.name}?`)) return;
                                                            const res = await clearUserSignature(t.userId);
                                                            if (res.success) {
                                                                toast.success("Signature cleared.");
                                                                await loadData();
                                                            }
                                                        }}
                                                        className="rounded-lg h-8 w-8 text-slate-400 hover:text-rose-600"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            )}

            {/* ADD / EDIT PRINCIPAL OFFICER DIALOG */}
            <Dialog open={officerModalOpen} onOpenChange={setOfficerModalOpen}>
                <DialogContent className="sm:max-w-[540px] rounded-2xl p-6">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-black text-slate-900">
                            {editingId ? "Edit Principal Officer" : "Add Principal Officer"}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Register a Principal Officer so their name, title, and signature are pulled automatically onto official documents.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 mt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Office Role</label>
                                <select
                                    value={officeKey}
                                    onChange={(e) => handleOfficeKeyChange(e.target.value)}
                                    className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                >
                                    {OFFICE_KEY_OPTIONS.map((opt) => (
                                        <option key={opt.key} value={opt.key}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Branch Scope</label>
                                <select
                                    value={unitId}
                                    onChange={(e) => setUnitId(e.target.value)}
                                    className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                >
                                    <option value="global">Global (All Branches Default)</option>
                                    {units.map((u) => (
                                        <option key={u.id} value={String(u.id)}>
                                            {u.name} ({u.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="text-[11px] font-black uppercase text-slate-500">
                                Link to Staff Portal Account (Optional — Syncs Signature)
                            </label>
                            <select
                                value={linkedUserId}
                                onChange={(e) => handleLinkUserChange(e.target.value)}
                                className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                            >
                                <option value="">— Standalone Officer (No Portal Link) —</option>
                                {teachers.map((t) => (
                                    <option key={t.userId} value={String(t.userId)}>
                                        {t.name} ({t.email})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Official Full Name</label>
                                <Input
                                    placeholder="e.g. Mal. Ibrahim A. Musa"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    className="mt-1 rounded-xl text-xs font-semibold"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Display Title (Printed)</label>
                                <Input
                                    placeholder="e.g. Principal / School Bursar"
                                    value={officeTitle}
                                    onChange={(e) => setOfficeTitle(e.target.value)}
                                    className="mt-1 rounded-xl text-xs font-semibold"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Credentials (Optional)</label>
                                <Input
                                    placeholder="e.g. B.Ed, M.Ed"
                                    value={credentials}
                                    onChange={(e) => setCredentials(e.target.value)}
                                    className="mt-1 rounded-xl text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-black uppercase text-slate-500">Email (Optional)</label>
                                <Input
                                    placeholder="principal@school.edu"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="mt-1 rounded-xl text-xs"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(e) => setIsActive(e.target.checked)}
                                    className="rounded border-slate-300"
                                />
                                Active Signatory (Use on official documents)
                            </label>
                            <div className="flex gap-2">
                                <Button variant="outline" onClick={() => setOfficerModalOpen(false)} className="rounded-xl text-xs font-bold">
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleSaveOfficer}
                                    disabled={savingOfficer}
                                    className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5"
                                >
                                    {savingOfficer ? "Saving..." : editingId ? "Save Changes" : "Create Officer"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* SIGNATURE UPLOAD / DRAW DIALOG */}
            <Dialog open={Boolean(sigTarget)} onOpenChange={(open) => !open && setSigTarget(null)}>
                <DialogContent className="sm:max-w-[560px] rounded-2xl p-6">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-black text-slate-900">
                            Official Signature — {sigTarget?.name}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {sigTarget?.subtitle}. Upload a transparent PNG/JPG scan or draw digitally.
                        </DialogDescription>
                    </DialogHeader>
                    {sigTarget && (
                        <div className="mt-3">
                            <SignatureCapture
                                userId={sigTarget.mode === "teacher" ? sigTarget.id : undefined}
                                currentSignature={sigTarget.currentSignature}
                                isCurrentDigital={sigTarget.isDigital}
                                onSaveDataUrl={
                                    sigTarget.mode === "officer"
                                        ? async (dataUrl, isDigital) => {
                                              const o = sigTarget.officerPayload;
                                              const res = await savePrincipalOfficer({
                                                  id: o.id,
                                                  officeKey: o.officeKey,
                                                  officeTitle: o.officeTitle,
                                                  fullName: o.fullName,
                                                  credentials: o.credentials,
                                                  email: o.email,
                                                  phone: o.phone,
                                                  userId: o.userId,
                                                  unitId: o.unitId,
                                                  signatureData: dataUrl,
                                                  isSignatureDigital: isDigital,
                                                  isActive: o.isActive,
                                                  displayOrder: o.displayOrder,
                                              });
                                              if (res.success) {
                                                  toast.success("Officer signature saved!");
                                              } else {
                                                  toast.error(res.error || "Failed to save signature.");
                                              }
                                          }
                                        : undefined
                                }
                                onComplete={async () => {
                                    setSigTarget(null);
                                    await loadData();
                                }}
                            />
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
