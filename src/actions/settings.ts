"use server";

import { db } from "@/db/db";
import { systemConfig, academicSessions, schoolScheduleSettings, studentGroups, institutionalUnits, systemSettings, systemModules } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { encrypt, decrypt } from "@/lib/encryption";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { hasPermission, hasRole } from "@/lib/rbac";
import { redis } from "@/lib/redis";

const DEFAULT_SETTINGS: Record<string, string> = {
    "module.live_classes": "true",
    "module.hostels": "true",
    "module.results": "true",
    "module.admission": "true",
    "module.finance": "true",
    "module.hr": "true",
    "module.its": "true",
    "module.gamification": "true",
    "module.parent_portal": "true",
    "module.sports": "true",
    "module.library": "false",
    "system.theme": "default",
    "system.maintenance_mode": "false",
    "grading.default_proration": "false",
    "livekit.url": process.env.NEXT_PUBLIC_LIVEKIT_URL || "wss://live-class-ucgxm7sq.livekit.cloud",
    "livekit.api_key": process.env.LIVEKIT_API_KEY || "APIYD64Zp79j7ud",
    "livekit.api_secret": process.env.LIVEKIT_API_SECRET || "YJzE2eo5fLAMH9T8bw9ZQjPcdcS0BHzembbSj9tyhTpB",
};

/**
 * System Configuration Actions
 */

export async function updateTerminology(unitId: number, key: string, value: string) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        const fullKey = `unit_${unitId}_${key}`;
        return await updateSystemSetting(fullKey, value, 'terminology');
    } catch (error) {
        return { success: false, error: "Failed to update terminology" };
    }
}

export async function getPortalSettings() {
    try {
        const settings = await db.select().from(systemConfig);
        
        // Decrypt sensitive values
        return settings.map(s => ({
            ...s,
            value: s.isEncrypted ? decrypt(s.value) : s.value
        }));
    } catch (error: any) {
        if (error?.digest?.includes("DYNAMIC_SERVER_USAGE") || error?.name === "DynamicServerError") throw error;
        console.error("Failed to fetch settings:", error);
        return [];
    }
}

export async function getSettingByKey(key: string) {
    try {
        // 1. Check modern system_config
        const [setting] = await db.select().from(systemConfig).where(eq(systemConfig.key, key)).limit(1);
        if (setting) {
            return setting.isEncrypted ? decrypt(setting.value) : setting.value;
        }

        // 2. Fallback to legacy system_settings
        const [legacy] = await db.select().from(systemSettings).where(eq(systemSettings.settingKey, key)).limit(1);
        if (legacy) {
            return legacy.settingValue;
        }

        // 3. Fallback to hardcoded defaults
        return DEFAULT_SETTINGS[key] || null;
    } catch (error: any) {
        if (error?.digest?.includes("DYNAMIC_SERVER_USAGE") || error?.name === "DynamicServerError") throw error;
        console.error(`Failed to fetch setting ${key}:`, error);
        return DEFAULT_SETTINGS[key] || null;
    }
}

export async function updateSystemSetting(key: string, value: string, group: string = 'general', isEncrypted: boolean = false) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        const finalValue = isEncrypted ? encrypt(value) : value;

        const [existing] = await db.select().from(systemConfig).where(eq(systemConfig.key, key)).limit(1);

        if (existing) {
            await db.update(systemConfig)
                .set({ value: finalValue, configGroup: group, isEncrypted })
                .where(eq(systemConfig.key, key));
        } else {
            await db.insert(systemConfig).values({
                key,
                value: finalValue,
                configGroup: group,
                isEncrypted
            });
        }

        revalidatePath("/admin/settings/integrations");
        return { success: true };
    } catch (error) {
        console.error(`Failed to update setting ${key}:`, error);
        return { success: false, error: "Failed to save setting." };
    }
}

/**
 * Migration Helpers for compatibility with existing modules
 */

export async function getIDCardSettings() {
    const enabled = await getSettingByKey('id_card_enabled');
    const studentWindow = await getSettingByKey('id_card_student_window');
    const staffWindow = await getSettingByKey('id_card_staff_window');
    
    return {
        enabled: enabled === 'true',
        studentWindow: studentWindow || 'closed',
        staffWindow: staffWindow || 'closed'
    };
}

export async function updateIDCardSettings(data: any) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await updateSystemSetting('id_card_enabled', data.enabled.toString(), 'id_card');
        await updateSystemSetting('id_card_student_window', data.studentWindow, 'id_card');
        await updateSystemSetting('id_card_staff_window', data.staffWindow, 'id_card');
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

const BRANDING_KEYS = [
    "portal_name", "portal_logo", "school_motto", "school_address",
    "school_bill_note", "cms_homepage_page_id",
    "primary_color", "c_o_l_o_r__p_r_i_m_a_r_y",
    "secondary_color", "c_o_l_o_r__s_e_c_o_n_d_a_r_y",
    "accent_color", "c_o_l_o_r__a_c_c_e_n_t",
    "font_family", "f_o_n_t__f_a_m_i_l_y",
    "sidebar_style", "s_i_d_e_b_a_r__s_t_y_l_e",
    "layout_density", "l_a_y_o_u_t__d_e_n_s_i_t_y",
    "dark_mode_default", "d_a_r_k__m_o_d_e__d_e_f_a_u_l_t",
    "support_email",
];

let brandingMemCache: { data: any; expiresAt: number } | null = null;

export async function getBrandingSettings() {
    if (brandingMemCache && Date.now() < brandingMemCache.expiresAt) {
        return brandingMemCache.data;
    }

    try {
        const cached = await redis.get("cache:branding_settings");
        if (cached) {
            const parsed = JSON.parse(cached);
            brandingMemCache = { data: parsed, expiresAt: Date.now() + 60_000 };
            return parsed;
        }
    } catch (e) {
        // Fallback silently if Redis is disconnected or building
    }

    const map = new Map<string, string>();
    try {
        const [cfgRows, legacyRows] = await Promise.all([
            db.select().from(systemConfig).where(inArray(systemConfig.key, BRANDING_KEYS)),
            db.select().from(systemSettings).where(inArray(systemSettings.settingKey, BRANDING_KEYS)),
        ]);
        for (const r of legacyRows) {
            if (r.settingValue !== null && r.settingValue !== undefined) {
                map.set(r.settingKey, r.settingValue);
            }
        }
        for (const r of cfgRows) {
            if (r.value !== null && r.value !== undefined) {
                map.set(r.key, r.isEncrypted ? decrypt(r.value) : r.value);
            }
        }
    } catch (error: any) {
        if (error?.digest?.includes("DYNAMIC_SERVER_USAGE") || error?.name === "DynamicServerError") throw error;
        console.error("Failed to batch fetch branding settings:", error);
    }

    const get = (k: string) => map.get(k) || DEFAULT_SETTINGS[k] || "";
    const portalName = get("portal_name") || "Academic Portal";
    const portalLogo = get("portal_logo") || "";
    const schoolMotto = get("school_motto") || "";
    const schoolAddress = get("school_address") || "";
    const schoolBillNote = get("school_bill_note") || "";
    const homepagePageId = get("cms_homepage_page_id") || "default";

    const result = {
        portalName,
        portalLogo,
        schoolMotto,
        schoolAddress,
        schoolBillNote,
        homepagePageId,
        INST_NAME: portalName,
        INST_LOGO: portalLogo,
        INST_MOTTO: schoolMotto,
        INST_ADDRESS: schoolAddress,
        SCHOOL_ADDRESS: schoolAddress,
        HOMEPAGE_PAGE_ID: homepagePageId,
        COLOR_PRIMARY: get("primary_color") || get("c_o_l_o_r__p_r_i_m_a_r_y") || "#4f46e5",
        COLOR_SECONDARY: get("secondary_color") || get("c_o_l_o_r__s_e_c_o_n_d_a_r_y") || "#0f172a",
        COLOR_ACCENT: get("accent_color") || get("c_o_l_o_r__a_c_c_e_n_t") || "#6366f1",
        FONT_FAMILY: get("font_family") || get("f_o_n_t__f_a_m_i_l_y") || "Inter",
        SIDEBAR_STYLE: get("sidebar_style") || get("s_i_d_e_b_a_r__s_t_y_l_e") || "modern",
        LAYOUT_DENSITY: get("layout_density") || get("l_a_y_o_u_t__d_e_n_s_i_t_y") || "comfortable",
        DARK_MODE_DEFAULT: get("dark_mode_default") || get("d_a_r_k__m_o_d_e__d_e_f_a_u_l_t") || "false",
        supportEmail: get("support_email") || "support@institution.edu",
    };

    brandingMemCache = { data: result, expiresAt: Date.now() + 60_000 };
    try {
        await redis.set("cache:branding_settings", JSON.stringify(result), "EX", 600);
    } catch (e) {}

    return result;
}

export async function updateBrandingSettings(data: any) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        for (const [key, value] of Object.entries(data)) {
            // Map common aliases to canonical DB keys
            let dbKey = key;
            if (key === 'INST_NAME' || key === 'portalName') dbKey = 'portal_name';
            else if (key === 'INST_LOGO' || key === 'portalLogo') dbKey = 'portal_logo';
            else if (key === 'INST_MOTTO' || key === 'schoolMotto') dbKey = 'school_motto';
            else if (key === 'SCHOOL_ADDRESS' || key === 'schoolAddress') dbKey = 'school_address';
            else if (key === 'COLOR_PRIMARY' || key === 'colorPrimary') dbKey = 'primary_color';
            else if (key === 'COLOR_SECONDARY' || key === 'colorSecondary') dbKey = 'secondary_color';
            else if (key === 'COLOR_ACCENT' || key === 'colorAccent') dbKey = 'accent_color';
            else if (key === 'FONT_FAMILY' || key === 'fontFamily') dbKey = 'font_family';
            else if (key === 'SIDEBAR_STYLE' || key === 'sidebarStyle') dbKey = 'sidebar_style';
            else if (key === 'LAYOUT_DENSITY' || key === 'layoutDensity') dbKey = 'layout_density';
            else if (key === 'DARK_MODE_DEFAULT' || key === 'darkModeDefault') dbKey = 'dark_mode_default';
            else if (key === 'HOMEPAGE_PAGE_ID' || key === 'homepagePageId') dbKey = 'cms_homepage_page_id';
            else {
                // CamelCase/PascalCase to snake_case converter
                dbKey = key
                    .replace(/([A-Z])/g, (match, p1, offset) => (offset > 0 ? "_" : "") + match.toLowerCase())
                    .toLowerCase();
            }

            await updateSystemSetting(dbKey, value as string, 'branding');
        }
        
        try {
            brandingMemCache = null;
        await redis.del("cache:branding_settings");
        } catch (e) {}

        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getAttendanceSettings() {
    return {
        safeThreshold: parseInt(await getSettingByKey('attendance_safe_threshold') || '75'),
        warningThreshold: parseInt(await getSettingByKey('attendance_warning_threshold') || '60'),
        eligibilityThreshold: parseInt(await getSettingByKey('attendance_eligibility_threshold') || '75'),
        qrRotationInterval: parseInt(await getSettingByKey('attendance_qr_rotation') || '30'),
        excuseWindowDays: parseInt(await getSettingByKey('attendance_excuse_window') || '7'),
        lateThresholdMinutes: parseInt(await getSettingByKey('attendance_late_threshold') || '15'),
    };
}

export async function updateAttendanceSettings(data: any) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        for (const [key, value] of Object.entries(data)) {
            const dbKey = "attendance_" + key.replace(/([A-Z])/g, "_$1").toLowerCase();
            await updateSystemSetting(dbKey, value?.toString() || "", 'attendance');
        }
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getAISettings() {
    return {
        OPENAI_API_KEY: await getSettingByKey('openai_api_key') || '',
        GEMINI_API_KEY: await getSettingByKey('gemini_api_key') || '',
        DEEPSEEK_API_KEY: await getSettingByKey('deepseek_api_key') || ''
    };
}

export async function getLeaderboardMetrics() {
    return {
        certWeight: parseInt(await getSettingByKey('leaderboard_cert_weight') || '10'),
        badgeWeight: parseInt(await getSettingByKey('leaderboard_badge_weight') || '5'),
        cgpaWeight: parseInt(await getSettingByKey('leaderboard_cgpa_weight') || '20')
    };
}

export async function updateLeaderboardMetrics(data: any) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await updateSystemSetting('leaderboard_cert_weight', data.certWeight.toString(), 'leaderboard');
        await updateSystemSetting('leaderboard_badge_weight', data.badgeWeight.toString(), 'leaderboard');
        await updateSystemSetting('leaderboard_cgpa_weight', data.cgpaWeight.toString(), 'leaderboard');
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}


export async function getEnabledModules() {
    // Public/Shared accessor for Sidebar
    const modules: Record<string, boolean> = {};

    // 1. Load Defaults
    Object.keys(DEFAULT_SETTINGS).filter(k => k.startsWith('module.')).forEach(k => {
        const shortName = k.replace('module.', '');
        modules[shortName] = DEFAULT_SETTINGS[k] === 'true';
    });

    try {
        // 2. Load from system_config (Modern)
        const modernSettings = await db.select().from(systemConfig).where(
            and(
                inArray(systemConfig.key, Object.keys(DEFAULT_SETTINGS).filter(k => k.startsWith('module.'))),
                eq(systemConfig.configGroup, 'module')
            )
        );
        modernSettings.forEach(s => {
            const shortName = s.key.replace('module.', '');
            modules[shortName] = s.value === 'true';
        });

        // 3. Load from system_settings (Legacy/Global)
        const legacySettings = await db.select().from(systemSettings).where(
            inArray(systemSettings.settingKey, Object.keys(DEFAULT_SETTINGS).filter(k => k.startsWith('module.')))
        );
        legacySettings.forEach(s => {
            const shortName = s.settingKey.replace('module.', '');
            // Only override if not already set by modern config
            if (modules[shortName] === (DEFAULT_SETTINGS[`module.${shortName}`] === 'true')) {
                modules[shortName] = s.settingValue === 'true';
            }
        });

        // 4. Load from system_modules (Enhanced Management)
        const registeredModules = await db.select().from(systemModules);
        registeredModules.forEach(m => {
            modules[m.key] = m.isEnabled || false;
        });
    } catch (error: any) {
        if (error?.digest?.includes("DYNAMIC_SERVER_USAGE") || error?.name === "DynamicServerError") throw error;
        console.error("Failed to fetch enabled modules:", error);
    }

    return modules;
}

export async function getLiveKitCredentials() {
    const url = await getSettingByKey('livekit.url') || "wss://live-class-ucgxm7sq.livekit.cloud";
    const apiKey = await getSettingByKey('livekit.api_key') || "APIYD64Zp79j7ud";
    const apiSecret = await getSettingByKey('livekit.api_secret') || "YJzE2eo5fLAMH9T8bw9ZQjPcdcS0BHzembbSj9tyhTpB";

    // Auto-detect local Docker server
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1000);
        await fetch("http://localhost:7880/", { method: "HEAD", signal: controller.signal });
        clearTimeout(timeoutId);

        // If successful without throwing, local server is up
        return { 
            url: "ws://localhost:7880", 
            apiKey: "devkey", 
            apiSecret: "secret",
            isLocal: true 
        };
    } catch (e) {
        return { url, apiKey, apiSecret, isLocal: false };
    }
}

export async function toggleModule(moduleName: string, isEnabled: boolean) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    return updateSystemSetting(`module.${moduleName}`, String(isEnabled), 'module');
}

export async function getStudentGroups(unitId: number) {
    return await db.query.studentGroups.findMany({
        where: eq(studentGroups.unitId, unitId),
        orderBy: (groups, { asc }) => [asc(groups.level), asc(groups.name)]
    });
}

export async function updateSchoolSchedule(data: {
    sessionId: number;
    term: "1" | "2" | "3";
    daysOpen: number;
    termStart: string;
    termEnd: string;
    nextTermStart: string;
    unitId?: number;
}) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        const { sessionId, term, daysOpen, termStart, termEnd, nextTermStart, unitId } = data;
        
        const existing = await db.query.schoolScheduleSettings.findFirst({
            where: and(
                eq(schoolScheduleSettings.sessionId, sessionId),
                eq(schoolScheduleSettings.term, term),
                unitId ? eq(schoolScheduleSettings.unitId, unitId) : undefined
            )
        });

        const payload = {
            sessionId,
            term,
            daysOpen,
            termStart: new Date(termStart),
            termEnd: new Date(termEnd),
            nextTermStart: new Date(nextTermStart),
            unitId,
            updatedAt: new Date()
        };

        if (existing) {
            await db.update(schoolScheduleSettings)
                .set(payload)
                .where(eq(schoolScheduleSettings.id, existing.id));
        } else {
            await db.insert(schoolScheduleSettings).values(payload as any);
        }

        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        console.error("Failed to update schedule:", error);
        return { success: false, error: error.message };
    }
}

export async function addClassOrArm(data: {
    unitId: number;
    name: string;
    level: number;
    description?: string;
}) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await db.insert(studentGroups).values(data);
        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function deleteStudentGroup(id: number) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await db.delete(studentGroups).where(eq(studentGroups.id, id));
        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function addInstitutionalUnit(name: string, code: string, type: string = 'campus') {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await db.insert(institutionalUnits).values({ name, code, type, slug: code.toLowerCase().replace(/[^a-z0-9]/g, '-') });
        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function updateInstitutionalUnit(id: number, data: { name: string, code: string }) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await db.update(institutionalUnits).set(data).where(eq(institutionalUnits.id, id));
        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function deleteInstitutionalUnit(id: number) {
    const allowed = await hasPermission("system.settings.manage") || await hasRole("admin") || await hasRole("superadmin");
    if (!allowed) return { success: false, error: "Unauthorized: Insufficient permissions" };

    try {
        await db.delete(institutionalUnits).where(eq(institutionalUnits.id, id));
        revalidatePath("/admin/settings");
        return { success: true };
    } catch (error: any) {
        // usually fails if there are references (student groups, etc.)
        return { success: false, error: "Cannot delete this level. It may contain classes or records." };
    }
}


/**
 * Course-registration approval switches.
 *
 * Advisor and HOD approval are separate switches so the institution can automate
 * one stage and keep the other under human review. The legacy single key
 * auto_approve_course_registration is still honoured as a fallback so an existing
 * installation does not silently drop into manual review.
 */
const KEY_AUTO_ADVISOR = "auto_approve_course_registration_advisor";
const KEY_AUTO_HOD = "auto_approve_course_registration_hod";
const KEY_LEGACY_AUTO = "auto_approve_course_registration";

export async function getAutoApproveFlags(): Promise<{ advisor: boolean; hod: boolean }> {
    const rows = await db.select({ key: systemSettings.settingKey, value: systemSettings.settingValue })
        .from(systemSettings)
        .where(inArray(systemSettings.settingKey, [KEY_AUTO_ADVISOR, KEY_AUTO_HOD, KEY_LEGACY_AUTO]));

    const map = new Map(rows.map(r => [r.key, r.value]));

    // Before the split existed there was one switch; treat "on" as both stages on.
    const legacy = map.get(KEY_LEGACY_AUTO) === "true";
    return {
        advisor: map.has(KEY_AUTO_ADVISOR) ? map.get(KEY_AUTO_ADVISOR) === "true" : legacy,
        hod: map.has(KEY_AUTO_HOD) ? map.get(KEY_AUTO_HOD) === "true" : legacy
    };
}

export async function setAutoApproveFlagAction(stage: "advisor" | "hod", value: boolean) {
    const isStaff = await hasPermission("academic.registration.approve") || await hasRole("admin") || await hasRole("superadmin");
    if (!isStaff) throw new Error("Unauthorized");

    const key = stage === "advisor" ? KEY_AUTO_ADVISOR : KEY_AUTO_HOD;
    const existing = await db.select({ id: systemSettings.id })
        .from(systemSettings)
        .where(eq(systemSettings.settingKey, key))
        .limit(1);

    if (existing[0]) {
        await db.update(systemSettings)
            .set({ settingValue: value ? "true" : "false", updatedAt: new Date() })
            .where(eq(systemSettings.settingKey, key));
    } else {
        await db.insert(systemSettings).values({
            settingKey: key,
            settingValue: value ? "true" : "false",
            description: stage === "advisor"
                ? "Auto-approve the Advisor stage of course registration"
                : "Auto-approve the HOD stage of course registration"
        });
    }

    revalidatePath("/admin/registration/controls");
    return { success: true, stage, value };
}
