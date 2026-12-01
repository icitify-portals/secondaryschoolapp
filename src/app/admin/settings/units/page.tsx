"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    FileSpreadsheet,
    GraduationCap,
    Image as ImageIcon,
    Loader2,
    Palette,
    Plus,
    Power,
    Save,
    School,
    Settings2,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    Upload,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    createInstitutionalUnit,
    deleteInstitutionalUnit,
    getInstitutionalUnits,
    updateUnitEnvironmentSettings,
} from "@/actions/institutional_units";
import { useBranch } from "@/providers/BranchProvider";

const SCHOOL_TYPE_OPTIONS = [
    { value: "nursery", label: "Nursery School", typeLabel: "Nursery School", defaultHead: "Head of Nursery", studentAlias: "Pupil" },
    { value: "nursery_primary", label: "Nursery / Primary School", typeLabel: "Nursery/Primary School", defaultHead: "Head Teacher", studentAlias: "Pupil" },
    { value: "primary", label: "Primary School", typeLabel: "Primary School", defaultHead: "Head Teacher", studentAlias: "Pupil" },
    { value: "secondary", label: "Secondary School (JSS 1 – SSS 3)", typeLabel: "Secondary School", defaultHead: "Principal", studentAlias: "Student" },
    { value: "combined_k12", label: "Combined Nursery, Primary & Secondary", typeLabel: "Combined K-12 School", defaultHead: "Director of Schools", studentAlias: "Student" },
] as const;

type SettingsTab = "branding" | "calendar" | "grading" | "reports" | "operations";

function parseJsonSafe(raw: string | null | undefined): Record<string, any> {
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

export default function SchoolBranchSettingsPage() {
    const { switchUnit, activeUnit } = useBranch();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [units, setUnits] = useState<any[]>([]);
    const [selectedUnitId, setSelectedUnitId] = useState<number>(0);
    const [activeTab, setActiveTab] = useState<SettingsTab>("branding");

    // Add New Branch Modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [creating, setCreating] = useState(false);
    const [newBranch, setNewBranch] = useState({
        name: "",
        code: "",
        schoolSection: "nursery_primary",
        motto: "",
    });

    // Selected Branch Environment Form State
    const [envForm, setEnvForm] = useState({
        name: "",
        code: "",
        type: "Secondary School",
        schoolSection: "secondary",
        headTitle: "Principal",
        isActive: true,
        branding: {
            name: "",
            shortName: "",
            logoUrl: "/minaret-logo-placeholder.svg",
            motto: "",
            primaryColor: "#1d4ed8",
            secondaryColor: "#0f172a",
            principalName: "",
            principalTitle: "Principal",
            address: "",
            email: "",
            phone: "",
        },
        calendar: {
            activeTerm: 1,
            resumptionDate: "",
            vacationDate: "",
            nextTermBegins: "",
            recordingDeadlineDate: "",
            recordingDeadlineNote: "",
            lockRecordingAfterDeadline: false,
        },
        grading: {
            caWeight: 40,
            examWeight: 60,
            passMark: 40,
            promoMinAvg: 45,
            requireEngMathForPromotion: true,
        },
        reportCard: {
            showSubjectPosition: true,
            showClassPosition: true,
            enableThirdTermCumulative: true,
            allowParentResultView: true,
        },
        operations: {
            enableCaSheet: true,
            enableEAttendance: true,
            enableParentAttendanceAlerts: true,
            enableAssignments: true,
            enableCbtQuizzes: true,
            allowSelfPasswordChange: true,
        },
    });

    async function loadUnits(keepSelectedId?: number) {
        setLoading(true);
        const list = await getInstitutionalUnits();
        setUnits(list);
        const targetId = keepSelectedId || selectedUnitId || activeUnit?.id || list[0]?.unit?.id || 0;
        const found = list.find((u: any) => u.unit.id === targetId) || list[0];
        if (found) {
            selectUnitIntoForm(found.unit);
        }
        setLoading(false);
    }

    useEffect(() => {
        loadUnits();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function selectUnitIntoForm(u: any) {
        setSelectedUnitId(u.id);
        const s = parseJsonSafe(u.settings);
        const b = s.branding || {};
        const c = s.calendar || {};
        const g = s.grading || {};
        const r = s.reportCard || {};
        const o = s.operations || {};

        setEnvForm({
            name: u.name || "",
            code: u.code || "",
            type: u.type || "Secondary School",
            schoolSection: s.schoolSection || "secondary",
            headTitle: u.headTitle || b.principalTitle || "Principal",
            isActive: u.isActive !== false,
            branding: {
                name: b.name || u.name || "",
                shortName: b.shortName || u.name || "",
                logoUrl: b.logoUrl || "/minaret-logo-placeholder.svg",
                motto: b.motto || "",
                primaryColor: b.primaryColor || "#1d4ed8",
                secondaryColor: b.secondaryColor || "#0f172a",
                principalName: b.principalName || "",
                principalTitle: b.principalTitle || u.headTitle || "Principal",
                address: b.address || "",
                email: b.email || "",
                phone: b.phone || "",
            },
            calendar: {
                activeTerm: Number(c.activeTerm || 1),
                resumptionDate: c.resumptionDate || "",
                vacationDate: c.vacationDate || "",
                nextTermBegins: c.nextTermBegins || "",
                recordingDeadlineDate: c.recordingDeadlineDate || "",
                recordingDeadlineNote: c.recordingDeadlineNote || "",
                lockRecordingAfterDeadline: Boolean(c.lockRecordingAfterDeadline),
            },
            grading: {
                caWeight: Number(g.caWeight ?? s.caWeight ?? 40),
                examWeight: Number(g.examWeight ?? s.examWeight ?? 60),
                passMark: Number(g.passMark ?? 40),
                promoMinAvg: Number(g.promoMinAvg ?? 45),
                requireEngMathForPromotion: g.requireEngMathForPromotion !== false,
            },
            reportCard: {
                showSubjectPosition: r.showSubjectPosition !== false,
                showClassPosition: r.showClassPosition !== false,
                enableThirdTermCumulative: r.enableThirdTermCumulative !== false,
                allowParentResultView: r.allowParentResultView !== false,
            },
            operations: {
                enableCaSheet: o.enableCaSheet !== false,
                enableEAttendance: o.enableEAttendance !== false,
                enableParentAttendanceAlerts: o.enableParentAttendanceAlerts !== false,
                enableAssignments: o.enableAssignments !== false,
                enableCbtQuizzes: o.enableCbtQuizzes !== false,
                allowSelfPasswordChange: o.allowSelfPasswordChange !== false,
            },
        });
    }

    function handleLogoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 500 * 1024) {
            toast.error("Logo image should be 500 KB or smaller.");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = String(reader.result || "");
            setEnvForm((prev) => ({
                ...prev,
                branding: { ...prev.branding, logoUrl: dataUrl },
            }));
            toast.success("Logo loaded! Click Save Branch Settings to apply.");
        };
        reader.readAsDataURL(file);
    }

    async function handleSaveSettings() {
        if (!selectedUnitId) return;
        if (envForm.grading.caWeight + envForm.grading.examWeight !== 100) {
            toast.error("C.A. Weight + Exam Weight must equal 100%.");
            return;
        }
        setSaving(true);
        const secMeta = SCHOOL_TYPE_OPTIONS.find((o) => o.value === envForm.schoolSection);
        const res = await updateUnitEnvironmentSettings(selectedUnitId, {
            name: envForm.name,
            code: envForm.code,
            type: secMeta?.typeLabel || envForm.type,
            schoolSection: envForm.schoolSection,
            headTitle: envForm.headTitle,
            isActive: envForm.isActive,
            branding: { ...envForm.branding, name: envForm.name },
            calendar: envForm.calendar,
            grading: envForm.grading,
            reportCard: envForm.reportCard,
            operations: envForm.operations,
        });
        setSaving(false);

        if (res.success) {
            toast.success(`Saved all portal settings for ${envForm.name}!`);
            await loadUnits(selectedUnitId);
        } else {
            toast.error(res.error || "Failed to save branch settings.");
        }
    }

    async function handleCreateBranch(e: React.FormEvent) {
        e.preventDefault();
        if (!newBranch.name.trim() || !newBranch.code.trim()) {
            toast.error("Branch Name and Code are required.");
            return;
        }
        setCreating(true);
        const secMeta = SCHOOL_TYPE_OPTIONS.find((o) => o.value === newBranch.schoolSection) || SCHOOL_TYPE_OPTIONS[1];
        const initialSettings = JSON.stringify({
            schoolSection: secMeta.value,
            termCount: 3,
            caWeight: 40,
            examWeight: 60,
            aliases: {
                student: secMeta.studentAlias,
                course: "Subject",
                term: "Term",
                faculty: "Section",
                department: "Class",
            },
            branding: {
                name: newBranch.name.trim(),
                shortName: newBranch.name.trim(),
                logoUrl: "/minaret-logo-placeholder.svg",
                motto: newBranch.motto.trim() || "Excellence in Learning",
                primaryColor: "#1d4ed8",
                secondaryColor: "#0f172a",
                principalName: "",
                principalTitle: secMeta.defaultHead,
                address: "",
                email: "",
                phone: "",
            },
            calendar: {
                activeTerm: 1,
                resumptionDate: "",
                vacationDate: "",
                nextTermBegins: "",
                recordingDeadlineDate: "",
                recordingDeadlineNote: "",
                lockRecordingAfterDeadline: false,
            },
            grading: {
                caWeight: 40,
                examWeight: 60,
                passMark: 40,
                promoMinAvg: 45,
                requireEngMathForPromotion: true,
            },
            reportCard: {
                showSubjectPosition: true,
                showClassPosition: true,
                enableThirdTermCumulative: true,
                allowParentResultView: true,
            },
            operations: {
                enableCaSheet: true,
                enableEAttendance: true,
                enableParentAttendanceAlerts: true,
                enableAssignments: true,
                enableCbtQuizzes: true,
                allowSelfPasswordChange: true,
            },
        });

        const res = await createInstitutionalUnit({
            name: newBranch.name.trim(),
            code: newBranch.code.trim().toUpperCase(),
            type: secMeta.typeLabel,
            academicTier: "k12",
            headTitle: secMeta.defaultHead,
            settings: initialSettings,
            isActive: true,
        });
        setCreating(false);

        if (res.success) {
            toast.success(`Branch "${newBranch.name}" created with its own settings environment!`);
            setShowAddModal(false);
            setNewBranch({ name: "", code: "", schoolSection: "nursery_primary", motto: "" });
            await loadUnits();
        } else {
            toast.error(res.error || "Failed to create branch.");
        }
    }

    async function handleDeleteBranch(id: number, name: string) {
        if (!window.confirm(`Delete branch "${name}"? Branches with existing students or classes cannot be deleted (deactivate instead).`)) {
            return;
        }
        const res = await deleteInstitutionalUnit(id);
        if (res.success) {
            toast.success(`Deleted branch "${name}".`);
            await loadUnits();
        } else {
            toast.error(res.error || "Could not delete branch.");
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading School Branches &amp; Settings...
            </div>
        );
    }

    const tabs: Array<{ id: SettingsTab; label: string; icon: any }> = [
        { id: "branding", label: "Identity & Branding", icon: Palette },
        { id: "calendar", label: "Calendar & Deadlines", icon: Calendar },
        { id: "grading", label: "Grading & Promotion", icon: SlidersHorizontal },
        { id: "reports", label: "Report Cards & Broadsheet", icon: FileSpreadsheet },
        { id: "operations", label: "Portal Operations", icon: ShieldCheck },
    ];

    return (
        <div className="max-w-7xl mx-auto p-3 sm:p-6 space-y-6">
            {/* Header Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-800 text-white p-5 sm:p-7 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-sky-200 text-xs font-bold uppercase tracking-wider mb-1.5">
                        <Building2 className="w-3.5 h-3.5" />
                        Multi-School Portal Command Center
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                        School Branches &amp; Environment Settings
                    </h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
                        Manage **Minaret School (Secondary)**, **Arafat Nursery &amp; Primary School**, and add new Nursery, Nursery/Primary, or Secondary branches — each with its own Logo, Name, Term Dates, Teacher Recording Deadline, Grading Policy, and Portal Modules.
                    </p>
                </div>

                <Button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="bg-white text-blue-950 hover:bg-sky-50 font-extrabold rounded-xl h-11 px-5 gap-2 shrink-0 self-start lg:self-center shadow"
                >
                    <Plus className="w-4 h-4" />
                    Add New School Branch
                </Button>
            </div>

            {/* Branch Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {units.map((u) => {
                    const unit = u.unit;
                    const s = parseJsonSafe(unit.settings);
                    const b = s.branding || {};
                    const cal = s.calendar || {};
                    const isSelected = unit.id === selectedUnitId;
                    const isCurrentActive = unit.id === activeUnit?.id;

                    return (
                        <div
                            key={unit.id}
                            onClick={() => selectUnitIntoForm(unit)}
                            className={`cursor-pointer rounded-2xl border-2 p-4 transition-all ${
                                isSelected
                                    ? "border-blue-600 bg-blue-50/60 shadow-md"
                                    : "border-slate-200 bg-white hover:border-blue-300"
                            } ${unit.isActive === false ? "opacity-65" : ""}`}
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-11 h-11 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
                                        <img
                                            src={b.logoUrl || "/minaret-logo-placeholder.svg"}
                                            alt={unit.name}
                                            className="w-full h-full object-contain"
                                            onError={(e) => {
                                                e.currentTarget.src = "/minaret-logo-placeholder.svg";
                                            }}
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="font-extrabold text-slate-900 text-sm truncate">
                                            {unit.name}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                            <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 text-[10px]">
                                                {unit.type || "School"}
                                            </Badge>
                                            <span className="text-[10px] font-mono font-bold text-slate-400">
                                                {unit.code}
                                            </span>
                                            {unit.isActive === false && (
                                                <Badge className="bg-slate-200 text-slate-600 text-[10px]">Inactive</Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                {isCurrentActive && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                                        Active
                                    </span>
                                )}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                                <span className="flex items-center gap-1 truncate">
                                    <Clock className="w-3 h-3 text-blue-600 shrink-0" />
                                    Deadline: <strong>{cal.recordingDeadlineDate || "Not set"}</strong>
                                </span>
                                {unit.isActive !== false && !isCurrentActive && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            switchUnit(unit.id);
                                        }}
                                        className="text-blue-700 font-bold hover:underline shrink-0"
                                    >
                                        Switch Portal →
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Selected Branch 5-Tab Environment Studio */}
            {selectedUnitId > 0 && (
                <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="bg-slate-50 border-b border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                                <Settings2 className="w-5 h-5 text-blue-700" />
                                Configure Environment: {envForm.name}
                            </CardTitle>
                            <CardDescription className="text-xs text-slate-500">
                                Changes saved here apply exclusively to this school branch.
                            </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => handleDeleteBranch(selectedUnitId, envForm.name)}
                                className="rounded-xl h-10 text-xs font-bold text-rose-700 border-rose-200 hover:bg-rose-50 gap-1.5"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                            </Button>
                            <Button
                                type="button"
                                onClick={handleSaveSettings}
                                disabled={saving}
                                className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl h-10 px-5 text-xs font-extrabold gap-2 shadow"
                            >
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                {saving ? "Saving Settings..." : "Save All Branch Settings"}
                            </Button>
                        </div>
                    </CardHeader>

                    {/* Tabs Bar */}
                    <div className="flex overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-5 gap-1">
                        {tabs.map((t) => {
                            const Icon = t.icon;
                            const isAct = activeTab === t.id;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setActiveTab(t.id)}
                                    className={`flex items-center gap-2 px-4 py-3 text-xs font-bold whitespace-nowrap border-b-2 transition-all ${
                                        isAct
                                            ? "border-blue-700 text-blue-800 bg-blue-50/40"
                                            : "border-transparent text-slate-500 hover:text-slate-800"
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>

                    <CardContent className="p-4 sm:p-6 space-y-6">
                        {/* TAB 1: IDENTITY & BRANDING */}
                        {activeTab === "branding" && (
                            <div className="space-y-5">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5 md:col-span-2">
                                        <Label className="text-xs font-bold text-slate-700">School / Branch Name</Label>
                                        <Input
                                            value={envForm.name}
                                            onChange={(e) => setEnvForm({ ...envForm, name: e.target.value })}
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Branch Code</Label>
                                        <Input
                                            value={envForm.code}
                                            onChange={(e) => setEnvForm({ ...envForm, code: e.target.value.toUpperCase() })}
                                            className="h-11 rounded-xl font-mono uppercase"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">School Type / Category</Label>
                                        <select
                                            value={envForm.schoolSection}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                const meta = SCHOOL_TYPE_OPTIONS.find((o) => o.value === val);
                                                setEnvForm({
                                                    ...envForm,
                                                    schoolSection: val,
                                                    type: meta?.typeLabel || envForm.type,
                                                    headTitle: meta?.defaultHead || envForm.headTitle,
                                                });
                                            }}
                                            className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                        >
                                            {SCHOOL_TYPE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Head / Principal Name</Label>
                                        <Input
                                            value={envForm.branding.principalName}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    branding: { ...envForm.branding, principalName: e.target.value },
                                                })
                                            }
                                            placeholder="e.g. Alhaji M. A. Ibrahim"
                                            className="h-11 rounded-xl"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Head Title</Label>
                                        <Input
                                            value={envForm.headTitle}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    headTitle: e.target.value,
                                                    branding: { ...envForm.branding, principalTitle: e.target.value },
                                                })
                                            }
                                            placeholder="Principal / Head Teacher"
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                </div>

                                {/* Logo Upload & Preview */}
                                <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/50 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                                    <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 p-2 flex items-center justify-center shrink-0 shadow-sm">
                                        <img
                                            src={envForm.branding.logoUrl || "/minaret-logo-placeholder.svg"}
                                            alt="School Logo Preview"
                                            className="w-full h-full object-contain"
                                            onError={(e) => {
                                                e.currentTarget.src = "/minaret-logo-placeholder.svg";
                                            }}
                                        />
                                    </div>
                                    <div className="flex-1 w-full space-y-2">
                                        <Label className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                                            <ImageIcon className="w-4 h-4 text-blue-700" />
                                            School Logo (Upload Image or Paste URL)
                                        </Label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <Input
                                                value={envForm.branding.logoUrl}
                                                onChange={(e) =>
                                                    setEnvForm({
                                                        ...envForm,
                                                        branding: { ...envForm.branding, logoUrl: e.target.value },
                                                    })
                                                }
                                                placeholder="/minaret-logo-placeholder.svg or https://..."
                                                className="h-10 rounded-xl bg-white"
                                            />
                                            <label className="inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer shrink-0">
                                                <Upload className="w-3.5 h-3.5" />
                                                Upload Logo
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleLogoFileUpload}
                                                    className="hidden"
                                                />
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">School Motto</Label>
                                        <Input
                                            value={envForm.branding.motto}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    branding: { ...envForm.branding, motto: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-slate-700">Primary Color</Label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    value={envForm.branding.primaryColor}
                                                    onChange={(e) =>
                                                        setEnvForm({
                                                            ...envForm,
                                                            branding: { ...envForm.branding, primaryColor: e.target.value },
                                                        })
                                                    }
                                                    className="w-11 h-11 rounded-xl border border-slate-200 cursor-pointer"
                                                />
                                                <Input
                                                    value={envForm.branding.primaryColor}
                                                    onChange={(e) =>
                                                        setEnvForm({
                                                            ...envForm,
                                                            branding: { ...envForm.branding, primaryColor: e.target.value },
                                                        })
                                                    }
                                                    className="h-11 rounded-xl font-mono text-xs"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-bold text-slate-700">Sidebar Color</Label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="color"
                                                    value={envForm.branding.secondaryColor}
                                                    onChange={(e) =>
                                                        setEnvForm({
                                                            ...envForm,
                                                            branding: { ...envForm.branding, secondaryColor: e.target.value },
                                                        })
                                                    }
                                                    className="w-11 h-11 rounded-xl border border-slate-200 cursor-pointer"
                                                />
                                                <Input
                                                    value={envForm.branding.secondaryColor}
                                                    onChange={(e) =>
                                                        setEnvForm({
                                                            ...envForm,
                                                            branding: { ...envForm.branding, secondaryColor: e.target.value },
                                                        })
                                                    }
                                                    className="h-11 rounded-xl font-mono text-xs"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">School Email</Label>
                                        <Input
                                            value={envForm.branding.email}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    branding: { ...envForm.branding, email: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">School Phone</Label>
                                        <Input
                                            value={envForm.branding.phone}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    branding: { ...envForm.branding, phone: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Branch Status</Label>
                                        <button
                                            type="button"
                                            onClick={() => setEnvForm({ ...envForm, isActive: !envForm.isActive })}
                                            className={`w-full h-11 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${
                                                envForm.isActive
                                                    ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                                                    : "bg-slate-100 border-slate-300 text-slate-600"
                                            }`}
                                        >
                                            <Power className="w-4 h-4" />
                                            {envForm.isActive ? "Active (Visible in Branch Switcher)" : "Inactive (Hidden)"}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">Campus Address</Label>
                                    <Input
                                        value={envForm.branding.address}
                                        onChange={(e) =>
                                            setEnvForm({
                                                ...envForm,
                                                branding: { ...envForm.branding, address: e.target.value },
                                            })
                                        }
                                        placeholder="Full school address (printed on Report Cards & Broadsheets)"
                                        className="h-11 rounded-xl"
                                    />
                                </div>
                            </div>
                        )}

                        {/* TAB 2: TERM CALENDAR & RECORDING DEADLINE */}
                        {activeTab === "calendar" && (
                            <div className="space-y-5">
                                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium">
                                    <strong>Live Teacher Notice:</strong> The Resumption Date, Vacation Date, Next Term Begins, and{" "}
                                    <strong>Recording Deadline Date</strong> configured here are displayed automatically on every teacher’s Dashboard, Digital C.A. Sheet, and Result Recording screen for <strong>{envForm.name}</strong>.
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Active Term</Label>
                                        <select
                                            value={envForm.calendar.activeTerm}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    calendar: { ...envForm.calendar, activeTerm: Number(e.target.value) },
                                                })
                                            }
                                            className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                        >
                                            <option value={1}>First Term</option>
                                            <option value={2}>Second Term</option>
                                            <option value={3}>Third Term</option>
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Resumption Date</Label>
                                        <Input
                                            type="date"
                                            value={envForm.calendar.resumptionDate}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    calendar: { ...envForm.calendar, resumptionDate: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Vacation Date</Label>
                                        <Input
                                            type="date"
                                            value={envForm.calendar.vacationDate}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    calendar: { ...envForm.calendar, vacationDate: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Next Term Begins</Label>
                                        <Input
                                            type="date"
                                            value={envForm.calendar.nextTermBegins}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    calendar: { ...envForm.calendar, nextTermBegins: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-rose-700">
                                            Recording Deadline Date (Teachers)
                                        </Label>
                                        <Input
                                            type="date"
                                            value={envForm.calendar.recordingDeadlineDate}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    calendar: { ...envForm.calendar, recordingDeadlineDate: e.target.value },
                                                })
                                            }
                                            className="h-11 rounded-xl border-rose-300"
                                        />
                                    </div>

                                    <div className="space-y-1.5 flex flex-col justify-end">
                                        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer h-11">
                                            <input
                                                type="checkbox"
                                                checked={envForm.calendar.lockRecordingAfterDeadline}
                                                onChange={(e) =>
                                                    setEnvForm({
                                                        ...envForm,
                                                        calendar: {
                                                            ...envForm.calendar,
                                                            lockRecordingAfterDeadline: e.target.checked,
                                                        },
                                                    })
                                                }
                                                className="rounded border-slate-300 text-blue-700"
                                            />
                                            <span className="text-xs font-bold text-slate-800">
                                                Auto-lock score entry after deadline
                                            </span>
                                        </label>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">
                                        Teacher Activity / Deadline Notice
                                    </Label>
                                    <Input
                                        value={envForm.calendar.recordingDeadlineNote}
                                        onChange={(e) =>
                                            setEnvForm({
                                                ...envForm,
                                                calendar: { ...envForm.calendar, recordingDeadlineNote: e.target.value },
                                            })
                                        }
                                        placeholder="e.g. All C.A. Sheets & Exam scores must be submitted before 4:00 PM."
                                        className="h-11 rounded-xl"
                                    />
                                </div>
                            </div>
                        )}

                        {/* TAB 3: GRADING & PROMOTION */}
                        {activeTab === "grading" && (
                            <div className="space-y-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Total C.A. Weight (%)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={100}
                                            value={envForm.grading.caWeight}
                                            onChange={(e) => {
                                                const ca = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                                setEnvForm({
                                                    ...envForm,
                                                    grading: { ...envForm.grading, caWeight: ca, examWeight: 100 - ca },
                                                });
                                            }}
                                            className="h-11 rounded-xl font-bold"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Exam Weight (%)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={100}
                                            value={envForm.grading.examWeight}
                                            onChange={(e) => {
                                                const ex = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                                setEnvForm({
                                                    ...envForm,
                                                    grading: { ...envForm.grading, examWeight: ex, caWeight: 100 - ex },
                                                });
                                            }}
                                            className="h-11 rounded-xl font-bold"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Subject Pass Mark (%)</Label>
                                        <Input
                                            type="number"
                                            min={20}
                                            max={70}
                                            value={envForm.grading.passMark}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    grading: { ...envForm.grading, passMark: Number(e.target.value) || 40 },
                                                })
                                            }
                                            className="h-11 rounded-xl font-bold"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Min Promotion Avg (%)</Label>
                                        <Input
                                            type="number"
                                            min={30}
                                            max={80}
                                            value={envForm.grading.promoMinAvg}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    grading: { ...envForm.grading, promoMinAvg: Number(e.target.value) || 45 },
                                                })
                                            }
                                            className="h-11 rounded-xl font-bold"
                                        />
                                    </div>
                                </div>

                                <label className="flex items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={envForm.grading.requireEngMathForPromotion}
                                        onChange={(e) =>
                                            setEnvForm({
                                                ...envForm,
                                                grading: { ...envForm.grading, requireEngMathForPromotion: e.target.checked },
                                            })
                                        }
                                        className="w-4 h-4 rounded border-slate-300 text-blue-700"
                                    />
                                    <div>
                                        <div className="text-sm font-bold text-slate-900">
                                            Require Pass in English Language &amp; Mathematics for Full Promotion
                                        </div>
                                        <div className="text-xs text-slate-500">
                                            Used automatically by the Master Broadsheet promotion calculator.
                                        </div>
                                    </div>
                                </label>
                            </div>
                        )}

                        {/* TAB 4: REPORT CARDS & BROADSHEET */}
                        {activeTab === "reports" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {[
                                    {
                                        key: "showSubjectPosition" as const,
                                        title: "Show Subject Position on Report Cards",
                                        desc: "Display 1st, 2nd, 3rd ranking per subject on student report cards.",
                                    },
                                    {
                                        key: "showClassPosition" as const,
                                        title: "Show Overall Class Position",
                                        desc: "Display overall class arm ranking on report cards & broadsheets.",
                                    },
                                    {
                                        key: "enableThirdTermCumulative" as const,
                                        title: "3rd Term Automatic Cumulative Collation",
                                        desc: "Automatically average 1st, 2nd, and 3rd Term scores for annual results.",
                                    },
                                    {
                                        key: "allowParentResultView" as const,
                                        title: "Allow Parents / Students Online Report Access",
                                        desc: "Let students and parents download published term report cards online.",
                                    },
                                ].map((item) => (
                                    <label
                                        key={item.key}
                                        className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-blue-50/40 cursor-pointer transition-colors"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={envForm.reportCard[item.key]}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    reportCard: { ...envForm.reportCard, [item.key]: e.target.checked },
                                                })
                                            }
                                            className="w-4 h-4 mt-1 rounded border-slate-300 text-blue-700"
                                        />
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{item.title}</div>
                                            <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        )}

                        {/* TAB 5: PORTAL OPERATIONS & MODULES */}
                        {activeTab === "operations" && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {[
                                    {
                                        key: "enableCaSheet" as const,
                                        title: "Digital C.A. Sheet (Class & Subject Teachers)",
                                        desc: "Enable the 24-column continuous assessment sheet & Landscape PDF export.",
                                    },
                                    {
                                        key: "enableEAttendance" as const,
                                        title: "E-Attendance & Student QR Passes",
                                        desc: "Enable QR code clock-in/clock-out and daily/weekly/monthly analytics.",
                                    },
                                    {
                                        key: "enableParentAttendanceAlerts" as const,
                                        title: "Instant Parent Clock-In / Clock-Out Alerts",
                                        desc: "Notify parents automatically when their child clocks in or out.",
                                    },
                                    {
                                        key: "enableAssignments" as const,
                                        title: "Assignments & Homework Module",
                                        desc: "Allow teachers to post assignments and grade student submissions.",
                                    },
                                    {
                                        key: "enableCbtQuizzes" as const,
                                        title: "CBT Quizzes & Online Tests",
                                        desc: "Enable objective computer-based tests for this branch.",
                                    },
                                    {
                                        key: "allowSelfPasswordChange" as const,
                                        title: "Self-Service Username & Password Change",
                                        desc: "Allow teachers, students, and parents to customize their login credentials.",
                                    },
                                ].map((item) => (
                                    <label
                                        key={item.key}
                                        className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-blue-50/40 cursor-pointer transition-colors"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={envForm.operations[item.key]}
                                            onChange={(e) =>
                                                setEnvForm({
                                                    ...envForm,
                                                    operations: { ...envForm.operations, [item.key]: e.target.checked },
                                                })
                                            }
                                            className="w-4 h-4 mt-1 rounded border-slate-300 text-blue-700"
                                        />
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{item.title}</div>
                                            <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Add New Branch Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <Card className="w-full max-w-lg rounded-3xl shadow-2xl border-slate-200 overflow-hidden">
                        <CardHeader className="bg-blue-950 text-white p-6">
                            <CardTitle className="text-lg font-extrabold flex items-center gap-2">
                                <School className="w-5 h-5 text-sky-300" />
                                Add New School Branch
                            </CardTitle>
                            <CardDescription className="text-xs text-blue-200">
                                Specify whether this branch is a Nursery, Nursery/Primary, Primary, or Secondary school.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-6">
                            <form onSubmit={handleCreateBranch} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">School / Branch Name</Label>
                                    <Input
                                        required
                                        placeholder="e.g. Arafat Nursery & Primary School"
                                        value={newBranch.name}
                                        onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })}
                                        className="h-11 rounded-xl"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">Short Code</Label>
                                        <Input
                                            required
                                            placeholder="e.g. ARAFAT"
                                            value={newBranch.code}
                                            onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value.toUpperCase() })}
                                            className="h-11 rounded-xl font-mono uppercase"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-bold text-slate-700">School Type</Label>
                                        <select
                                            value={newBranch.schoolSection}
                                            onChange={(e) => setNewBranch({ ...newBranch, schoolSection: e.target.value })}
                                            className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
                                        >
                                            {SCHOOL_TYPE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">School Motto (Optional)</Label>
                                    <Input
                                        placeholder="e.g. Building Bright Foundations"
                                        value={newBranch.motto}
                                        onChange={(e) => setNewBranch({ ...newBranch, motto: e.target.value })}
                                        className="h-11 rounded-xl"
                                    />
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setShowAddModal(false)}
                                        className="rounded-xl h-10"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={creating}
                                        className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl h-10 px-5 font-bold gap-2"
                                    >
                                        {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                        {creating ? "Creating..." : "Create Branch"}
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
