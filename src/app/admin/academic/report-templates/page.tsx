"use client";

import React, { useEffect, useState } from "react";
import { getInstitutionalUnits } from "@/actions/institutional_units";
import {
    getBranchCurriculumConfig,
    saveBranchCurriculumConfig,
    getAllSubjectsForCurriculum,
    createCurriculumSubject,
    getCustomReportTemplates,
    saveCustomReportTemplate,
    deleteCustomReportTemplate,
} from "@/actions/branch-templates";
import {
    REPORT_TEMPLATE_CATALOG,
    DEFAULT_WEEKLY_ASSESSMENTS,
    DEFAULT_SECONDARY_ASSESSMENTS,
    DEFAULT_PRIMARY_GRADE_BANDS,
    DEFAULT_SECONDARY_GRADE_BANDS,
    type BranchCurriculumConfig,
    type CustomReportTemplateDefinition,
    type ReportTemplateCode,
    type AssessmentComponentConfig,
} from "@/lib/report-templates-config";
import { K12_LEVELS, type SchoolSection } from "@/lib/levels";
import { K12ReportCard } from "@/components/exams-records/ResultTemplates";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Building2,
    CheckCircle2,
    FileSpreadsheet,
    Layers,
    Loader2,
    Plus,
    Printer,
    Save,
    Trash2,
    BookOpen,
    Eye,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function buildSamplePreviewData(
    unit: any,
    curriculum: BranchCurriculumConfig,
    schoolSection: SchoolSection
) {
    const isSecondary =
        schoolSection === "secondary" ||
        schoolSection === "junior_secondary" ||
        schoolSection === "senior_secondary";

    const sampleSubjects = isSecondary
        ? [
              { title: "English Language", ca1: 8, ca2: 9, ca3: 17, exam: 48 },
              { title: "Mathematics", ca1: 9, ca2: 8, ca3: 18, exam: 52 },
              { title: "Basic Science / Physics", ca1: 7, ca2: 8, ca3: 15, exam: 44 },
              { title: "Civic Education", ca1: 9, ca2: 9, ca3: 16, exam: 46 },
              { title: "Computer Studies / ICT", ca1: 10, ca2: 9, ca3: 19, exam: 54 },
              { title: "Economics / Business Studies", ca1: 8, ca2: 7, ca3: 14, exam: 42 },
          ]
        : [
              { title: "ENGLISH LANGUAGE", ca1: 17, ca2: 18, ca3: 16, exam: 35 },
              { title: "MATHEMATICS", ca1: 18, ca2: 19, ca3: 17, exam: 37 },
              { title: "ELEMENTARY SCIENCE", ca1: 16, ca2: 15, ca3: 17, exam: 33 },
              { title: "SOCIAL STUDIES", ca1: 17, ca2: 16, ca3: 18, exam: 34 },
              { title: "PHYSICAL & HEALTH EDUCATION", ca1: 19, ca2: 18, ca3: 18, exam: 36 },
              { title: "READING & ORAL ENGLISH", ca1: 16, ca2: 17, ca3: 16, exam: 32 },
              { title: "DRAWING & HANDWRITING", ca1: 18, ca2: 17, ca3: 19, exam: 35 },
          ];

    const results = sampleSubjects.flatMap((s) => {
        const total = s.ca1 + s.ca2 + s.ca3 + s.exam;
        const caScore = s.ca1 + s.ca2 + s.ca3;
        const breakdown: Record<string, number> = {
            ca1: s.ca1,
            ca2: s.ca2,
            ca3: s.ca3,
            exam: s.exam,
        };
        return [
            {
                title: s.title,
                semester: 1,
                caScore,
                examScore: s.exam,
                totalScore: total,
                classAverage: Math.max(55, total - 5),
                rankClass: "2/24",
                breakdown,
            },
            {
                title: s.title,
                semester: 2,
                caScore,
                examScore: Math.max(25, s.exam - 2),
                totalScore: Math.max(60, total - 2),
                breakdown,
            },
            {
                title: s.title,
                semester: 3,
                caScore,
                examScore: Math.min(s.exam + 1, 60),
                totalScore: Math.min(100, total + 1),
                breakdown,
            },
        ];
    });

    return {
        schoolName: unit?.name || "School Branch",
        session: "2026/2027",
        curriculum,
        student: {
            name: "Amina Yusuf Adeyemi",
            admissionNumber: `${unit?.code || "SCH"}/2026/0014`,
            currentLevel: schoolSection === "nursery" ? -1 : schoolSection === "primary" ? 4 : 7,
            groupName:
                schoolSection === "nursery"
                    ? "Nursery 2A"
                    : schoolSection === "primary"
                    ? "Primary 4A"
                    : "JSS 1A",
            unitName: unit?.name || "School Branch",
            schoolSection,
        },
        results,
        behaviors: [
            { name: "Hand Writing", category: "psychomotor", score: 5 },
            { name: "Drawing / Painting", category: "psychomotor", score: 4 },
            { name: "Games and Sports", category: "psychomotor", score: 5 },
            { name: "Reading Fluency", category: "psychomotor", score: 4 },
            { name: "Punctuality", category: "affective", score: 5 },
            { name: "Class Attendance", category: "affective", score: 5 },
            { name: "Personal Hygiene", category: "affective", score: 5 },
            { name: "Attentiveness", category: "affective", score: 4 },
            { name: "Honesty", category: "affective", score: 5 },
            { name: "Neatness", category: "affective", score: 5 },
            { name: "Participation at Work", category: "affective", score: 4 },
            { name: "Perseverance", category: "affective", score: 5 },
            { name: "Industry", category: "affective", score: 4 },
            { name: "Politeness", category: "affective", score: 5 },
            { name: "Self Control", category: "affective", score: 4 },
        ],
        remarks: {
            daysOpen: 65,
            daysPresent: 63,
            daysAbsent: 2,
            classTeacherComment: "An attentive, diligent learner who demonstrates strong grasp of core subjects.",
            headTeacherComment: "Excellent performance. Keep up the great standard.",
            nextTermStarts: "11th January, 2027",
            anecdote: "Consistently assists classmates during group reading and science practicals.",
        },
        vitals: {
            height: "1.32m",
            weight: "31kg",
            illnessDays: 1,
            natureOfIllness: "Mild Cold",
            cleanlinessRating: "Very Neat",
            healthRemarks: "Good Health",
        },
        conduct: {
            greenCount: 3,
            greenDeed: "Helped organize class library",
            redCount: 0,
            redComment: "None",
        },
        nextTermNeeds: {
            schoolFees: "₦45,000",
            transport: "₦10,000",
            textbooks: "₦8,500",
            others: "₦2,000",
            ebooks: "₦1,500",
            total: "₦67,000",
        },
        classHighestPct: "94.2%",
        classLowestPct: "51.0%",
        classPosition: "2nd / 24",
    };
}

export default function BranchReportTemplatesPage() {
    const [units, setUnits] = useState<any[]>([]);
    const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null);
    const [selectedUnit, setSelectedUnit] = useState<any>(null);
    const [schoolSection, setSchoolSection] = useState<SchoolSection>("secondary");
    const [config, setConfig] = useState<BranchCurriculumConfig | null>(null);
    const [subjects, setSubjects] = useState<any[]>([]);
    const [customTemplates, setCustomTemplates] = useState<CustomReportTemplateDefinition[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [previewTemplate, setPreviewTemplate] = useState<ReportTemplateCode>("weekly_progress");
    const [previewTerm, setPreviewTerm] = useState<"1" | "2" | "3">("1");
    const [subjectSearch, setSubjectSearch] = useState("");
    const [newSubName, setNewSubName] = useState("");
    const [newSubCode, setNewSubCode] = useState("");

    // Custom Template Builder Modal
    const [showNewTemplateModal, setShowNewTemplateModal] = useState(false);
    const [savingCustomTpl, setSavingCustomTpl] = useState(false);
    const [tplName, setTplName] = useState("");
    const [tplShortName, setTplShortName] = useState("");
    const [tplBadge, setTplBadge] = useState("Nursery / Custom");
    const [tplBaseLayout, setTplBaseLayout] = useState<CustomReportTemplateDefinition["baseLayout"]>("weekly_progress");
    const [tplAccent, setTplAccent] = useState<CustomReportTemplateDefinition["accentColor"]>("indigo");
    const [tplHeaderTitle, setTplHeaderTitle] = useState("");
    const [tplHeaderSubtitle, setTplHeaderSubtitle] = useState("");
    const [tplSignatories, setTplSignatories] = useState("Class Teacher, Head Teacher, Principal, Parent / Guardian");
    const [tplDesc, setTplDesc] = useState("");

    useEffect(() => {
        loadInitial();
    }, []);

    useEffect(() => {
        if (selectedUnitId) {
            loadBranchConfig(selectedUnitId);
        }
    }, [selectedUnitId]);

    const loadInitial = async () => {
        setLoading(true);
        const [unitList, subRes, customRes] = await Promise.all([
            getInstitutionalUnits(),
            getAllSubjectsForCurriculum(),
            getCustomReportTemplates(),
        ]);
        setUnits(unitList);
        if (subRes.success) setSubjects(subRes.data);
        if (customRes.success) setCustomTemplates(customRes.templates);
        if (unitList.length > 0) {
            setSelectedUnitId(unitList[0].unit.id);
        }
        setLoading(false);
    };

    const handleCreateCustomTemplate = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingCustomTpl(true);
        const res = await saveCustomReportTemplate({
            code: "",
            name: tplName,
            shortName: tplShortName || tplName.slice(0, 20),
            badge: tplBadge || "Custom Template",
            description: tplDesc || `Custom template based on ${tplBaseLayout}`,
            baseLayout: tplBaseLayout,
            accentColor: tplAccent,
            headerTitle: tplHeaderTitle || undefined,
            headerSubtitle: tplHeaderSubtitle || undefined,
            showAttendance: true,
            showConduct: true,
            showPhysicalHealth: true,
            showSkillsBehaviours: true,
            showNextTermNeeds: true,
            showPosition: true,
            showGradingKey: true,
            signatories: tplSignatories
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            recommendedFor: ["nursery", "primary", "secondary"],
        });
        if (res.success && res.template) {
            toast.success(`Custom template "${res.template.name}" added! You can now assign it to any level or branch.`);
            const refreshed = await getCustomReportTemplates();
            if (refreshed.success) setCustomTemplates(refreshed.templates);
            setPreviewTemplate(res.template.code);
            setShowNewTemplateModal(false);
            setTplName("");
            setTplShortName("");
            setTplHeaderTitle("");
            setTplHeaderSubtitle("");
            setTplDesc("");
        } else {
            toast.error(res.error || "Failed to add template");
        }
        setSavingCustomTpl(false);
    };

    const handleDeleteCustomTemplate = async (code: string, name: string) => {
        if (!confirm(`Delete custom template "${name}"?`)) return;
        const res = await deleteCustomReportTemplate(code);
        if (res.success) {
            toast.success("Custom template removed");
            const refreshed = await getCustomReportTemplates();
            if (refreshed.success) setCustomTemplates(refreshed.templates);
        } else {
            toast.error(res.error || "Failed to delete");
        }
    };

    const loadBranchConfig = async (unitId: number) => {
        const res = await getBranchCurriculumConfig(unitId);
        if (res.success && res.config) {
            setSelectedUnit(res.unit);
            setSchoolSection(res.schoolSection || "secondary");
            setConfig(res.config);
            setPreviewTemplate(res.config.templateCode);
        }
    };

    const handleSave = async () => {
        if (!selectedUnitId || !config) return;
        setSaving(true);
        const res = await saveBranchCurriculumConfig(selectedUnitId, config);
        if (res.success) {
            toast.success(`Saved report template & curriculum for ${selectedUnit?.name}`);
        } else {
            toast.error(res.error || "Failed to save configuration");
        }
        setSaving(false);
    };

    const totalAssessmentWeight = (config?.assessments || []).reduce(
        (sum, a) => sum + Number(a.maxScore || 0),
        0
    );

    const updateAssessment = (idx: number, patch: Partial<AssessmentComponentConfig>) => {
        if (!config) return;
        const next = config.assessments.map((a, i) => (i === idx ? { ...a, ...patch } : a));
        setConfig({ ...config, assessments: next });
    };

    const addAssessment = () => {
        if (!config) return;
        const key = `ca${config.assessments.length + 1}`;
        setConfig({
            ...config,
            assessments: [
                ...config.assessments,
                { key, label: `Assessment ${config.assessments.length + 1}`, shortLabel: `CA ${config.assessments.length + 1}`, weekLabel: "", maxScore: 10 },
            ],
        });
    };

    const removeAssessment = (idx: number) => {
        if (!config) return;
        setConfig({
            ...config,
            assessments: config.assessments.filter((_, i) => i !== idx),
        });
    };

    const toggleSubject = (subjectId: number) => {
        if (!config) return;
        const current = config.subjectIds || [];
        const exists = current.includes(subjectId);
        setConfig({
            ...config,
            subjectIds: exists ? current.filter((id) => id !== subjectId) : [...current, subjectId],
        });
    };

    const handleAddNewSubject = async () => {
        if (!newSubName.trim() || !newSubCode.trim()) {
            return toast.error("Enter both subject name and code");
        }
        const res = await createCurriculumSubject({ name: newSubName, code: newSubCode });
        if (res.success && res.subject) {
            toast.success(`Subject "${res.subject.name}" ready`);
            setNewSubName("");
            setNewSubCode("");
            const subRes = await getAllSubjectsForCurriculum();
            if (subRes.success) setSubjects(subRes.data);
            if (config && !(config.subjectIds || []).includes(res.subject.id)) {
                setConfig({
                    ...config,
                    subjectIds: [...(config.subjectIds || []), res.subject.id],
                });
            }
        } else {
            toast.error(res.error || "Could not create subject");
        }
    };

    if (loading || !config) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    const allAvailableTemplates = [
        ...REPORT_TEMPLATE_CATALOG.map((t) => ({ ...t, isCustom: false as const })),
        ...customTemplates,
    ];
    const previewData = buildSamplePreviewData(selectedUnit, config, schoolSection);
    const filteredSubjects = subjects.filter(
        (s) =>
            s.name.toLowerCase().includes(subjectSearch.toLowerCase()) ||
            s.code.toLowerCase().includes(subjectSearch.toLowerCase())
    );

    return (
        <div className="p-6 md:p-8 max-w-[1600px] w-full mx-auto space-y-6 bg-slate-50 min-h-screen">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200">
                        <Layers className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            Report Card Templates &amp; Curriculum Studio
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Assign Nursery, Primary, Secondary, or Annual report templates per branch &amp; class level, and configure curriculum grading weights.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
                        <Building2 className="w-4 h-4 text-indigo-600" />
                        <select
                            value={selectedUnitId || ""}
                            onChange={(e) => setSelectedUnitId(Number(e.target.value))}
                            className="bg-transparent text-sm font-bold text-slate-800 outline-none"
                        >
                            {units.map((u) => (
                                <option key={u.unit.id} value={u.unit.id}>
                                    {u.unit.name} ({u.unit.type})
                                </option>
                            ))}
                        </select>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowNewTemplateModal(true)}
                        className="bg-white border-slate-200 hover:bg-slate-50 font-bold rounded-xl gap-2"
                    >
                        <Plus className="w-4 h-4 text-indigo-600" />
                        Add New Template
                    </Button>

                    <Button
                        onClick={handleSave}
                        disabled={saving || totalAssessmentWeight !== 100}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-5"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Save Branch Configuration
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="templates" className="space-y-6">
                <TabsList className="bg-white p-1.5 rounded-2xl border border-slate-200 h-auto gap-2 print:hidden">
                    <TabsTrigger value="templates" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <FileSpreadsheet className="w-4 h-4" />
                        1. Report Templates
                    </TabsTrigger>
                    <TabsTrigger value="curriculum" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <BookOpen className="w-4 h-4" />
                        2. Curriculum &amp; Assessment Weights
                    </TabsTrigger>
                    <TabsTrigger value="preview" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Eye className="w-4 h-4" />
                        3. Live Preview &amp; Print
                    </TabsTrigger>
                </TabsList>

                {/* TAB 1: REPORT TEMPLATES */}
                <TabsContent value="templates" className="space-y-6 print:hidden">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {allAvailableTemplates.map((tpl) => {
                            const isSelected = config.templateCode === tpl.code;
                            return (
                                <Card
                                    key={tpl.code}
                                    className={cn(
                                        "rounded-2xl border-2 transition-all cursor-pointer",
                                        isSelected
                                            ? "border-indigo-600 bg-indigo-50/40 shadow-md"
                                            : "border-slate-200 bg-white hover:border-indigo-300"
                                    )}
                                    onClick={() => {
                                        setConfig({ ...config, templateCode: tpl.code });
                                        setPreviewTemplate(tpl.code);
                                    }}
                                >
                                    <CardHeader className="pb-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5">
                                                <Badge variant="outline" className="text-[10px] font-bold uppercase">
                                                    {tpl.badge}
                                                </Badge>
                                                {tpl.isCustom && (
                                                    <Badge className="bg-violet-100 text-violet-700 border-none text-[10px]">
                                                        Custom
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                {isSelected && (
                                                    <span className="inline-flex items-center gap-1 text-xs font-black text-indigo-600">
                                                        <CheckCircle2 className="w-4 h-4" /> Branch Default
                                                    </span>
                                                )}
                                                {tpl.isCustom && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteCustomTemplate(tpl.code, tpl.name);
                                                        }}
                                                        className="p-1 text-slate-400 hover:text-rose-600"
                                                        title="Delete custom template"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <CardTitle className="text-base font-black text-slate-900 mt-2">
                                            {tpl.name}
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-3">
                                        <p className="text-xs text-slate-600 leading-relaxed">
                                            {tpl.description}
                                        </p>
                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={isSelected ? "default" : "outline"}
                                                className="flex-1 rounded-xl text-xs font-bold"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setConfig({ ...config, templateCode: tpl.code });
                                                    setPreviewTemplate(tpl.code);
                                                }}
                                            >
                                                {isSelected ? "Selected as Branch Default" : "Set as Branch Default"}
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>

                    {/* Section-Level Assignment (Nursery / Primary / JSS / SSS) */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">
                                Assign Templates by School Section (Nursery, Primary, Junior &amp; Senior Secondary)
                            </CardTitle>
                            <CardDescription>
                                Pick any template for Nursery, another for Primary, or swap them freely — e.g., apply a Nursery template to Primary or a Primary template to Nursery.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {(
                                [
                                    { key: "nursery", label: "Nursery (Creche – KG)" },
                                    { key: "primary", label: "Primary (Primary 1 – 6)" },
                                    { key: "junior_secondary", label: "Junior Secondary (JSS 1 – 3)" },
                                    { key: "senior_secondary", label: "Senior Secondary (SSS 1 – 3)" },
                                ] as const
                            ).map((sec) => {
                                const val = config.sectionTemplates?.[sec.key] || "";
                                return (
                                    <div
                                        key={sec.key}
                                        className="p-3.5 rounded-xl bg-indigo-50/40 border border-indigo-100 space-y-2"
                                    >
                                        <div className="text-xs font-black text-slate-900">{sec.label}</div>
                                        <select
                                            value={val}
                                            onChange={(e) => {
                                                const next = { ...(config.sectionTemplates || {}) };
                                                if (!e.target.value) delete next[sec.key];
                                                else next[sec.key] = e.target.value as ReportTemplateCode;
                                                setConfig({ ...config, sectionTemplates: next });
                                            }}
                                            className="w-full text-xs font-bold bg-white border border-slate-200 rounded-lg px-2.5 py-2"
                                        >
                                            <option value="">Use Branch Default</option>
                                            {allAvailableTemplates.map((t) => (
                                                <option key={t.code} value={t.code}>
                                                    {t.isCustom ? `★ ${t.shortName}` : t.shortName}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>

                    {/* Individual Class-Level Overrides (All 16 K-12 Levels) */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">
                                Individual Class-Level Overrides ({selectedUnit?.name})
                            </CardTitle>
                            <CardDescription>
                                Fine-tune any specific class level (e.g., Nursery 1, Primary 6, JSS 3, SSS 3). Class overrides take top priority over section &amp; branch defaults.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {K12_LEVELS.map((lvl) => {
                                const override = config.levelOverrides?.[String(lvl.level)] || "";
                                return (
                                    <div
                                        key={lvl.level}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                                    >
                                        <span className="font-bold text-xs text-slate-800">{lvl.label}</span>
                                        <select
                                            value={override}
                                            onChange={(e) => {
                                                const next = { ...(config.levelOverrides || {}) };
                                                if (!e.target.value) delete next[String(lvl.level)];
                                                else next[String(lvl.level)] = e.target.value as ReportTemplateCode;
                                                setConfig({ ...config, levelOverrides: next });
                                            }}
                                            className="text-[11px] font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1.5 max-w-[140px]"
                                        >
                                            <option value="">Inherit Section</option>
                                            {allAvailableTemplates.map((t) => (
                                                <option key={t.code} value={t.code}>
                                                    {t.isCustom ? `★ ${t.shortName}` : t.shortName}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 2: CURRICULUM & ASSESSMENT WEIGHTS */}
                <TabsContent value="curriculum" className="space-y-6 print:hidden">
                    {/* Position Ranking Visibility Switches */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-lg font-black">
                                Ranking &amp; Position Display Controls ({selectedUnit?.name})
                            </CardTitle>
                            <CardDescription>
                                Switch Subject Position and Overall Class Position ON or OFF for teacher gradebooks and printed report cards in this branch.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <label className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                                <div>
                                    <div className="text-sm font-black text-slate-900">Show Subject Position</div>
                                    <div className="text-xs text-slate-500">
                                        Display each student&apos;s rank in each subject (e.g. 1st / 24) on gradebooks &amp; report cards.
                                    </div>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.showSubjectPosition !== false}
                                    onChange={(e) =>
                                        setConfig({ ...config, showSubjectPosition: e.target.checked })
                                    }
                                    className="w-5 h-5 accent-indigo-600 shrink-0"
                                />
                            </label>

                            <label className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                                <div>
                                    <div className="text-sm font-black text-slate-900">Show Overall Class Position</div>
                                    <div className="text-xs text-slate-500">
                                        Display each student&apos;s overall class ranking across all subjects on gradebooks &amp; report cards.
                                    </div>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.showClassPosition !== false}
                                    onChange={(e) =>
                                        setConfig({ ...config, showClassPosition: e.target.checked })
                                    }
                                    className="w-5 h-5 accent-emerald-600 shrink-0"
                                />
                            </label>
                        </CardContent>
                    </Card>

                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                                <CardTitle className="text-lg font-black">
                                    Assessment Components (Teachers Grade Against These Columns)
                                </CardTitle>
                                <CardDescription>
                                    Total weight must equal <strong>100%</strong>. Currently:{" "}
                                    <span
                                        className={cn(
                                            "font-black",
                                            totalAssessmentWeight === 100 ? "text-emerald-600" : "text-rose-600"
                                        )}
                                    >
                                        {totalAssessmentWeight}%
                                    </span>
                                </CardDescription>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl text-xs font-bold"
                                    onClick={() =>
                                        setConfig({
                                            ...config,
                                            assessments: DEFAULT_WEEKLY_ASSESSMENTS,
                                            gradeBands: DEFAULT_PRIMARY_GRADE_BANDS,
                                        })
                                    }
                                >
                                    Preset: Nursery/Primary (20/20/20/40)
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl text-xs font-bold"
                                    onClick={() =>
                                        setConfig({
                                            ...config,
                                            assessments: DEFAULT_SECONDARY_ASSESSMENTS,
                                            gradeBands: DEFAULT_SECONDARY_GRADE_BANDS,
                                        })
                                    }
                                >
                                    Preset: Secondary (10/10/20/60)
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    className="rounded-xl text-xs font-bold gap-1 bg-slate-900 text-white"
                                    onClick={addAssessment}
                                >
                                    <Plus className="w-3.5 h-3.5" /> Add Column
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {config.assessments.map((a, idx) => (
                                <div
                                    key={a.key + idx}
                                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-slate-50 border border-slate-200"
                                >
                                    <div className="md:col-span-3">
                                        <label className="text-[10px] font-bold uppercase text-slate-400">Label</label>
                                        <Input
                                            value={a.label}
                                            onChange={(e) => updateAssessment(idx, { label: e.target.value })}
                                            className="bg-white h-9 text-xs font-bold"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-[10px] font-bold uppercase text-slate-400">Short Name</label>
                                        <Input
                                            value={a.shortLabel}
                                            onChange={(e) => updateAssessment(idx, { shortLabel: e.target.value })}
                                            className="bg-white h-9 text-xs font-bold"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-[10px] font-bold uppercase text-slate-400">Week / Tag</label>
                                        <Input
                                            placeholder="e.g. 3rd Week"
                                            value={a.weekLabel || ""}
                                            onChange={(e) => updateAssessment(idx, { weekLabel: e.target.value })}
                                            className="bg-white h-9 text-xs"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-[10px] font-bold uppercase text-slate-400">Max Score (%)</label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={a.maxScore}
                                            onChange={(e) =>
                                                updateAssessment(idx, { maxScore: parseInt(e.target.value, 10) || 0 })
                                            }
                                            className="bg-white h-9 text-xs font-black text-center"
                                        />
                                    </div>
                                    <div className="md:col-span-2 flex flex-col gap-1.5 pt-2">
                                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(a.isExam)}
                                                onChange={(e) => updateAssessment(idx, { isExam: e.target.checked })}
                                                className="w-4 h-4 accent-indigo-600"
                                            />
                                            Is Exam
                                        </label>
                                        {!a.isExam && (
                                            <label className="flex items-center gap-2 text-[11px] font-bold text-violet-700">
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        !config.midtermAssessmentKeys ||
                                                        config.midtermAssessmentKeys.length === 0 ||
                                                        config.midtermAssessmentKeys.includes(a.key)
                                                    }
                                                    onChange={(e) => {
                                                        const nonExamKeys = config.assessments
                                                            .filter((x) => !x.isExam)
                                                            .map((x) => x.key);
                                                        const current =
                                                            config.midtermAssessmentKeys &&
                                                            config.midtermAssessmentKeys.length > 0
                                                                ? config.midtermAssessmentKeys
                                                                : nonExamKeys;
                                                        const next = e.target.checked
                                                            ? Array.from(new Set([...current, a.key]))
                                                            : current.filter((k) => k !== a.key);
                                                        setConfig({ ...config, midtermAssessmentKeys: next });
                                                    }}
                                                    className="w-3.5 h-3.5 accent-violet-600"
                                                />
                                                In Mid-Term
                                            </label>
                                        )}
                                    </div>
                                    <div className="md:col-span-1 flex justify-end pt-4">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => removeAssessment(idx)}
                                            className="text-rose-500 hover:bg-rose-50"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    {/* Branch Curriculum Subjects */}
                    <Card className="rounded-2xl border-slate-200">
                        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                                <CardTitle className="text-lg font-black">
                                    Branch Curriculum Subjects ({(config.subjectIds || []).length} selected)
                                </CardTitle>
                                <CardDescription>
                                    Select subjects taught in this branch or add new Nursery/Primary/Secondary subjects.
                                </CardDescription>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Input
                                    placeholder="New Subject Name (e.g. Quran)"
                                    value={newSubName}
                                    onChange={(e) => setNewSubName(e.target.value)}
                                    className="w-52 h-9 text-xs"
                                />
                                <Input
                                    placeholder="Code (e.g. QRN-PRY)"
                                    value={newSubCode}
                                    onChange={(e) => setNewSubCode(e.target.value)}
                                    className="w-32 h-9 text-xs uppercase"
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleAddNewSubject}
                                    className="bg-indigo-600 text-white rounded-xl text-xs font-bold gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Add Subject
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <Input
                                placeholder="Search subjects..."
                                value={subjectSearch}
                                onChange={(e) => setSubjectSearch(e.target.value)}
                                className="max-w-sm rounded-xl"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
                                {filteredSubjects.slice(0, 80).map((s) => {
                                    const checked = (config.subjectIds || []).includes(s.id);
                                    return (
                                        <button
                                            key={s.id}
                                            type="button"
                                            onClick={() => toggleSubject(s.id)}
                                            className={cn(
                                                "text-left p-2.5 rounded-xl border text-xs transition-all flex items-center justify-between gap-2",
                                                checked
                                                    ? "bg-indigo-50 border-indigo-400 text-indigo-900 font-bold"
                                                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                            )}
                                        >
                                            <span className="truncate">{s.name}</span>
                                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                                {s.code}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* TAB 3: LIVE PREVIEW & PRINT */}
                <TabsContent value="preview" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 print:hidden">
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="text-xs font-black uppercase text-slate-500">Preview Template:</span>
                            <select
                                value={previewTemplate}
                                onChange={(e) => setPreviewTemplate(e.target.value as ReportTemplateCode)}
                                className="text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                            >
                                {allAvailableTemplates.map((t) => (
                                    <option key={t.code} value={t.code}>
                                        {t.isCustom ? `★ ${t.name}` : t.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={previewTerm}
                                onChange={(e) => setPreviewTerm(e.target.value as "1" | "2" | "3")}
                                className="text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                            >
                                <option value="1">1st Term</option>
                                <option value="2">2nd Term</option>
                                <option value="3">3rd Term</option>
                            </select>
                        </div>

                        <Button
                            onClick={() => window.print()}
                            className="bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl gap-2"
                        >
                            <Printer className="w-4 h-4" />
                            Print Sample Sheet
                        </Button>
                    </div>

                    <K12ReportCard
                        data={previewData}
                        term={previewTerm}
                        templateCode={previewTemplate}
                        customTemplates={customTemplates}
                    />
                </TabsContent>
            </Tabs>

            {/* Add New Custom Template Modal */}
            {showNewTemplateModal && (
                <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
                    <Card className="w-full max-w-xl rounded-3xl border-none shadow-2xl my-auto">
                        <CardHeader className="bg-slate-900 text-white rounded-t-3xl p-6">
                            <CardTitle className="text-xl font-black">Add New Report Card Template</CardTitle>
                            <CardDescription className="text-slate-300 text-xs mt-1">
                                Create a reusable template for Nursery, Primary, Secondary, or any custom class level — no coding required.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-6 max-h-[75vh] overflow-y-auto">
                            <form onSubmit={handleCreateCustomTemplate} className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Template Name *</label>
                                        <Input
                                            required
                                            placeholder="e.g. Montessori Nursery Card"
                                            value={tplName}
                                            onChange={(e) => setTplName(e.target.value)}
                                            className="mt-1 rounded-xl"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Badge / Level Tag</label>
                                        <Input
                                            placeholder="e.g. Nursery, Primary, WAEC"
                                            value={tplBadge}
                                            onChange={(e) => setTplBadge(e.target.value)}
                                            className="mt-1 rounded-xl"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Base Layout Style *</label>
                                        <select
                                            value={tplBaseLayout}
                                            onChange={(e) => setTplBaseLayout(e.target.value as any)}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            <option value="weekly_progress">Weekly Progress (3rd/6th/9th/12th Wk)</option>
                                            <option value="ministry_comprehensive">Ministry Comprehensive Dossier</option>
                                            <option value="secondary_standard">Secondary Standard Terminal</option>
                                            <option value="midterm_report">Mid-Term Progress &amp; Diagnostic</option>
                                            <option value="annual_progress">Annual Cumulative Progress</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Accent Color</label>
                                        <select
                                            value={tplAccent}
                                            onChange={(e) => setTplAccent(e.target.value as any)}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            <option value="indigo">Indigo</option>
                                            <option value="emerald">Emerald Green</option>
                                            <option value="blue">Royal Blue</option>
                                            <option value="teal">Teal</option>
                                            <option value="amber">Amber Gold</option>
                                            <option value="rose">Crimson Rose</option>
                                            <option value="slate">Classic Slate</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Custom Header Title (Optional)</label>
                                        <Input
                                            placeholder="Overrides school/branch title"
                                            value={tplHeaderTitle}
                                            onChange={(e) => setTplHeaderTitle(e.target.value)}
                                            className="mt-1 rounded-xl text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Banner Subtitle (Optional)</label>
                                        <Input
                                            placeholder="e.g. Early Years Learning Assessment"
                                            value={tplHeaderSubtitle}
                                            onChange={(e) => setTplHeaderSubtitle(e.target.value)}
                                            className="mt-1 rounded-xl text-xs"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">
                                        Footer Signatories (comma-separated)
                                    </label>
                                    <Input
                                        value={tplSignatories}
                                        onChange={(e) => setTplSignatories(e.target.value)}
                                        className="mt-1 rounded-xl text-xs"
                                    />
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Short Description</label>
                                    <Input
                                        placeholder="Describe when to use this template..."
                                        value={tplDesc}
                                        onChange={(e) => setTplDesc(e.target.value)}
                                        className="mt-1 rounded-xl text-xs"
                                    />
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={() => setShowNewTemplateModal(false)}
                                        className="rounded-xl"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={savingCustomTpl}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 px-6"
                                    >
                                        {savingCustomTpl ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="w-4 h-4" />
                                        )}
                                        Create Template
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
