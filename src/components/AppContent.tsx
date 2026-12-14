"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";

const Sidebar = dynamic(() => import("@/components/Sidebar").then((mod) => mod.Sidebar), { 
    ssr: false,
    loading: () => (
        <aside className="hidden md:block shrink-0" aria-label="Sidebar navigation">
            <div 
                className="flex flex-col h-screen w-64 text-white border-r border-white/10" 
                style={{ backgroundColor: 'var(--brand-secondary, #0f172a)' }}
            />
        </aside>
    )
});
const ApplicantSidebar = dynamic(() => import("@/components/ApplicantSidebar").then((m) => m.ApplicantSidebar), { ssr: false });
const BursaryBot = dynamic(() => import("@/components/BursaryBot"), { ssr: false });
const AIVoiceCoach = dynamic(() => import("@/components/ai/AIVoiceCoach").then((m) => m.AIVoiceCoach), { ssr: false });
const IntelligentTutoringSystem = dynamic(() => import("@/components/ai/IntelligentTutoringSystem").then((m) => m.IntelligentTutoringSystem), { ssr: false });
const CommandPalette = dynamic(() => import("@/components/CommandPalette").then((m) => m.CommandPalette), { ssr: false });
const PublicNavbar = dynamic(() => import("@/components/PublicNavbar").then((m) => m.PublicNavbar), { ssr: false });
const PublicFooter = dynamic(() => import("@/components/PublicFooter").then((m) => m.PublicFooter), { ssr: false });
import { useSession } from "next-auth/react";
import { Lock, GraduationCap, ShieldOff, Ban, EyeOff, Menu } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useBranch } from "@/providers/BranchProvider";
import { MobileBottomNav } from "@/components/MobileBottomNav";

const statusConfig: Record<string, { label: string; color: string; bgColor: string; icon: any; message: string }> = {
    graduated: {
        label: "Graduated",
        color: "text-blue-800",
        bgColor: "bg-blue-50 border-blue-200",
        icon: <GraduationCap className="w-5 h-5 text-blue-600" />,
        message: "Your account is in view-only mode. You can view your records and transcript but cannot make changes.",
    },
    withdrawn: {
        label: "Withdrawn",
        color: "text-red-800",
        bgColor: "bg-red-50 border-red-200",
        icon: <Ban className="w-5 h-5 text-red-600" />,
        message: "Your account has been withdrawn. Contact the registrar for more information.",
    },
    suspended: {
        label: "Suspended",
        color: "text-amber-800",
        bgColor: "bg-amber-50 border-amber-200",
        icon: <ShieldOff className="w-5 h-5 text-amber-600" />,
        message: "Your account is suspended. Contact the registrar to resolve this.",
    },
    rusticated: {
        label: "Rusticated",
        color: "text-purple-800",
        bgColor: "bg-purple-50 border-purple-200",
        icon: <EyeOff className="w-5 h-5 text-purple-600" />,
        message: "Your account is rusticated. Contact the registrar for more information.",
    },
};

// Pages that restricted students can still access (view-only)
const allowedPaths = [
    "/", "/login", "/register", "/profile",
    "/student/transcript", "/student/id-card",
    "/student/analytics", "/student/achievements",
    "/student/leaderboard", "/student/attendance/history",
    "/results", "/communications",
];

function isPathAllowed(pathname: string): boolean {
    return allowedPaths.some(p => pathname === p || pathname.startsWith(p + "/"));
}

export function AppContent({ children, enabledModules }: { children: React.ReactNode; enabledModules?: Record<string, boolean> }) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { branchBranding, activeUnit } = useBranch();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Auto-close mobile drawer on route change
    useEffect(() => {
        setMobileOpen(false);
    }, [pathname]);

    const isAuthPage = pathname === "/login" || 
                       pathname === "/register" || 
                       pathname === "/forgot-password" || 
                       pathname === "/reset-password" || 
                       pathname.startsWith("/verify-email") ||
                       pathname.startsWith("/student-lookup") ||
                       pathname.startsWith("/find-account");

    if (!pathname) return null;

    // Standalone security checkpoint or public application portals with their own header: never render left sidebar
    if (
        pathname === "/change-password" ||
        pathname.startsWith("/alumni/certificate") ||
        pathname.startsWith("/transcript-application") ||
        pathname.startsWith("/verify/certificate")
    ) {
        return <>{children}</>;
    }

    const isPublic = pathname === "/" || 
                     pathname === "/about" || 
                     pathname === "/contact" || 
                     pathname === "/login" || 
                     pathname === "/register" || 
                     pathname === "/forgot-password" ||
                     pathname === "/reset-password" ||
                     pathname.startsWith("/student-lookup") ||
                     pathname.startsWith("/find-account") ||
                     pathname.startsWith("/guide/returning-students") ||
                     (pathname.startsWith("/guide") && !pathname.startsWith("/guide/applicants")) ||
                     pathname.startsWith("/verify-email") ||
                     (pathname.startsWith("/p/") && !pathname.startsWith("/profile")) ||
                     pathname.startsWith("/blog") ||
                     pathname.startsWith("/jobs") ||
                     pathname.startsWith("/journal") ||
                     pathname.startsWith("/api/articles") ||
                     pathname.startsWith("/api/journal");
    
    if (isPublic) {
        if (isAuthPage) return <>{children}</>;
        return (
            <div className="flex flex-col min-h-screen bg-white">
                <PublicNavbar />
                <main className="flex-1">{children}</main>
                <PublicFooter />
            </div>
        );
    }

    const userStatus = (session?.user as any)?.status;
    const userRole = (session?.user as any)?.role;

    // Applicant Portal unification: Ensure ALL applicant pages use the ApplicantSidebar
    const isApplicantFlow = pathname.startsWith("/applicant") || 
                            pathname.startsWith("/guide/applicants") ||
                            (userRole === 'applicant' && !pathname.startsWith("/admin") && !pathname.startsWith("/staff"));

    if (isApplicantFlow) {
        return (
            <div className="min-h-screen bg-slate-950 flex flex-col md:flex-row print:bg-white">
                <div className="print:hidden z-50">
                    <ApplicantSidebar />
                </div>
                <main className="flex-1 h-screen overflow-y-auto bg-slate-50 text-slate-900 min-w-0 print:p-0 print:overflow-visible print:bg-white">
                    {children}
                </main>
                <MobileBottomNav role={(session?.user as any)?.role || ""} onOpenMenu={() => setMobileOpen(true)} />
            </div>
        );
    }

    const isAdminArea = pathname.startsWith("/admin");
    const isStaffArea = pathname.startsWith("/staff");
    const isRestricted = userRole === 'student' && userStatus && userStatus !== 'active' && statusConfig[userStatus];
    const statusInfo = isRestricted ? statusConfig[userStatus] : null;
    const isBlocked = isRestricted && !isPathAllowed(pathname) && !isAdminArea && !isStaffArea;

    return (
        <div className="flex bg-slate-50 min-h-screen text-slate-900">
            <Sidebar
                enabledModules={enabledModules}
                mobileOpen={mobileOpen}
                onClose={() => setMobileOpen(false)}
            />
            <div className="flex-1 flex flex-col min-w-0">
                {/* Mobile header bar */}
                <header className="md:hidden sticky top-0 z-40 text-white px-4 py-3 flex items-center gap-3 shadow-lg" style={{ backgroundColor: branchBranding?.secondaryColor || "#0f172a" }}>
                    <button
                        onClick={() => setMobileOpen(true)}
                        className="p-1.5 rounded-lg hover:bg-white/10 transition-all"
                        aria-label="Open navigation menu"
                    >
                        <Menu className="w-6 h-6" />
                    </button>
                    <div className="flex items-center gap-2">
                          <div className="p-1 bg-white rounded-lg">
                              <img src={branchBranding?.logoUrl || "/minaret-logo-placeholder.svg"} alt={branchBranding?.name || "Minaret School Logo"} className="w-5 h-5 object-contain" onError={(e) => { e.currentTarget.src = "/minaret-logo-placeholder.svg"; }} />
                          </div>
                          <div className="flex flex-col">
                              <span className="font-black text-sm truncate">{branchBranding?.name || "Minaret Portal"}</span>
                              {(session?.user as any)?.matricNumber && (
                                  <span className="text-[10px] text-slate-300 font-mono tracking-widest leading-none">{(session?.user as any)?.matricNumber}</span>
                              )}
                          </div>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        <NotificationBell />
                    </div>
                </header>

                {/* Desktop top bar */}
                <div className="hidden md:flex items-center justify-between px-6 py-3 bg-white border-b border-slate-100 shadow-sm sticky top-0 z-30 gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <img src={branchBranding?.logoUrl || "/minaret-logo-placeholder.svg"} alt={branchBranding?.name || "Logo"} className="w-7 h-7 rounded-lg object-contain border border-slate-200 p-0.5 bg-white shrink-0" onError={(e) => { e.currentTarget.src = "/minaret-logo-placeholder.svg"; }} />
                        <span className="font-extrabold text-blue-950 text-sm truncate">{branchBranding?.name || "Minaret Portal"}</span>
                        {activeUnit?.code && (<span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wider shrink-0">{activeUnit.code}</span>)}
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-700 truncate">{(session?.user as any)?.name}</span>
                        {(session?.user as any)?.matricNumber && (
                             <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md text-xs font-mono font-bold tracking-widest border border-slate-200 shadow-sm">
                                 {(session?.user as any)?.matricNumber}
                             </span>
                        )}
                    </div>
                    <NotificationBell />
                </div>

                <main className="flex-1 overflow-y-auto relative pb-20 md:pb-0" role="main">

                    {statusInfo && (
                        <div className={`px-4 py-3 border-b flex items-center gap-3 ${statusInfo.bgColor}`}>
                            {statusInfo.icon}
                            <div>
                                <span className={`font-black text-xs uppercase tracking-widest ${statusInfo.color}`}>
                                    {statusInfo.label}
                                </span>
                                <p className={`text-xs font-medium ${statusInfo.color} opacity-80`}>
                                    {statusInfo.message}
                                </p>
                            </div>
                            <Lock className={`w-4 h-4 ml-auto ${statusInfo.color} opacity-50`} />
                        </div>
                    )}
                    {isBlocked ? (
                        <div className="flex items-center justify-center min-h-[60vh]">
                            <div className="text-center space-y-4 max-w-md">
                                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
                                    <Lock className="w-8 h-8 text-slate-400" />
                                </div>
                                <h2 className="text-xl font-black text-slate-900 uppercase">Access Restricted</h2>
                                <p className="text-sm text-slate-500 font-medium">
                                    This page is not available for your current account status ({statusInfo?.label}).
                                    You can still view your dashboard, transcript, and profile.
                                </p>
                            </div>
                        </div>
                    ) : (
                        children
                    )}
                    {isAdminArea && <BursaryBot />}
                    {!isAdminArea && !isStaffArea && !isPublic && userRole === 'student' && <IntelligentTutoringSystem />}
                    {!isAdminArea && !isStaffArea && !isPublic && userRole === 'student' && <AIVoiceCoach />}
                    {!isPublic && <CommandPalette userRole={userRole || 'student'} />}
                </main>
            </div>
        </div>
    );
}
