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
    { name: "Dashboard", icon: LayoutDashboard, href: "/" },
    { name: "Student Dossier", icon: FileText, href: "/student/dossier" },
    { name: "Matriculation Oath", icon: ScrollText, href: "/student/matriculation" },
    { name: "Health & Medical Form", icon: Stethoscope, href: "/student/medical" },
    { name: "Course Registration", icon: BookOpen, href: "/student/courses/registration" },
    {
        name: "Academics",
        icon: GraduationCap,
        subItems: [
            { name: "Admission Status", href: "/admission", module: "admission" },
            { name: "Apply for HND / New Program", href: "/applicant" },
            { name: "Course Registration", href: "/student/courses/registration" },
            { name: "Add/Drop Module", href: "/student/registration/add-drop" },
            { name: "My Registrations", href: "/student/courses/registration" },
            { name: "Academic Transcript", href: "/student/transcript", module: "results" },
            { name: "Graduate Documents", href: "/alumni/documents" },
            { name: "Terminal Report Card", href: "/student/report-card" },
            { name: "Weekly Timetable", href: "/student/timetable" },
            { name: "Exam Clearance", href: "/student/clearance", module: "exams_records" },
            { name: "Class Recordings", href: "/student/recordings" },
            { name: "Learning Analytics", href: "/student/analytics", module: "results" },
        ]
    },
    {
        name: "E-Learning & ITS",
        icon: BrainCircuit,
        subItems: [
            { name: "CBT Center", href: "/student/cbt" },
            { name: "CBT Guide", href: "/student/cbt/guide" },
            { name: "SmartBooks", href: "/student/smartbooks", module: "its" },
            { name: "Tutor Feedback", href: "/student/evaluations" },
        ]
    },
    {
        name: "Payments & Wallet",
        icon: Wallet,
        module: "finance",
        subItems: [
            { name: "Finance Dashboard", href: "/student/finance" },
            { name: "My Receipts", href: "/student/finance/receipts" },
            { name: "Apply for Refund", href: "/student/finance/refund" },
        ]
    },
    {
        name: "Attendance",
        icon: ClipboardList,
        subItems: [
            { name: "Scan QR", href: "/student/attendance" },
            { name: "Attendance History", href: "/student/attendance/history" },
            { name: "My Excuses", href: "/student/attendance/excuses" },
        ]
    },
    {
        name: "Sports & Achievements",
        icon: Trophy,
        subItems: [
            { name: "Sports & Athletics", href: "/student/sports", module: "sports" },
            { name: "Hero Series", href: "/student/hero-series", module: "gamification" },
            { name: "My Achievements", href: "/student/achievements", module: "gamification" },
            { name: "Leaderboard", href: "/student/leaderboard", module: "gamification" },
        ]
    },
    {
        name: "Campus Life & Tools",
        icon: Home,
        subItems: [
            { name: "Hostel Management", href: "/hostel", module: "hostels" },
            { name: "Medical Form", href: "/student/medical" },
            { name: "Matriculation Oath", href: "/student/matriculation" },
            { name: "SIWES Portal", href: "/student/siwes", module: "siwes" },
            { name: "Digital ID Card", href: "/student/id-card" },
            { name: "Library & OPAC", href: "/library", module: "library" },
            { name: "Grievances & Appeals", href: "/student/grievances" },
            { name: "Communications", href: "/communications" },
            { name: "Status Changes", href: "/status" },
            { name: "Report General Fault", href: "/maintenance-request" },
            { name: "Vehicle Gate Pass", href: "/student/security-vehicle" },
            { name: "Help & Support Tickets", href: "/student/support-tickets" },
        ]
    },
    { name: "Profile", icon: User, href: "/profile" },
];

const parentMenuItems: MenuItem[] = [
    { name: "My Dashboard", icon: LayoutDashboard, href: "/parent/dashboard" },
    { name: "Pay Wards' Fees (All Branches)", icon: Wallet, href: "/parent/fees" },
    { name: "Communication Center", icon: MessageSquare, href: "/parent/messages" },
    { name: "Financial Overview", icon: Wallet, href: "/parent/finance" },
    { name: "Profile", icon: User, href: "/profile" },
];

const adminMenuItems: MenuItem[] = [
    { name: "Admin Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
    { name: "Master Overwatch", icon: Globe, href: "/super-admin/dashboard", role: "superadmin" },
    { name: "Developer Analytics", icon: Activity, href: "/admin/system/developer-fees", role: "icitify_dev" },
    {
        name: "Portal Settings",
        icon: Settings,
        subItems: [
            { name: "System Settings", href: "/admin/settings" },
            { name: "Environment & API Keys", href: "/admin/settings/env" },
            { name: "Module Governance", href: "/admin/settings/modules" },
            { name: "Theme Customization", href: "/admin/settings/theme" },
            { name: "System Backup", href: "/admin/system/backup" },
            { name: "Integrations", href: "/admin/settings/integrations" },
            { name: "Payment Gateways", href: "/admin/settings/payment-gateways" },
            { name: "Developer APIs", href: "/admin/settings/developer" },
        ]
    },
    { name: "Institutional Units", icon: Award, href: "/admin/settings/units" },
    {
        name: "Academics",
        icon: GraduationCap,
        module: "results",
        subItems: [
            { name: "Create Course", href: "/admin/courses" },
            { name: "Faculties", href: "/admin/faculties" },
            { name: "Departments", href: "/admin/departments" },
            { name: "Programmes", href: "/admin/programmes" },
            { name: "Curriculum Mapping", href: "/admin/curriculum" },
            { name: "Course Assignments", href: "/admin/academics/assignments" },
            { name: "Timetable", href: "/admin/academics/timetable" },
            { name: "Academic Calendar", href: "/admin/calendar" },
            { name: "AI Data Capture", href: "/admin/data-capture", module: "its" },
            { name: "Grading Systems", href: "/admin/settings/grading" },
            { name: "Registration Controls", href: "/admin/registration/controls" },
            { name: "Academic Transcripts", href: "/admin/academics/transcripts" },
            { name: "Graduate Document Requests", href: "/admin/exams-records/documents" },
            { name: "Result Views", href: "/admin/exams-records/results" },
            { name: "Result Processing (Batches)", href: "/admin/result-module" },
            { name: "Result Module - Courses", href: "/admin/result-module/courses" },
            { name: "Result Module - Students", href: "/admin/result-module/students" },
            { name: "Transcript Requests", href: "/admin/result-module/requests" },
            { name: "Grading Scales", href: "/admin/result-module/scales" },
            { name: "Result Module Guide", href: "/admin/result-module/guide" },
            { name: "Academics Guide", href: "/admin/academics/guide" },
            { name: "Quality Assurance", href: "/admin/quality-assurance" },
        ]
    },
    {
        name: "Office of the Registrar",
        icon: Award,
        subItems: [
            { name: "Registrar Dashboard", href: "/admin/registrar" },
            { name: "All Students", href: "/admin/students" },
            { name: "Matriculation Administration", href: "/admin/registrar/matriculation" },
            { name: "Medical Records", href: "/admin/health/medical-records" },
            { name: "Placement Corrections", href: "/admin/students/placement" },
            { name: "Incomplete Admissions", href: "/admin/students/orphans" },
            { name: "Graduation & Clearance", href: "/admin/registrar/clearance" },
            { name: "Senate & Conduct", href: "/admin/registrar/conduct" },
            { name: "Grievances & Appeals", href: "/admin/registrar/grievances" },
            { name: "Alumni Transition", href: "/admin/registrar/alumni" },
            { name: "Exams & Records", href: "/admin/exams-records" },
            { name: "Registrar Guide", href: "/admin/registrar/guide" },
        ]
    },
    {
        name: "LMS & E-Learning",
        icon: BookOpen,
        module: "lms", // Assuming LMS is part of this or separate
        subItems: [
            { name: "Add/Drop Approvals", href: "/admin/students/add-drop" },
            { name: "Registration Approvals", href: "/admin/courses/approvals" },
            { name: "CBT Assessments", href: "/admin/cbt" },
            { name: "CBT Guide", href: "/admin/cbt/guide" },
            { name: "ITS Classroom Mode", href: "/admin/its/classroom", module: "its" },
            { name: "ITS Offline Sync", href: "/admin/its/sync", module: "its" },
            { name: "AI Grading Settings", href: "/admin/settings/ai", module: "its" },
            { name: "Leaderboard Metrics", href: "/admin/settings/leaderboard", module: "gamification" },
        ]
    },
    {
        name: "Finance & Accounting",
        icon: Landmark,
        module: "finance",
        subItems: [
            { name: "Accounting Dashboard", href: "/admin/accounting" },
            { name: "Chart of Accounts", href: "/admin/accounting/coa" },
            { name: "General Ledger", href: "/admin/accounting/ledger" },
            { name: "Trial Balance", href: "/admin/accounting/trial-balance" },
            { name: "Income Statement", href: "/admin/accounting/income" },
            { name: "Balance Sheet", href: "/admin/accounting/balance-sheet" },
            { name: "Audit & Fraud Alerts", href: "/admin/accounting/fraud" },
        ]
    },
    {
        name: "Bursary & Fees",
        icon: Wallet,
        subItems: [
            { name: "K-12 Bursary Hub (All Branches)", href: "/admin/k12/bursary" },
            { name: "Bursar Dashboard", href: "/admin/bursary" },
            { name: "Fee Structures", href: "/admin/bursary/fees" },
            { name: "Admission Templates & Fees", href: "/admin/admission/forms" },
            { name: "Fee Allocations", href: "/admin/bursary/allocations" },
            { name: "Discounts", href: "/admin/bursary/discounts" },
            { name: "Expenditure Requests", href: "/admin/bursary/expenditure" },
            { name: "External Inflows", href: "/admin/bursary/inflows" },
            { name: "Admission Payments", href: "/admin/bursary/admission-payments" },
            { name: "Exam Clearance", href: "/admin/bursary/clearance" },
            { name: "Document Pricing Settings", href: "/admin/bursary/documents" },
            { name: "Scholarships & Trusts", href: "/admin/bursary/scholarships" },
            { name: "Bank Reconciliation", href: "/admin/bursary/reconciliation" },
            { name: "NELFUND Administration", href: "/admin/bursary/nelfund" },
            { name: "All Transactions", href: "/admin/bursary/transactions" },
            { name: "School Bills", href: "/admin/bursary/bills" },
            { name: "Refund Management", href: "/admin/bursary/refunds" },
            { name: "Successful Payments", href: "/admin/bursary/successful-payments" },
            { name: "Verify Receipt", href: "/verify/receipt" },
            { name: "Platform Subscriptions", href: "/admin/bursary/developer-subscriptions" },
            { name: "Financial Reports", href: "/admin/bursary/reports" },
            { name: "Bursary Settings", href: "/admin/bursary/settings" },
            { name: "Bursary Guide", href: "/admin/bursary/guide" },
        ]
    },
    {
        name: "Accounting & Reports",
        icon: Landmark,
        subItems: [
            { name: "Accounting Dashboard", href: "/admin/accounting" },
            { name: "Chart of Accounts", href: "/admin/accounting/coa" },
            { name: "General Ledger", href: "/admin/accounting/ledger" },
            { name: "Profit & Loss", href: "/admin/accounting/reports/pnl" },
            { name: "Balance Sheet", href: "/admin/accounting/reports/balance-sheet" },
            { name: "Fixed Assets", href: "/admin/accounting/assets" },
            { name: "Forecasting", href: "/admin/accounting/forecasting" },
            { name: "Fraud Sentinel", href: "/admin/accounting/fraud" },
            { name: "System Seeder", href: "/admin/accounting/seed" },
        ]
    },
    {
        name: "Analytics & Reports",
        icon: Activity,
        subItems: [
            { name: "Analytics Dashboard", href: "/admin/analytics" },
            { name: "Course Usage", href: "/admin/analytics/course-usage" },
            { name: "Student Participation", href: "/admin/analytics/participation" },
            { name: "Activity & Audit Logs", href: "/admin/security/audit" },
            { name: "Data Hub (Import/Export)", href: "/admin/data" },
        ]
    },
    {
        name: "Human Resources",
        icon: User,
        module: "hr",
        subItems: [
            { name: "Staff Directory", href: "/admin/hr" },
            { name: "Leave Management", href: "/admin/hr/leave" },
            { name: "Payroll Processing", href: "/admin/hr/payroll" },
            { name: "Recruitment (ATS)", href: "/admin/hr/recruitment" },
            { name: "Performance (KPI)", href: "/admin/hr/performance" },
            { name: "Salary Structures", href: "/admin/hr/salary-structures" },
            { name: "ID Card Registry", href: "/admin/hr/id-cards" },
            { name: "ID Card Governance", href: "/admin/hr/id-card-settings" },
            { name: "Relations & Learning", href: "/admin/hr/relations" },
            { name: "HR Settings", href: "/admin/hr/settings" },
        ]
    },
    {
        name: "Admission Management",
        icon: UserCheck,
        module: "admission",
        subItems: [
            { name: "Admission Dashboard", href: "/admin/admission" },
            { name: "Form Builder", href: "/admin/admission/forms" },
            { name: "Admission Letters", href: "/admin/admission/letters" },
            { name: "Applications (V2)", href: "/admin/admission/v2" },
            { name: "Leads (Prospects)", href: "/admin/admission/leads" },
            { name: "Screening & Scoring", href: "/admin/admission/screening" },
            { name: "Scoring Models", href: "/admin/admission/scoring" },
            { name: "Interviews", href: "/admin/admission/interviews" },
            { name: "Waitlist", href: "/admin/admission/waitlist" },
            { name: "Admission Register", href: "/admin/admission/register" },
            { name: "Registration Runner", href: "/admin/admission/registration-runner" },
            { name: "Candidate Validation", href: "/admin/admission/validation" },
            { name: "Programme Requirements", href: "/admin/admission/validation/requirements" },
            { name: "Admission Payments", href: "/admin/admission/payments" },
            { name: "Faculties", href: "/admin/faculties" },
            { name: "Departments", href: "/admin/departments" },
            { name: "Programmes", href: "/admin/programmes" },

            { name: "Intake Analytics", href: "/admin/admission/reports" },
            { name: "All Students", href: "/admin/students" },
            { name: "Placement Corrections", href: "/admin/students/placement" },
            { name: "Incomplete Admissions", href: "/admin/students/orphans" },
            { name: "Admission Settings", href: "/admin/admission/settings" },
            { name: "Admission Guide", href: "/admin/admission/guide" },
        ]
    },
    {
        name: "Marketing & CRM",
        icon: TrendingUp,
        module: "crm",
        subItems: [
            { name: "Leads Dashboard", href: "/admin/crm" },
            { name: "Campaign Tracking", href: "/admin/crm/campaigns" },
            { name: "Marketing Analytics", href: "/admin/crm/analytics" },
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
        ]
    },
    {
        name: "Identity & Access",
        icon: Shield,
        subItems: [
            { name: "User Manager", href: "/admin/users" },
            { name: "Cohort Groups", href: "/admin/cohorts" },
            { name: "Identity Center", href: "/admin/identity" },
            { name: "ICT Print Queue", href: "/admin/ict/print-queue" },
            { name: "ID Card Print Guide", href: "/admin/ict/guide" },
            { name: "Photo Capture", href: "/admin/ict/photo-capture" },
            { name: "Course Reg Print", href: "/admin/ict/course-registrations" },
            { name: "Edit Student Courses", href: "/admin/registration/manage" },
            { name: "Reg Timeline & Controls", href: "/admin/registration/controls" },
            { name: "RBAC Settings", href: "/admin/rbac" },
            { name: "Portal Management", href: "/admin/settings/portal" },
        ]
    },
    { name: "Public Job Board", icon: Briefcase, href: "/jobs" },
    { name: "Academic Calendar", icon: Calendar, href: "/admin/calendar" },
    { name: "Performance Analytics", icon: PieChart, href: "/admin/analytics" },
    {
        name: "Attendance",
        icon: ClipboardList,
        module: "attendance",
        subItems: [
            { name: "Scanner", href: "/admin/attendance" },
            { name: "Reports & Analysis", href: "/admin/attendance/reports" },
            { name: "Attendance Settings", href: "/admin/attendance/settings" },
        ]
    },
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
        name: "Student Promotion",
        icon: ArrowUpCircle,
        subItems: [
            { name: "Promotion", href: "/admin/promotion" },
            { name: "Criteria Setup", href: "/admin/promotion/criteria" },
            { name: "HOD Reports", href: "/admin/promotion/reports" },
        ]
    },
    {
        name: "Communication",
        icon: Megaphone,
        module: "communications",
        subItems: [
            { name: "Broadcast Communications", href: "/admin/communications/broadcasts" },
            { name: "Broadcast Center", href: "/admin/announcements" },
            { name: "Global Forums", href: "/forums" },
            { name: "Direct Messages", href: "/communications" },
        ]
    },
    { name: "Registration Concessions", icon: ShieldAlert, href: "/admin/registration/concessions" },
    {
        name: "Security",
        icon: Shield,
        module: "security",
        subItems: [
            { name: "Security Dashboard", href: "/admin/security" },
            { name: "Password Reset Centre", href: "/admin/security/password-reset" },
            { name: "Audit Logs", href: "/admin/security/audit" },
            { name: "Exam Security", href: "/admin/security/exams" },
            { name: "GDPR Tools", href: "/admin/security/gdpr" },
        ]
    },
    { name: "SIWES Management", icon: Briefcase, href: "/admin/siwes", module: "siwes" },
    {
        name: "CMS & Website",
        icon: Globe,
        module: "cms",
        subItems: [
            { name: "Pages Manager", href: "/admin/cms" },
            { name: "Menu Builder", href: "/admin/cms/menus" },
            { name: "Homepage Builder", href: "/admin/cms/homepage" },
        ]
    },
    {
        name: "Sports & Athletics",
        icon: Trophy,
        module: "sports",
        subItems: [
            { name: "Sports Dashboard", href: "/admin/sports" },
            { name: "Team Manager", href: "/admin/sports/teams" },
            { name: "Fixtures & Results", href: "/admin/sports/fixtures" },
            { name: "Sports Inventory", href: "/admin/sports/inventory" },
            { name: "Sports CMS & News", href: "/admin/cms/sports" },
        ]
    },
    {
        name: "Library Management",
        icon: BookOpen,
        module: "library",
        subItems: [
            { name: "Library OPAC Hub", href: "/library" },
            { name: "Manage Collections", href: "/admin/library" },
            { name: "Webcam Scanner", href: "/library/scan" },
        ]
    },
    {
        name: "Inventory & Stock",
        icon: Package,
        module: "inventory",
        subItems: [
            { name: "Inventory Dashboard", href: "/admin/inventory" },
            { name: "Stock Movement", href: "/admin/inventory/transactions" },
            { name: "Suppliers & Vendors", href: "/admin/inventory/suppliers" },
        ]
    },
    {
        name: "Works & Maintenance",
        icon: Wrench,
        subItems: [
            { name: "Works Dashboard", href: "/admin/works-maintenance" },
            { name: "Supervisor Console", href: "/admin/maintenance-head" },
            { name: "Report Campus Fault", href: "/maintenance-request" },
        ]
    },
    {
        name: "Helpdesk Support",
        icon: HelpCircle,
        subItems: [
            { name: "Support Console", href: "/admin/support" },
        ]
    },
    {
        name: "Campus Security",
        icon: Shield,
        subItems: [
            { name: "Master Analytics", href: "/admin/security-director/analytics" },
            { name: "Visitor Management", href: "/admin/security-director/visitors" },
            { name: "Lost & Found", href: "/admin/security-director/lost-and-found" },
            { name: "Gate Scan & Patrols", href: "/staff/security-officer" },
        ]
    },
];

const dvcMenuItems: MenuItem[] = [
    { name: "DVC Dashboard", icon: LayoutDashboard, href: "/admin/dashboard" },
    { name: "All Students", icon: UsersIcon, href: "/admin/students" },
    { name: "Staff Directory", icon: UsersIcon, href: "/admin/hr" },
    { name: "Registration Concessions", icon: ShieldAlert, href: "/admin/registration/concessions" },
    { name: "Profile", icon: User, href: "/profile" },
];

const staffMenuItems: MenuItem[] = [
    { name: "Dashboard", icon: LayoutDashboard, href: "/staff/dashboard" },
    { name: "Digital C.A. Sheet", icon: Calculator, href: "/staff/ca-sheet" },
    {
        name: "Academics & Teaching",
        icon: GraduationCap,
        subItems: [
            { name: "Digital C.A. Sheet", href: "/staff/ca-sheet" },
            { name: "Result Grading", href: "/staff/results" },
            { name: "Master Broadsheet", href: "/admin/k12/broadsheet" },
            { name: "Assignments", href: "/staff/assignments" },
            { name: "Lesson Notes", href: "/staff/courses" },
            { name: "Weekly Timetable", href: "/staff/timetable" },
            { name: "Class Recordings", href: "/staff/recordings" },
        ]
    },
    {
        name: "E-Learning & Feedback",
        icon: BrainCircuit,
        subItems: [
            { name: "CBT Quizzes", href: "/staff/quizzes" },
            { name: "Student Evaluations", href: "/staff/feedback" },
        ]
    },
    {
        name: "Attendance",
        icon: ClipboardCheck,
        subItems: [
            { name: "Session Manager", href: "/staff/attendance" },
            { name: "Course Attendance", href: "/staff/attendance/course" },
            { name: "Excuse Review", href: "/staff/attendance/excuses" },
        ]
    },
    {
        name: "Financials & HR",
        icon: Wallet,
        subItems: [
            { name: "My Payslips", href: "/staff/payslips" },
            { name: "Expenditure Requests", href: "/staff/expenditure" },
            { name: "Staff ID Card", href: "/staff/id-card" },
            { name: "Print Tasks", href: "/staff/print-tasks" },
        ]
    },
    {
        name: "Campus & Development",
        icon: Home,
        subItems: [
            { name: "Sports Coaching", href: "/staff/sports", module: "sports" },
            { name: "Growth & Certifications", href: "/staff/growth" },
            { name: "Library Portal", href: "/library", module: "library" },
            { name: "Communications", href: "/communications" },
        ]
    },
    {
        name: "Works & Maintenance",
        icon: Wrench,
        subItems: [
            { name: "Technician Tasks", href: "/staff/maintenance-tasks" },
            { name: "Report General Fault", href: "/maintenance-request" },
        ]
    },
    {
        name: "Campus Security",
        icon: Shield,
        subItems: [
            { name: "Security Console", href: "/staff/security-officer" },
        ]
    },
    { name: "Profile", icon: User, href: "/profile" },
];

export function Sidebar({ enabledModules = {}, mobileOpen = false, onClose }: {
    enabledModules?: Record<string, boolean>;
    mobileOpen?: boolean;
    onClose?: () => void;
}) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { activeUnit, availableUnits, switchUnit, isK12, branchBranding } = useBranch();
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

    const sidebarContent = (
        <div 
            className={cn(
                "flex flex-col h-screen w-64 border-r",
                isStudent ? "bg-white border-slate-100 text-slate-800 shadow-sm" : "text-white border-white/10"
            )}
            style={{ backgroundColor: branchBranding?.secondaryColor || 'var(--brand-secondary, #0f172a)' }}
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
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Active Branch</label>
                            {activeUnit?.type && (
                                <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                                    {activeUnit.type}
                                </span>
                            )}
                        </div>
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

            <div className={cn(
                "p-4 mt-auto space-y-1 relative z-10",
                isStudent ? "bg-emerald-900 text-white" : "border-t border-slate-800"
            )}>
                <Link
                    href="/"
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm",
                        isStudent ? "text-emerald-100 hover:bg-emerald-800 hover:text-white" : "text-slate-300 hover:bg-slate-800"
                    )}
                >
                    <Globe className={cn("w-5 h-5", isStudent ? "text-emerald-300" : "text-slate-400")} />
                    <span>Public Homepage</span>
                </Link>
                <Link
                    href="/notifications"
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm",
                        isStudent ? "text-blue-100 hover:bg-blue-800 hover:text-white" : "text-slate-300 hover:bg-slate-800"
                    )}
                >
                    <Bell className={cn("w-5 h-5", isStudent ? "text-amber-300" : "text-amber-400")} />
                    <span>Notifications</span>
                </Link>
                <Link
                    href="/account"
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm",
                        isStudent ? "text-blue-100 hover:bg-blue-800 hover:text-white" : "text-slate-300 hover:bg-slate-800"
                    )}
                >
                    <KeyRound className={cn("w-5 h-5", isStudent ? "text-sky-300" : "text-slate-400")} />
                    <span>Username &amp; Password</span>
                </Link>
                <Link
                    href="/profile"
                    className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm",
                        isStudent ? "text-emerald-100 hover:bg-emerald-800 hover:text-white" : "text-slate-300 hover:bg-slate-800"
                    )}
                >
                    <Settings className={cn("w-5 h-5", isStudent ? "text-emerald-300" : "text-slate-400")} />
                    <span>Settings</span>
                </Link>
                <button
                    onClick={async () => { await signOut({ redirect: false }); window.location.href = '/login'; }}
                    className={cn(
                        "flex items-center gap-3 w-full px-3 py-2 rounded-lg transition-all font-bold text-sm",
                        isStudent ? "text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-900/20 mt-3" : "text-red-400 hover:bg-red-500/10"
                    )}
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
            <aside className="hidden md:block shrink-0 sticky top-0 h-screen" aria-label="Sidebar navigation">
                {sidebarContent}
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
                    <div className="fixed inset-y-0 left-0 w-64 shadow-2xl shadow-black/50 animate-in slide-in-from-left duration-300">
                        {sidebarContent}
                    </div>
                </div>
            )}
        </>
    );
}

