"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
    Bell,
    LayoutDashboard,
    BookOpen,
    Wallet,
    Home,
    GraduationCap,
    FileText,
    RefreshCw,
    Settings,
    LogOut,
    User,
    Shield,
    Landmark,
    ChevronDown,
    ChevronRight,
    PieChart,
    Trophy,
    ClipboardList,
    Receipt,
    Calculator,
    Database,
    ShieldCheck,
    ShieldAlert,
    Calendar,
    Activity,
    Award,
    Briefcase,
    UserCheck,
    Plus,
    MessageSquare,
    Megaphone,
    Users as UsersIcon,
    ArrowUpCircle,
    Globe,
    BrainCircuit,
    ClipboardCheck,
    Package,
    TrendingUp,
    ScrollText,
    Target,
    Wrench,
    Stethoscope,
    HelpCircle,
    KeyRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSession } from "next-auth/react";
import { getBrandingSettings } from "@/actions/settings";
import { useBranch } from "@/providers/BranchProvider";
import { useAlias } from "@/hooks/useAlias";

interface MenuItem {
    name: string;
    icon: any;
    href?: string;
    subItems?: { name: string; href: string; module?: string }[];
    module?: string; // key for enabling/disabling
    role?: string;
}

const applicantMenuItems: MenuItem[] = [
    { name: "Admission Dashboard", icon: LayoutDashboard, href: "/admission" },
    {
        name: "My Application",
        icon: FileText,
        subItems: [
            { name: "Apply Now", href: "/admission" },
            { name: "Track Status", href: "/admission/status" },
            { name: "Instructions", href: "/admission" },
        ]
    },
    { name: "Profile", icon: User, href: "/profile" },
];

const studentMenuItems: MenuItem[] = [
    { name: "Dashboard", icon: LayoutDashboard, href: "/student" },
    { name: "School Fees & Receipts", icon: Wallet, href: "/student/fees" },
    { name: "Assignments", icon: FileText, href: "/student/assignments" },
    { name: "Report Card", icon: Award, href: "/student/report-card" },
    { name: "E-Attendance & QR Pass", icon: ClipboardList, href: "/student/e-attendance" },
    { name: "CBT & Quizzes", icon: BrainCircuit, href: "/student/cbt" },
    { name: "Weekly Timetable", icon: Calendar, href: "/student/timetable" },
    { name: "Complaint Box", icon: MessageSquare, href: "/complaints" },
    { name: "Digital ID Card", icon: Shield, href: "/student/id-card" },
    { name: "Profile", icon: User, href: "/profile" },
];

const parentMenuItems: MenuItem[] = [
    { name: "My Dashboard", icon: LayoutDashboard, href: "/parent/dashboard" },
    { name: "Pay Wards' Fees (All Branches)", icon: Wallet, href: "/parent/fees" },
    { name: "Messages", icon: MessageSquare, href: "/parent/messages" },
    { name: "Profile", icon: User, href: "/profile" },
];

const adminMenuItems: MenuItem[] = [
    { name: "Admin Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
    { name: "School Branches & Settings", icon: Award, href: "/admin/settings/units" },
    { name: "School Setup & Classes", icon: GraduationCap, href: "/admin/k12/setup" },
    { name: "Staff & Subjects List", icon: User, href: "/admin/k12/staff-directory" },
    { name: "Students Directory (QR & Copy)", icon: UsersIcon, href: "/admin/k12/students-directory" },
    { name: "Student Management", icon: UsersIcon, href: "/admin/students" },
    { name: "All Users Directory", icon: Shield, href: "/admin/k12/users-hub" },
    {
        name: "Academics & Results",
        icon: BookOpen,
        subItems: [
            { name: "Edit Result", href: "/admin/k12/edit-result" },
            { name: "View Result", href: "/admin/k12/view-result" },
            { name: "Digital C.A. Sheet", href: "/staff/ca-sheet" },
            { name: "Master Broadsheet", href: "/admin/k12/broadsheet" },
            { name: "Report Cards & Dossiers", href: "/admin/k12/reports" },
            { name: "Subject Manager", href: "/admin/courses" },
            { name: "Timetable", href: "/admin/academics/timetable" },
            { name: "Academic Calendar", href: "/admin/calendar" },
            { name: "Grading Scales", href: "/admin/settings/grading" },
        ]
    },
    {
        name: "Bursary & Fees",
        icon: Wallet,
        subItems: [
            { name: "K-12 Bursary Hub (All Branches)", href: "/admin/k12/bursary" },
            { name: "Verify Receipt", href: "/verify/receipt" },
        ]
    },
    {
        name: "ID Cards & Attendance",
        icon: ClipboardList,
        subItems: [
            { name: "Student & Staff ID Cards", href: "/admin/identity/id-cards" },
            { name: "Gate QR Scanner (In/Out)", href: "/admin/attendance/kiosk" },
            { name: "Weekly & Monthly Analytics", href: "/admin/attendance/reports" },
            { name: "Attendance Policies & Holidays", href: "/admin/attendance/settings" },
            { name: "E-Attendance (QR)", href: "/admin/e-attendance" },
        ]
    },
    { name: "CBT & Quizzes", icon: BrainCircuit, href: "/admin/cbt" },
    { name: "Admissions", icon: UserCheck, href: "/admin/admission" },
    { name: "Complaint Box", icon: MessageSquare, href: "/complaints" },
    { name: "Staff & HR", icon: User, href: "/admin/hr" },
    {
        name: "Users & Access",
        icon: Shield,
        subItems: [
            { name: "User Manager", href: "/admin/users" },
            { name: "RBAC Permissions", href: "/admin/rbac" },
            { name: "Password Reset Centre", href: "/admin/security/password-reset" },
            { name: "Audit Logs", href: "/admin/security/audit" },
        ]
    },
    {
        name: "Portal Settings",
        icon: Settings,
        subItems: [
            { name: "Principal Officers & Signatures", href: "/admin/settings/officers" },
            { name: "System Settings", href: "/admin/settings" },
            { name: "System Backup", href: "/admin/system/backup" },
        ]
    },
];

const dvcMenuItems: MenuItem[] = [
    { name: "Admin Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
    { name: "Student Management", icon: UsersIcon, href: "/admin/students" },
    { name: "Staff & HR", icon: UsersIcon, href: "/admin/hr" },
    { name: "Profile", icon: User, href: "/profile" },
];

const staffMenuItems: MenuItem[] = [
    { name: "Dashboard", icon: LayoutDashboard, href: "/staff/dashboard" },
    { name: "Digital C.A. Sheet", icon: Calculator, href: "/staff/ca-sheet" },
    { name: "Result Grading", icon: GraduationCap, href: "/staff/results" },
    { name: "Master Broadsheet", icon: BookOpen, href: "/admin/k12/broadsheet" },
    { name: "Report Cards", icon: FileText, href: "/admin/k12/reports" },
    { name: "Assignments", icon: ClipboardList, href: "/staff/assignments" },
    { name: "Class Dossier", icon: Award, href: "/staff/class-dossier" },
    { name: "My Staff ID & QR", icon: Shield, href: "/staff/id-card" },
    { name: "Gate QR Scanner", icon: ClipboardCheck, href: "/admin/attendance/kiosk" },
    { name: "E-Attendance (QR)", icon: ClipboardCheck, href: "/admin/e-attendance" },
    { name: "CBT Quizzes", icon: BrainCircuit, href: "/staff/quizzes" },
    { name: "Weekly Timetable", icon: Calendar, href: "/staff/timetable" },
    { name: "Complaint Box", icon: MessageSquare, href: "/complaints" },
    { name: "My Payslips", icon: Wallet, href: "/staff/payslips" },
    { name: "Profile", icon: User, href: "/profile" },
];

export function Sidebar({ enabledModules = {}, mobileOpen = false, onClose }: {
    enabledModules?: Record<string, boolean>;
    mobileOpen?: boolean;
    onClose?: () => void;
}) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { activeUnit, availableUnits, canSwitchBranch, switchUnit, isK12, branchBranding } = useBranch();
    const { alias } = useAlias();
    const [openMenus, setOpenMenus] = useState<string[]>([]);
    const [branding, setBranding] = useState<any>(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        getBrandingSettings().then(setBranding);
    }, []);

    const rawRole = (session?.user as any)?.role || 'student';
    const role = rawRole.toLowerCase();
    const userPermissions: string[] = (session?.user as any)?.permissions || [];
    const userRolesList: string[] = (((session?.user as any)?.roles || []) as string[]).map(r => r.toLowerCase());

    const isRegistrar = role === 'registrar' || userRolesList.includes('registrar');
    const isAdmissionOfficer = role === 'admission_officer' || role === 'admission officer' || role === 'admission' || userRolesList.includes('admission_officer') || userRolesList.includes('admission officer') || userRolesList.includes('admission');
    const isBursar = role === 'bursar' || role === 'bursary' || userRolesList.includes('bursar') || userRolesList.includes('bursary') || userRolesList.includes('accountant');
    const isRecordOfficer = role === 'record_officer' || role === 'record officer' || role === 'recordofficer' || userRolesList.includes('record_officer') || userRolesList.includes('record officer') || userRolesList.includes('recordofficer') || userRolesList.includes('result officer');
    const isIctManager = role === 'ict_manager' || role === 'ictmanager' || userRolesList.includes('ict manager') || userRolesList.includes('ict_manager');
    const isSuperAdminOrDev = role === 'admin' || role === 'superadmin' || role === 'icitify_dev' || userRolesList.includes('superadmin') || userRolesList.includes('admin') || userRolesList.includes('developer');
    const isHealthAdmin = role === 'healthadmin' || role === 'health_admin' || role === 'medical_officer' || role === 'doctor' || role === 'nurse' || userRolesList.includes('healthadmin') || userRolesList.includes('health admin') || userRolesList.includes('medical officer') || userRolesList.includes('health officer');

    const hasResultModulePermission = userPermissions.includes("result_module.manage");
    const isRestrictedResultOfficer = hasResultModulePermission && !['admin', 'superadmin', 'dvc', 'icitify_dev'].includes(role);
    const hasCbtPermission = userPermissions.includes("cbt.manage") || userPermissions.includes("lms.quizzes.manage") || userRolesList.includes("cbt manager");
    const isRestrictedCbtOfficer = hasCbtPermission && !['admin', 'superadmin', 'dvc', 'icitify_dev', 'registrar'].includes(role);

    // Close mobile sidebar on navigation
    useEffect(() => {
        if (mobileOpen && onClose) onClose();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname]);

    const filterItems = (items: MenuItem[]) => {
        return items
            .filter(item => {
                if (item.module && enabledModules[item.module] === false) {
                    return false;
                }
                if (isK12) {
                    const topHiddenInK12 = ["/admin/siwes"];
                    if (topHiddenInK12.includes(item.href || '')) {
                        return false;
                    }
                }
                return true;
            })
            .map(item => {
                if (item.subItems) {
                    return {
                        ...item,
                        subItems: item.subItems.filter(sub => {
                            if (sub.module && enabledModules[sub.module] === false) {
                                return false;
                            }
                            if (isK12) {
                                const hiddenInK12 = [
                                    "/admin/faculties",
                                    "/admin/departments",
                                    "/admin/programmes",
                                    "/admin/registration/controls",
                                    "/admin/academics/transcripts",
                                    "/admin/siwes",
                                    "/student/transcript",
                                    "/student/registration/add-drop",
                                    "/student/recordings",
                                    "/staff/recordings",
                                    "/student/siwes"
                                ];
                                if (hiddenInK12.includes(sub.href || '')) {
                                    return false;
                                }
                            } else {
                                const hiddenInTertiary = [
                                    "/student/report-card",
                                    "/student/evaluations"
                                ];
                                if (hiddenInTertiary.includes(sub.href || '')) {
                                    return false;
                                }
                            }
                            return true;
                        }).sort((a, b) => a.name.localeCompare(b.name))
                    };
                }
                return item;
            })
            .sort((a, b) => {
                const nameA = a.name.toLowerCase();
                const nameB = b.name.toLowerCase();
                if (nameA.includes("dashboard")) return -1;
                if (nameB.includes("dashboard")) return 1;
                if (nameA === "profile") return 1;
                if (nameB === "profile") return -1;
                return nameA.localeCompare(nameB);
            });
    };

    const rawMenuItems = (() => {
        if (isRecordOfficer || isRestrictedResultOfficer) {
            return [
                { name: "Result Module", icon: LayoutDashboard, href: "/admin/result-module" },
                {
                    name: "Result Processing",
                    icon: GraduationCap,
                    subItems: [
                        { name: "Result Processing (Batches)", href: "/admin/result-module" },
                        { name: "Result Module - Courses", href: "/admin/result-module/courses" },
                        { name: "Result Module - Students", href: "/admin/result-module/students" },
                        { name: "Transcript Requests", href: "/admin/result-module/requests" },
                        { name: "Grading Scales", href: "/admin/result-module/scales" },
                        { name: "Result Module Guide", href: "/admin/result-module/guide" },
                    ]
                },
                {
                    name: "Student Management",
                    icon: User,
                    subItems: [
                        { name: "All Students", href: "/admin/students" },
                        { name: "Medical Records", href: "/admin/health/medical-records" },
                        { name: "Placement Corrections", href: "/admin/students/placement" },
                        { name: "Records Mobility", href: "/admin/students/transfer" },
                        { name: "Incomplete Admissions", href: "/admin/students/orphans" },
                        { name: "Record Resolutions", href: "/admin/student-resolutions" },
                        { name: "Matriculation Administration", href: "/admin/registrar/matriculation" },
                        { name: "Edit Student Courses", href: "/admin/registration/manage" },
                        { name: "Course Reg Print", href: "/admin/ict/course-registrations" },
                    ]
                },
                { name: "User Management", icon: UsersIcon, href: "/admin/users" },
                {
                    name: "Communication",
                    icon: Megaphone,
                    module: "communications",
                    subItems: [
                        { name: "Broadcast Communications", href: "/admin/communications/broadcasts" },
                        { name: "Broadcast Center", href: "/admin/announcements" },
                        { name: "Direct Messages", href: "/communications" },
                    ]
                },
                { name: "Profile", icon: User, href: "/profile" }
            ];
        }

        if (isRestrictedCbtOfficer) {
            return [
                { name: "CBT Center", icon: LayoutDashboard, href: "/admin/cbt" },
                {
                    name: "CBT Assessments",
                    icon: GraduationCap,
                    subItems: [
                        { name: "CBT Assessments", href: "/admin/cbt" },
                        { name: "Question Banks", href: "/admin/cbt/banks" },
                        { name: "CBT Guide", href: "/admin/cbt/guide" },
                        { name: "Exam Slots", href: "/admin/cbt/exam-slots" },
                    ]
                },
                {
                    name: "Communication",
                    icon: Megaphone,
                    module: "communications",
                    subItems: [
                        { name: "Broadcast Communications", href: "/admin/communications/broadcasts" },
                        { name: "Broadcast Center", href: "/admin/announcements" },
                        { name: "Direct Messages", href: "/communications" },
                    ]
                },
                { name: "Profile", icon: User, href: "/profile" }
            ];
        }

        if (isIctManager && !isSuperAdminOrDev) {
            return [
                { name: "ICT Print Queue", icon: LayoutDashboard, href: "/admin/ict/print-queue" },
                {
                    name: "ICT & Identity Center",
                    icon: Shield,
                    subItems: [
                        { name: "ICT Print Queue", href: "/admin/ict/print-queue" },
                        { name: "ID Card Print Guide", href: "/admin/ict/guide" },
                        { name: "Photo Capture", href: "/admin/ict/photo-capture" },
                        { name: "Course Reg Print", href: "/admin/ict/course-registrations" },
            { name: "Edit Student Courses", href: "/admin/registration/manage" },
            { name: "Reg Timeline & Controls", href: "/admin/registration/controls" },
                        { name: "Identity Center", href: "/admin/identity" },
                        { name: "User Manager", href: "/admin/users" },
                        { name: "Password Reset Centre", href: "/admin/security/password-reset" },
                    ]
                },
                {
                    name: "Student Directory",
                    icon: UsersIcon,
                    subItems: [
                        { name: "All Students", href: "/admin/students" },
                        { name: "Matriculation Administration", href: "/admin/registrar/matriculation" },
                        { name: "Placement Corrections", href: "/admin/students/placement" },
                        { name: "Incomplete Admissions", href: "/admin/students/orphans" },
                    ]
                },
                { name: "Profile", icon: User, href: "/profile" }
            ];
        }

        if (isSuperAdminOrDev) {
            return adminMenuItems;
        } else if (isBursar || isRegistrar || isAdmissionOfficer) {
            const userEmail = ((session?.user as any)?.email || "").toString().toLowerCase();
            const canBursarAccessStudents =
                userEmail === "bursar@fssibadan.edu.ng" ||
                userPermissions.includes("students.view") ||
                userPermissions.includes("students.manage") ||
                userPermissions.includes("admin.students.manage");

            const allowedItems = isBursar
                ? [
                      "Bursary & Fees",
                      "Finance & Accounting",
                      "Accounting & Reports",
                      ...(canBursarAccessStudents ? ["Student Management"] : []),
                  ]
                : isRegistrar
                ? ["Admin Dashboard", "Academics", "Office of the Registrar", "Admission Management", "Student Management", "Academic Calendar", "Student Promotion", "Communication", "Registration Concessions", "SIWES Management", "Health & Medical", "Medical Records"]
                : ["Admin Dashboard", "Admission Management", "Student Management", "Communication", "Health & Medical", "Medical Records"];

            return adminMenuItems
                .filter(item => allowedItems.includes(item.name))
                .map(item => {
                    if (item.name === "Communication" && item.subItems) {
                        return {
                            ...item,
                            subItems: item.subItems.filter(sub => sub.name !== "Global Forums")
                        };
                    }
                    return item;
                });
        } else if (role === 'librarian') {
            return adminMenuItems.filter(item => ["Admin Dashboard", "Library Management"].includes(item.name));
        } else if (role === 'dvc') {
            return dvcMenuItems;
        } else if (role === 'hod' || role === 'dean') {
            // Customize staffMenuItems for HOD and Dean
            const updated = staffMenuItems.map((item, idx) => {
                if (idx === 0 && item.name === "Dashboard") {
                    return {
                        name: role === 'hod' ? "HOD Dashboard" : "Dean Dashboard",
                        icon: LayoutDashboard,
                        href: role === 'hod' ? "/admin/hod" : "/admin/dean"
                    };
                }
                return item;
            });
            // Insert "Directory Search" administrative section before "Campus & Development"
            const insertIndex = updated.findIndex(item => item.name === "Campus & Development");
            const adminSection: MenuItem = {
                name: "Directory Search",
                icon: UsersIcon,
                subItems: [
                    { name: "All Students", href: "/admin/students" },
                    { name: "Staff Directory", href: "/admin/hr" }
                ]
            };
            if (insertIndex !== -1) {
                updated.splice(insertIndex, 0, adminSection);
            } else {
                updated.push(adminSection);
            }
            return updated;
        } else if (isHealthAdmin) {
            return [
                { name: "Health Dashboard", icon: LayoutDashboard, href: "/admin/health" },
                { name: "Medical Records", icon: Stethoscope, href: "/admin/health/medical-records" },
                {
                    name: "Health & Medical",
                    icon: Stethoscope,
                    subItems: [
                        { name: "Medical Records", href: "/admin/health/medical-records" },
                        { name: "Health Dashboard", href: "/admin/health" },
                    ]
                },
                {
                    name: "Student Directory",
                    icon: UsersIcon,
                    subItems: [
                        { name: "All Students", href: "/admin/students" },
                    ]
                },
                { name: "Profile", icon: User, href: "/profile" },
            ];
        } else if (role === 'parent') {
            return parentMenuItems;
        } else if (role === 'staff') {
            if (userRolesList.includes("SIWES Coordinator")) {
                const siwesModule = adminMenuItems.find(i => i.name === "SIWES Management");
                return [
                    { name: "My Dashboard", icon: LayoutDashboard, href: "/staff/dashboard" },
                    ...(siwesModule ? [siwesModule] : []),
                    { name: "Profile", icon: User, href: "/profile" },
                ];
            }
            return staffMenuItems;
        } else if (role === 'applicant') {
            const hasMatricOrStudentRole = Boolean((session?.user as any)?.matricNumber) || (session?.user as any)?.role === 'student';
            if (hasMatricOrStudentRole) {
                return studentMenuItems;
            }
            return applicantMenuItems;
        } else {
            return studentMenuItems;
        }
    })();

    const hasCmsPermission = userPermissions.some((p: string) => p.startsWith("cms.")) || userRolesList.includes("CMS Manager");

    let finalRawItems = [...rawMenuItems];
    if (hasCmsPermission && !finalRawItems.some(item => item.name === "CMS & Website")) {
        const cmsItem = adminMenuItems.find(item => item.name === "CMS & Website");
        if (cmsItem) {
            const profileIndex = finalRawItems.findIndex(item => item.name === "Profile");
            if (profileIndex !== -1) {
                finalRawItems.splice(profileIndex, 0, cmsItem);
            } else {
                finalRawItems.push(cmsItem);
            }
        }
    }

    const hasHealthPermission = isHealthAdmin || userPermissions.some((p: string) => p.startsWith("health.") || p.startsWith("medical.")) || userRolesList.includes("medical officer") || userRolesList.includes("health officer") || userRolesList.includes("nurse");

    if (hasHealthPermission && !finalRawItems.some(item => item.name === "Medical Records" || item.name === "Health & Medical")) {
        const medicalItem: MenuItem = { name: "Medical Records", icon: Stethoscope, href: "/admin/health/medical-records" };
        const profileIndex = finalRawItems.findIndex(item => item.name === "Profile");
        if (profileIndex !== -1) {
            finalRawItems.splice(profileIndex, 0, medicalItem);
        } else {
            finalRawItems.push(medicalItem);
        }
    }

    const hasSupportPermission = userPermissions.some((p: string) => p.startsWith("support.tickets.")) || 
                                 userRolesList.includes("Support Agent") || 
                                 userRolesList.includes("Support Manager");

    if (hasSupportPermission && !finalRawItems.some(item => item.name === "Helpdesk Support")) {
        const helpdeskItem = adminMenuItems.find(item => item.name === "Helpdesk Support");
        if (helpdeskItem) {
            const profileIndex = finalRawItems.findIndex(item => item.name === "Profile");
            if (profileIndex !== -1) {
                finalRawItems.splice(profileIndex, 0, helpdeskItem);
            } else {
                finalRawItems.push(helpdeskItem);
            }
        }
    }

    const menuItems = filterItems(finalRawItems);

    const toggleMenu = (name: string) => {
        setOpenMenus(prev =>
            prev.includes(name)
                ? prev.filter(m => m !== name)
                : [...prev, name]
        );
    };

    const isStudent = role === 'student' || role === 'applicant';
    const sidebarBg = branchBranding?.secondaryColor || 'var(--brand-secondary, #0f172a)';

    const sidebarContent = (
        <div
            className="flex flex-col h-full min-h-screen w-64 border-r text-white border-white/10"
            style={{ backgroundColor: sidebarBg }}
        >
            <div className="p-6">
                <div className="flex items-center gap-3">
                    {isStudent ? (
                        <div className="p-1.5 bg-white rounded-lg shadow-lg shadow-blue-500/20">
                            <img
                                src={branchBranding?.logoUrl || branding?.INST_LOGO || "/minaret-logo-placeholder.svg"}
                                alt={branchBranding?.name || "Minaret School Logo"}
                                className="w-6 h-6 rounded object-contain"
                                onError={(e) => { e.currentTarget.src = "/minaret-logo-placeholder.svg"; }}
                            />
                        </div>
                    ) : (
                        <div className="p-1 bg-white/95 rounded-lg shrink-0">
                            <img
                                src={branchBranding?.logoUrl || (branding?.INST_LOGO?.trim() && branding.INST_LOGO !== 'null' ? branding.INST_LOGO : "/minaret-logo-placeholder.svg")}
                                alt={branchBranding?.name || "Minaret School Logo"}
                                className="w-7 h-7 rounded object-contain"
                                onError={(e) => { e.currentTarget.src = "/minaret-logo-placeholder.svg"; }}
                            />
                        </div>
                    )}
                    <div className="min-w-0">
                        <h1 className={cn(
                            "text-base font-black truncate w-40 uppercase tracking-tighter",
                            "bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent"
                        )}>
                            {branchBranding?.name || branding?.INST_NAME || "Minaret School"}
                        </h1>
                        <p className="text-[9px] text-sky-200/80 uppercase font-bold tracking-wider truncate w-40">
                            {branchBranding?.motto || branding?.INST_MOTTO || (isStudent ? "Student Portal" : "")}
                        </p>
                    </div>
                </div>
            </div>

            {/* Branch Switcher */}
            {availableUnits.length >= 1 && (
                <div className="px-6 mb-4">
                    <div className={cn(
                        "mt-6 rounded-2xl p-3 shadow-inner relative overflow-hidden",
                        "bg-white/5 border-white/10"
                    )}>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                {canSwitchBranch ? "Active Branch" : "Assigned School Branch"}
                            </label>
                            {activeUnit?.type && (
                                <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                                    {activeUnit.type}
                                </span>
                            )}
                        </div>
                        {canSwitchBranch ? (
                            <select 
                                value={activeUnit?.id || ""} 
                                onChange={(e) => switchUnit(Number(e.target.value))}
                                className={cn(
                                    "w-full text-xs font-bold rounded-lg p-2 border focus:ring-2 focus:ring-indigo-500 outline-none",
                                    "bg-slate-800 text-white border-white/10"
                                )}
                            >
                                {availableUnits.map((u) => (
                                    <option key={u.unit.id} value={u.unit.id}>
                                        {u.unit.name}{u.unit.type ? ` (${u.unit.type})` : ""}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="w-full text-xs font-bold rounded-lg p-2 border bg-slate-800/80 text-white border-white/10 flex items-center justify-between gap-2">
                                <span className="truncate">{activeUnit?.name || "Minaret School"}</span>
                                <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-200 shrink-0">
                                    Assigned
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <nav className="flex-1 px-4 space-y-1 overflow-y-auto custom-scrollbar" role="navigation" aria-label="Main navigation">
                {menuItems.map((item) => {
                    const hasSubItems = item.subItems && item.subItems.length > 0;
                    const isOpen = openMenus.includes(item.name);
                    const isSubItemActive = hasSubItems && item.subItems?.some(sub => pathname === sub.href);
                    const isActive = pathname === item.href || isSubItemActive;

                    const itemClassName = cn(
                        "flex items-center justify-between w-full px-3 py-2 rounded-xl transition-all duration-200 hover:bg-white/10 active:scale-[0.98] group mb-0.5",
                        isActive ? "text-white bg-indigo-600 shadow-xl shadow-indigo-600/20" : "text-white/90 hover:text-white"
                    );

                    const linkClassName = hasSubItems
                        ? cn(
                            "flex items-center gap-3 w-full px-3 py-2 rounded-xl transition-all duration-200 hover:bg-white/10 active:scale-[0.98] group mb-0.5 relative overflow-hidden",
                            pathname === item.href ? "text-white bg-indigo-600 shadow-xl shadow-indigo-600/20" : "text-white/90 hover:text-white"
                          )
                        : cn(
                            "flex items-center gap-3 w-full px-3 py-2 rounded-xl transition-all duration-200 hover:bg-white/10 active:scale-[0.98] group mb-0.5",
                            pathname === item.href ? "text-white shadow-xl bg-indigo-600 shadow-indigo-600/20" : "text-white/90 hover:text-white"
                          );

                    const iconClassName = cn("w-5 h-5", isActive || pathname === item.href ? "text-white" : "text-slate-400 group-hover:text-indigo-300");

                    const chevronColor = "text-white/50 group-hover:text-white";

                    return (
                        <div key={item.name} className="space-y-1">
                            {hasSubItems ? (
                                <button
                                    onClick={() => toggleMenu(item.name)}
                                    aria-expanded={isOpen}
                                    className={itemClassName}
                                >
                                    <div className="flex items-center gap-3">
                                        <item.icon className={iconClassName} />
                                        <span className="font-black text-[14px]">{item.name}</span>
                                    </div>
                                    {isOpen ? <ChevronDown className={cn("w-4 h-4", chevronColor)} /> : <ChevronRight className={cn("w-4 h-4", chevronColor)} />}
                                </button>
                            ) : item.href ? (
                                <Link
                                    href={item.href}
                                    prefetch={false}
                                    className={linkClassName}
                                >
                                    <item.icon className={iconClassName} />
                                    <span className="font-black text-[14px]">
                                        {item.name.replace("Student", alias("student" as any)).replace("Course", alias("course" as any)).replace("Semester", alias("term" as any))}
                                    </span>
                                </Link>
                            ) : null}

                            {hasSubItems && isOpen && (
                                <div className={cn(
                                    "ml-9 space-y-0.5 pl-2 mb-1",
                                    "border-l border-slate-700/50"
                                )}>
                                    {item.subItems?.map((sub) => (
                                        <Link
                                            key={sub.name}
                                            href={sub.href}
                                            prefetch={false}
                                            className={cn(
                                                "block px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all",
                                                pathname === sub.href
                                                    ? "bg-indigo-600/20 text-white"
                                                    : "text-white/90 hover:text-white hover:bg-white/10"
                                            )}
                                        >
                                            {sub.name.replace("Course", isK12 ? "Subject" : "Course").replace("course", isK12 ? "subject" : "course")}
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </nav>

            <div className="p-4 mt-auto space-y-1 relative z-10 border-t border-white/10">
                <Link
                    href="/"
                    prefetch={false}
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-xl transition-all font-semibold text-sm group",
                        pathname === "/"
                            ? "text-white bg-indigo-600 shadow-lg shadow-indigo-600/20"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                    )}
                >
                    <Globe className="w-5 h-5 text-slate-400 group-hover:text-indigo-300" />
                    <span>Public Homepage</span>
                </Link>
                <Link
                    href="/notifications"
                    prefetch={false}
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-xl transition-all font-semibold text-sm group",
                        pathname === "/notifications"
                            ? "text-white bg-indigo-600 shadow-lg shadow-indigo-600/20"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                    )}
                >
                    <Bell className="w-5 h-5 text-slate-400 group-hover:text-indigo-300" />
                    <span>Notifications</span>
                </Link>
                <Link
                    href="/account"
                    prefetch={false}
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-xl transition-all font-semibold text-sm group",
                        pathname === "/account"
                            ? "text-white bg-indigo-600 shadow-lg shadow-indigo-600/20"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                    )}
                >
                    <KeyRound className="w-5 h-5 text-slate-400 group-hover:text-indigo-300" />
                    <span>Username &amp; Password</span>
                </Link>
                <Link
                    href="/profile"
                    prefetch={false}
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-xl transition-all font-semibold text-sm group",
                        pathname === "/profile"
                            ? "text-white bg-indigo-600 shadow-lg shadow-indigo-600/20"
                            : "text-white/85 hover:bg-white/10 hover:text-white"
                    )}
                >
                    <Settings className="w-5 h-5 text-slate-400 group-hover:text-indigo-300" />
                    <span>Settings</span>
                </Link>
                <button
                    onClick={async () => { await signOut({ redirect: false }); window.location.href = '/login'; }}
                    className="flex items-center gap-3 w-full px-3 py-2 rounded-xl transition-all font-bold text-sm text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 mt-1"
                >
                    <LogOut className="w-5 h-5" />
                    <span>Logout</span>
                </button>
            </div>
        </div>
    );

    return (
        <>
            {/* Desktop sidebar */}
            <aside
                className="hidden md:flex md:flex-col shrink-0 w-64 min-h-screen self-stretch border-r border-white/10"
                style={{ backgroundColor: sidebarBg }}
                aria-label="Sidebar navigation"
            >
                <div className="sticky top-0 h-screen w-64 flex flex-col overflow-hidden">
                    {sidebarContent}
                </div>
            </aside>

            {/* Mobile sidebar drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
                        onClick={onClose}
                        aria-hidden="true"
                    />
                    {/* Drawer */}
                    <div
                        className="fixed inset-y-0 left-0 w-64 h-full shadow-2xl shadow-black/50 animate-in slide-in-from-left duration-300"
                        style={{ backgroundColor: sidebarBg }}
                    >
                        {sidebarContent}
                    </div>
                </div>
            )}
        </>
    );
}

