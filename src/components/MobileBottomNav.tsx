"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Calculator,
    FileSpreadsheet,
    GraduationCap,
    Home,
    KeyRound,
    Menu,
    NotebookPen,
    QrCode,
    Settings,
} from "lucide-react";

interface MobileBottomNavProps {
    role: string;
    onOpenMenu: () => void;
}

export function MobileBottomNav({ role, onOpenMenu }: MobileBottomNavProps) {
    const pathname = usePathname();
    const r = (role || "").toLowerCase();

    const isAdmin = ["admin", "superadmin", "dvc", "icitify_dev", "registrar"].includes(r);
    const isStaff = ["staff", "hod", "dean"].includes(r);
    const isStudent = ["student", "fresher", "applicant"].includes(r);

    const items = isAdmin
        ? [
              { label: "Home", href: "/admin/dashboard", icon: Home },
              { label: "Reports", href: "/admin/k12/reports", icon: FileSpreadsheet },
              { label: "Setup", href: "/admin/k12/setup", icon: Settings },
              { label: "Attend", href: "/admin/e-attendance", icon: QrCode },
          ]
        : isStaff
        ? [
              { label: "Home", href: "/staff/dashboard", icon: Home },
              { label: "C.A. Sheet", href: "/staff/ca-sheet", icon: Calculator },
              { label: "Results", href: "/staff/results", icon: GraduationCap },
              { label: "Account", href: "/account", icon: KeyRound },
          ]
        : isStudent
        ? [
              { label: "Home", href: "/dashboard", icon: Home },
              { label: "QR Pass", href: "/student/e-attendance", icon: QrCode },
              { label: "Tasks", href: "/student/assignments", icon: NotebookPen },
              { label: "Account", href: "/account", icon: KeyRound },
          ]
        : [
              { label: "Home", href: "/dashboard", icon: Home },
              { label: "Account", href: "/account", icon: KeyRound },
          ];

    return (
        <nav
            aria-label="Mobile bottom navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] pb-safe"
        >
            <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
                {items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(item.href + "/");
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                                active ? "text-blue-700" : "text-slate-500 active:text-blue-700"
                            }`}
                        >
                            <div
                                className={`p-1.5 rounded-xl transition-colors ${
                                    active ? "bg-blue-100 text-blue-700" : ""
                                }`}
                            >
                                <Icon className="w-5 h-5" />
                            </div>
                            <span className="truncate max-w-[64px]">{item.label}</span>
                        </Link>
                    );
                })}
                <button
                    type="button"
                    onClick={onOpenMenu}
                    className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-500 active:text-blue-700"
                >
                    <div className="p-1.5 rounded-xl">
                        <Menu className="w-5 h-5" />
                    </div>
                    <span>Menu</span>
                </button>
            </div>
        </nav>
    );
}
