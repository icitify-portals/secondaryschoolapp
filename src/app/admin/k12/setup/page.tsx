"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
    getK12OpsBootstrap,
    listK12Subjects,
    createOrUpdateK12Subject,
    deleteK12Subject,
    listK12Students,
    createK12Student,
    listK12Teachers,
    createK12Teacher,
    assignTeacherRoles,
    removeClassTeacherAssignment,
    removeSubjectTeacherAssignment,
} from "@/actions/k12-school-ops";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    BookOpen,
    Users,
    UserPlus,
    GraduationCap,
    Building2,
    Plus,
    Trash2,
    Search,
    Loader2,
    CheckCircle2,
    Link2,
    Pencil,
    ClipboardCheck,
    FileSpreadsheet,
    Upload,
    Layers,
    X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import K12CsvManager from "@/components/admin/K12CsvManager";
import SubjectGroupManager from "@/components/admin/SubjectGroupManager";

export default function K12SchoolSetupPage() {
    const [loading, setLoading] = useState(true);
    const [units, setUnits] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);
    const [selectedUnitId, setSelectedUnitId] = useState<number>(0); // 0 = All branches
    const [selectedSessionId, setSelectedSessionId] = useState<number>(0);

    // Data lists
    const [subjects, setSubjects] = useState<any[]>([]);
    const [branchSubjectIds, setBranchSubjectIds] = useState<number[]>([]);
    const [studentsList, setStudentsList] = useState<any[]>([]);
    const [teachersList, setTeachersList] = useState<any[]>([]);

    // Search filters
    const [subjectSearch, setSubjectSearch] = useState("");
    const [studentSearch, setStudentSearch] = useState("");
    const [studentGroupFilter, setStudentGroupFilter] = useState<number>(0);
    const [teacherSearch, setTeacherSearch] = useState("");

    // Subject form
    const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
    const [subName, setSubName] = useState("");
    const [subCode, setSubCode] = useState("");
    const [subDesc, setSubDesc] = useState("");
    const [subPractical, setSubPractical] = useState(false);
    const [subUnitIds, setSubUnitIds] = useState<number[]>([]);
    const [savingSubject, setSavingSubject] = useState(false);

    // Student form
    const [stuFirst, setStuFirst] = useState("");
    const [stuLast, setStuLast] = useState("");
    const [stuOther, setStuOther] = useState("");
    const [stuEmail, setStuEmail] = useState("");
    const [stuAdmNo, setStuAdmNo] = useState("");
    const [stuUnitId, setStuUnitId] = useState<number>(0);
    const [stuGroupId, setStuGroupId] = useState<number>(0);
    const [stuGender, setStuGender] = useState("Male");
    const [stuDob, setStuDob] = useState("");
    const [stuGuardianName, setStuGuardianName] = useState("");
    const [stuGuardianPhone, setStuGuardianPhone] = useState("");
    const [stuGuardianEmail, setStuGuardianEmail] = useState("");
    const [stuPassword, setStuPassword] = useState("student123");
    const [savingStudent, setSavingStudent] = useState(false);

    // Teacher form
    const [tchName, setTchName] = useState("");
    const [tchEmail, setTchEmail] = useState("");
    const [tchStaffId, setTchStaffId] = useState("");
    const [tchUnitId, setTchUnitId] = useState<number>(0);
    const [tchTitle, setTchTitle] = useState("Class & Subject Teacher");
    const [tchExpertise, setTchExpertise] = useState("");
    const [tchQualification, setTchQualification] = useState("");
    const [tchGender, setTchGender] = useState("Female");
    const [tchPassword, setTchPassword] = useState("teacher123");
    const [savingTeacher, setSavingTeacher] = useState(false);

    // Teacher Assignment form
    const [asgTeacherId, setAsgTeacherId] = useState<number>(0);
    const [asgMode, setAsgMode] = useState<"subject" | "class" | "both">("both");
    const [asgClassGroupIds, setAsgClassGroupIds] = useState<number[]>([]);
    const [asgClassRole, setAsgClassRole] = useState<"class_teacher" | "assistant_class_teacher">("class_teacher");
    const [asgSubjectCourseId, setAsgSubjectCourseId] = useState<number>(0);
    const [asgSubjectGroupId, setAsgSubjectGroupId] = useState<number>(0);
    const [asgSubjectPairs, setAsgSubjectPairs] = useState<Array<{ courseId: number; groupId: number }>>([]);
    const [savingAssignment, setSavingAssignment] = useState(false);

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        if (!loading) {
            refreshData();
        }
    }, [selectedUnitId, selectedSessionId, studentGroupFilter]);

    const init = async () => {
        setLoading(true);
        const boot = await getK12OpsBootstrap();
        if (boot.success) {
            const uList = boot.units || [];
            const gList = boot.groups || [];
            const sList = boot.sessions || [];
            setUnits(uList);
            setGroups(gList);
            setSessions(sList);
            if (boot.activeSession) setSelectedSessionId(boot.activeSession.id);
            if (uList.length > 0) {
                setStuUnitId(uList[0].id);
                setTchUnitId(uList[0].id);
                setSubUnitIds([uList[0].id]);
                const firstGrp = gList.find((g: any) => g.unitId === uList[0].id);
                if (firstGrp) setStuGroupId(firstGrp.id);
            }
            await refreshData(0, boot.activeSession?.id || 0, 0);
        }
        setLoading(false);
    };

    const refreshData = async (
        unitOverride?: number,
        sessionOverride?: number,
        groupOverride?: number
    ) => {
        const uId = unitOverride !== undefined ? unitOverride : selectedUnitId;
        const sId = sessionOverride !== undefined ? sessionOverride : selectedSessionId;
        const gId = groupOverride !== undefined ? groupOverride : studentGroupFilter;

        const [subRes, stuRes, tchRes] = await Promise.all([
            listK12Subjects(uId || undefined),
            listK12Students(uId || undefined, gId || undefined),
            listK12Teachers(uId || undefined, sId || undefined),
        ]);
        if (subRes.success) {
            setSubjects(subRes.subjects);
            setBranchSubjectIds(subRes.branchSubjectIds);
        }
        if (stuRes.success) setStudentsList(stuRes.students);
        if (tchRes.success) setTeachersList(tchRes.teachers);
    };

    const groupsForSelectedUnit = useMemo(() => {
        if (!selectedUnitId) return groups;
        return groups.filter((g) => g.unitId === selectedUnitId);
    }, [groups, selectedUnitId]);

    const groupsForStudentForm = useMemo(() => {
        if (!stuUnitId) return groups;
        return groups.filter((g) => g.unitId === stuUnitId);
    }, [groups, stuUnitId]);

    // --- Handlers ---
    const handleSaveSubject = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingSubject(true);
        const res = await createOrUpdateK12Subject({
            id: editingSubjectId || undefined,
            name: subName,
            code: subCode,
            description: subDesc,
            isPractical: subPractical,
            attachToUnitIds: subUnitIds,
        });
        if (res.success) {
            toast.success(editingSubjectId ? "Subject updated" : "Subject added successfully");
            setEditingSubjectId(null);
            setSubName("");
            setSubCode("");
            setSubDesc("");
            setSubPractical(false);
            await refreshData();
        } else {
            toast.error(res.error || "Failed to save subject");
        }
        setSavingSubject(false);
    };

    const handleDeleteSubject = async (id: number, name: string) => {
        if (!confirm(`Delete subject "${name}"?`)) return;
        const res = await deleteK12Subject(id);
        if (res.success) {
            toast.success("Subject deleted");
            await refreshData();
        } else {
            toast.error(res.error || "Could not delete subject");
        }
    };

    const handleAddStudent = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingStudent(true);
        const res = await createK12Student({
            firstName: stuFirst,
            lastName: stuLast,
            otherNames: stuOther,
            email: stuEmail || undefined,
            password: stuPassword,
            admissionNumber: stuAdmNo || undefined,
            unitId: stuUnitId,
            groupId: stuGroupId,
            gender: stuGender,
            dob: stuDob || undefined,
            guardianName: stuGuardianName,
            guardianPhone: stuGuardianPhone,
            guardianEmail: stuGuardianEmail,
        });
        if (res.success) {
            toast.success(`Student added! Adm No: ${res.admissionNumber}`);
            setStuFirst("");
            setStuLast("");
            setStuOther("");
            setStuEmail("");
            setStuAdmNo("");
            setStuDob("");
            setStuGuardianName("");
            setStuGuardianPhone("");
            setStuGuardianEmail("");
            await refreshData();
        } else {
            toast.error(res.error || "Failed to add student");
        }
        setSavingStudent(false);
    };

    const handleAddTeacher = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingTeacher(true);
        const res = await createK12Teacher({
            name: tchName,
            email: tchEmail,
            password: tchPassword,
            staffId: tchStaffId || undefined,
            unitId: tchUnitId,
            jobTitle: tchTitle,
            expertise: tchExpertise,
            qualification: tchQualification,
            gender: tchGender,
        });
        if (res.success) {
            toast.success(`Teacher added! Staff ID: ${res.staffId}`);
            setTchName("");
            setTchEmail("");
            setTchStaffId("");
            setTchExpertise("");
            setTchQualification("");
            await refreshData();
        } else {
            toast.error(res.error || "Failed to add teacher");
        }
        setSavingTeacher(false);
    };

    const addSubjectPair = () => {
        if (!asgSubjectCourseId || !asgSubjectGroupId) {
            return toast.error("Select both a Subject and a Class Arm");
        }
        const exists = asgSubjectPairs.some(
            (p) => p.courseId === asgSubjectCourseId && p.groupId === asgSubjectGroupId
        );
        if (exists) return toast.info("That Subject + Class pair is already in the list");
        setAsgSubjectPairs([
            ...asgSubjectPairs,
            { courseId: asgSubjectCourseId, groupId: asgSubjectGroupId },
        ]);
    };

    const handleAssignTeacher = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!asgTeacherId) return toast.error("Select a teacher");
        if (!selectedSessionId) return toast.error("Select an academic session");
        if ((asgMode === "class" || asgMode === "both") && asgClassGroupIds.length === 0) {
            return toast.error("Select at least one Class Arm for Class Teacher role");
        }
        if ((asgMode === "subject" || asgMode === "both") && asgSubjectPairs.length === 0) {
            return toast.error("Add at least one Subject + Class pair for Subject Teacher role");
        }

        setSavingAssignment(true);
        const res = await assignTeacherRoles({
            staffProfileId: asgTeacherId,
            sessionId: selectedSessionId,
            mode: asgMode,
            classGroupIds: asgClassGroupIds,
            classRole: asgClassRole,
            subjectPairs: asgSubjectPairs,
        });
        if (res.success) {
            toast.success(
                `Assigned! Class roles: ${res.classCount || 0}, Subject roles: ${res.subjectCount || 0}`
            );
            setAsgClassGroupIds([]);
            setAsgSubjectPairs([]);
            await refreshData();
        } else {
            toast.error(res.error || "Failed to assign teacher");
        }
        setSavingAssignment(false);
    };

    const filteredSubjects = subjects.filter(
        (s) =>
            s.name.toLowerCase().includes(subjectSearch.toLowerCase()) ||
            s.code.toLowerCase().includes(subjectSearch.toLowerCase())
    );
    const filteredStudents = studentsList.filter(
        (s) =>
            (s.name || "").toLowerCase().includes(studentSearch.toLowerCase()) ||
            (s.admissionNumber || "").toLowerCase().includes(studentSearch.toLowerCase())
    );
    const filteredTeachers = teachersList.filter(
        (t) =>
            (t.name || "").toLowerCase().includes(teacherSearch.toLowerCase()) ||
            (t.staffId || "").toLowerCase().includes(teacherSearch.toLowerCase()) ||
            (t.email || "").toLowerCase().includes(teacherSearch.toLowerCase())
    );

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
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-200">
                        <GraduationCap className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            School Operations Hub (Subjects, Students &amp; Teachers)
                        </h1>
                        <p className="text-sm text-slate-500 font-medium">
                            Manage subjects, register students &amp; teachers across branches, and assign Subject Teachers or Class Teachers.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                        <Building2 className="w-4 h-4 text-indigo-600" />
                        <select
                            value={selectedUnitId}
                            onChange={(e) => {
                                setSelectedUnitId(Number(e.target.value));
                                setStudentGroupFilter(0);
                            }}
                            className="bg-transparent text-xs font-bold text-slate-800 outline-none"
                        >
                            <option value={0}>All Branches</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} ({u.type})
                                </option>
                            ))}
                        </select>
                    </div>

                    <Link href="/admin/e-attendance">
                        <Button variant="outline" className="rounded-xl text-xs font-bold gap-2 bg-white border-blue-200 text-blue-800 hover:bg-blue-50">
                            E-Attendance Hub
                        </Button>
                    </Link>

                    <Link href="/admin/k12/reports">
                        <Button className="rounded-xl text-xs font-bold gap-2 bg-blue-700 hover:bg-blue-800 text-white">
                            <FileSpreadsheet className="w-4 h-4" />
                            Collated Report Cards
                        </Button>
                    </Link>

                    <Link href="/admin/academic/report-templates">
                        <Button variant="outline" className="rounded-xl text-xs font-bold gap-2 bg-white">
                            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                            Report Templates
                        </Button>
                    </Link>

                    <Link href="/staff/class-dossier">
                        <Button className="rounded-xl text-xs font-bold gap-2 bg-slate-900 hover:bg-slate-800 text-white">
                            <ClipboardCheck className="w-4 h-4" />
                            Class Teacher Dossier
                        </Button>
                    </Link>
                </div>
            </div>

            <Tabs defaultValue="subjects" className="space-y-6">
                <TabsList className="bg-white p-1.5 rounded-2xl border border-slate-200 h-auto flex flex-wrap gap-2">
                    <TabsTrigger value="subjects" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <BookOpen className="w-4 h-4" />
                        Subjects ({subjects.length})
                    </TabsTrigger>
                    <TabsTrigger value="subject-groups" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Layers className="w-4 h-4" />
                        Subject Grouping
                    </TabsTrigger>
                    <TabsTrigger value="students" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Users className="w-4 h-4" />
                        Students ({studentsList.length})
                    </TabsTrigger>
                    <TabsTrigger value="teachers" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <UserPlus className="w-4 h-4" />
                        Teachers ({teachersList.length})
                    </TabsTrigger>
                    <TabsTrigger value="assign" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Link2 className="w-4 h-4" />
                        Assign Teachers (Subject / Class / Both)
                    </TabsTrigger>
                    <TabsTrigger value="csv" className="rounded-xl px-5 py-2.5 font-bold gap-2">
                        <Upload className="w-4 h-4" />
                        CSV Upload &amp; Download
                    </TabsTrigger>
                </TabsList>

                {/* ================= TAB 1: SUBJECTS ================= */}
                <TabsContent value="subjects" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <Card className="lg:col-span-4 rounded-2xl border-slate-200 h-fit">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">
                                {editingSubjectId ? "Edit Subject" : "Add New Subject"}
                            </CardTitle>
                            <CardDescription>
                                Create a subject and link it to Nursery, Primary, Secondary, or custom branches.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveSubject} className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Subject Name *</label>
                                    <Input
                                        required
                                        placeholder="e.g. Elementary Science, Mathematics"
                                        value={subName}
                                        onChange={(e) => setSubName(e.target.value)}
                                        className="mt-1 rounded-xl"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Subject Code *</label>
                                    <Input
                                        required
                                        placeholder="e.g. MTH-JSS, ENG-PRY"
                                        value={subCode}
                                        onChange={(e) => setSubCode(e.target.value.toUpperCase())}
                                        className="mt-1 rounded-xl uppercase font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Description</label>
                                    <Input
                                        placeholder="Optional curriculum summary"
                                        value={subDesc}
                                        onChange={(e) => setSubDesc(e.target.value)}
                                        className="mt-1 rounded-xl"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[11px] font-bold uppercase text-slate-500 block">
                                        Attach to Branches
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                        {units.map((u) => {
                                            const active = subUnitIds.includes(u.id);
                                            return (
                                                <button
                                                    key={u.id}
                                                    type="button"
                                                    onClick={() =>
                                                        setSubUnitIds(
                                                            active
                                                                ? subUnitIds.filter((id) => id !== u.id)
                                                                : [...subUnitIds, u.id]
                                                        )
                                                    }
                                                    className={cn(
                                                        "px-3 py-1.5 rounded-xl text-xs font-bold border transition-all",
                                                        active
                                                            ? "bg-indigo-600 text-white border-indigo-600"
                                                            : "bg-white text-slate-600 border-slate-200"
                                                    )}
                                                >
                                                    {u.name}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={subPractical}
                                        onChange={(e) => setSubPractical(e.target.checked)}
                                        className="w-4 h-4 accent-indigo-600"
                                    />
                                    Includes Practical / Lab Component
                                </label>

                                <div className="flex gap-2 pt-2">
                                    {editingSubjectId && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                setEditingSubjectId(null);
                                                setSubName("");
                                                setSubCode("");
                                                setSubDesc("");
                                            }}
                                            className="rounded-xl"
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                    <Button
                                        type="submit"
                                        disabled={savingSubject}
                                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2"
                                    >
                                        {savingSubject ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                                        {editingSubjectId ? "Update Subject" : "Add Subject"}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-8 rounded-2xl border-slate-200">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-lg font-black">Subject Directory</CardTitle>
                                <CardDescription>
                                    {selectedUnitId
                                        ? `Highlighting ${branchSubjectIds.length} subjects attached to selected branch`
                                        : "All configured curriculum subjects"}
                                </CardDescription>
                            </div>
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    placeholder="Search subjects..."
                                    value={subjectSearch}
                                    onChange={(e) => setSubjectSearch(e.target.value)}
                                    className="pl-9 w-60 rounded-xl"
                                />
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto max-h-[580px] overflow-y-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-y border-slate-200 text-[11px] font-black uppercase text-slate-500 sticky top-0">
                                    <tr>
                                        <th className="px-4 py-3">Subject</th>
                                        <th className="px-4 py-3">Code</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredSubjects.slice(0, 120).map((s) => {
                                        const inBranch = branchSubjectIds.includes(s.id);
                                        return (
                                            <tr key={s.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5">
                                                    <div className="font-bold text-slate-900">{s.name}</div>
                                                    {s.description && (
                                                        <div className="text-[11px] text-slate-400 truncate max-w-xs">
                                                            {s.description}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 font-mono text-xs font-bold text-indigo-700">
                                                    {s.code}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    {inBranch ? (
                                                        <Badge className="bg-emerald-100 text-emerald-700 border-none text-[10px]">
                                                            In Branch Curriculum
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="text-[10px] text-slate-500">
                                                            Available
                                                        </Badge>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right space-x-1">
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        onClick={() => {
                                                            setEditingSubjectId(s.id);
                                                            setSubName(s.name);
                                                            setSubCode(s.code);
                                                            setSubDesc(s.description || "");
                                                            setSubPractical(Boolean(s.isPractical));
                                                        }}
                                                    >
                                                        <Pencil className="w-4 h-4 text-slate-500" />
                                                    </Button>
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        onClick={() => handleDeleteSubject(s.id, s.name)}
                                                    >
                                                        <Trash2 className="w-4 h-4 text-rose-500" />
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 2: STUDENTS ================= */}
                <TabsContent value="students" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <Card className="lg:col-span-4 rounded-2xl border-slate-200 h-fit">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">Register New Student / Pupil</CardTitle>
                            <CardDescription>
                                Enroll a learner into a specific Branch &amp; Class Arm.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleAddStudent} className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">First Name *</label>
                                        <Input required value={stuFirst} onChange={(e) => setStuFirst(e.target.value)} className="mt-1 rounded-xl" />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Last Name *</label>
                                        <Input required value={stuLast} onChange={(e) => setStuLast(e.target.value)} className="mt-1 rounded-xl" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Branch *</label>
                                        <select
                                            required
                                            value={stuUnitId}
                                            onChange={(e) => {
                                                const uId = Number(e.target.value);
                                                setStuUnitId(uId);
                                                const firstG = groups.find((g) => g.unitId === uId);
                                                setStuGroupId(firstG ? firstG.id : 0);
                                            }}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            {units.map((u) => (
                                                <option key={u.id} value={u.id}>
                                                    {u.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Class Arm *</label>
                                        <select
                                            required
                                            value={stuGroupId}
                                            onChange={(e) => setStuGroupId(Number(e.target.value))}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            <option value={0}>Select Class</option>
                                            {groupsForStudentForm.map((g) => (
                                                <option key={g.id} value={g.id}>
                                                    {g.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Gender</label>
                                        <select
                                            value={stuGender}
                                            onChange={(e) => setStuGender(e.target.value)}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            <option value="Male">Male</option>
                                            <option value="Female">Female</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Date of Birth</label>
                                        <Input type="date" value={stuDob} onChange={(e) => setStuDob(e.target.value)} className="mt-1 rounded-xl" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Admission No (Auto)</label>
                                        <Input placeholder="Auto-generated" value={stuAdmNo} onChange={(e) => setStuAdmNo(e.target.value)} className="mt-1 rounded-xl font-mono text-xs" />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Portal Password</label>
                                        <Input value={stuPassword} onChange={(e) => setStuPassword(e.target.value)} className="mt-1 rounded-xl text-xs" />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Email (Optional — Auto if blank)</label>
                                    <Input type="email" placeholder="student@school.com" value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} className="mt-1 rounded-xl" />
                                </div>
                                <div className="border-t border-slate-200 pt-3 space-y-2">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                        Parent / Guardian Information
                                    </p>
                                    <Input placeholder="Parent / Guardian Full Name" value={stuGuardianName} onChange={(e) => setStuGuardianName(e.target.value)} className="rounded-xl" />
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input placeholder="Guardian Phone" value={stuGuardianPhone} onChange={(e) => setStuGuardianPhone(e.target.value)} className="rounded-xl" />
                                        <Input placeholder="Guardian Email" value={stuGuardianEmail} onChange={(e) => setStuGuardianEmail(e.target.value)} className="rounded-xl" />
                                    </div>
                                </div>
                                <Button
                                    type="submit"
                                    disabled={savingStudent}
                                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 mt-2"
                                >
                                    {savingStudent ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                    Register Student
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-8 rounded-2xl border-slate-200">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-lg font-black">Students Roster</CardTitle>
                                <CardDescription>Filter by class arm or search by name / admission number.</CardDescription>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <select
                                    value={studentGroupFilter}
                                    onChange={(e) => setStudentGroupFilter(Number(e.target.value))}
                                    className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                >
                                    <option value={0}>All Class Arms</option>
                                    {groupsForSelectedUnit.map((g) => (
                                        <option key={g.id} value={g.id}>
                                            {g.name}
                                        </option>
                                    ))}
                                </select>
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <Input
                                        placeholder="Search students..."
                                        value={studentSearch}
                                        onChange={(e) => setStudentSearch(e.target.value)}
                                        className="pl-9 w-52 rounded-xl"
                                    />
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto max-h-[580px] overflow-y-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-y border-slate-200 text-[11px] font-black uppercase text-slate-500 sticky top-0">
                                    <tr>
                                        <th className="px-4 py-3">Student</th>
                                        <th className="px-4 py-3">Admission No</th>
                                        <th className="px-4 py-3">Branch / Class</th>
                                        <th className="px-4 py-3">Guardian</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredStudents.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                                                No students found. Add your first student using the form on the left.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredStudents.map((s) => (
                                            <tr key={s.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5">
                                                    <div className="font-bold text-slate-900">{s.name}</div>
                                                    <div className="text-[11px] text-slate-400">{s.email}</div>
                                                </td>
                                                <td className="px-4 py-2.5 font-mono text-xs font-bold text-indigo-700">
                                                    {s.admissionNumber || s.matricNumber || "—"}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="text-xs font-bold text-slate-800">{s.groupName || "Unassigned"}</div>
                                                    <div className="text-[11px] text-slate-400">{s.unitName || "—"}</div>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-slate-600">
                                                    <div className="font-semibold">{s.guardianName || "—"}</div>
                                                    <div className="text-[11px] text-slate-400">{s.guardianPhone || ""}</div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 3: TEACHERS ================= */}
                <TabsContent value="teachers" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <Card className="lg:col-span-4 rounded-2xl border-slate-200 h-fit">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">Add New Teacher</CardTitle>
                            <CardDescription>
                                Register a teacher and assign them to a school branch.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleAddTeacher} className="space-y-3">
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Full Name *</label>
                                    <Input required placeholder="e.g. Mrs. Adebayo Folake" value={tchName} onChange={(e) => setTchName(e.target.value)} className="mt-1 rounded-xl" />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Email *</label>
                                    <Input required type="email" placeholder="teacher@school.com" value={tchEmail} onChange={(e) => setTchEmail(e.target.value)} className="mt-1 rounded-xl" />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Branch *</label>
                                        <select
                                            required
                                            value={tchUnitId}
                                            onChange={(e) => setTchUnitId(Number(e.target.value))}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            {units.map((u) => (
                                                <option key={u.id} value={u.id}>
                                                    {u.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Staff ID (Auto)</label>
                                        <Input placeholder="Auto-generated" value={tchStaffId} onChange={(e) => setTchStaffId(e.target.value)} className="mt-1 rounded-xl font-mono text-xs" />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Role / Title</label>
                                        <Input value={tchTitle} onChange={(e) => setTchTitle(e.target.value)} className="mt-1 rounded-xl text-xs" />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Gender</label>
                                        <select
                                            value={tchGender}
                                            onChange={(e) => setTchGender(e.target.value)}
                                            className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                        >
                                            <option value="Female">Female</option>
                                            <option value="Male">Male</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Specialization</label>
                                        <Input placeholder="e.g. Mathematics" value={tchExpertise} onChange={(e) => setTchExpertise(e.target.value)} className="mt-1 rounded-xl text-xs" />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold uppercase text-slate-500">Qualification</label>
                                        <Input placeholder="e.g. B.Ed, NCE" value={tchQualification} onChange={(e) => setTchQualification(e.target.value)} className="mt-1 rounded-xl text-xs" />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Default Password</label>
                                    <Input value={tchPassword} onChange={(e) => setTchPassword(e.target.value)} className="mt-1 rounded-xl text-xs" />
                                </div>
                                <Button
                                    type="submit"
                                    disabled={savingTeacher}
                                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2 mt-2"
                                >
                                    {savingTeacher ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                    Add Teacher
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-8 rounded-2xl border-slate-200">
                        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-lg font-black">Teachers Directory</CardTitle>
                                <CardDescription>Shows each teacher&apos;s Class Teacher &amp; Subject Teacher roles.</CardDescription>
                            </div>
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    placeholder="Search teachers..."
                                    value={teacherSearch}
                                    onChange={(e) => setTeacherSearch(e.target.value)}
                                    className="pl-9 w-60 rounded-xl"
                                />
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto max-h-[580px] overflow-y-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-y border-slate-200 text-[11px] font-black uppercase text-slate-500 sticky top-0">
                                    <tr>
                                        <th className="px-4 py-3">Teacher</th>
                                        <th className="px-4 py-3">Branch</th>
                                        <th className="px-4 py-3">Role Type</th>
                                        <th className="px-4 py-3">Assignments</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredTeachers.map((t) => {
                                        const isClass = (t.classAssignments?.length || 0) > 0;
                                        const isSub = (t.subjectAssignments?.length || 0) > 0;
                                        const roleLabel =
                                            isClass && isSub
                                                ? "Class & Subject Teacher"
                                                : isClass
                                                ? "Class Teacher"
                                                : isSub
                                                ? "Subject Teacher"
                                                : "Unassigned";
                                        return (
                                            <tr key={t.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5">
                                                    <div className="font-bold text-slate-900">{t.name}</div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {t.staffId} • {t.email}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs font-semibold text-slate-700">
                                                    {t.unitName || "—"}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        className={cn(
                                                            "text-[10px] border-none",
                                                            isClass && isSub
                                                                ? "bg-purple-100 text-purple-700"
                                                                : isClass
                                                                ? "bg-emerald-100 text-emerald-700"
                                                                : isSub
                                                                ? "bg-blue-100 text-blue-700"
                                                                : "bg-slate-100 text-slate-500"
                                                        )}
                                                    >
                                                        {roleLabel}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs space-y-1">
                                                    {t.classAssignments?.map((c: any) => (
                                                        <div key={`c-${c.id}`} className="inline-flex items-center gap-1 mr-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold text-[10px]">
                                                            Class: {c.groupName}
                                                        </div>
                                                    ))}
                                                    {t.subjectAssignments?.map((s: any) => (
                                                        <div key={`s-${s.id}`} className="inline-flex items-center gap-1 mr-1.5 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold text-[10px]">
                                                            {s.courseCode} ({s.groupName})
                                                        </div>
                                                    ))}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 4: ASSIGN TEACHERS ================= */}
                <TabsContent value="assign" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <Card className="lg:col-span-5 rounded-2xl border-slate-200 h-fit">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">
                                Assign Teacher to Subjects / Classes
                            </CardTitle>
                            <CardDescription>
                                Assign a teacher as a <strong>Subject Teacher</strong>, <strong>Class Teacher</strong> (can enter report card comments, psychomotor &amp; sports ratings), or <strong>Both</strong>.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleAssignTeacher} className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Select Teacher *</label>
                                    <select
                                        required
                                        value={asgTeacherId}
                                        onChange={(e) => setAsgTeacherId(Number(e.target.value))}
                                        className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                    >
                                        <option value={0}>Choose a teacher...</option>
                                        {teachersList.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.name} ({t.staffId})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500">Academic Session</label>
                                    <select
                                        value={selectedSessionId}
                                        onChange={(e) => setSelectedSessionId(Number(e.target.value))}
                                        className="mt-1 w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                    >
                                        {sessions.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} {s.isCurrent ? "(Active)" : ""}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[11px] font-bold uppercase text-slate-500 block mb-2">
                                        Assignment Role *
                                    </label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(
                                            [
                                                { id: "subject", label: "Subject Teacher" },
                                                { id: "class", label: "Class Teacher" },
                                                { id: "both", label: "Both Roles" },
                                            ] as const
                                        ).map((m) => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => setAsgMode(m.id)}
                                                className={cn(
                                                    "py-2.5 px-3 rounded-xl text-xs font-black border transition-all",
                                                    asgMode === m.id
                                                        ? "bg-indigo-600 text-white border-indigo-600 shadow"
                                                        : "bg-slate-50 text-slate-600 border-slate-200"
                                                )}
                                            >
                                                {m.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {(asgMode === "class" || asgMode === "both") && (
                                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label className="text-[11px] font-black uppercase text-emerald-800 block">
                                                Class Teacher Assignment (Select Class Arm)
                                            </label>
                                            <div className="flex items-center gap-1.5 bg-white p-1 rounded-lg border border-emerald-200">
                                                <button
                                                    type="button"
                                                    onClick={() => setAsgClassRole("class_teacher")}
                                                    className={cn(
                                                        "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all",
                                                        asgClassRole === "class_teacher"
                                                            ? "bg-emerald-600 text-white"
                                                            : "text-slate-600 hover:bg-slate-100"
                                                    )}
                                                >
                                                    Class Teacher
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setAsgClassRole("assistant_class_teacher")}
                                                    className={cn(
                                                        "px-2.5 py-1 rounded-md text-[11px] font-bold transition-all",
                                                        asgClassRole === "assistant_class_teacher"
                                                            ? "bg-amber-600 text-white"
                                                            : "text-slate-600 hover:bg-slate-100"
                                                    )}
                                                >
                                                    Assistant Class Teacher
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                                            {groupsForSelectedUnit.map((g) => {
                                                const active = asgClassGroupIds.includes(g.id);
                                                return (
                                                    <button
                                                        key={g.id}
                                                        type="button"
                                                        onClick={() =>
                                                            setAsgClassGroupIds(
                                                                active
                                                                    ? asgClassGroupIds.filter((id) => id !== g.id)
                                                                    : [...asgClassGroupIds, g.id]
                                                            )
                                                        }
                                                        className={cn(
                                                            "px-2.5 py-1 rounded-lg text-xs font-bold border",
                                                            active
                                                                ? "bg-emerald-600 text-white border-emerald-600"
                                                                : "bg-white text-slate-700 border-emerald-200"
                                                        )}
                                                    >
                                                        {g.name}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {(asgMode === "subject" || asgMode === "both") && (
                                    <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                                        <label className="text-[11px] font-black uppercase text-blue-800 block">
                                            Subject Teacher Assignment (Subject + Class Arm)
                                        </label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <select
                                                value={asgSubjectCourseId}
                                                onChange={(e) => setAsgSubjectCourseId(Number(e.target.value))}
                                                className="h-9 rounded-lg border border-blue-200 px-2 text-xs font-bold bg-white"
                                            >
                                                <option value={0}>Select Subject...</option>
                                                {subjects.map((s) => (
                                                    <option key={s.id} value={s.id}>
                                                        {s.name} ({s.code})
                                                    </option>
                                                ))}
                                            </select>
                                            <select
                                                value={asgSubjectGroupId}
                                                onChange={(e) => setAsgSubjectGroupId(Number(e.target.value))}
                                                className="h-9 rounded-lg border border-blue-200 px-2 text-xs font-bold bg-white"
                                            >
                                                <option value={0}>Select Class Arm...</option>
                                                {groupsForSelectedUnit.map((g) => (
                                                    <option key={g.id} value={g.id}>
                                                        {g.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={addSubjectPair}
                                            className="w-full bg-white border-blue-300 text-blue-700 font-bold text-xs rounded-lg"
                                        >
                                            <Plus className="w-3.5 h-3.5 mr-1" /> Add Subject + Class Pair
                                        </Button>

                                        {asgSubjectPairs.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {asgSubjectPairs.map((pair, idx) => {
                                                    const sub = subjects.find((s) => s.id === pair.courseId);
                                                    const grp = groups.find((g) => g.id === pair.groupId);
                                                    return (
                                                        <span
                                                            key={idx}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold"
                                                        >
                                                            {sub?.name} — {grp?.name}
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setAsgSubjectPairs(asgSubjectPairs.filter((_, i) => i !== idx))
                                                                }
                                                            >
                                                                <X className="w-3 h-3" />
                                                            </button>
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <Button
                                    type="submit"
                                    disabled={savingAssignment}
                                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2"
                                >
                                    {savingAssignment ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="w-4 h-4" />
                                    )}
                                    Save Teacher Assignment
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-7 rounded-2xl border-slate-200">
                        <CardHeader>
                            <CardTitle className="text-lg font-black">Active Teacher Assignments</CardTitle>
                            <CardDescription>
                                Remove any class or subject assignment with one click.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3 max-h-[600px] overflow-y-auto">
                            {teachersList
                                .filter(
                                    (t) =>
                                        (t.classAssignments?.length || 0) > 0 ||
                                        (t.subjectAssignments?.length || 0) > 0
                                )
                                .map((t) => (
                                    <div
                                        key={t.id}
                                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <span className="font-black text-slate-900">{t.name}</span>
                                                <span className="ml-2 text-xs font-mono text-slate-400">
                                                    {t.staffId}
                                                </span>
                                            </div>
                                            <Badge variant="outline" className="text-[10px]">
                                                {t.unitName || "Branch"}
                                            </Badge>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            {t.classAssignments?.map((c: any) => (
                                                <span
                                                    key={`ca-${c.id}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold"
                                                >
                                                    Class Teacher: {c.groupName}
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            await removeClassTeacherAssignment(c.id);
                                                            toast.success("Class teacher assignment removed");
                                                            refreshData();
                                                        }}
                                                        className="hover:text-rose-600"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </span>
                                            ))}

                                            {t.subjectAssignments?.map((s: any) => (
                                                <span
                                                    key={`sa-${s.id}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-100 text-blue-800 text-xs font-bold"
                                                >
                                                    Subject: {s.courseName} ({s.groupName})
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            await removeSubjectTeacherAssignment(s.id);
                                                            toast.success("Subject assignment removed");
                                                            refreshData();
                                                        }}
                                                        className="hover:text-rose-600"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ))}

                            {teachersList.every(
                                (t) =>
                                    (t.classAssignments?.length || 0) === 0 &&
                                    (t.subjectAssignments?.length || 0) === 0
                            ) && (
                                <div className="py-12 text-center text-slate-400 text-sm">
                                    No teacher assignments yet for this session. Use the form on the left to assign Subject Teachers or Class Teachers.
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ================= TAB 5: CSV UPLOAD & DOWNLOAD ================= */}
                <TabsContent value="csv" className="space-y-6">
                    <K12CsvManager
                        selectedUnitId={selectedUnitId || undefined}
                        selectedGroupId={studentGroupFilter || undefined}
                        onImported={() => refreshData()}
                    />
                </TabsContent>

                {/* ================= TAB 6: SUBJECT GROUPING (CUMULATED TO 100%) ================= */}
                <TabsContent value="subject-groups" className="space-y-6">
                    <SubjectGroupManager
                        units={units}
                        sessionId={selectedSessionId}
                        selectedUnitId={selectedUnitId || undefined}
                        onChanged={() => refreshData()}
                    />
                </TabsContent>
            </Tabs>
        </div>
    );
}
