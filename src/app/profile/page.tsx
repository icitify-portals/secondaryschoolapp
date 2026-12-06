"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    User,
    Shield,
    HeartPulse,
    Phone,
    Mail,
    MapPin,
    Briefcase,
    MessageSquare,
    Loader2,
    Save,
    CheckCircle2,
    AlertCircle,
    Info,
    GraduationCap,
    Camera,
    ShieldCheck,
    Fingerprint,
    Bell,
    FileText,
    Lock
} from "lucide-react";
import { updateStudentProfile, updateStaffProfile, getLoggedUserProfile, uploadProfileImage, uploadSignatureImage, updateUserEmail, updateMissingStudentBiodata } from "@/actions/student-profile";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { verifyNin } from "@/actions/nin-actions";
import { IdentityCard } from "@/components/IdentityCard";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PushSubscriptionToggle } from "@/components/notifications/PushSubscriptionToggle";
import TwoFactorSettings from "./TwoFactorSettings";
import { LoginCredentialsCard } from "@/components/profile/LoginCredentialsCard";

export default function ProfilePage() {
    const { data: session } = useSession();
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [profile, setProfile] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<"personal" | "guardian" | "kin" | "health" | "notifications" | "security">("personal");
    const [ninInput, setNinInput] = useState("");
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [newEmailInput, setNewEmailInput] = useState("");
    const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);

    async function handleUpdateEmail(e: React.FormEvent) {
        e.preventDefault();
        if (!newEmailInput.trim()) return;
        setIsUpdatingEmail(true);
        const res = await updateUserEmail(newEmailInput);
        setIsUpdatingEmail(false);
        if (res.success) {
            toast.success(res.message);
            setProfile((prev: any) => ({
                ...prev,
                user: { ...prev.user, email: newEmailInput.trim().toLowerCase() }
            }));
            setEmailModalOpen(false);
            setNewEmailInput("");
        } else {
            toast.error(res.error || "Failed to update email.");
        }
    }
    const [isVerifyingNin, setIsVerifyingNin] = useState(false);
    const [isUpdatingImage, setIsUpdatingImage] = useState(false);
    const [isUpdatingSignature, setIsUpdatingSignature] = useState(false);
    const [missingBioForm, setMissingBioForm] = useState<Record<string, string>>({});
    const [isSavingBiodata, setIsSavingBiodata] = useState(false);

    useEffect(() => {
        if (session?.user) fetchProfile();
    }, [session]);

    async function fetchProfile() {
        setLoading(true);
        const data: any = await getLoggedUserProfile();
        setProfile(data);
        if (data && !data.isStaffProfile && data.biodata) {
            setMissingBioForm({
                surname: data.biodata.surname || "",
                firstName: data.biodata.firstName || "",
                middleName: data.biodata.middleName || "",
                gender: data.biodata.gender || "",
                dob: data.biodata.dob || "",
                stateOfOrigin: data.biodata.stateOfOrigin || "",
                lga: data.biodata.lga || "",
                nin: data.biodata.nin || "",
                phone: data.biodata.phone || "",
                email: data.biodata.email || "",
                jambNumber: data.biodata.jambNumber || "",
            });
        }
        setLoading(false);
    }

    async function handleSaveMissingBiodata() {
        if (profile?.isDeadlinePassed) {
            toast.error("Profile updates are currently locked. Please contact administration.");
            return;
        }
        const captured = profile?.capturedFields || {};
        const payload: Record<string, string> = {};
        const keys = ["surname", "firstName", "middleName", "gender", "dob", "stateOfOrigin", "lga", "nin", "phone", "email", "jambNumber"];
        for (const k of keys) {
            if (!captured[k] && missingBioForm[k]?.trim()) {
                payload[k] = missingBioForm[k].trim();
            }
        }
        if (Object.keys(payload).length === 0) {
            toast.error("Please fill in at least one missing field before saving.");
            return;
        }
        setIsSavingBiodata(true);
        const res = await updateMissingStudentBiodata(payload);
        setIsSavingBiodata(false);
        if (res.success) {
            toast.success(res.message);
            await fetchProfile();
        } else {
            toast.error(res.error || "Failed to save missing biodata.");
        }
    }

    async function handleUpdate(e: React.FormEvent) {
        e.preventDefault();
        if (!session?.user) return;
        
        if (profile?.isDeadlinePassed) {
            toast.error("Profile updates are currently locked. Please contact administration.");
            return;
        }

        setIsSaving(true);

        const userId = profile.userId || parseInt((session.user as any).id);
        let res;

        if (profile.isStaffProfile) {
            const { bankName, accountNumber, maritalStatus, qualification, imageUrl } = profile;
            res = await updateStaffProfile(userId, { bankName, accountNumber, maritalStatus, qualification, imageUrl });
        } else {
            const { id, userId: uId, user, programme, enrollments, ...editableData } = profile;
            res = await updateStudentProfile(userId, editableData);
        }

        if (res.success) {
            toast.success("Profile updated successfully");
        } else {
            toast.error(res.error || "Failed to update profile");
        }
        setIsSaving(false);
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setProfile((prev: any) => ({ ...prev, [name]: value }));
    };

    async function handleVerifyNin() {
        if (!ninInput || ninInput.length !== 11) {
            toast.error("Please enter a valid 11-digit NIN");
            return;
        }

        setIsVerifyingNin(true);
        const res = await verifyNin(profile.userId || parseInt((session?.user as any).id), ninInput);
        if (res.success) {
            toast.success(res.message);
            fetchProfile(); // Refresh profile data
            setNinInput("");
        } else {
            toast.error(res.error || "Failed to verify NIN");
        }
        setIsVerifyingNin(false);
    }

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            toast.error("Please upload an image file (JPEG or PNG)");
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            toast.error("File size is too large. Maximum 2MB allowed");
            return;
        }

        setIsUpdatingImage(true);
        const formData = new FormData();
        formData.append("file", file);

        const res = await uploadProfileImage(formData);
        if (res.success && res.imageUrl) {
            toast.success(profile?.isStaffProfile ? "Profile image updated successfully!" : "Profile image uploaded and locked for ID Card generation.");
            setProfile((prev: any) => ({
                ...prev,
                imageUrl: res.imageUrl,
                isProfileLocked: !profile.isStaffProfile ? true : prev.isProfileLocked
            }));
        } else {
            toast.error(res.error || "Failed to upload image");
        }
        setIsUpdatingImage(false);
    };

    const handleSignatureChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            toast.error("Please upload an image file (JPEG or PNG)");
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            toast.error("File size is too large. Maximum 2MB allowed");
            return;
        }

        setIsUpdatingSignature(true);
        const formData = new FormData();
        formData.append("file", file);

        const res = await uploadSignatureImage(formData);
        if (res.success && res.signatureUrl) {
            toast.success("Signature uploaded successfully.");
            setProfile((prev: any) => ({ ...prev, signatureUrl: res.signatureUrl }));
        } else {
            toast.error(res.error || "Failed to upload signature");
        }
        setIsUpdatingSignature(false);
    };

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50/50">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-12 h-12 animate-spin text-emerald-600" />
                <p className="text-xs font-black uppercase tracking-widest text-slate-400 animate-pulse">Synchronizing Identity...</p>
            </div>
        </div>
    );

    if (!profile) return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <Card className="max-w-md w-full border-none shadow-2xl rounded-[3rem] p-12 text-center">
                <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-6" />
                <h2 className="text-2xl font-black italic uppercase text-slate-900">Digital Void Detected</h2>
                <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mt-4">We couldn't locate your profile record. Please contact the registrar or IT support.</p>
            </Card>
        </div>
    );

    const isStaff = profile.isStaffProfile;

    const tabs = [
        { id: "personal", label: isStaff ? "Employment Info" : "Academic Info", icon: User },
        ...(!isStaff ? [
            { id: "guardian", label: "Guardian Details", icon: Shield },
            { id: "kin", label: "Next of Kin", icon: MessageSquare },
            { id: "health", label: "Health Records", icon: HeartPulse },
        ] : []),
        { id: "notifications", label: "Notifications", icon: Bell },
        { id: "security", label: "Security & 2FA", icon: ShieldCheck },
    ];

    return (
        <div className="p-8 max-w-[1600px] w-full mx-auto space-y-12 animate-in fade-in duration-700">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 bg-white p-10 rounded-[3.5rem] shadow-2xl shadow-emerald-100/50 border border-emerald-50/50">
                <div className="flex gap-8 items-center">
                    <div className="relative">
                        <div className="w-24 h-24 bg-gradient-to-br from-emerald-600 to-green-700 rounded-[2.5rem] flex items-center justify-center shadow-xl shadow-emerald-200 overflow-hidden">
                            {profile.imageUrl ? (
                                <img src={profile.imageUrl} alt={profile.user?.name} className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-4xl font-black text-white italic">
                                    {profile.user?.name?.charAt(0) || "S"}
                                </span>
                            )}
                        </div>
                        <div className="absolute -bottom-2 -right-2 bg-emerald-500 w-8 h-8 rounded-2xl border-4 border-white flex items-center justify-center shadow-lg">
                            <CheckCircle2 className="w-4 h-4 text-white" />
                        </div>
                    </div>
                    <div>
                        <h1 className="text-4xl font-black text-slate-900 tracking-tighter truncate max-w-md">
                            {profile.user?.name}
                        </h1>
                        <div className="flex flex-wrap gap-3 mt-3">
                            <span className="px-4 py-1.5 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded-full tracking-widest border border-emerald-100/50">
                                {isStaff ? (profile.staffId || "STAFF") : (profile.admissionNumber || profile.matricNumber || "Pending Admission No")}
                            </span>
                            <span className="px-4 py-1.5 bg-slate-100 text-slate-600 text-[10px] font-black uppercase rounded-full tracking-widest border border-slate-200/50">
                                {isStaff
                                    ? profile.jobTitle
                                    : profile.group?.name ||
                                      (Number(profile.currentLevel) >= 7 && Number(profile.currentLevel) <= 9
                                          ? `JSS ${Number(profile.currentLevel) - 6}`
                                          : Number(profile.currentLevel) >= 10 && Number(profile.currentLevel) <= 12
                                          ? `SSS ${Number(profile.currentLevel) - 9}`
                                          : `Class ${profile.currentLevel || "—"}`)}
                            </span>
                            <span className="px-4 py-1.5 bg-emerald-50 text-emerald-600 text-[10px] font-black uppercase rounded-full tracking-widest border border-emerald-100/50">
                                {profile.status || "Active"}
                            </span>
                        </div>
                    </div>
                </div>
                <Button
                    onClick={handleUpdate}
                    disabled={isSaving}
                    className="bg-emerald-800 h-16 px-10 rounded-2xl hover:bg-emerald-950 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-2xl shadow-emerald-100/40 transition-all hover:scale-105"
                >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                        <span className="flex items-center gap-3">
                            <Save className="w-4 h-4" /> Commit Changes
                        </span>
                    )}
                </Button>
            </div>

            {/* Main Content Areas */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                {/* Navigation Sidebar (Sticky to prevent left menu hanging while content scrolls) */}
                <div className="lg:col-span-3 lg:sticky lg:top-8 self-start space-y-4">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={cn(
                                "w-full flex items-center gap-4 p-6 rounded-2xl transition-all font-black text-[10px] uppercase tracking-widest border border-transparent",
                                activeTab === tab.id
                                    ? "bg-emerald-600 text-white shadow-2xl shadow-emerald-200 translate-x-3 scale-105"
                                    : "bg-white text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 shadow-xl shadow-slate-100"
                            )}
                        >
                            <tab.icon className={cn("w-5 h-5", activeTab === tab.id ? "text-emerald-200" : "text-slate-200")} />
                            {tab.label}
                        </button>
                    ))}

                    <div className="p-8 bg-amber-50 rounded-[2.5rem] border border-amber-100 mt-12 space-y-4">
                        <div className="flex items-center gap-3 text-amber-600">
                            <Info className="w-5 h-5" />
                            <h4 className="font-black text-[10px] uppercase tracking-widest italic">Identity Guard</h4>
                        </div>
                        <p className="text-[10px] font-bold text-amber-800/60 leading-loose uppercase tracking-tighter">
                            Crucial academic fields are locked. Contact the Digital Registrar's office for corrections.
                        </p>
                    </div>
                </div>

                {/* Form Panels */}
                <div className="lg:col-span-9">
                    <Card className="border-none shadow-2xl rounded-[3rem] bg-white p-12 overflow-hidden">
                        <form className="space-y-12" onSubmit={(e) => e.preventDefault()}>
                            {activeTab === "personal" && (
                                <div className="space-y-10">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic flex items-center gap-2">
                                                <GraduationCap className="w-3 h-3 text-emerald-500" /> {isStaff ? "Primary Department" : "Degree Programme"}
                                            </Label>
                                            <div className="h-14 flex items-center px-6 bg-slate-50 rounded-2xl border border-slate-100 text-xs font-black text-slate-500 uppercase tracking-tight">
                                                {isStaff ? (profile.department?.name || profile.department || "Unassigned") : (profile.programme?.name || "Unassigned")}
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic flex items-center gap-2">
                                                <MapPin className="w-3 h-3 text-emerald-500" /> Institutional Unit
                                            </Label>
                                            <div className="h-14 flex items-center px-6 bg-slate-50 rounded-2xl border border-slate-100 text-xs font-black text-slate-500 uppercase tracking-tight">
                                                Main Campus / {profile.unit?.name || "Unassigned"}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-slate-50">
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Login Email Address</Label>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setNewEmailInput(profile.user?.email || "");
                                                        setEmailModalOpen(true);
                                                    }}
                                                    className="text-[10px] font-bold text-emerald-600 hover:text-emerald-800 underline uppercase tracking-wider"
                                                >
                                                    Change
                                                </button>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Input readOnly value={profile.user?.email || ""} className="bg-slate-50 h-14 rounded-2xl font-bold text-slate-700 border-slate-100 flex-1 truncate text-xs" />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() => {
                                                        setNewEmailInput(profile.user?.email || "");
                                                        setEmailModalOpen(true);
                                                    }}
                                                    className="h-14 px-3 rounded-2xl font-bold text-[11px] uppercase tracking-wider border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 transition-all shrink-0 gap-1.5"
                                                >
                                                    <Mail className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>Update</span>
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">{isStaff ? "Staff ID" : "Admission Year"}</Label>
                                            <Input readOnly value={(isStaff ? profile.staffId : profile.admissionYear) || ""} className="bg-slate-50 h-14 rounded-2xl font-bold text-slate-400 border-slate-100" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">{isStaff ? "Job Title" : "Mode of Entry"}</Label>
                                            <Input readOnly value={(isStaff ? profile.jobTitle : profile.modeOfEntry) || (isStaff ? "Lecturer" : "Full Time")} className="bg-slate-50 h-14 rounded-2xl font-bold text-slate-900 border-slate-100" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic flex items-center justify-between">
                                                <span>{isStaff ? "Grade Level" : "Academic Status"}</span>
                                                {isStaff ? (
                                                    <span className="text-[8px] text-emerald-400/80 tracking-widest bg-emerald-50 px-2 py-0.5 rounded-full">(HR RECORD)</span>
                                                ) : (
                                                    <span className="text-[8px] text-emerald-400/80 tracking-widest bg-emerald-50 px-2 py-0.5 rounded-full">(REGISTRY)</span>
                                                )}
                                            </Label>
                                            <Input readOnly value={(isStaff ? profile.gradeLevel : (profile.status || "Active")) || (isStaff ? "L1" : "Active")} className="bg-emerald-50/30 h-14 rounded-2xl font-black text-emerald-900 border-emerald-100/50 shadow-inner" />
                                        </div>
                                    </div>

                                    {isStaff ? (
                                        <>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-slate-50">
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Gender</Label>
                                                    <Input readOnly value={profile.gender?.toUpperCase() || ""} className="bg-slate-50 h-14 rounded-2xl font-bold text-slate-400 border-slate-100" />
                                                </div>
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Marital Status</Label>
                                                    <Input name="maritalStatus" value={profile.maritalStatus || ""} onChange={handleChange} placeholder="e.g. Single, Married..." className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Qualification</Label>
                                                    <Input name="qualification" value={profile.qualification || ""} onChange={handleChange} placeholder="e.g. Ph.D, M.Sc..." className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-slate-50">
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Bank Name</Label>
                                                    <Input name="bankName" value={profile.bankName || ""} onChange={handleChange} placeholder="e.g. GTBank, Zenith Bank..." className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Account Number</Label>
                                                    <Input name="accountNumber" value={profile.accountNumber || ""} onChange={handleChange} placeholder="10-digit number" className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="space-y-8 pt-6 border-t border-slate-100">
                                            {/* Official Academic & Matriculation Summary (Always Read-Only) */}
                                            <div className="p-6 bg-slate-50/80 rounded-3xl border border-slate-100 space-y-5">
                                                <div className="flex items-center justify-between flex-wrap gap-2">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-1.5 h-6 bg-emerald-600 rounded-full" />
                                                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Academic &amp; Admission Record</h3>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-500 bg-white px-3 py-1 rounded-full border border-slate-200">
                                                        <Lock className="w-3 h-3 text-slate-400" /> System Assigned (Read-Only)
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Admission Number</Label>
                                                        <Input
                                                            readOnly
                                                            value={profile.matricLocked ? "Hidden (Awaiting Fees)" : (profile.admissionNumber || profile.biodata?.matricNumber || "Not Assigned")}
                                                            className="bg-white h-12 rounded-2xl font-mono font-bold text-slate-700 border-slate-200 text-xs"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Admission No. Status</Label>
                                                        <Input
                                                            readOnly
                                                            value={profile.biodata?.matricVisibility || "Active"}
                                                            className={cn(
                                                                "h-12 rounded-2xl font-bold text-xs border",
                                                                profile.matricLocked
                                                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                                                    : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                            )}
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Class / Class Arm</Label>
                                                        <Input readOnly value={profile.group?.name || profile.biodata?.level || "—"} className="bg-white h-12 rounded-2xl font-bold text-slate-700 border-slate-200 text-xs" />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">School Branch</Label>
                                                        <Input readOnly value={profile.unit?.name || "Minaret Comprehensive High School"} className="bg-white h-12 rounded-2xl font-bold text-slate-700 border-slate-200 text-xs" />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Academic Session</Label>
                                                        <Input readOnly value={profile.biodata?.academicSession || profile.academicSession || "2026/2027"} className="bg-white h-12 rounded-2xl font-bold text-slate-700 border-slate-200 text-xs" />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Fill-Once Biodata Fields (Editable Only If Missing) */}
                                            <div className="p-6 bg-white rounded-3xl border border-slate-200 space-y-6">
                                                <div className="flex items-center justify-between flex-wrap gap-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-1.5 h-6 bg-indigo-600 rounded-full" />
                                                        <div>
                                                            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Student Biodata</h3>
                                                            <p className="text-[11px] text-slate-500">Missing fields can be filled in once. Captured fields are locked as read-only.</p>
                                                        </div>
                                                    </div>
                                                    {Object.values(profile.capturedFields || {}).some((v) => !v) && !profile.isDeadlinePassed && (
                                                        <Button
                                                            type="button"
                                                            onClick={handleSaveMissingBiodata}
                                                            disabled={isSavingBiodata}
                                                            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl h-10 px-4 text-xs font-bold gap-2"
                                                        >
                                                            {isSavingBiodata ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                                            Save Missing Biodata
                                                        </Button>
                                                    )}
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                                    {[
                                                        { key: "surname", label: "Surname", placeholder: "Enter surname" },
                                                        { key: "firstName", label: "First Name", placeholder: "Enter first name" },
                                                        { key: "middleName", label: "Middle Name", placeholder: "Enter middle name" },
                                                    ].map(({ key, label, placeholder }) => {
                                                        const isLocked = Boolean(profile.capturedFields?.[key]);
                                                        return (
                                                            <div key={key} className="space-y-2">
                                                                <div className="flex items-center justify-between">
                                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">{label}</Label>
                                                                    <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", isLocked ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                                                                        {isLocked ? "Read-Only" : "Missing"}
                                                                    </span>
                                                                </div>
                                                                <Input
                                                                    readOnly={isLocked || profile.isDeadlinePassed}
                                                                    value={missingBioForm[key] || ""}
                                                                    onChange={(e) => setMissingBioForm((prev) => ({ ...prev, [key]: e.target.value }))}
                                                                    placeholder={isLocked ? "" : placeholder}
                                                                    className={cn("h-12 rounded-2xl font-bold text-xs", isLocked ? "bg-slate-50 text-slate-600 border-slate-100" : "bg-white text-slate-900 border-amber-300 focus:ring-2 focus:ring-indigo-500")}
                                                                />
                                                            </div>
                                                        );
                                                    })}

                                                    {/* Gender */}
                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Gender</Label>
                                                            <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", profile.capturedFields?.gender ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                                                                {profile.capturedFields?.gender ? "Read-Only" : "Missing"}
                                                            </span>
                                                        </div>
                                                        {profile.capturedFields?.gender || profile.isDeadlinePassed ? (
                                                            <Input readOnly value={(missingBioForm.gender || "").toUpperCase()} className="bg-slate-50 h-12 rounded-2xl font-bold text-slate-600 border-slate-100 text-xs" />
                                                        ) : (
                                                            <Select value={missingBioForm.gender || ""} onValueChange={(v) => setMissingBioForm((prev) => ({ ...prev, gender: v }))}>
                                                                <SelectTrigger className="h-12 rounded-2xl font-bold text-xs border-amber-300"><SelectValue placeholder="Select gender" /></SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="male">Male</SelectItem>
                                                                    <SelectItem value="female">Female</SelectItem>
                                                                </SelectContent>
                                                            </Select>
                                                        )}
                                                    </div>

                                                    {/* Date of Birth */}
                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Date of Birth</Label>
                                                            <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", profile.capturedFields?.dob ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                                                                {profile.capturedFields?.dob ? "Read-Only" : "Missing"}
                                                            </span>
                                                        </div>
                                                        <Input
                                                            type="date"
                                                            readOnly={Boolean(profile.capturedFields?.dob) || profile.isDeadlinePassed}
                                                            value={missingBioForm.dob ? (missingBioForm.dob.includes("T") ? missingBioForm.dob.split("T")[0] : missingBioForm.dob) : ""}
                                                            onChange={(e) => setMissingBioForm((prev) => ({ ...prev, dob: e.target.value }))}
                                                            className={cn("h-12 rounded-2xl font-bold text-xs", profile.capturedFields?.dob ? "bg-slate-50 text-slate-600 border-slate-100" : "bg-white text-slate-900 border-amber-300 focus:ring-2 focus:ring-indigo-500")}
                                                        />
                                                    </div>

                                                    {/* State of Origin */}
                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">State of Origin</Label>
                                                            <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", profile.capturedFields?.stateOfOrigin ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                                                                {profile.capturedFields?.stateOfOrigin ? "Read-Only" : "Missing"}
                                                            </span>
                                                        </div>
                                                        {profile.capturedFields?.stateOfOrigin || profile.isDeadlinePassed ? (
                                                            <Input readOnly value={missingBioForm.stateOfOrigin || ""} className="bg-slate-50 h-12 rounded-2xl font-bold text-slate-600 border-slate-100 text-xs" />
                                                        ) : (
                                                            <Select value={missingBioForm.stateOfOrigin || ""} onValueChange={(v) => setMissingBioForm((prev) => ({ ...prev, stateOfOrigin: v }))}>
                                                                <SelectTrigger className="h-12 rounded-2xl font-bold text-xs border-amber-300"><SelectValue placeholder="Select state" /></SelectTrigger>
                                                                <SelectContent>
                                                                    {["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara"].map((s) => (
                                                                        <SelectItem key={s} value={s}>{s}</SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        )}
                                                    </div>

                                                    {/* LGA, NIN, Phone Number, Email, JAMB No */}
                                                    {[
                                                        { key: "lga", label: "LGA", placeholder: "Local Government Area", maxLength: 80 },
                                                        { key: "nin", label: "NIN", placeholder: "11-digit NIN", maxLength: 11, digitsOnly: true },
                                                        { key: "phone", label: "Phone Number", placeholder: "08012345678", maxLength: 15, digitsOnly: true },
                                                        { key: "email", label: "Email", placeholder: "student@email.com", maxLength: 120 },
                                                        { key: "jambNumber", label: "JAMB No", placeholder: "e.g. 202660003248HI", maxLength: 30, upper: true },
                                                    ].map(({ key, label, placeholder, maxLength, digitsOnly, upper }) => {
                                                        const isLocked = Boolean(profile.capturedFields?.[key]);
                                                        return (
                                                            <div key={key} className="space-y-2">
                                                                <div className="flex items-center justify-between">
                                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">{label}</Label>
                                                                    <span className={cn("text-[9px] font-bold uppercase px-2 py-0.5 rounded-full", isLocked ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
                                                                        {isLocked ? "Read-Only" : "Missing"}
                                                                    </span>
                                                                </div>
                                                                <Input
                                                                    readOnly={isLocked || profile.isDeadlinePassed}
                                                                    maxLength={maxLength}
                                                                    value={missingBioForm[key] || ""}
                                                                    onChange={(e) => {
                                                                        let val = e.target.value;
                                                                        if (digitsOnly) val = val.replace(/\D/g, "");
                                                                        if (upper) val = val.toUpperCase();
                                                                        setMissingBioForm((prev) => ({ ...prev, [key]: val }));
                                                                    }}
                                                                    placeholder={isLocked ? "" : placeholder}
                                                                    className={cn("h-12 rounded-2xl font-bold text-xs", isLocked ? "bg-slate-50 text-slate-600 border-slate-100" : "bg-white text-slate-900 border-amber-300 focus:ring-2 focus:ring-indigo-500")}
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* Medical Quick Fields */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-slate-50">
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Genotype</Label>
                                                    <Input name="genotype" value={profile.genotype || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                                <div className="space-y-3">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Blood Group</Label>
                                                    <Input name="bloodGroup" value={profile.bloodGroup || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 focus:ring-2 focus:ring-emerald-500" />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Identity & ID Card Section */}
                                    <div className="pt-10 border-t border-slate-100 space-y-10">
                                        <div className="flex items-center gap-4">
                                            <div className="w-1.5 h-8 bg-emerald-600 rounded-full" />
                                            <h3 className="text-xl font-black text-slate-900 uppercase tracking-tighter">Digital Identity Verification</h3>
                                        </div>

                                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-12">
                                            {/* Column 1: Verification Controls */}
                                            <div className="space-y-8">
                                                {/* NIN Verification */}
                                                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 space-y-6">
                                                    <div className="flex items-center justify-between">
                                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                                                            <Fingerprint className="w-3 h-3 text-emerald-500" />
                                                            NIN Fallback Verification
                                                        </Label>
                                                        {profile.ninVerified && (
                                                            <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-[8px] font-black uppercase rounded-lg border border-emerald-200">
                                                                Verified
                                                            </span>
                                                        )}
                                                    </div>

                                                    {!profile.ninVerified && !profile.isDeadlinePassed ? (
                                                        <div className="flex gap-2">
                                                            <Input
                                                                placeholder="Enter 11-digit NIN"
                                                                value={ninInput}
                                                                onChange={(e) => setNinInput(e.target.value.replace(/\D/g, '').slice(0, 11))}
                                                                className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200"
                                                            />
                                                            <Button
                                                                onClick={handleVerifyNin}
                                                                disabled={isVerifyingNin || ninInput.length !== 11}
                                                                className="h-14 bg-emerald-600 rounded-2xl hover:bg-emerald-700 px-6 shrink-0 text-white"
                                                            >
                                                                {isVerifyingNin ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify"}
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <div className="h-14 flex items-center px-6 bg-emerald-50 rounded-2xl border border-emerald-100 text-xs font-bold text-emerald-700 gap-3">
                                                            <CheckCircle2 className="w-4 h-4" />
                                                            {profile.ninVerified ? `National Identity Synchronized: ${profile.nin}` : "NIN verification currently disabled."}
                                                        </div>
                                                    )}
                                                    <p className="text-[9px] font-bold text-slate-400 uppercase leading-relaxed">
                                                        NIN verification will automatically update your legal names in the university portal to match the national database.
                                                    </p>
                                                </div>

                                                {/* Profile Image Management (Direct Secure Upload) */}
                                                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 space-y-6">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                                                        <Camera className="w-3 h-3 text-emerald-500" />
                                                        Identity Card Photographic Capture
                                                    </Label>

                                                    {profile.isDeadlinePassed ? (
                                                        <div className="space-y-4">
                                                            <div className="h-14 flex items-center px-6 bg-amber-50 rounded-2xl border border-amber-100 text-xs font-bold text-amber-700 gap-3">
                                                                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                                                Profile Photo Updates Closed
                                                            </div>
                                                            <p className="text-[8px] font-black text-slate-400 uppercase italic tracking-wider">
                                                                The profile update deadline has passed. Contact support for re-capture.
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-4">
                                                            {profile.imageUrl && (
                                                                <div className="flex justify-center p-4 bg-white rounded-2xl border border-slate-200">
                                                                    <img src={profile.imageUrl} alt="Profile Photo" className="max-h-24 w-24 rounded-xl object-cover" />
                                                                </div>
                                                            )}
                                                            <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-2xl p-8 bg-slate-50/50 hover:bg-emerald-50/20 transition-all cursor-pointer relative group">
                                                                <input
                                                                    id="profile-upload-input"
                                                                    type="file"
                                                                    accept="image/jpeg,image/png,image/jpg"
                                                                    onChange={handleFileChange}
                                                                    disabled={isUpdatingImage}
                                                                    className="hidden"
                                                                />
                                                                <label htmlFor="profile-upload-input" className="w-full h-full flex flex-col items-center justify-center cursor-pointer space-y-3">
                                                                    {isUpdatingImage ? (
                                                                        <div className="flex flex-col items-center gap-2">
                                                                            <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
                                                                            <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Uploading Biometrics...</p>
                                                                        </div>
                                                                    ) : (
                                                                        <>
                                                                            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                                                                                <Camera className="w-6 h-6 text-slate-500 group-hover:text-emerald-600" />
                                                                            </div>
                                                                            <div className="text-center">
                                                                                <span className="text-xs font-black text-slate-700 uppercase tracking-tight block">
                                                                                    {profile.imageUrl ? "Replace Profile Photo" : "Upload Profile Photo"}
                                                                                </span>
                                                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mt-1">JPEG or PNG up to 2MB</span>
                                                                            </div>
                                                                        </>
                                                                    )}
                                                                </label>
                                                            </div>
                                                            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 flex gap-3 items-start">
                                                                <Info className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                                                                <p className="text-[9px] font-bold text-emerald-800 uppercase leading-relaxed">
                                                                    <span className="font-black underline">Notice:</span> {isStaff ? "Your photo is loaded onto your staff identity card." : "You can replace your photo if you uploaded the wrong image."}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Signature Upload */}
                                                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 space-y-6">
                                                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                                                        <FileText className="w-3 h-3 text-indigo-500" />
                                                        Signature Capture
                                                    </Label>
                                                    <div className="space-y-4">
                                                        {profile.signatureUrl && (
                                                            <div className="flex justify-center p-4 bg-white rounded-2xl border border-slate-200">
                                                                <img src={profile.signatureUrl} alt="Signature" className="max-h-20 object-contain" />
                                                            </div>
                                                        )}
                                                        <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-indigo-500 rounded-2xl p-6 bg-slate-50/50 hover:bg-indigo-50/20 transition-all cursor-pointer relative group">
                                                            <input
                                                                id="signature-upload-input"
                                                                type="file"
                                                                accept="image/jpeg,image/png,image/jpg"
                                                                onChange={handleSignatureChange}
                                                                disabled={isUpdatingSignature}
                                                                className="hidden"
                                                            />
                                                            <label htmlFor="signature-upload-input" className="w-full h-full flex flex-col items-center justify-center cursor-pointer space-y-2">
                                                                {isUpdatingSignature ? (
                                                                    <div className="flex flex-col items-center gap-2">
                                                                        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                                                                        <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Uploading...</p>
                                                                    </div>
                                                                ) : (
                                                                    <>
                                                                        <div className="w-10 h-10 bg-white rounded-2xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                                                                            <Camera className="w-5 h-5 text-slate-500 group-hover:text-indigo-600" />
                                                                        </div>
                                                                        <div className="text-center">
                                                                            <span className="text-xs font-black text-slate-700 uppercase tracking-tight block">
                                                                                {profile.signatureUrl ? 'Replace Signature' : 'Upload Signature'}
                                                                            </span>
                                                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mt-1">JPEG or PNG up to 2MB</span>
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </label>
                                                        </div>
                                                        <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 flex gap-3 items-start">
                                                            <Info className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                                                            <p className="text-[9px] font-bold text-indigo-800 uppercase leading-relaxed">
                                                                Your signature will be printed on your official ID card and course registration forms.
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Column 2: ID Card Preview */}
                                            <div className="flex flex-col items-center justify-center p-8 bg-emerald-50/30 rounded-[3rem] border border-emerald-100/30">
                                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-400 mb-8 italic">Identity Card Live Preview</h4>
                                                <div className="scale-75 origin-center lg:scale-90 xl:scale-100">
                                                     <IdentityCard
                                                         name={profile.user?.name}
                                                         id={isStaff ? (profile.staffId || "STAFF") : (profile.matricNumber || "PENDING")}
                                                         role={isStaff ? "staff" : "student"}
                                                         department={isStaff ? (profile.department?.name || profile.department || "General Administration") : (profile.programme?.name || "General Administration")}
                                                         photoUrl={profile.imageUrl}
                                                         barcode={profile.barcode || (isStaff ? `${profile.user?.name} | ${profile.staffId || "STAFF"}` : `${profile.user?.name} | ${profile.matricNumber}`)}
                                                     />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === "guardian" && (
                                <div className="space-y-10 animate-in slide-in-from-right-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Guardian Name</Label>
                                            <Input name="guardianName" value={profile.guardianName || ""} onChange={handleChange} placeholder="e.g. Dr. John Doe" className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 shadow-sm" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Occupation</Label>
                                            <Input name="guardianOccupation" value={profile.guardianOccupation || ""} onChange={handleChange} placeholder="Medical Practitioner" className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200 shadow-sm" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Primary Phone</Label>
                                            <Input name="guardianPhone" value={profile.guardianPhone || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
                                                <MessageSquare className="w-3 h-3 text-emerald-500" /> WhatsApp Number
                                            </Label>
                                            <Input name="guardianWhatsapp" value={profile.guardianWhatsapp || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Email Address</Label>
                                            <Input name="guardianEmail" value={profile.guardianEmail || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Permanent Home Address</Label>
                                        <Textarea name="guardianAddress" value={profile.guardianAddress || ""} onChange={handleChange} className="rounded-2xl border-slate-200 p-6 font-bold text-slate-900 shadow-sm min-h-[120px]" />
                                    </div>
                                </div>
                            )}

                            {activeTab === "kin" && (
                                <div className="space-y-10 animate-in slide-in-from-right-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Kin Name</Label>
                                            <Input name="kinName" value={profile.kinName || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Phone</Label>
                                            <Input name="kinPhone" value={profile.kinPhone || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">WhatsApp</Label>
                                            <Input name="kinWhatsapp" value={profile.kinWhatsapp || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Email</Label>
                                            <Input name="kinEmail" value={profile.kinEmail || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Kin Address</Label>
                                        <Textarea name="kinAddress" value={profile.kinAddress || ""} onChange={handleChange} className="rounded-2xl border-slate-200 p-6 font-bold text-slate-900 min-h-[120px]" />
                                    </div>
                                </div>
                            )}

                            {activeTab === "health" && (
                                <div className="space-y-10 animate-in slide-in-from-right-4">
                                    <div className="p-8 bg-rose-50 rounded-[2.5rem] border border-rose-100 flex gap-6 items-center">
                                        <ShieldCheck className="w-10 h-10 text-rose-500 shrink-0" />
                                        <div>
                                            <h4 className="font-black italic uppercase text-rose-900">Health Surveillance</h4>
                                            <p className="text-[9px] font-black text-rose-700/60 uppercase tracking-widest leading-loose mt-1">
                                                Accurate health data ensures emergency protocols are followed correctly by the University Medical Center.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Personal/Family Doctor Name</Label>
                                            <Input name="doctorName" value={profile.doctorName || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Doctor Phone</Label>
                                            <Input name="doctorPhone" value={profile.doctorPhone || ""} onChange={handleChange} className="h-14 rounded-2xl font-bold text-slate-900 border-slate-200" />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Chronical Ailments</Label>
                                            <Textarea name="ailments" value={profile.ailments || ""} onChange={handleChange} placeholder="e.g. Type 1 Diabetes, Asthma..." className="rounded-2xl border-slate-200 p-6 font-bold text-slate-900 min-h-[100px]" />
                                        </div>
                                        <div className="space-y-3">
                                            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Surgical History (Operations)</Label>
                                            <Textarea name="operations" value={profile.operations || ""} onChange={handleChange} placeholder="e.g. Appendectomy (2022)" className="rounded-2xl border-slate-200 p-6 font-bold text-slate-900 min-h-[100px]" />
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic">Strict Food Allergies</Label>
                                        <Input name="foodAllergies" value={profile.foodAllergies || ""} onChange={handleChange} placeholder="e.g. Peanuts, Lactose Intolerant" className="h-14 rounded-2xl font-bold text-rose-600 border-slate-200" />
                                    </div>
                                </div>
                            )}

                            {activeTab === "notifications" && (
                                <div className="space-y-10 animate-in slide-in-from-right-4">
                                    <div className="p-8 bg-emerald-50 rounded-[2.5rem] border border-emerald-100 flex gap-6 items-center">
                                        <Bell className="w-10 h-10 text-emerald-500 shrink-0" />
                                        <div>
                                            <h4 className="font-black italic uppercase text-emerald-900">Real-Time Alerts</h4>
                                            <p className="text-[9px] font-black text-emerald-700/60 uppercase tracking-widest leading-loose mt-1">
                                                Stay updated with push notifications for results, financial transactions, and academic announcements.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="space-y-6">
                                        <div className="flex items-center justify-between p-6 bg-white border border-slate-100 rounded-2xl shadow-sm">
                                            <div className="space-y-1">
                                                <h5 className="text-sm font-black text-slate-900 uppercase tracking-tight">Browser Push Notifications</h5>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                                    Receive alerts directly on your device even when the portal is closed.
                                                </p>
                                            </div>
                                            <PushSubscriptionToggle />
                                        </div>

                                        <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100 flex gap-4">
                                            <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                            <p className="text-[9px] font-bold text-amber-800/60 leading-relaxed uppercase">
                                                Email and Toast notifications are enabled by default for all critical academic and financial activities.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === "security" && (
                                <div className="space-y-8">
                                    <LoginCredentialsCard />
                                    <TwoFactorSettings />
                                </div>
                            )}
                        </form>
                    </Card>
                </div>
            </div>
            {/* Email Update Modal */}
            <Dialog open={emailModalOpen} onOpenChange={setEmailModalOpen}>
                <DialogContent className="max-w-md rounded-3xl p-6 sm:p-8">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                            <Mail className="w-5 h-5 text-emerald-600" /> Update Registered Email
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-1 leading-relaxed">
                            Enter your preferred personal email address (e.g. Gmail or Yahoo). This will become your primary portal login email and the destination for all payment receipts and notices.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleUpdateEmail} className="space-y-4 pt-2">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-700">New Email Address</Label>
                            <Input
                                type="email"
                                required
                                placeholder="e.g. myname@gmail.com"
                                value={newEmailInput}
                                onChange={(e) => setNewEmailInput(e.target.value)}
                                className="h-12 rounded-xl text-sm"
                                autoFocus
                            />
                        </div>

                        <DialogFooter className="gap-2 sm:gap-0 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEmailModalOpen(false)}
                                className="rounded-xl h-11"
                                disabled={isUpdatingEmail}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={isUpdatingEmail}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl h-11 font-bold gap-2"
                            >
                                {isUpdatingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                {isUpdatingEmail ? "Saving..." : "Save New Email"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

