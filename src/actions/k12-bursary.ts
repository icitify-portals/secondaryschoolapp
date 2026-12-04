"use server";

import { auth } from "@/auth";
import { db } from "@/db/db";
import {
    academicSessions,
    discounts,
    feeItems,
    feeStructureItems,
    feeStructures,
    institutionalUnits,
    parentStudentMappings,
    parents,
    payment_transactions as paymentTransactions,
    payrollLogs,
    salaryStructures,
    scholarships,
    staffProfiles,
    studentBillItems,
    studentBills,
    studentGroups,
    studentScholarships,
    students,
    users,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { hasRole } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { notifyStudentsAndParents, notifyUsers, notifyUsersByRole } from "@/lib/notify";

function isBursarOrAdmin(user: any): boolean {
    return (
        hasRole(user, "admin") ||
        hasRole(user, "superadmin") ||
        hasRole(user, "bursar") ||
        hasRole(user, "icitify_dev") ||
        hasRole(user, "registrar")
    );
}

function normRows(raw: any): any[] {
    if (Array.isArray(raw)) {
        if (Array.isArray(raw[0])) return raw[0];
        return raw;
    }
    return [];
}

function round2(n: number): number {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function parseJsonSafe(raw: any): Record<string, any> {
    if (!raw) return {};
    if (typeof raw === "object") return raw;
    try {
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

let gatewaysEnsured = false;
async function ensureDefaultPaymentGateways() {
    if (gatewaysEnsured) return;
    try {
        const existingRaw = await db.execute(sql`SELECT provider FROM bursary_payment_gateways`);
        const existing = new Set(normRows(existingRaw).map((r) => String(r.provider || "").toLowerCase()));
        const defaults = [
            {
                provider: "paystack",
                displayName: "Paystack (Cards, Bank Transfer, USSD)",
                isEnabled: 1,
                mode: "test",
                bankDetails: null,
            },
            {
                provider: "flutterwave",
                displayName: "Flutterwave (Cards, Bank, Mobile Money)",
                isEnabled: 1,
                mode: "test",
                bankDetails: null,
            },
            {
                provider: "remita",
                displayName: "Remita (RRR, Bank Branch, Cards)",
                isEnabled: 1,
                mode: "test",
                bankDetails: null,
            },
            {
                provider: "opay",
                displayName: "OPay (Wallet, Cards, Bank Transfer, USSD)",
                isEnabled: 1,
                mode: "test",
                bankDetails: null,
            },
            {
                provider: "monnify",
                displayName: "Monnify (Virtual Accounts & Cards)",
                isEnabled: 0,
                mode: "test",
                bankDetails: null,
            },
            {
                provider: "bank_transfer",
                displayName: "Direct Payment / Bank Transfer (Bursar Receipt)",
                isEnabled: 1,
                mode: "live",
                bankDetails: JSON.stringify({
                    bankName: "First Bank / Zenith Bank",
                    accountName: "Minaret Comprehensive High School",
                    accountNumber: "0000000000",
                }),
            },
        ];

        for (const gw of defaults) {
            if (!existing.has(gw.provider)) {
                await db.execute(sql`
                    INSERT INTO bursary_payment_gateways (provider, display_name, is_enabled, mode, bank_details)
                    VALUES (${gw.provider}, ${gw.displayName}, ${gw.isEnabled}, ${gw.mode}, ${gw.bankDetails})
                `);
            }
        }
        gatewaysEnsured = true;
    } catch {
        // Ignore if table not yet migrated
    }
}

/* ============================================================================
 * 1. ADMIN / BURSAR BOOTSTRAP
 * ============================================================================ */
export async function getK12BursaryBootstrap(filterUnitId?: number, filterSessionId?: number, filterTerm?: number) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) {
            return { success: false, error: "Unauthorized: Bursar or Admin access required." };
        }

        await ensureDefaultPaymentGateways();

        const [units, groups, sessions, allFeeItems, allScholarships, gatewaysRaw] = await Promise.all([
            db.select().from(institutionalUnits).where(eq(institutionalUnits.isActive, true)).orderBy(asc(institutionalUnits.id)),
            db.select().from(studentGroups).orderBy(asc(studentGroups.unitId), asc(studentGroups.level), asc(studentGroups.name)),
            db.select().from(academicSessions).orderBy(desc(academicSessions.isCurrent), desc(academicSessions.id)).limit(10),
            db.select().from(feeItems).orderBy(asc(feeItems.name)),
            db.select().from(scholarships).orderBy(desc(scholarships.id)),
            db.execute(sql`SELECT * FROM bursary_payment_gateways ORDER BY id ASC`),
        ]);

        const activeSession = sessions.find((s) => s.isCurrent) || sessions[0] || null;
        const sessionId = filterSessionId || activeSession?.id || 6;
        const term = filterTerm || 1;

        // Fee structures (with unit_id & term)
        const structuresRaw = await db.execute(sql`
            SELECT fs.id, fs.name, fs.academic_year, fs.level, fs.target_groups, fs.unit_id, fs.term, fs.status,
                   COALESCE(SUM(fsi.amount), 0) AS total_amount,
                   COUNT(fsi.id) AS item_count
            FROM fee_structures fs
            LEFT JOIN fee_structure_items fsi ON fsi.fee_structure_id = fs.id
            GROUP BY fs.id
            ORDER BY fs.id DESC
            LIMIT 100
        `);
        const feeStructuresList = normRows(structuresRaw).map((r) => ({
            id: Number(r.id),
            name: r.name,
            academicYear: r.academic_year,
            level: r.level,
            targetGroups: r.target_groups || "",
            unitId: Number(r.unit_id || 1),
            term: Number(r.term || 1),
            status: r.status,
            totalAmount: Number(r.total_amount || 0),
            itemCount: Number(r.item_count || 0),
        }));

        // Student Bills joined with student, group, branch
        const unitCond = filterUnitId ? sql`AND sb.unit_id = ${filterUnitId}` : sql``;
        const billsRaw = await db.execute(sql`
            SELECT sb.id, sb.bill_number, sb.student_id, sb.session_id, sb.unit_id, sb.term,
                   sb.total_amount, sb.amount_paid, sb.total_discount_applied, sb.total_scholarship_applied,
                   sb.status, sb.note, sb.created_at,
                   u.name AS student_name, s.admission_number, s.is_financially_locked,
                   g.name AS class_arm, iu.name AS branch_name
            FROM student_bills sb
            JOIN students s ON s.id = sb.student_id
            JOIN users u ON u.id = s.user_id
            LEFT JOIN student_groups g ON g.id = s.group_id
            LEFT JOIN institutional_units iu ON iu.id = sb.unit_id
            WHERE sb.session_id = ${sessionId} AND sb.term = ${term} ${unitCond}
            ORDER BY sb.id DESC
            LIMIT 600
        `);

        const billsList = normRows(billsRaw).map((b) => {
            const total = Number(b.total_amount || 0);
            const paid = Number(b.amount_paid || 0);
            return {
                id: Number(b.id),
                billNumber: b.bill_number,
                studentId: Number(b.student_id),
                studentName: b.student_name,
                admissionNumber: b.admission_number || "",
                classArm: b.class_arm || "—",
                branchName: b.branch_name || "Minaret School",
                unitId: Number(b.unit_id || 1),
                term: Number(b.term || 1),
                totalAmount: total,
                amountPaid: paid,
                discount: Number(b.total_discount_applied || 0),
                scholarship: Number(b.total_scholarship_applied || 0),
                balance: round2(Math.max(0, total - paid)),
                status: b.status || "unpaid",
                isFinanciallyLocked: Boolean(b.is_financially_locked),
                note: b.note || "",
                createdAt: b.created_at ? new Date(b.created_at).toISOString().slice(0, 10) : "",
            };
        });

        // Students list for individual bill / discount / scholarship pickers
        const studentsList = await db
            .select({
                id: students.id,
                name: users.name,
                admissionNumber: students.admissionNumber,
                groupId: students.groupId,
                unitId: students.unitId,
            })
            .from(students)
            .innerJoin(users, eq(students.userId, users.id))
            .where(isNull(students.deletedAt))
            .orderBy(asc(users.name))
            .limit(800);

        // Discounts list
        const discountsRaw = await db.execute(sql`
            SELECT d.id, d.student_id, d.amount, d.percentage, d.reason, d.category, d.status, d.created_at,
                   u.name AS student_name, s.admission_number
            FROM discounts d
            JOIN students s ON s.id = d.student_id
            JOIN users u ON u.id = s.user_id
            ORDER BY d.id DESC
            LIMIT 100
        `);

        // Staff list & salary info
        const staffListRaw = await db.execute(sql`
            SELECT sp.id, sp.staff_id, sp.job_title, sp.unit_id, sp.grade_level, sp.salary_structure_id,
                   u.name, u.email,
                   ss.base_pay, ss.allowances, ss.deductions
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN salary_structures ss ON ss.id = sp.salary_structure_id
            WHERE sp.is_active = 1
            ORDER BY u.name ASC
        `);

        // Recent Payroll logs
        const payrollRaw = await db.execute(sql`
            SELECT pl.*, sp.staff_id AS staff_code, sp.job_title, u.name AS staff_name
            FROM payroll_logs pl
            JOIN staff_profiles sp ON sp.id = pl.staff_id
            JOIN users u ON u.id = sp.user_id
            ORDER BY pl.id DESC
            LIMIT 100
        `);

        // Recent Non-Staff / Vendor payments
        const nonStaffRaw = await db.execute(sql`
            SELECT nsp.*, iu.name AS branch_name
            FROM bursary_non_staff_payments nsp
            LEFT JOIN institutional_units iu ON iu.id = nsp.unit_id
            ORDER BY nsp.id DESC
            LIMIT 100
        `);

        // Pending Direct / Bank Transfer submissions awaiting Bursar confirmation
        const pendingDirectRaw = await db.execute(sql`
            SELECT pt.id, pt.transaction_reference, pt.amount, pt.payment_method, pt.payment_gateway,
                   pt.status, pt.metadata, pt.created_at, u.name AS payer_user_name, u.email AS payer_user_email
            FROM payment_transactions pt
            LEFT JOIN users u ON u.id = pt.user_id
            WHERE pt.status = 'pending'
              AND (pt.payment_gateway = 'bank_transfer' OR pt.payment_method = 'bank_transfer')
              AND pt.transaction_type IN ('school_fees', 'multi_ward_fees')
            ORDER BY pt.id DESC
            LIMIT 100
        `);
        const pendingDirectPayments = normRows(pendingDirectRaw).map((p) => {
            const meta = parseJsonSafe(p.metadata);
            return {
                id: Number(p.id),
                reference: p.transaction_reference,
                amount: Number(p.amount || 0),
                payerName: meta.senderName || meta.payerName || p.payer_user_name || "Student / Parent",
                payerEmail: meta.payerEmail || p.payer_user_email || "",
                bankName: meta.bankName || "",
                tellerReference: meta.tellerReference || "",
                narration: meta.narration || "",
                proofSubmitted: Boolean(meta.proofSubmitted),
                items: Array.isArray(meta.items) ? meta.items : [],
                createdAt: p.created_at ? new Date(p.created_at).toISOString().slice(0, 16).replace("T", " ") : "",
            };
        });

        const totalBilled = round2(billsList.reduce((a, b) => a + b.totalAmount, 0));
        const totalCollected = round2(billsList.reduce((a, b) => a + b.amountPaid, 0));
        const totalOutstanding = round2(billsList.reduce((a, b) => a + b.balance, 0));
        const totalDiscounts = round2(billsList.reduce((a, b) => a + b.discount + b.scholarship, 0));
        const payrollLogsList = normRows(payrollRaw);
        const nonStaffList = normRows(nonStaffRaw);
        const totalPayrollOutflow = round2(
            payrollLogsList.filter((p) => p.status === "paid").reduce((a, p) => a + Number(p.net_pay || 0), 0)
        );
        const totalNonStaffOutflow = round2(
            nonStaffList.reduce((a, e) => a + Number(e.amount || 0), 0)
        );

        return {
            success: true,
            units: units.map((u) => ({ id: u.id, name: u.name, code: u.code, type: u.type, settings: parseJsonSafe(u.settings) })),
            groups: groups.map((g) => ({ id: g.id, unitId: g.unitId, name: g.name, level: g.level })),
            sessions: sessions.map((s) => ({ id: s.id, name: s.name, isCurrent: Boolean(s.isCurrent) })),
            activeSessionId: sessionId,
            activeTerm: term,
            feeItems: allFeeItems,
            feeStructures: feeStructuresList,
            bills: billsList,
            pendingDirectPayments,
            students: studentsList,
            scholarships: allScholarships,
            discounts: normRows(discountsRaw),
            gateways: normRows(gatewaysRaw).map((g) => ({
                id: Number(g.id),
                provider: g.provider,
                displayName: g.display_name,
                isEnabled: Boolean(g.is_enabled),
                mode: g.mode || "test",
                publicKey: g.public_key || "",
                secretKey: g.secret_key ? "••••••••" : "",
                hasSecretKey: Boolean(g.secret_key),
                merchantId: g.merchant_id || "",
                serviceTypeId: g.service_type_id || "",
                contractCode: g.contract_code || "",
                bankDetails: parseJsonSafe(g.bank_details),
            })),
            staffList: normRows(staffListRaw).map((s) => ({
                id: Number(s.id),
                staffCode: s.staff_id || `STF-${s.id}`,
                name: s.name,
                email: s.email,
                jobTitle: s.job_title || "Staff",
                unitId: Number(s.unit_id || 1),
                basePay: Number(s.base_pay || 0),
                allowances: Number(s.allowances || 0),
                deductions: Number(s.deductions || 0),
            })),
            payrollLogs: payrollLogsList.map((p) => ({
                id: Number(p.id),
                staffId: Number(p.staff_id),
                staffCode: p.staff_code || "",
                staffName: p.staff_name,
                jobTitle: p.job_title || "Staff",
                month: p.month,
                year: Number(p.year),
                basePay: Number(p.base_pay || 0),
                allowances: Number(p.allowances || 0),
                deductions: Number(p.deductions || 0),
                netPay: Number(p.net_pay || 0),
                status: p.status || "pending",
                paidAt: p.paid_at ? new Date(p.paid_at).toISOString().slice(0, 10) : "",
            })),
            nonStaffPayments: nonStaffList.map((e) => ({
                id: Number(e.id),
                voucherNumber: e.voucher_number,
                unitId: Number(e.unit_id || 1),
                branchName: e.branch_name || "Minaret School",
                payeeName: e.payee_name,
                payeeType: e.payee_type,
                category: e.category,
                description: e.description || "",
                amount: Number(e.amount || 0),
                paymentMethod: e.payment_method,
                bankName: e.bank_name || "",
                reference: e.reference || "",
                paidAt: e.paid_at ? new Date(e.paid_at).toISOString().slice(0, 10) : "",
            })),
            kpis: {
                totalBilled,
                totalCollected,
                totalOutstanding,
                totalDiscounts,
                totalPayrollOutflow,
                totalNonStaffOutflow,
                netCashPosition: round2(totalCollected - totalPayrollOutflow - totalNonStaffOutflow),
                debtorsCount: billsList.filter((b) => b.balance > 0).length,
            },
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load bursary data." };
    }
}

/* ============================================================================
 * 2. FEE ITEMS & MULTI-LEVEL FEE STRUCTURES
 * ============================================================================ */
export async function createK12FeeItem(name: string, description?: string) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };
        if (!name.trim()) return { success: false, error: "Fee item name is required." };

        await db.insert(feeItems).values({
            name: name.trim(),
            description: description?.trim() || null,
        } as any);
        revalidatePath("/admin/k12/bursary");
        return { success: true, message: `Added fee item "${name.trim()}".` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to add fee item." };
    }
}

export async function createK12FeeStructure(params: {
    name: string;
    unitId: number;
    academicYear: string;
    term: number;
    level: number;
    targetGroups: string; // comma-separated levels or "all"
    items: Array<{ feeItemId: number; amount: number }>;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId || !isBursarOrAdmin(session?.user)) return { success: false, error: "Unauthorized" };

        const validItems = params.items.filter((i) => i.feeItemId > 0 && i.amount > 0);
        if (!params.name.trim() || validItems.length === 0) {
            return { success: false, error: "Provide a template name and at least one fee item with amount > 0." };
        }

        const res = await db.execute(sql`
            INSERT INTO fee_structures (name, academic_year, level, target_groups, unit_id, term, status, approved_by, approved_at)
            VALUES (${params.name.trim()}, ${params.academicYear}, ${params.level || 0}, ${params.targetGroups || "all"}, ${params.unitId}, ${params.term}, 'active', ${userId}, NOW())
        `);
        const fsId = Number((res as any)[0]?.insertId || (res as any).insertId);

        for (const it of validItems) {
            await db.insert(feeStructureItems).values({
                feeStructureId: fsId,
                feeItemId: it.feeItemId,
                amount: it.amount.toFixed(2),
                semester: params.term,
            } as any);
        }

        revalidatePath("/admin/k12/bursary");
        return { success: true, feeStructureId: fsId, message: `Created fee structure "${params.name.trim()}".` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to create fee structure." };
    }
}

/* ============================================================================
 * 3. GENERATE BILLS (INDIVIDUAL / CLASS / ENTIRE SCHOOL BRANCH)
 *    Strictly creates personalized `student_bills`, applies Discounts & Scholarships,
 *    and NEVER deducts from legacy wallet balances.
 * ============================================================================ */
export async function generateK12StudentBills(params: {
    scope: "individual" | "class" | "school";
    unitId: number;
    groupId?: number;
    studentId?: number;
    feeStructureId: number;
    sessionId: number;
    term: number;
    partPaymentAllowed?: boolean;
}) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        // Load fee structure items
        const fsItems = await db
            .select({
                feeItemId: feeStructureItems.feeItemId,
                amount: feeStructureItems.amount,
            })
            .from(feeStructureItems)
            .where(eq(feeStructureItems.feeStructureId, params.feeStructureId));

        if (fsItems.length === 0) {
            return { success: false, error: "Selected fee structure has no fee items." };
        }

        const grossTotal = round2(fsItems.reduce((a, it) => a + Number(it.amount || 0), 0));

        // Resolve target students
        let targetStudents: Array<{ id: number; unitId: number | null }> = [];
        if (params.scope === "individual" && params.studentId) {
            targetStudents = await db
                .select({ id: students.id, unitId: students.unitId })
                .from(students)
                .where(and(eq(students.id, params.studentId), isNull(students.deletedAt)));
        } else if (params.scope === "class" && params.groupId) {
            targetStudents = await db
                .select({ id: students.id, unitId: students.unitId })
                .from(students)
                .where(and(eq(students.groupId, params.groupId), isNull(students.deletedAt)));
        } else {
            targetStudents = await db
                .select({ id: students.id, unitId: students.unitId })
                .from(students)
                .where(and(eq(students.unitId, params.unitId), isNull(students.deletedAt)));
        }

        if (targetStudents.length === 0) {
            return { success: false, error: "No active students found for the selected scope." };
        }

        const studentIds = targetStudents.map((s) => s.id);

        // Pre-load existing bills for idempotency
        const existingRaw = await db.execute(sql`
            SELECT student_id FROM student_bills
            WHERE session_id = ${params.sessionId} AND term = ${params.term}
        `);
        const alreadyBilled = new Set(normRows(existingRaw).map((r) => Number(r.student_id)));

        // Pre-load active discounts & scholarships for target students
        const [activeDiscounts, activeSchols] = await Promise.all([
            db
                .select()
                .from(discounts)
                .where(and(inArray(discounts.studentId, studentIds), eq(discounts.status, "approved"))),
            db
                .select({
                    studentId: studentScholarships.studentId,
                    amount: scholarships.amount,
                    percentage: scholarships.percentage,
                    name: scholarships.name,
                })
                .from(studentScholarships)
                .innerJoin(scholarships, eq(studentScholarships.scholarshipId, scholarships.id))
                .where(
                    and(
                        inArray(studentScholarships.studentId, studentIds),
                        eq(studentScholarships.status, "active")
                    )
                ),
        ]);

        const discByStudent = new Map<number, typeof activeDiscounts>();
        for (const d of activeDiscounts) {
            if (!discByStudent.has(d.studentId)) discByStudent.set(d.studentId, []);
            discByStudent.get(d.studentId)!.push(d);
        }

        const scholByStudent = new Map<number, typeof activeSchols>();
        for (const sc of activeSchols) {
            if (!scholByStudent.has(sc.studentId)) scholByStudent.set(sc.studentId, []);
            scholByStudent.get(sc.studentId)!.push(sc);
        }

        let createdCount = 0;
        let skippedCount = 0;

        for (const stu of targetStudents) {
            if (alreadyBilled.has(stu.id)) {
                skippedCount++;
                continue;
            }

            // Compute discounts
            let totalDiscount = 0;
            for (const d of discByStudent.get(stu.id) || []) {
                if (Number(d.percentage || 0) > 0) {
                    totalDiscount += round2((grossTotal * Number(d.percentage)) / 100);
                } else {
                    totalDiscount += Number(d.amount || 0);
                }
            }

            // Compute scholarships
            let totalScholarship = 0;
            for (const sc of scholByStudent.get(stu.id) || []) {
                if (Number(sc.percentage || 0) > 0) {
                    totalScholarship += round2((grossTotal * Number(sc.percentage)) / 100);
                } else {
                    totalScholarship += Number(sc.amount || 0);
                }
            }

            const cappedDiscount = Math.min(grossTotal, round2(totalDiscount));
            const cappedSchol = Math.min(Math.max(0, grossTotal - cappedDiscount), round2(totalScholarship));
            const netPayable = round2(Math.max(0, grossTotal - cappedDiscount - cappedSchol));
            const billStatus = netPayable <= 0 ? "paid" : "unpaid";

            const billNumber = `INV-${params.unitId}T${params.term}-${stu.id}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

            const insRes = await db.execute(sql`
                INSERT INTO student_bills (
                    student_id, session_id, unit_id, term, bill_number,
                    total_amount, amount_paid, status,
                    part_payment_allowed, part_payment_min_percent,
                    currency, total_discount_applied, total_scholarship_applied
                ) VALUES (
                    ${stu.id}, ${params.sessionId}, ${stu.unitId || params.unitId}, ${params.term}, ${billNumber},
                    ${netPayable.toFixed(2)}, '0.00', ${billStatus},
                    ${params.partPaymentAllowed !== false ? 1 : 0}, 20,
                    'NGN', ${cappedDiscount.toFixed(2)}, ${cappedSchol.toFixed(2)}
                )
            `);
            const billId = Number((insRes as any)[0]?.insertId || (insRes as any).insertId);

            for (const it of fsItems) {
                await db.insert(studentBillItems).values({
                    billId,
                    feeItemId: it.feeItemId,
                    amount: Number(it.amount).toFixed(2),
                    originalAmount: Number(it.amount).toFixed(2),
                    discount: "0.00",
                    discountApplied: "0.00",
                    scholarshipApplied: "0.00",
                    amountPaid: "0.00",
                } as any);
            }

            createdCount++;
        }

        if (createdCount > 0) {
            await notifyStudentsAndParents({
                studentIds: targetStudents.map((s) => s.id),
                title: `New Term ${params.term} School Fee Bill Issued`,
                message: `Your Term ${params.term} school fee invoice has been generated. Open the Fee Portal to review your breakdown and pay online.`,
                type: "info",
                studentLink: "/student/fees",
                parentLink: "/parent/fees",
            });
        }

        revalidatePath("/admin/k12/bursary");
        revalidatePath("/student/fees");
        revalidatePath("/parent/fees");

        return {
            success: true,
            createdCount,
            skippedCount,
            message: `Generated ${createdCount} student bill(s)${skippedCount > 0 ? ` (${skippedCount} already billed for this term)` : ""}.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Bill generation failed." };
    }
}

/* ============================================================================
 * 4. DISCOUNTS & SCHOLARSHIPS
 * ============================================================================ */
export async function grantK12Discount(params: {
    studentId: number;
    category: string;
    reason: string;
    percentage?: number;
    amount?: number;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId || !isBursarOrAdmin(session?.user)) return { success: false, error: "Unauthorized" };

        const pct = Number(params.percentage || 0);
        const amt = Number(params.amount || 0);
        if (pct <= 0 && amt <= 0) return { success: false, error: "Enter a discount percentage or fixed amount." };

        await db.execute(sql`
            INSERT INTO discounts (student_id, amount, percentage, reason, category, status, approved_by, approved_at)
            VALUES (${params.studentId}, ${amt.toFixed(2)}, ${pct}, ${params.reason.trim() || params.category}, ${params.category}, 'approved', ${userId}, NOW())
        `);

        // Also apply to student's most recent unpaid/partial bill if one exists
        const [latestBill] = await db
            .select()
            .from(studentBills)
            .where(eq(studentBills.studentId, params.studentId))
            .orderBy(desc(studentBills.id))
            .limit(1);

        if (latestBill && latestBill.status !== "paid") {
            const curTotal = Number(latestBill.totalAmount || 0);
            const discVal = pct > 0 ? round2((curTotal * pct) / 100) : Math.min(curTotal, amt);
            const nextTotal = round2(Math.max(0, curTotal - discVal));
            const nextDisc = round2(Number(latestBill.totalDiscountApplied || 0) + discVal);
            const paid = Number(latestBill.amountPaid || 0);
            const nextStatus = paid >= nextTotal ? "paid" : paid > 0 ? "partial" : "unpaid";

            await db
                .update(studentBills)
                .set({
                    totalAmount: nextTotal.toFixed(2),
                    totalDiscountApplied: nextDisc.toFixed(2),
                    status: nextStatus as any,
                })
                .where(eq(studentBills.id, latestBill.id));
        }

        await notifyStudentsAndParents({
            studentIds: [params.studentId],
            title: "Fee Discount Approved",
            message: `A ${pct > 0 ? `${pct}%` : `NGN ${amt.toLocaleString()}`} fee discount (${params.category}) has been applied to your school fee invoice.`,
            type: "success",
            studentLink: "/student/fees",
            parentLink: "/parent/fees",
        });

        revalidatePath("/admin/k12/bursary");
        return { success: true, message: "Discount approved and applied to student's bill." };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to grant discount." };
    }
}

export async function createK12Scholarship(params: {
    name: string;
    provider: string;
    description?: string;
    percentage?: number;
    amount?: number;
}) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        const pct = Number(params.percentage || 0);
        const amt = Number(params.amount || 0);
        if (!params.name.trim() || (pct <= 0 && amt <= 0)) {
            return { success: false, error: "Provide scholarship name and percentage or amount." };
        }

        await db.insert(scholarships).values({
            name: params.name.trim(),
            provider: params.provider.trim() || "School Management",
            description: params.description?.trim() || null,
            type: pct > 0 ? "percentage" : "fixed",
            percentage: pct > 0 ? pct : null,
            amount: amt > 0 ? amt.toFixed(2) : null,
            isActive: true,
        } as any);

        revalidatePath("/admin/k12/bursary");
        return { success: true, message: `Created scholarship "${params.name.trim()}".` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to create scholarship." };
    }
}

export async function assignK12Scholarship(params: {
    studentId: number;
    scholarshipId: number;
    sessionId: number;
}) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        const [sc] = await db.select().from(scholarships).where(eq(scholarships.id, params.scholarshipId)).limit(1);
        if (!sc) return { success: false, error: "Scholarship not found." };

        await db.insert(studentScholarships).values({
            studentId: params.studentId,
            scholarshipId: params.scholarshipId,
            sessionId: params.sessionId,
            status: "active",
        } as any);

        // Apply immediately to latest unpaid/partial bill
        const [latestBill] = await db
            .select()
            .from(studentBills)
            .where(eq(studentBills.studentId, params.studentId))
            .orderBy(desc(studentBills.id))
            .limit(1);

        if (latestBill && latestBill.status !== "paid") {
            const curTotal = Number(latestBill.totalAmount || 0);
            const pct = Number(sc.percentage || 0);
            const amt = Number(sc.amount || 0);
            const waive = pct > 0 ? round2((curTotal * pct) / 100) : Math.min(curTotal, amt);
            const nextTotal = round2(Math.max(0, curTotal - waive));
            const nextSchol = round2(Number(latestBill.totalScholarshipApplied || 0) + waive);
            const paid = Number(latestBill.amountPaid || 0);
            const nextStatus = paid >= nextTotal ? "paid" : paid > 0 ? "partial" : "unpaid";

            await db
                .update(studentBills)
                .set({
                    totalAmount: nextTotal.toFixed(2),
                    totalScholarshipApplied: nextSchol.toFixed(2),
                    status: nextStatus as any,
                })
                .where(eq(studentBills.id, latestBill.id));
        }

        await notifyStudentsAndParents({
            studentIds: [params.studentId],
            title: `Scholarship Awarded: ${sc.name}`,
            message: `Congratulations! The "${sc.name}" scholarship has been assigned and applied to your school fee bill.`,
            type: "success",
            studentLink: "/student/fees",
            parentLink: "/parent/fees",
        });

        revalidatePath("/admin/k12/bursary");
        return { success: true, message: `Assigned "${sc.name}" and updated student's bill.` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to assign scholarship." };
    }
}

/* ============================================================================
 * 5. RECORD BURSAR BANK / CASH / POS PAYMENT & BUILD RECEIPT PAYLOAD
 * ============================================================================ */
async function buildReceiptPayloadForBill(billId: number, amountPaidNow: number, txMeta: {
    receiptNumber: string;
    paymentDate: string;
    channel: string;
    gateway?: string;
    bankName?: string;
    reference?: string;
    narration?: string;
    issuedBy?: string;
}) {
    const raw = await db.execute(sql`
        SELECT sb.*, u.name AS student_name, s.admission_number,
               g.name AS class_arm, iu.name AS branch_name, iu.settings AS branch_settings,
               acs.name AS session_name
        FROM student_bills sb
        JOIN students s ON s.id = sb.student_id
        JOIN users u ON u.id = s.user_id
        LEFT JOIN student_groups g ON g.id = s.group_id
        LEFT JOIN institutional_units iu ON iu.id = sb.unit_id
        LEFT JOIN academic_sessions acs ON acs.id = sb.session_id
        WHERE sb.id = ${billId}
        LIMIT 1
    `);
    const b = normRows(raw)[0];
    if (!b) return null;

    const itemsRaw = await db.execute(sql`
        SELECT fi.name, sbi.original_amount AS amount
        FROM student_bill_items sbi
        JOIN fee_items fi ON fi.id = sbi.fee_item_id
        WHERE sbi.bill_id = ${billId}
    `);
    const items = normRows(itemsRaw).map((i) => ({ name: i.name, amount: Number(i.amount || 0) }));

    const branchSettings = parseJsonSafe(b.branch_settings);
    const branding = branchSettings.branding || {};

    const netBillAmount = Number(b.total_amount || 0);
    const discountApplied = Number(b.total_discount_applied || 0);
    const scholarshipApplied = Number(b.total_scholarship_applied || 0);
    const grossAmount = round2(netBillAmount + discountApplied + scholarshipApplied);
    const totalPaidToDate = Number(b.amount_paid || 0);
    const previouslyPaid = round2(Math.max(0, totalPaidToDate - amountPaidNow));
    const outstandingBalance = round2(Math.max(0, netBillAmount - totalPaidToDate));

    return {
        studentId: Number(b.student_id),
        schoolName: branding.name || b.branch_name || "Minaret School",
        schoolMotto: branding.motto || "",
        schoolAddress: branding.address || "",
        receiptNumber: txMeta.receiptNumber,
        paymentDate: txMeta.paymentDate,
        studentName: b.student_name,
        admissionNumber: b.admission_number || "",
        classArm: b.class_arm || "",
        sessionName: b.session_name || "2026/2027",
        term: Number(b.term || 1),
        billNumber: b.bill_number,
        paymentChannel: txMeta.channel,
        paymentGateway: txMeta.gateway,
        bankName: txMeta.bankName,
        reference: txMeta.reference,
        narration: txMeta.narration,
        items,
        grossAmount,
        discountApplied,
        scholarshipApplied,
        netBillAmount,
        previouslyPaid,
        amountPaidNow,
        totalPaidToDate,
        outstandingBalance,
        issuedBy: txMeta.issuedBy || "Bursary Office",
    };
}

export async function recordBursarOfflinePayment(params: {
    billId: number;
    amount: number;
    channel: "bank_deposit" | "bank_transfer" | "pos" | "cash" | "cheque";
    bankName?: string;
    reference?: string;
    paymentDate?: string;
    narration?: string;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId || !isBursarOrAdmin(session?.user)) return { success: false, error: "Unauthorized" };

        const amt = round2(Number(params.amount || 0));
        if (amt <= 0) return { success: false, error: "Enter a valid payment amount greater than 0." };

        const [bill] = await db.select().from(studentBills).where(eq(studentBills.id, params.billId)).limit(1);
        if (!bill) return { success: false, error: "Student bill not found." };

        const netTotal = Number(bill.totalAmount || 0);
        const curPaid = Number(bill.amountPaid || 0);
        const newPaid = round2(curPaid + amt);
        const newStatus = newPaid >= netTotal ? "paid" : "partial";
        const receiptNumber = `RCP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const payDate = params.paymentDate || new Date().toISOString().slice(0, 10);

        await db
            .update(studentBills)
            .set({
                amountPaid: newPaid.toFixed(2),
                status: newStatus as any,
            })
            .where(eq(studentBills.id, bill.id));

        if (newStatus === "paid") {
            await db
                .update(students)
                .set({ isFinanciallyLocked: false })
                .where(eq(students.id, bill.studentId));
        }

        const [stu] = await db.select({ userId: students.userId }).from(students).where(eq(students.id, bill.studentId)).limit(1);

        await db.insert(paymentTransactions).values({
            transactionReference: receiptNumber,
            userId: stu?.userId || userId,
            transactionType: "school_fees",
            amount: amt.toFixed(2),
            currency: "NGN",
            paymentMethod: params.channel,
            paymentGateway: "bursary_offline",
            gatewayTransactionId: params.reference?.trim() || receiptNumber,
            status: "completed",
            metadata: JSON.stringify({
                billId: bill.id,
                billNumber: bill.billNumber,
                bankName: params.bankName || "",
                narration: params.narration || "",
                recordedBy: session?.user?.name || "Bursar",
            }),
        } as any);

        const receipt = await buildReceiptPayloadForBill(bill.id, amt, {
            receiptNumber,
            paymentDate: payDate,
            channel: params.channel.replace("_", " ").toUpperCase(),
            bankName: params.bankName,
            reference: params.reference || receiptNumber,
            narration: params.narration,
            issuedBy: session?.user?.name || "Bursar",
        });

        const remainingBal = Math.max(0, round2(Number(bill.totalAmount || 0) - newPaid));
        await notifyStudentsAndParents({
            studentIds: [bill.studentId],
            title: `Fee Payment Confirmed (${receiptNumber})`,
            message: `NGN ${amt.toLocaleString()} received via ${params.channel.replace("_", " ").toUpperCase()}. Outstanding balance: NGN ${remainingBal.toLocaleString()}.`,
            type: "success",
            studentLink: "/student/fees",
            parentLink: "/parent/fees",
        });

        revalidatePath("/admin/k12/bursary");
        revalidatePath("/student/fees");
        revalidatePath("/parent/fees");

        return {
            success: true,
            receipt,
            message: `Recorded NGN ${amt.toLocaleString()} payment. Receipt ${receiptNumber} ready!`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to record payment." };
    }
}

export async function toggleStudentFinancialLock(studentId: number, locked: boolean) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };
        await db.update(students).set({ isFinanciallyLocked: locked }).where(eq(students.id, studentId));
        await notifyStudentsAndParents({
            studentIds: [studentId],
            title: locked ? "Financial Hold Placed on Account" : "Financial Hold Lifted",
            message: locked
                ? "Your portal account has a financial hold due to outstanding school fees. Please settle your invoice to restore full access."
                : "Your financial hold has been cleared. Full portal access is now restored.",
            type: locked ? "warning" : "success",
            studentLink: "/student/fees",
            parentLink: "/parent/fees",
        });
        revalidatePath("/admin/k12/bursary");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to update financial lock." };
    }
}

/* ============================================================================
 * 6. MULTI-GATEWAY ONLINE PAYMENT (STUDENT & MULTI-WARD PARENT CHECKOUT)
 *    Supports Paystack, Flutterwave, Remita, OPay, Monnify & Direct Bank Transfer
 * ============================================================================ */
export async function getActivePaymentGateways() {
    try {
        await ensureDefaultPaymentGateways();
        const raw = await db.execute(sql`
            SELECT provider, display_name, is_enabled, mode, public_key, bank_details
            FROM bursary_payment_gateways
            WHERE is_enabled = 1
            ORDER BY id ASC
        `);
        return {
            success: true,
            gateways: normRows(raw).map((g) => ({
                provider: g.provider,
                displayName: g.display_name,
                mode: g.mode || "test",
                publicKey: g.public_key || "",
                bankDetails: parseJsonSafe(g.bank_details),
            })),
        };
    } catch (error: any) {
        return { success: false, gateways: [], error: error?.message };
    }
}

export async function initiateMultiGatewayCheckout(params: {
    provider: "paystack" | "flutterwave" | "remita" | "opay" | "monnify" | "bank_transfer";
    items: Array<{ billId: number; amount: number }>;
    payerEmail?: string;
    payerName?: string;
    returnPath?: string;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in to make a payment." };

        await ensureDefaultPaymentGateways();

        const validItems = params.items.filter((i) => i.billId > 0 && Number(i.amount) > 0);
        if (validItems.length === 0) return { success: false, error: "Select at least one bill to pay." };

        const totalAmount = round2(validItems.reduce((a, b) => a + Number(b.amount), 0));
        const reference = `MIN-${params.provider.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

        const gwRaw = await db.execute(sql`
            SELECT * FROM bursary_payment_gateways WHERE provider = ${params.provider} LIMIT 1
        `);
        const gw = normRows(gwRaw)[0];
        if (!gw || !gw.is_enabled) {
            return { success: false, error: `Payment gateway "${params.provider}" is not currently enabled.` };
        }

        const baseUrl = (process.env.NEXTAUTH_URL || "https://minaretschool.icitifysolution.com").replace(/\/$/, "");
        const returnPath = params.returnPath || "/student/fees";
        const callbackUrl = `${baseUrl}${returnPath}?ref=${encodeURIComponent(reference)}&verify=1`;
        const payerEmail = params.payerEmail || session?.user?.email || "parent@minaretschool.local";
        const payerName = params.payerName || session?.user?.name || "School Payer";

        // Save pending transaction record
        await db.insert(paymentTransactions).values({
            transactionReference: reference,
            userId,
            transactionType: validItems.length > 1 ? "multi_ward_fees" : "school_fees",
            amount: totalAmount.toFixed(2),
            currency: "NGN",
            paymentMethod: params.provider === "bank_transfer" ? "bank_transfer" : "online_gateway",
            paymentGateway: params.provider,
            gatewayTransactionId: reference,
            status: "pending",
            metadata: JSON.stringify({
                items: validItems,
                payerName,
                payerEmail,
                returnPath,
            }),
        } as any);

        // 1. Live Paystack initialization
        if (params.provider === "paystack" && gw.secret_key && gw.mode === "live") {
            const resp = await fetch("https://api.paystack.co/transaction/initialize", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${gw.secret_key}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: payerEmail,
                    amount: Math.round(totalAmount * 100),
                    reference,
                    callback_url: callbackUrl,
                    metadata: { items: validItems },
                }),
            });
            const data = await resp.json();
            if (data?.status && data?.data?.authorization_url) {
                return {
                    success: true,
                    mode: "redirect",
                    reference,
                    authorizationUrl: data.data.authorization_url,
                    totalAmount,
                };
            }
            return { success: false, error: data?.message || "Paystack live initialization failed." };
        }

        // 2. Live Flutterwave initialization
        if (params.provider === "flutterwave" && gw.secret_key && gw.mode === "live") {
            const resp = await fetch("https://api.flutterwave.com/v3/payments", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${gw.secret_key}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    tx_ref: reference,
                    amount: totalAmount,
                    currency: "NGN",
                    redirect_url: callbackUrl,
                    customer: { email: payerEmail, name: payerName },
                    payment_options: "card,banktransfer,ussd,mobilemoney",
                    customizations: { title: "Minaret School Fee Payment" },
                }),
            });
            const data = await resp.json();
            if (data?.status === "success" && data?.data?.link) {
                return {
                    success: true,
                    mode: "redirect",
                    reference,
                    authorizationUrl: data.data.link,
                    totalAmount,
                };
            }
            return { success: false, error: data?.message || "Flutterwave live initialization failed." };
        }

        // 3. Live Remita RRR initialization
        if (params.provider === "remita" && gw.secret_key && gw.merchant_id && gw.service_type_id && gw.mode === "live") {
            const hash = crypto
                .createHash("sha512")
                .update(`${gw.merchant_id}${gw.service_type_id}${reference}${totalAmount}${gw.secret_key}`)
                .digest("hex");
            const resp = await fetch("https://login.remita.net/remita/exapp/api/v1/send/api/echannelsvc/merchant/api/paymentinit", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `remitaConsumerKey=${gw.merchant_id},remitaConsumerToken=${hash}`,
                },
                body: JSON.stringify({
                    merchantId: gw.merchant_id,
                    serviceTypeId: gw.service_type_id,
                    amount: totalAmount.toString(),
                    orderId: reference,
                    payerName,
                    payerEmail,
                    payerPhone: "08000000000",
                    description: "Minaret School Fee Payment",
                }),
            });
            const rawText = await resp.text();
            let data: any = {};
            try {
                data = JSON.parse(rawText);
            } catch {
                const match = rawText.match(/jsonp\s*\(\s*(.*)\s*\)/s);
                if (match) data = JSON.parse(match[1]);
            }
            const rrr = data?.RRR || data?.rrr;
            if (rrr) {
                await db
                    .update(paymentTransactions)
                    .set({ gatewayTransactionId: String(rrr) })
                    .where(eq(paymentTransactions.transactionReference, reference));
                return {
                    success: true,
                    mode: "redirect",
                    reference,
                    rrr,
                    authorizationUrl: `https://login.remita.net/remita/ecomm/finalize.reg?rrr=${encodeURIComponent(rrr)}&responseurl=${encodeURIComponent(callbackUrl)}`,
                    totalAmount,
                };
            }
            return { success: false, error: data?.message || data?.status || "Remita live initialization failed." };
        }

        // 4. Live OPay Cashier initialization
        if (params.provider === "opay" && gw.public_key && gw.merchant_id && gw.mode === "live") {
            const resp = await fetch("https://liveapi.opaycheckout.com/api/v1/international/cashier/create", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${gw.public_key}`,
                    MerchantId: gw.merchant_id,
                },
                body: JSON.stringify({
                    country: "NG",
                    reference,
                    amount: { total: Math.round(totalAmount * 100), currency: "NGN" },
                    returnUrl: callbackUrl,
                    callbackUrl: `${baseUrl}/api/webhooks/opay`,
                    cancelUrl: `${baseUrl}${returnPath}`,
                    expireAt: 30,
                    userInfo: { userEmail: payerEmail, userName: payerName },
                    product: { name: "School Fees", description: "Minaret School Fee Invoice Payment" },
                }),
            });
            const data = await resp.json();
            if (data?.code === "00000" && data?.data?.cashierUrl) {
                return {
                    success: true,
                    mode: "redirect",
                    reference,
                    authorizationUrl: data.data.cashierUrl,
                    totalAmount,
                };
            }
            return { success: false, error: data?.message || "OPay live initialization failed." };
        }

        // 5. Direct Payment / Bank Transfer
        if (params.provider === "bank_transfer") {
            return {
                success: true,
                mode: "bank_transfer",
                reference,
                totalAmount,
                bankDetails: parseJsonSafe(gw.bank_details),
                message: `Direct payment reference ${reference} generated. Pay into the school bank account (or at the Bursary desk) and submit your transfer proof below for automatic receipt issuance.`,
            };
        }

        // 6. Test / Sandbox Gateway Mode (Paystack, Flutterwave, Remita, OPay, Monnify)
        return {
            success: true,
            mode: "sandbox",
            provider: params.provider,
            displayName: gw.display_name,
            reference,
            totalAmount,
            itemsCount: validItems.length,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to initialize payment." };
    }
}

async function settleTransactionAndBuildReceipts(tx: any, issuedBy: string, channelLabel: string) {
    const meta = parseJsonSafe(tx.metadata);
    const items: Array<{ billId: number; amount: number }> = Array.isArray(meta.items) ? meta.items : [];
    const payDate = new Date().toISOString().slice(0, 10);
    const receipts: any[] = [];

    for (const it of items) {
        const [bill] = await db.select().from(studentBills).where(eq(studentBills.id, it.billId)).limit(1);
        if (!bill) continue;
        const amt = round2(Number(it.amount || 0));
        const newPaid = round2(Number(bill.amountPaid || 0) + amt);
        const netTotal = Number(bill.totalAmount || 0);
        const newStatus = newPaid >= netTotal ? "paid" : "partial";

        await db
            .update(studentBills)
            .set({ amountPaid: newPaid.toFixed(2), status: newStatus as any })
            .where(eq(studentBills.id, bill.id));

        if (newStatus === "paid") {
            await db.update(students).set({ isFinanciallyLocked: false }).where(eq(students.id, bill.studentId));
        }

        const rcp = await buildReceiptPayloadForBill(bill.id, amt, {
            receiptNumber: `${tx.transactionReference}-B${bill.id}`,
            paymentDate: payDate,
            channel: channelLabel,
            gateway: String(tx.paymentGateway || "online").toUpperCase(),
            bankName: meta.bankName || undefined,
            reference: meta.tellerReference || tx.transactionReference,
            narration: meta.narration || undefined,
            issuedBy,
        });
        if (rcp) receipts.push(rcp);
    }

    const updatedMeta = { ...meta, receipts, settledAt: new Date().toISOString(), settledBy: issuedBy };
    await db
        .update(paymentTransactions)
        .set({ status: "completed", metadata: JSON.stringify(updatedMeta) })
        .where(eq(paymentTransactions.id, tx.id));

    const settledStudentIds = receipts.map((r) => Number(r.studentId)).filter((id) => id > 0);
    if (settledStudentIds.length > 0) {
        await notifyStudentsAndParents({
            studentIds: settledStudentIds,
            title: `Payment Confirmed & Receipt Ready (${tx.transactionReference})`,
            message: `Your fee payment of NGN ${Number(tx.amount || 0).toLocaleString()} via ${String(tx.paymentGateway || channelLabel).toUpperCase()} is confirmed. Your official PDF receipt is ready to download.`,
            type: "success",
            studentLink: "/student/fees",
            parentLink: "/parent/fees",
        });
    }
    await notifyUsersByRole({
        roles: ["admin", "super_admin", "bursar"],
        title: `Fee Payment Confirmed (${tx.transactionReference})`,
        message: `NGN ${Number(tx.amount || 0).toLocaleString()} settled via ${String(tx.paymentGateway || channelLabel).toUpperCase()} for ${receipts.length} student bill(s).`,
        type: "success",
        link: "/admin/k12/bursary",
    });

    revalidatePath("/student/fees");
    revalidatePath("/parent/fees");
    revalidatePath("/admin/k12/bursary");

    return receipts;
}

export async function confirmMultiGatewayPayment(reference: string) {
    try {
        const session = await auth();
        if (!session?.user) return { success: false, error: "Not authenticated." };

        const [tx] = await db
            .select()
            .from(paymentTransactions)
            .where(eq(paymentTransactions.transactionReference, reference))
            .limit(1);

        if (!tx) return { success: false, error: "Payment reference not found." };
        if (tx.status === "completed") {
            const meta = parseJsonSafe(tx.metadata);
            return {
                success: true,
                alreadySettled: true,
                receipts: Array.isArray(meta.receipts) ? meta.receipts : [],
                message: "Payment already confirmed. Receipt is ready.",
            };
        }

        // If gateway is in live mode, verify with live provider before settling
        const gwRaw = await db.execute(sql`
            SELECT * FROM bursary_payment_gateways WHERE provider = ${tx.paymentGateway} LIMIT 1
        `);
        const gw = normRows(gwRaw)[0];
        if (gw && gw.mode === "live" && gw.secret_key && tx.paymentGateway === "paystack") {
            const resp = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
                headers: { Authorization: `Bearer ${gw.secret_key}` },
            });
            const data = await resp.json();
            if (data?.data?.status !== "success") {
                return { success: false, error: data?.message || "Paystack payment not yet verified as successful." };
            }
        } else if (gw && gw.mode === "live" && gw.secret_key && tx.paymentGateway === "flutterwave") {
            const resp = await fetch(
                `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
                { headers: { Authorization: `Bearer ${gw.secret_key}` } }
            );
            const data = await resp.json();
            if (data?.data?.status !== "successful") {
                return { success: false, error: data?.message || "Flutterwave payment not yet verified as successful." };
            }
        }

        const receipts = await settleTransactionAndBuildReceipts(
            tx,
            "Online Payment Portal",
            "ONLINE GATEWAY"
        );

        return {
            success: true,
            receipts,
            message: `Payment ${reference} confirmed! Official receipt generated for ${receipts.length} bill(s).`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Payment confirmation failed." };
    }
}

export async function submitDirectPaymentProof(params: {
    reference: string;
    senderName: string;
    bankName: string;
    tellerReference: string;
    narration?: string;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in first." };

        const [tx] = await db
            .select()
            .from(paymentTransactions)
            .where(eq(paymentTransactions.transactionReference, params.reference))
            .limit(1);

        if (!tx) return { success: false, error: "Direct payment reference not found." };
        if (tx.status === "completed") {
            return { success: true, message: "This payment has already been confirmed and receipted." };
        }

        const meta = parseJsonSafe(tx.metadata);
        const updatedMeta = {
            ...meta,
            proofSubmitted: true,
            proofSubmittedAt: new Date().toISOString(),
            senderName: params.senderName.trim() || meta.payerName || session?.user?.name || "",
            bankName: params.bankName.trim(),
            tellerReference: params.tellerReference.trim(),
            narration: params.narration?.trim() || "",
        };

        await db
            .update(paymentTransactions)
            .set({
                gatewayTransactionId: params.tellerReference.trim() || tx.transactionReference,
                metadata: JSON.stringify(updatedMeta),
            })
            .where(eq(paymentTransactions.id, tx.id));

        await notifyUsersByRole({
            roles: ["admin", "super_admin", "bursar"],
            title: `Direct Payment Proof Submitted (${params.reference})`,
            message: `${updatedMeta.senderName} submitted direct transfer proof for NGN ${Number(tx.amount || 0).toLocaleString()} (Ref: ${params.tellerReference || params.reference}). Review in Bursary to confirm & auto-issue receipt.`,
            type: "info",
            link: "/admin/k12/bursary",
        });

        revalidatePath("/admin/k12/bursary");
        revalidatePath("/student/fees");
        revalidatePath("/parent/fees");

        return {
            success: true,
            message: "Direct payment proof submitted to the Bursary. Once approved, your official receipt will appear automatically.",
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to submit payment proof." };
    }
}

export async function approvePendingDirectPayment(transactionId: number) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) {
            return { success: false, error: "Unauthorized: Bursar or Admin access required." };
        }

        const [tx] = await db
            .select()
            .from(paymentTransactions)
            .where(eq(paymentTransactions.id, transactionId))
            .limit(1);

        if (!tx) return { success: false, error: "Transaction not found." };
        if (tx.status === "completed") {
            const meta = parseJsonSafe(tx.metadata);
            return {
                success: true,
                receipts: Array.isArray(meta.receipts) ? meta.receipts : [],
                message: "Transaction was already confirmed.",
            };
        }

        const receipts = await settleTransactionAndBuildReceipts(
            tx,
            session.user.name || "Bursar",
            "DIRECT BANK TRANSFER"
        );

        return {
            success: true,
            receipts,
            message: `Approved direct payment ${tx.transactionReference} and generated ${receipts.length} official receipt(s)!`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to approve direct payment." };
    }
}

export async function rejectPendingDirectPayment(transactionId: number, reason?: string) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) {
            return { success: false, error: "Unauthorized: Bursar or Admin access required." };
        }

        const [tx] = await db
            .select()
            .from(paymentTransactions)
            .where(eq(paymentTransactions.id, transactionId))
            .limit(1);
        if (!tx) return { success: false, error: "Transaction not found." };

        const meta = parseJsonSafe(tx.metadata);
        await db
            .update(paymentTransactions)
            .set({
                status: "failed",
                metadata: JSON.stringify({ ...meta, rejectionReason: reason || "Unverified transfer", rejectedAt: new Date().toISOString() }),
            })
            .where(eq(paymentTransactions.id, tx.id));

        if (tx.userId) {
            await notifyUsers({
                userIds: [tx.userId],
                title: `Direct Payment Not Verified (${tx.transactionReference})`,
                message: `Your direct payment submission (${tx.transactionReference}) could not be verified: ${reason || "Please contact the Bursary desk with your teller/receipt."}`,
                type: "warning",
                link: "/student/fees",
            });
        }

        revalidatePath("/admin/k12/bursary");
        revalidatePath("/student/fees");
        revalidatePath("/parent/fees");
        return { success: true, message: "Pending direct payment marked as failed/rejected." };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to reject payment." };
    }
}

export async function getReceiptForBill(billId: number) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated." };

        const [bill] = await db.select().from(studentBills).where(eq(studentBills.id, billId)).limit(1);
        if (!bill) return { success: false, error: "Bill not found." };

        // Authorization: Bursar/Admin, owning student, or linked parent
        if (!isBursarOrAdmin(session?.user)) {
            const [stu] = await db.select({ id: students.id, userId: students.userId }).from(students).where(eq(students.id, bill.studentId)).limit(1);
            const isOwner = stu?.userId === userId;
            let isLinkedParent = false;
            if (!isOwner) {
                const pRaw = await db.execute(sql`
                    SELECT 1 FROM parents p
                    JOIN parent_student_mappings psm ON psm.parent_id = p.id
                    WHERE p.user_id = ${userId} AND psm.student_id = ${bill.studentId}
                    LIMIT 1
                `);
                isLinkedParent = normRows(pRaw).length > 0;
            }
            if (!isOwner && !isLinkedParent) return { success: false, error: "Unauthorized." };
        }

        const amountPaid = Number(bill.amountPaid || 0);
        if (amountPaid <= 0) {
            return { success: false, error: "No payment recorded on this bill yet." };
        }

        const receipt = await buildReceiptPayloadForBill(bill.id, amountPaid, {
            receiptNumber: `RCP-${bill.billNumber}`,
            paymentDate: new Date().toISOString().slice(0, 10),
            channel: "CUMULATIVE PAYMENT RECEIPT",
            reference: bill.billNumber || `BILL-${bill.id}`,
            issuedBy: "Bursary Office",
        });

        return { success: true, receipt };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to generate receipt." };
    }
}

export async function getReceiptForTransaction(transactionId: number, billId?: number) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Not authenticated." };

        const [tx] = await db
            .select()
            .from(paymentTransactions)
            .where(eq(paymentTransactions.id, transactionId))
            .limit(1);
        if (!tx || tx.status !== "completed") {
            return { success: false, error: "Completed payment transaction not found." };
        }

        const meta = parseJsonSafe(tx.metadata);
        const savedReceipts: any[] = Array.isArray(meta.receipts) ? meta.receipts : [];
        if (savedReceipts.length > 0) {
            const match = billId
                ? savedReceipts.find((r) => String(r.receiptNumber || "").endsWith(`-B${billId}`)) || savedReceipts[0]
                : savedReceipts[0];
            return { success: true, receipt: match };
        }

        const targetBillId = billId || Number(meta.billId || meta.items?.[0]?.billId || 0);
        if (!targetBillId) return { success: false, error: "No bill linked to this transaction." };

        const receipt = await buildReceiptPayloadForBill(targetBillId, Number(tx.amount || 0), {
            receiptNumber: tx.transactionReference,
            paymentDate: tx.createdAt ? new Date(tx.createdAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
            channel: String(tx.paymentMethod || "PAYMENT").replace(/_/g, " ").toUpperCase(),
            gateway: String(tx.paymentGateway || "").toUpperCase() || undefined,
            bankName: meta.bankName || undefined,
            reference: tx.gatewayTransactionId || tx.transactionReference,
            narration: meta.narration || undefined,
            issuedBy: meta.recordedBy || "Bursary Office",
        });

        return { success: true, receipt };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load receipt." };
    }
}

/* ============================================================================
 * 7. STUDENT & MULTI-WARD PARENT PORTAL QUERIES
 * ============================================================================ */
export async function getStudentFeePortalData() {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in first." };

        const [stu] = await db
            .select({
                id: students.id,
                admissionNumber: students.admissionNumber,
                groupId: students.groupId,
                unitId: students.unitId,
                isFinanciallyLocked: students.isFinanciallyLocked,
            })
            .from(students)
            .where(eq(students.userId, userId))
            .limit(1);

        if (!stu) return { success: false, error: "Student profile not found." };

        const billsRaw = await db.execute(sql`
            SELECT sb.*, acs.name AS session_name, iu.name AS branch_name, g.name AS class_arm
            FROM student_bills sb
            LEFT JOIN academic_sessions acs ON acs.id = sb.session_id
            LEFT JOIN institutional_units iu ON iu.id = sb.unit_id
            LEFT JOIN student_groups g ON g.id = ${stu.groupId || 0}
            WHERE sb.student_id = ${stu.id}
            ORDER BY sb.id DESC
        `);
        const rawBillRows = normRows(billsRaw);
        const billIds = rawBillRows.map((b) => Number(b.id));

        const itemsByBill = new Map<number, Array<{ name: string; amount: number }>>();
        if (billIds.length > 0) {
            const itemsRaw = await db.execute(sql`
                SELECT sbi.bill_id, fi.name, sbi.original_amount AS amount
                FROM student_bill_items sbi
                JOIN fee_items fi ON fi.id = sbi.fee_item_id
                WHERE sbi.bill_id IN (${sql.join(billIds.map((id) => sql`${id}`), sql`, `)})
                ORDER BY sbi.id ASC
            `);
            for (const row of normRows(itemsRaw)) {
                const bid = Number(row.bill_id);
                if (!itemsByBill.has(bid)) itemsByBill.set(bid, []);
                itemsByBill.get(bid)!.push({ name: row.name, amount: Number(row.amount || 0) });
            }
        }

        const bills = rawBillRows.map((b) => {
            const total = Number(b.total_amount || 0);
            const paid = Number(b.amount_paid || 0);
            return {
                id: Number(b.id),
                billNumber: b.bill_number,
                sessionName: b.session_name || "2026/2027",
                term: Number(b.term || 1),
                branchName: b.branch_name || "Minaret School",
                classArm: b.class_arm || "",
                totalAmount: total,
                amountPaid: paid,
                discount: Number(b.total_discount_applied || 0),
                scholarship: Number(b.total_scholarship_applied || 0),
                balance: round2(Math.max(0, total - paid)),
                status: b.status || "unpaid",
                items: itemsByBill.get(Number(b.id)) || [],
            };
        });

        // Persistent payment & receipt history for this student
        const txRaw = await db.execute(sql`
            SELECT id, transaction_reference, amount, payment_method, payment_gateway, status, metadata, created_at
            FROM payment_transactions
            WHERE user_id = ${userId}
              AND transaction_type IN ('school_fees', 'multi_ward_fees')
            ORDER BY id DESC
            LIMIT 50
        `);
        const paymentHistory = normRows(txRaw).map((t) => {
            const meta = parseJsonSafe(t.metadata);
            return {
                id: Number(t.id),
                reference: t.transaction_reference,
                amount: Number(t.amount || 0),
                paymentMethod: String(t.payment_method || ""),
                paymentGateway: String(t.payment_gateway || ""),
                status: String(t.status || "pending"),
                proofSubmitted: Boolean(meta.proofSubmitted),
                tellerReference: meta.tellerReference || "",
                bankName: meta.bankName || "",
                createdAt: t.created_at ? new Date(t.created_at).toISOString().slice(0, 16).replace("T", " ") : "",
            };
        });

        const gwRes = await getActivePaymentGateways();

        return {
            success: true,
            student: {
                id: stu.id,
                name: session?.user?.name || "Student",
                email: session?.user?.email || "",
                admissionNumber: stu.admissionNumber || "",
                isFinanciallyLocked: Boolean(stu.isFinanciallyLocked),
            },
            bills,
            paymentHistory,
            gateways: gwRes.gateways,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load student fees." };
    }
}

export async function getParentMultiWardFeeData() {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId) return { success: false, error: "Please sign in first." };

        // Find parent record & all mapped wards across ALL branches (Minaret, Arafat, etc.)
        const wardsRaw = await db.execute(sql`
            SELECT s.id AS student_id, u.name AS student_name, s.admission_number,
                   g.name AS class_arm, iu.id AS unit_id, iu.name AS branch_name, iu.type AS branch_type
            FROM parents p
            JOIN parent_student_mappings psm ON psm.parent_id = p.id
            JOIN students s ON s.id = psm.student_id
            JOIN users u ON u.id = s.user_id
            LEFT JOIN student_groups g ON g.id = s.group_id
            LEFT JOIN institutional_units iu ON iu.id = s.unit_id
            WHERE p.user_id = ${userId} AND s.deleted_at IS NULL
            ORDER BY iu.id, u.name
        `);
        const wards = normRows(wardsRaw);
        const wardIds = wards.map((w) => Number(w.student_id));

        let bills: any[] = [];
        if (wardIds.length > 0) {
            const billsRaw = await db.execute(sql`
                SELECT sb.*, acs.name AS session_name
                FROM student_bills sb
                LEFT JOIN academic_sessions acs ON acs.id = sb.session_id
                WHERE sb.student_id IN (${sql.join(wardIds.map((id) => sql`${id}`), sql`, `)})
                ORDER BY sb.id DESC
            `);
            const rawBillRows = normRows(billsRaw);
            const billIds = rawBillRows.map((b) => Number(b.id));
            const itemsByBill = new Map<number, Array<{ name: string; amount: number }>>();
            if (billIds.length > 0) {
                const itemsRaw = await db.execute(sql`
                    SELECT sbi.bill_id, fi.name, sbi.original_amount AS amount
                    FROM student_bill_items sbi
                    JOIN fee_items fi ON fi.id = sbi.fee_item_id
                    WHERE sbi.bill_id IN (${sql.join(billIds.map((id) => sql`${id}`), sql`, `)})
                    ORDER BY sbi.id ASC
                `);
                for (const row of normRows(itemsRaw)) {
                    const bid = Number(row.bill_id);
                    if (!itemsByBill.has(bid)) itemsByBill.set(bid, []);
                    itemsByBill.get(bid)!.push({ name: row.name, amount: Number(row.amount || 0) });
                }
            }
            bills = rawBillRows.map((b) => {
                const total = Number(b.total_amount || 0);
                const paid = Number(b.amount_paid || 0);
                return {
                    id: Number(b.id),
                    studentId: Number(b.student_id),
                    billNumber: b.bill_number,
                    sessionName: b.session_name || "2026/2027",
                    term: Number(b.term || 1),
                    totalAmount: total,
                    amountPaid: paid,
                    discount: Number(b.total_discount_applied || 0),
                    scholarship: Number(b.total_scholarship_applied || 0),
                    balance: round2(Math.max(0, total - paid)),
                    status: b.status || "unpaid",
                    items: itemsByBill.get(Number(b.id)) || [],
                };
            });
        }

        const txRaw = await db.execute(sql`
            SELECT id, transaction_reference, amount, payment_method, payment_gateway, status, metadata, created_at
            FROM payment_transactions
            WHERE user_id = ${userId}
              AND transaction_type IN ('school_fees', 'multi_ward_fees')
            ORDER BY id DESC
            LIMIT 50
        `);
        const paymentHistory = normRows(txRaw).map((t) => {
            const meta = parseJsonSafe(t.metadata);
            return {
                id: Number(t.id),
                reference: t.transaction_reference,
                amount: Number(t.amount || 0),
                paymentMethod: String(t.payment_method || ""),
                paymentGateway: String(t.payment_gateway || ""),
                status: String(t.status || "pending"),
                proofSubmitted: Boolean(meta.proofSubmitted),
                tellerReference: meta.tellerReference || "",
                bankName: meta.bankName || "",
                createdAt: t.created_at ? new Date(t.created_at).toISOString().slice(0, 16).replace("T", " ") : "",
            };
        });

        const gwRes = await getActivePaymentGateways();

        return {
            success: true,
            parent: {
                name: session?.user?.name || "Parent",
                email: session?.user?.email || "",
            },
            wards: wards.map((w) => ({
                studentId: Number(w.student_id),
                name: w.student_name,
                admissionNumber: w.admission_number || "",
                classArm: w.class_arm || "—",
                branchName: w.branch_name || "Minaret School",
                branchType: w.branch_type || "School",
                bills: bills.filter((b) => b.studentId === Number(w.student_id)),
            })),
            paymentHistory,
            gateways: gwRes.gateways,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to load parent multi-ward fees." };
    }
}

/* ============================================================================
 * 8. STAFF PAYROLL & NON-STAFF / VENDOR PAYMENTS
 * ============================================================================ */
export async function saveStaffSalaryConfig(params: {
    staffProfileId: number;
    basePay: number;
    allowances: number;
    deductions: number;
}) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        const [sp] = await db.select().from(staffProfiles).where(eq(staffProfiles.id, params.staffProfileId)).limit(1);
        if (!sp) return { success: false, error: "Staff member not found." };

        if (sp.salaryStructureId) {
            await db
                .update(salaryStructures)
                .set({
                    basePay: params.basePay.toFixed(2),
                    allowances: params.allowances.toFixed(2),
                    deductions: params.deductions.toFixed(2),
                })
                .where(eq(salaryStructures.id, sp.salaryStructureId));
        } else {
            const [ins] = await db.insert(salaryStructures).values({
                gradeLevel: sp.staffId || `STF-${sp.id}`,
                basePay: params.basePay.toFixed(2),
                allowances: params.allowances.toFixed(2),
                deductions: params.deductions.toFixed(2),
            } as any);
            const ssId = Number((ins as any).insertId);
            await db
                .update(staffProfiles)
                .set({ salaryStructureId: ssId })
                .where(eq(staffProfiles.id, sp.id));
        }

        revalidatePath("/admin/k12/bursary");
        return { success: true, message: "Saved staff salary structure." };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save salary structure." };
    }
}

export async function runMonthlyStaffPayroll(month: string, year: number) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        const staffRowsRaw = await db.execute(sql`
            SELECT sp.id, sp.user_id, ss.base_pay, ss.allowances, ss.deductions
            FROM staff_profiles sp
            JOIN salary_structures ss ON ss.id = sp.salary_structure_id
            WHERE sp.is_active = 1 AND ss.base_pay > 0
        `);
        const staffRows = normRows(staffRowsRaw);
        if (staffRows.length === 0) {
            return { success: false, error: "Configure base salaries for staff members first before running payroll." };
        }

        let created = 0;
        for (const s of staffRows) {
            const [ex] = await db
                .select({ id: payrollLogs.id })
                .from(payrollLogs)
                .where(and(eq(payrollLogs.staffId, Number(s.id)), eq(payrollLogs.month, month), eq(payrollLogs.year, year)))
                .limit(1);
            if (ex) continue;

            const base = Number(s.base_pay || 0);
            const allow = Number(s.allowances || 0);
            const ded = Number(s.deductions || 0);
            const net = round2(Math.max(0, base + allow - ded));

            await db.insert(payrollLogs).values({
                staffId: Number(s.id),
                month,
                year,
                basePay: base.toFixed(2),
                allowances: allow.toFixed(2),
                deductions: ded.toFixed(2),
                netPay: net.toFixed(2),
                status: "pending",
            } as any);
            created++;
        }

        if (created > 0) {
            const staffUserIds = staffRows.map((s: any) => Number(s.user_id)).filter((id: number) => id > 0);
            if (staffUserIds.length > 0) {
                await notifyUsers({
                    userIds: staffUserIds,
                    title: `${month} ${year} Payroll Generated`,
                    message: `Your ${month} ${year} salary schedule has been processed by the Bursary and queued for disbursement.`,
                    type: "info",
                    link: "/staff/dashboard",
                });
            }
        }

        revalidatePath("/admin/k12/bursary");
        return { success: true, created, message: `Generated ${month} ${year} payroll for ${created} staff member(s).` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Payroll generation failed." };
    }
}

export async function markPayrollPaid(payrollLogId: number) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        await db
            .update(payrollLogs)
            .set({ status: "paid", paidAt: new Date() } as any)
            .where(eq(payrollLogs.id, payrollLogId));

        const [pl] = await db
            .select({
                month: payrollLogs.month,
                year: payrollLogs.year,
                netPay: payrollLogs.netPay,
                userId: staffProfiles.userId,
            })
            .from(payrollLogs)
            .innerJoin(staffProfiles, eq(payrollLogs.staffId, staffProfiles.id))
            .where(eq(payrollLogs.id, payrollLogId))
            .limit(1);

        if (pl?.userId) {
            await notifyUsers({
                userIds: [pl.userId],
                title: `Salary Disbursed (${pl.month} ${pl.year})`,
                message: `Your ${pl.month} ${pl.year} net salary of NGN ${Number(pl.netPay || 0).toLocaleString()} has been marked as PAID by the Bursary.`,
                type: "success",
                link: "/staff/dashboard",
            });
        }

        revalidatePath("/admin/k12/bursary");
        return { success: true, message: "Marked salary as PAID." };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to update payroll status." };
    }
}

export async function recordNonStaffPayment(params: {
    unitId: number;
    payeeName: string;
    payeeType: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: string;
    bankName?: string;
    reference?: string;
}) {
    try {
        const session = await auth();
        const userId = Number((session?.user as any)?.id);
        if (!userId || !isBursarOrAdmin(session?.user)) return { success: false, error: "Unauthorized" };
        if (!params.payeeName.trim() || params.amount <= 0) {
            return { success: false, error: "Payee name and amount > 0 are required." };
        }

        const voucherNumber = `VCH-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

        await db.execute(sql`
            INSERT INTO bursary_non_staff_payments (
                voucher_number, unit_id, payee_name, payee_type, category,
                description, amount, payment_method, bank_name, reference, status, paid_by
            ) VALUES (
                ${voucherNumber}, ${params.unitId}, ${params.payeeName.trim()}, ${params.payeeType},
                ${params.category}, ${params.description.trim()}, ${round2(params.amount).toFixed(2)},
                ${params.paymentMethod}, ${params.bankName?.trim() || null}, ${params.reference?.trim() || null},
                'paid', ${userId}
            )
        `);

        await notifyUsersByRole({
            roles: ["admin", "super_admin", "bursar"],
            title: `Non-Staff Voucher Recorded (${voucherNumber})`,
            message: `NGN ${round2(params.amount).toLocaleString()} paid to ${params.payeeName.trim()} (${params.category}).`,
            type: "info",
            link: "/admin/k12/bursary",
            excludeUserId: userId,
        });

        revalidatePath("/admin/k12/bursary");
        return {
            success: true,
            voucherNumber,
            message: `Recorded non-staff payment (${voucherNumber}) for ${params.payeeName.trim()}.`,
        };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to record non-staff payment." };
    }
}

/* ============================================================================
 * 9. PAYMENT GATEWAY CONFIGURATION (Paystack, Flutterwave, Remita, Monnify, Bank)
 * ============================================================================ */
export async function savePaymentGatewayConfig(params: {
    provider: string;
    isEnabled: boolean;
    mode: "test" | "live";
    publicKey?: string;
    secretKey?: string;
    merchantId?: string;
    serviceTypeId?: string;
    contractCode?: string;
    bankDetails?: { bankName?: string; accountName?: string; accountNumber?: string };
}) {
    try {
        const session = await auth();
        if (!session?.user || !isBursarOrAdmin(session.user)) return { success: false, error: "Unauthorized" };

        const bankJson = params.bankDetails ? JSON.stringify(params.bankDetails) : null;

        if (params.secretKey && params.secretKey !== "••••••••") {
            await db.execute(sql`
                UPDATE bursary_payment_gateways
                SET is_enabled = ${params.isEnabled ? 1 : 0},
                    mode = ${params.mode},
                    public_key = ${params.publicKey?.trim() || null},
                    secret_key = ${params.secretKey.trim()},
                    merchant_id = ${params.merchantId?.trim() || null},
                    service_type_id = ${params.serviceTypeId?.trim() || null},
                    contract_code = ${params.contractCode?.trim() || null},
                    bank_details = COALESCE(${bankJson}, bank_details)
                WHERE provider = ${params.provider}
            `);
        } else {
            await db.execute(sql`
                UPDATE bursary_payment_gateways
                SET is_enabled = ${params.isEnabled ? 1 : 0},
                    mode = ${params.mode},
                    public_key = ${params.publicKey?.trim() || null},
                    merchant_id = ${params.merchantId?.trim() || null},
                    service_type_id = ${params.serviceTypeId?.trim() || null},
                    contract_code = ${params.contractCode?.trim() || null},
                    bank_details = COALESCE(${bankJson}, bank_details)
                WHERE provider = ${params.provider}
            `);
        }

        revalidatePath("/admin/k12/bursary");
        revalidatePath("/student/fees");
        revalidatePath("/parent/fees");

        return { success: true, message: `Updated ${params.provider.toUpperCase()} gateway settings.` };
    } catch (error: any) {
        return { success: false, error: error?.message || "Failed to save gateway config." };
    }
}
