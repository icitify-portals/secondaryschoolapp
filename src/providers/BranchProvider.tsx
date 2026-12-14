"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { getInstitutionalUnits, getMyAssignedUnitId } from "@/actions/institutional_units";
import type { SchoolSection } from "@/lib/levels";

interface AliasConfig {
    student: string;
    course: string;
    term: string;
    faculty: string;
    department: string;
}

export interface BranchBranding {
    name: string;
    shortName: string;
    logoUrl: string;
    motto: string;
    address: string;
    email: string;
    phone: string;
    primaryColor: string;
    secondaryColor: string;
    principalName?: string;
    principalTitle?: string;
}

export interface BranchCalendarSettings {
    activeTerm: number;
    resumptionDate: string;
    vacationDate: string;
    nextTermBegins: string;
    recordingDeadlineDate: string;
    recordingDeadlineNote: string;
    lockRecordingAfterDeadline: boolean;
}

export interface BranchGradingSettings {
    caWeight: number;
    examWeight: number;
    passMark: number;
    promoMinAvg: number;
    requireEngMathForPromotion: boolean;
}

export interface BranchReportCardSettings {
    showSubjectPosition: boolean;
    showClassPosition: boolean;
    enableThirdTermCumulative: boolean;
    allowParentResultView: boolean;
}

export interface BranchOperationsSettings {
    enableCaSheet: boolean;
    enableEAttendance: boolean;
    enableParentAttendanceAlerts: boolean;
    enableAssignments: boolean;
    enableCbtQuizzes: boolean;
    allowSelfPasswordChange: boolean;
}

export interface BranchEnvironmentSettings {
    branding: BranchBranding;
    calendar: BranchCalendarSettings;
    grading: BranchGradingSettings;
    reportCard: BranchReportCardSettings;
    operations: BranchOperationsSettings;
}

interface BranchContextType {
    activeUnit: any | null;
    availableUnits: any[];
    canSwitchBranch: boolean;
    switchUnit: (unitId: number) => void;
    aliases: AliasConfig;
    branchBranding: BranchBranding;
    branchSettings: BranchEnvironmentSettings;
    isK12: boolean;
    schoolSection: SchoolSection;
    loading: boolean;
    refreshUnits: () => Promise<void>;
}

const defaultTertiaryAliases: AliasConfig = {
    student: "Student",
    course: "Course",
    term: "Semester",
    faculty: "Faculty",
    department: "Department",
};

const defaultK12Aliases: AliasConfig = {
    student: "Student",
    course: "Subject",
    term: "Term",
    faculty: "Section",
    department: "Class / Stream",
};

function inferSchoolSection(unit: any, settings: Record<string, any>): SchoolSection {
    if (settings?.schoolSection) return settings.schoolSection as SchoolSection;
    if (!unit) return "secondary";
    if (unit.academicTier !== "k12") return "tertiary";
    const typeNorm = String(unit.type || unit.name || "").toLowerCase();
    if (typeNorm.includes("nursery") || typeNorm.includes("creche") || typeNorm.includes("pre")) return "nursery";
    if (typeNorm.includes("primary")) return "primary";
    if (typeNorm.includes("junior")) return "junior_secondary";
    if (typeNorm.includes("senior")) return "senior_secondary";
    if (typeNorm.includes("secondary") || typeNorm.includes("high") || typeNorm.includes("college")) return "secondary";
    return "combined_k12";
}

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export function BranchProvider({ children, initialUnitId }: { children: React.ReactNode; initialUnitId?: string }) {
    const { data: session } = useSession();
    const [activeUnit, setActiveUnit] = useState<any | null>(null);
    const [availableUnits, setAvailableUnits] = useState<any[]>([]);
    const [canSwitchBranch, setCanSwitchBranch] = useState<boolean>(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (session?.user) {
            fetchUnits();
        }
    }, [session]);

    const fetchUnits = async () => {
        setLoading(true);
        const [allUnits, assignment] = await Promise.all([
            getInstitutionalUnits(),
            getMyAssignedUnitId(),
        ]);
        const activeOnly = allUnits.filter((u: any) => u.unit?.isActive !== false);
        const units = activeOnly.length > 0 ? activeOnly : allUnits;

        if (assignment.locked && assignment.unitId) {
            const lockedUnit = units.find((u: any) => u.unit.id === assignment.unitId) || units[0];
            setCanSwitchBranch(false);
            setAvailableUnits(lockedUnit ? [lockedUnit] : []);
            if (lockedUnit) {
                setActiveUnit(lockedUnit.unit);
                if (typeof window !== "undefined") {
                    localStorage.setItem("activeUnitId", lockedUnit.unit.id.toString());
                }
                document.cookie = `activeUnitId=${lockedUnit.unit.id}; path=/; max-age=31536000`;
            }
            setLoading(false);
            return;
        }

        setCanSwitchBranch(true);
        setAvailableUnits(units);

        // Default to saved unit from server/localStorage, or first active branch
        const savedUnitId = initialUnitId || (typeof window !== "undefined" ? localStorage.getItem("activeUnitId") : null);
        const defaultUnit = units.find((u: any) => u.unit.id === Number(savedUnitId)) || units[0];

        if (defaultUnit) {
            setActiveUnit(defaultUnit.unit);
            document.cookie = `activeUnitId=${defaultUnit.unit.id}; path=/; max-age=31536000`;
        }
        setLoading(false);
    };

    const switchUnit = (unitId: number) => {
        if (!canSwitchBranch) return;
        const unit = availableUnits.find((u: any) => u.unit.id === unitId);
        if (unit) {
            setActiveUnit(unit.unit);
            localStorage.setItem("activeUnitId", unitId.toString());
            document.cookie = `activeUnitId=${unitId}; path=/; max-age=31536000`;
            window.location.reload();
        }
    };

    const parseSettings = (settingsStr: string | null) => {
        try {
            return settingsStr ? JSON.parse(settingsStr) : {};
        } catch {
            return {};
        }
    };

    const settings = parseSettings(activeUnit?.settings);
    const isK12 = activeUnit?.academicTier === "k12";
    const schoolSection = inferSchoolSection(activeUnit, settings);
    const baseAliases = isK12
        ? {
              ...defaultK12Aliases,
              student: schoolSection === "nursery" || schoolSection === "primary" ? "Pupil" : "Student",
          }
        : defaultTertiaryAliases;
    const aliases = { ...baseAliases, ...(settings.aliases || {}) };

    const rawBranding = settings.branding || {};
    const branchBranding: BranchBranding = {
        name: rawBranding.name || activeUnit?.name || "Minaret School",
        shortName: rawBranding.shortName || activeUnit?.name || "Minaret Portal",
        logoUrl: rawBranding.logoUrl || "/minaret-logo-placeholder.svg",
        motto: rawBranding.motto || "Knowledge, Discipline & Excellence",
        address: rawBranding.address || "",
        email: rawBranding.email || "",
        phone: rawBranding.phone || "",
        primaryColor: rawBranding.primaryColor || "#1d4ed8",
        secondaryColor: rawBranding.secondaryColor || "#0f172a",
        principalName: rawBranding.principalName || "",
        principalTitle: rawBranding.principalTitle || activeUnit?.headTitle || "Principal",
    };

    const rawCal = settings.calendar || {};
    const rawGrad = settings.grading || {};
    const rawRep = settings.reportCard || {};
    const rawOps = settings.operations || {};

    const branchSettings: BranchEnvironmentSettings = {
        branding: branchBranding,
        calendar: {
            activeTerm: Number(rawCal.activeTerm || 1),
            resumptionDate: rawCal.resumptionDate || "",
            vacationDate: rawCal.vacationDate || "",
            nextTermBegins: rawCal.nextTermBegins || "",
            recordingDeadlineDate: rawCal.recordingDeadlineDate || "",
            recordingDeadlineNote: rawCal.recordingDeadlineNote || "",
            lockRecordingAfterDeadline: Boolean(rawCal.lockRecordingAfterDeadline),
        },
        grading: {
            caWeight: Number(rawGrad.caWeight ?? settings.caWeight ?? 40),
            examWeight: Number(rawGrad.examWeight ?? settings.examWeight ?? 60),
            passMark: Number(rawGrad.passMark ?? 40),
            promoMinAvg: Number(rawGrad.promoMinAvg ?? 45),
            requireEngMathForPromotion: rawGrad.requireEngMathForPromotion !== false,
        },
        reportCard: {
            showSubjectPosition: rawRep.showSubjectPosition !== false,
            showClassPosition: rawRep.showClassPosition !== false,
            enableThirdTermCumulative: rawRep.enableThirdTermCumulative !== false,
            allowParentResultView: rawRep.allowParentResultView !== false,
        },
        operations: {
            enableCaSheet: rawOps.enableCaSheet !== false,
            enableEAttendance: rawOps.enableEAttendance !== false,
            enableParentAttendanceAlerts: rawOps.enableParentAttendanceAlerts !== false,
            enableAssignments: rawOps.enableAssignments !== false,
            enableCbtQuizzes: rawOps.enableCbtQuizzes !== false,
            allowSelfPasswordChange: rawOps.allowSelfPasswordChange !== false,
        },
    };

    // Dynamically sync browser title & CSS theme variables whenever active branch changes
    useEffect(() => {
        if (!activeUnit || typeof document === "undefined") return;
        document.title = `${branchBranding.name} | Portal`;
        document.documentElement.style.setProperty("--brand-primary", branchBranding.primaryColor);
        document.documentElement.style.setProperty("--brand-secondary", branchBranding.secondaryColor);
    }, [activeUnit?.id, branchBranding.name, branchBranding.primaryColor, branchBranding.secondaryColor]);

    return (
        <BranchContext.Provider
            value={{
                activeUnit,
                availableUnits,
                canSwitchBranch,
                switchUnit,
                aliases,
                branchBranding,
                branchSettings,
                isK12,
                schoolSection,
                loading,
                refreshUnits: fetchUnits,
            }}
        >
            {children}
        </BranchContext.Provider>
    );
}

export function useBranch() {
    const context = useContext(BranchContext);
    if (context === undefined) {
        throw new Error("useBranch must be used within a BranchProvider");
    }
    return context;
}
