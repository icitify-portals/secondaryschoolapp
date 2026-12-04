"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    AlertCircle,
    Award,
    BadgePercent,
    Banknote,
    Building2,
    CheckCircle2,
    CreditCard,
    Download,
    FileSpreadsheet,
    Loader2,
    Lock,
    Plus,
    Printer,
    Receipt,
    Search,
    Settings2,
    Unlock,
    Users,
    Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    approvePendingDirectPayment,
    assignK12Scholarship,
    createK12FeeItem,
    createK12FeeStructure,
    createK12Scholarship,
    generateK12StudentBills,
    getK12BursaryBootstrap,
    getReceiptForBill,
    grantK12Discount,
    markPayrollPaid,
    recordBursarOfflinePayment,
    recordNonStaffPayment,
    rejectPendingDirectPayment,
    runMonthlyStaffPayroll,
    savePaymentGatewayConfig,
    saveStaffSalaryConfig,
    toggleStudentFinancialLock,
} from "@/actions/k12-bursary";
import {
    ReceiptPdfPayload,
    downloadDebtorsExcel,
    downloadOfficialReceiptPdf,
    downloadPaymentVoucherPdf,
    downloadStaffPayslipPdf,
} from "@/lib/bursary-receipt-pdf";
import { useBranch } from "@/providers/BranchProvider";

type BursaryTab = "overview" | "bills" | "record_payment" | "discounts" | "payroll" | "non_staff" | "gateways";

function fmtNaira(n: number): string {
    return `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function K12BursaryCommandCenterPage() {
    const { branchBranding, activeUnit } = useBranch();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<BursaryTab>("overview");
    const [data, setData] = useState<any>(null);

    // Global filters
    const [filterUnitId, setFilterUnitId] = useState<number>(0); // 0 = All Branches
    const [filterSessionId, setFilterSessionId] = useState<number>(6);
    const [filterTerm, setFilterTerm] = useState<number>(1);
    const [searchQ, setSearchQ] = useState("");
    const [debtorsOnly, setDebtorsOnly] = useState(false);

    // Fee Item & Structure state
    const [newFeeName, setNewFeeName] = useState("");
    const [newFeeDesc, setNewFeeDesc] = useState("");
    const [fsName, setFsName] = useState("");
    const [fsUnitId, setFsUnitId] = useState<number>(1);
    const [fsTargetGroups, setFsTargetGroups] = useState("all");
    const [fsItemAmounts, setFsItemAmounts] = useState<Record<number, string>>({});

    // Bill Generation state
    const [genScope, setGenScope] = useState<"individual" | "class" | "school">("class");
    const [genUnitId, setGenUnitId] = useState<number>(1);
    const [genGroupId, setGenGroupId] = useState<number>(0);
    const [genStudentId, setGenStudentId] = useState<number>(0);
    const [genFsId, setGenFsId] = useState<number>(0);
    const [generating, setGenerating] = useState(false);

    // Record Offline Payment state
    const [payBillId, setPayBillId] = useState<number>(0);
    const [payAmount, setPayAmount] = useState("");
    const [payChannel, setPayChannel] = useState<"bank_deposit" | "bank_transfer" | "pos" | "cash" | "cheque">("bank_transfer");
    const [payBankName, setPayBankName] = useState("");
    const [payRef, setPayRef] = useState("");
    const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
    const [payNarration, setPayNarration] = useState("");
    const [recordingPay, setRecordingPay] = useState(false);
    const [lastReceipt, setLastReceipt] = useState<ReceiptPdfPayload | null>(null);

    // Discounts & Scholarships state
    const [discStudentId, setDiscStudentId] = useState<number>(0);
    const [discCategory, setDiscCategory] = useState("sibling");
    const [discReason, setDiscReason] = useState("");
    const [discPct, setDiscPct] = useState("");
    const [discAmt, setDiscAmt] = useState("");

    const [scName, setScName] = useState("");
    const [scProvider, setScProvider] = useState("School Management");
    const [scPct, setScPct] = useState("");
    const [scAmt, setScAmt] = useState("");
    const [asgScStudentId, setAsgScStudentId] = useState<number>(0);
    const [asgScId, setAsgScId] = useState<number>(0);

    // Payroll state
    const [salStaffId, setSalStaffId] = useState<number>(0);
    const [salBase, setSalBase] = useState("");
    const [salAllow, setSalAllow] = useState("");
    const [salDed, setSalDed] = useState("");
    const [payrollMonth, setPayrollMonth] = useState(
        new Date().toLocaleString("en-US", { month: "long" })
    );
    const [payrollYear, setPayrollYear] = useState(new Date().getFullYear());

    // Non-Staff Expense state
    const [nsUnitId, setNsUnitId] = useState<number>(1);
    const [nsPayee, setNsPayee] = useState("");
    const [nsPayeeType, setNsPayeeType] = useState("vendor");
    const [nsCategory, setNsCategory] = useState("Utilities & Maintenance");
    const [nsDesc, setNsDesc] = useState("");
    const [nsAmount, setNsAmount] = useState("");
    const [nsMethod, setNsMethod] = useState("bank_transfer");
    const [nsBank, setNsBank] = useState("");
    const [nsRef, setNsRef] = useState("");

    // Gateways state
    const [gwEdits, setGwEdits] = useState<Record<string, any>>({});

    async function loadData(uId = filterUnitId, sId = filterSessionId, trm = filterTerm) {
        setLoading(true);
        const res: any = await getK12BursaryBootstrap(uId || undefined, sId, trm);
        if (!res.success) {
            setError(res.error || "Unable to load bursary module.");
            setLoading(false);
            return;
        }
        setData(res);
        setFilterSessionId(res.activeSessionId);
        if (res.units?.[0] && !fsUnitId) setFsUnitId(res.units[0].id);
        if (res.groups?.[0] && !genGroupId) setGenGroupId(res.groups[0].id);
        if (res.students?.[0] && !genStudentId) setGenStudentId(res.students[0].id);
        if (res.feeStructures?.[0] && !genFsId) setGenFsId(res.feeStructures[0].id);
        if (res.staffList?.[0] && !salStaffId) setSalStaffId(res.staffList[0].id);

        const gwMap: Record<string, any> = {};
        for (const g of res.gateways || []) {
            gwMap[g.provider] = {
                provider: g.provider,
                displayName: g.displayName,
                isEnabled: g.isEnabled,
                mode: g.mode,
                publicKey: g.publicKey,
                secretKey: g.secretKey,
                merchantId: g.merchantId,
                serviceTypeId: g.serviceTypeId,
                contractCode: g.contractCode,
                bankName: g.bankDetails?.bankName || "",
                accountName: g.bankDetails?.accountName || "",
                accountNumber: g.bankDetails?.accountNumber || "",
            };
        }
        setGwEdits(gwMap);
        setLoading(false);
    }

    useEffect(() => {
        loadData(filterUnitId, filterSessionId, filterTerm);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterUnitId, filterSessionId, filterTerm]);

    const filteredBills = useMemo(() => {
        const list = data?.bills || [];
        const q = searchQ.trim().toLowerCase();
        return list.filter((b: any) => {
            if (debtorsOnly && b.balance <= 0) return false;
            if (!q) return true;
            return (
                b.studentName.toLowerCase().includes(q) ||
                b.admissionNumber.toLowerCase().includes(q) ||
                b.billNumber.toLowerCase().includes(q) ||
                b.classArm.toLowerCase().includes(q)
            );
        });
    }, [data?.bills, searchQ, debtorsOnly]);

    const selectedPayBill = useMemo(
        () => (data?.bills || []).find((b: any) => b.id === payBillId) || null,
        [data?.bills, payBillId]
    );

    if (loading && !data) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading K-12 Bursary Command Center...
            </div>
        );
    }

    if (error) {
        return (
            <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm font-medium">{error}</span>
            </div>
        );
    }

    const kpis = data?.kpis || {};
    const activeSessName =
        (data?.sessions || []).find((s: any) => s.id === filterSessionId)?.name || "2026/2027";

    const tabs: Array<{ id: BursaryTab; label: string; icon: any }> = [
        { id: "overview", label: "Overview & Debtors", icon: FileSpreadsheet },
        { id: "bills", label: "Fees & Bill Generator", icon: Receipt },
        { id: "record_payment", label: "Bank / Cash Payment & Receipts", icon: Banknote },
        { id: "discounts", label: "Discounts & Scholarships", icon: BadgePercent },
        { id: "payroll", label: "Staff Payroll", icon: Users },
        { id: "non_staff", label: "Non-Staff & Vendors", icon: Building2 },
        { id: "gateways", label: "Payment Gateways", icon: CreditCard },
    ];

    async function handleAddFeeItem(e: React.FormEvent) {
        e.preventDefault();
        const res = await createK12FeeItem(newFeeName, newFeeDesc);
        if (res.success) {
            toast.success(res.message);
            setNewFeeName("");
            setNewFeeDesc("");
            loadData();
        } else {
            toast.error(res.error);
        }
    }

    async function handleCreateFeeStructure(e: React.FormEvent) {
        e.preventDefault();
        const items = Object.entries(fsItemAmounts)
            .map(([id, amt]) => ({ feeItemId: Number(id), amount: Number(amt || 0) }))
            .filter((i) => i.amount > 0);
        const res = await createK12FeeStructure({
            name: fsName,
            unitId: fsUnitId,
            academicYear: activeSessName,
            term: filterTerm,
            level: 0,
            targetGroups: fsTargetGroups,
            items,
        });
        if (res.success) {
            toast.success(res.message);
            setFsName("");
            setFsItemAmounts({});
            loadData();
        } else {
            toast.error(res.error);
        }
    }

    async function handleGenerateBills() {
        if (!genFsId) return toast.error("Select a Fee Structure template first.");
        setGenerating(true);
        const res = await generateK12StudentBills({
            scope: genScope,
            unitId: genUnitId,
            groupId: genScope === "class" ? genGroupId : undefined,
            studentId: genScope === "individual" ? genStudentId : undefined,
            feeStructureId: genFsId,
            sessionId: filterSessionId,
            term: filterTerm,
        });
        setGenerating(false);
        if (res.success) {
            toast.success(res.message);
            loadData();
        } else {
            toast.error(res.error);
        }
    }

    async function handleRecordPayment(e: React.FormEvent) {
        e.preventDefault();
        if (!payBillId) return toast.error("Select a student bill.");
        setRecordingPay(true);
        const res: any = await recordBursarOfflinePayment({
            billId: payBillId,
            amount: Number(payAmount),
            channel: payChannel,
            bankName: payBankName,
            reference: payRef,
            paymentDate: payDate,
            narration: payNarration,
        });
        setRecordingPay(false);
        if (res.success) {
            toast.success(res.message);
            setLastReceipt(res.receipt || null);
            if (res.receipt) {
                downloadOfficialReceiptPdf(res.receipt);
            }
            setPayAmount("");
            setPayRef("");
            setPayNarration("");
            loadData();
        } else {
            toast.error(res.error);
        }
    }

    return (
        <div className="p-3 sm:p-5 lg:p-6 max-w-[100vw] overflow-x-hidden space-y-5">
            {/* Hero Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-800 text-white p-5 sm:p-7 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-sky-200 text-xs font-bold uppercase tracking-wider mb-1.5">
                        <Wallet className="w-3.5 h-3.5" />
                        {branchBranding?.name || "Minaret & Arafat Schools"} · Bursary &amp; Finance
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                        Comprehensive K-12 Bursary Module
                    </h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
                        Generate bills (Individual, Class, Entire School), accept multi-gateway online payments (Paystack, Flutterwave, Remita, OPay, Monnify), approve Direct Payments / Bank Transfers with automatic PDF receipt generation &amp; outstanding balances, manage Discounts, Scholarships, Staff Payroll &amp; Non-Staff expenses.
                    </p>
                </div>

                {/* Branch / Session / Term Filter */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                        value={filterUnitId}
                        onChange={(e) => setFilterUnitId(Number(e.target.value))}
                        className="h-10 rounded-xl bg-white/15 border border-white/20 px-3 text-xs font-bold text-white"
                    >
                        <option value={0} className="text-slate-900">All School Branches</option>
                        {(data?.units || []).map((u: any) => (
                            <option key={u.id} value={u.id} className="text-slate-900">
                                {u.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filterSessionId}
                        onChange={(e) => setFilterSessionId(Number(e.target.value))}
                        className="h-10 rounded-xl bg-white/15 border border-white/20 px-3 text-xs font-bold text-white"
                    >
                        {(data?.sessions || []).map((s: any) => (
                            <option key={s.id} value={s.id} className="text-slate-900">
                                {s.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filterTerm}
                        onChange={(e) => setFilterTerm(Number(e.target.value))}
                        className="h-10 rounded-xl bg-white/15 border border-white/20 px-3 text-xs font-bold text-white"
                    >
                        <option value={1} className="text-slate-900">1st Term</option>
                        <option value={2} className="text-slate-900">2nd Term</option>
                        <option value={3} className="text-slate-900">3rd Term</option>
                    </select>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                    { label: "Total Billed", val: fmtNaira(kpis.totalBilled), grad: "from-blue-600 to-indigo-700" },
                    { label: "Total Collected", val: fmtNaira(kpis.totalCollected), grad: "from-emerald-500 to-teal-600" },
                    { label: "Outstanding (Debtors)", val: fmtNaira(kpis.totalOutstanding), grad: "from-rose-500 to-red-600" },
                    { label: "Discounts & Schol.", val: fmtNaira(kpis.totalDiscounts), grad: "from-amber-500 to-orange-600" },
                    { label: "Payroll Paid", val: fmtNaira(kpis.totalPayrollOutflow), grad: "from-violet-500 to-purple-600" },
                    { label: "Non-Staff Expenses", val: fmtNaira(kpis.totalNonStaffOutflow), grad: "from-slate-700 to-blue-900" },
                ].map((k) => (
                    <Card key={k.label} className="rounded-2xl border-slate-200 shadow-sm">
                        <CardContent className="p-3.5 space-y-1.5">
                            <span className={`inline-block w-2.5 h-2.5 rounded-full bg-gradient-to-r ${k.grad}`} />
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</div>
                            <div className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{k.val}</div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Navigation Tabs */}
            <div className="flex overflow-x-auto gap-1.5 pb-1">
                {tabs.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === t.id;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTab(t.id)}
                            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                active
                                    ? "bg-blue-700 text-white shadow"
                                    : "bg-white border border-slate-200 text-slate-600 hover:border-blue-300"
                            }`}
                        >
                            <Icon className="w-4 h-4" />
                            {t.label}
                        </button>
                    );
                })}
            </div>

            {/* ==============================================================
                TAB 1: OVERVIEW & DEBTORS
               ============================================================== */}
            {activeTab === "overview" && (
                <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-extrabold text-slate-900">
                                Student Bills &amp; Debtors Register ({filteredBills.length})
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Track paid, partial, and outstanding bills across branches. Toggle Financial Lock or jump to Record Payment.
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={searchQ}
                                    onChange={(e) => setSearchQ(e.target.value)}
                                    placeholder="Search student or bill..."
                                    className="h-9 pl-9 rounded-xl text-xs w-48 sm:w-56 bg-white"
                                />
                            </div>
                            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 h-9 rounded-xl cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={debtorsOnly}
                                    onChange={(e) => setDebtorsOnly(e.target.checked)}
                                />
                                Debtors Only
                            </label>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                    downloadDebtorsExcel(branchBranding?.name || "Minaret_School", filteredBills)
                                }
                                className="h-9 rounded-xl text-xs font-bold gap-1.5"
                            >
                                <Download className="w-3.5 h-3.5" /> Export Excel
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0 overflow-x-auto">
                        {filteredBills.length === 0 ? (
                            <div className="py-14 text-center text-sm text-slate-500 px-4">
                                No bills generated yet for this term. Go to the <strong>Fees &amp; Bill Generator</strong> tab to create a fee structure and generate bills for Individual Students, Classes, or the Entire School.
                            </div>
                        ) : (
                            <table className="w-full text-xs border-collapse">
                                <thead>
                                    <tr className="bg-blue-950 text-white text-[10px] font-bold uppercase">
                                        <th className="px-3 py-2.5 text-left">Student &amp; Bill</th>
                                        <th className="px-3 py-2.5 text-left">Branch / Class</th>
                                        <th className="px-3 py-2.5 text-right">Net Bill</th>
                                        <th className="px-3 py-2.5 text-right">Paid</th>
                                        <th className="px-3 py-2.5 text-right">Outstanding</th>
                                        <th className="px-3 py-2.5 text-center">Status</th>
                                        <th className="px-3 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredBills.map((b: any) => (
                                        <tr key={b.id} className="hover:bg-blue-50/40">
                                            <td className="px-3 py-2.5">
                                                <div className="font-bold text-slate-900">{b.studentName}</div>
                                                <div className="text-[10px] text-slate-400 font-mono">
                                                    {b.admissionNumber} · {b.billNumber}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="font-semibold text-slate-700">{b.classArm}</div>
                                                <div className="text-[10px] text-slate-400">{b.branchName}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-bold">{fmtNaira(b.totalAmount)}</td>
                                            <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{fmtNaira(b.amountPaid)}</td>
                                            <td className="px-3 py-2.5 text-right font-extrabold text-rose-700">{fmtNaira(b.balance)}</td>
                                            <td className="px-3 py-2.5 text-center">
                                                <Badge
                                                    className={`text-[10px] uppercase ${
                                                        b.status === "paid"
                                                            ? "bg-emerald-100 text-emerald-800"
                                                            : b.status === "partial"
                                                            ? "bg-amber-100 text-amber-800"
                                                            : "bg-rose-100 text-rose-800"
                                                    }`}
                                                >
                                                    {b.status}
                                                </Badge>
                                            </td>
                                            <td className="px-3 py-2.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {b.amountPaid > 0 && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={async () => {
                                                                const res: any = await getReceiptForBill(b.id);
                                                                if (res.success && res.receipt) {
                                                                    downloadOfficialReceiptPdf(res.receipt);
                                                                    toast.success("Official PDF receipt downloaded.");
                                                                } else {
                                                                    toast.error(res.error || "Unable to generate receipt.");
                                                                }
                                                            }}
                                                            className="h-7 px-2 text-[11px] rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-1"
                                                            title="Download Official PDF Receipt"
                                                        >
                                                            <Printer className="w-3 h-3" /> Receipt
                                                        </Button>
                                                    )}
                                                    {b.balance > 0 && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={() => {
                                                                setPayBillId(b.id);
                                                                setPayAmount(String(b.balance));
                                                                setActiveTab("record_payment");
                                                            }}
                                                            className="h-7 px-2.5 text-[11px] rounded-lg bg-blue-700 hover:bg-blue-800 text-white"
                                                        >
                                                            Receive Pay
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={async () => {
                                                            await toggleStudentFinancialLock(b.studentId, !b.isFinanciallyLocked);
                                                            toast.success(b.isFinanciallyLocked ? "Financial lock lifted." : "Student financially locked.");
                                                            loadData();
                                                        }}
                                                        className={`h-7 px-2 text-[11px] rounded-lg ${
                                                            b.isFinanciallyLocked ? "border-rose-300 text-rose-700 bg-rose-50" : ""
                                                        }`}
                                                        title={b.isFinanciallyLocked ? "Unlock Student" : "Lock Student"}
                                                    >
                                                        {b.isFinanciallyLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* ==============================================================
                TAB 2: FEES & BILL GENERATOR (INDIVIDUAL / CLASS / ENTIRE SCHOOL)
               ============================================================== */}
            {activeTab === "bills" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left: Generate Bills */}
                    <Card className="lg:col-span-5 rounded-2xl border-blue-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-blue-950 flex items-center gap-2">
                                <Receipt className="w-4 h-4 text-blue-700" />
                                Generate Student Bills
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Generate invoices for a single student, an entire class arm, or the whole school branch (auto-applies Discounts &amp; Scholarships).
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                                {[
                                    { id: "individual", label: "Individual" },
                                    { id: "class", label: "Class Arm" },
                                    { id: "school", label: "Entire School" },
                                ].map((sc) => (
                                    <button
                                        key={sc.id}
                                        type="button"
                                        onClick={() => setGenScope(sc.id as any)}
                                        className={`py-2 rounded-lg text-xs font-bold transition-all ${
                                            genScope === sc.id ? "bg-blue-700 text-white shadow" : "text-slate-600"
                                        }`}
                                    >
                                        {sc.label}
                                    </button>
                                ))}
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold">School Branch</Label>
                                <select
                                    value={genUnitId}
                                    onChange={(e) => setGenUnitId(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                >
                                    {(data?.units || []).map((u: any) => (
                                        <option key={u.id} value={u.id}>{u.name}</option>
                                    ))}
                                </select>
                            </div>

                            {genScope === "class" && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold">Target Class Arm</Label>
                                    <select
                                        value={genGroupId}
                                        onChange={(e) => setGenGroupId(Number(e.target.value))}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                    >
                                        {(data?.groups || [])
                                            .filter((g: any) => g.unitId === genUnitId)
                                            .map((g: any) => (
                                                <option key={g.id} value={g.id}>{g.name}</option>
                                            ))}
                                    </select>
                                </div>
                            )}

                            {genScope === "individual" && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold">Select Student</Label>
                                    <select
                                        value={genStudentId}
                                        onChange={(e) => setGenStudentId(Number(e.target.value))}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                    >
                                        {(data?.students || []).map((s: any) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.admissionNumber})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold">Fee Structure Template</Label>
                                <select
                                    value={genFsId}
                                    onChange={(e) => setGenFsId(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                >
                                    <option value={0}>-- Select Fee Template --</option>
                                    {(data?.feeStructures || []).map((fs: any) => (
                                        <option key={fs.id} value={fs.id}>
                                            {fs.name} ({fmtNaira(fs.totalAmount)})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <Button
                                type="button"
                                onClick={handleGenerateBills}
                                disabled={generating}
                                className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold gap-2"
                            >
                                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                {generating ? "Generating Bills..." : `Generate ${genScope.toUpperCase()} Bills`}
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Right: Create Fee Structure & Add Fee Item */}
                    <div className="lg:col-span-7 space-y-5">
                        <Card className="rounded-2xl border-slate-200 shadow-sm">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base font-extrabold text-slate-900">
                                    Create Fee Structure Template
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Combine fee items into a reusable template for Minaret Secondary or Arafat Nursery/Primary.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleCreateFeeStructure} className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="sm:col-span-2 space-y-1">
                                            <Label className="text-xs font-bold">Template Name</Label>
                                            <Input
                                                required
                                                value={fsName}
                                                onChange={(e) => setFsName(e.target.value)}
                                                placeholder="e.g. JSS 1–3 First Term Fees 2026/2027"
                                                className="h-10 rounded-xl"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-bold">Branch</Label>
                                            <select
                                                value={fsUnitId}
                                                onChange={(e) => setFsUnitId(Number(e.target.value))}
                                                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold"
                                            >
                                                {(data?.units || []).map((u: any) => (
                                                    <option key={u.id} value={u.id}>{u.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Target Groups (e.g. all, or 7,8,9 for JSS 1–3)</Label>
                                        <Input
                                            value={fsTargetGroups}
                                            onChange={(e) => setFsTargetGroups(e.target.value)}
                                            className="h-9 rounded-xl text-xs"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                                        {(data?.feeItems || []).map((fi: any) => (
                                            <div key={fi.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-200">
                                                <span className="text-xs font-semibold text-slate-700 truncate">{fi.name}</span>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    placeholder="₦0"
                                                    value={fsItemAmounts[fi.id] || ""}
                                                    onChange={(e) =>
                                                        setFsItemAmounts((prev) => ({ ...prev, [fi.id]: e.target.value }))
                                                    }
                                                    className="w-24 h-8 text-xs text-right font-bold"
                                                />
                                            </div>
                                        ))}
                                    </div>

                                    <Button type="submit" className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl h-10 font-bold gap-2">
                                        <Plus className="w-4 h-4" /> Save Fee Structure Template
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <Card className="rounded-2xl border-slate-200 shadow-sm">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-extrabold text-slate-900">Add New Fee Head / Item</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleAddFeeItem} className="flex flex-col sm:flex-row gap-2">
                                    <Input
                                        required
                                        value={newFeeName}
                                        onChange={(e) => setNewFeeName(e.target.value)}
                                        placeholder="e.g. Graduation Fee, Boarding Fee"
                                        className="h-10 rounded-xl"
                                    />
                                    <Input
                                        value={newFeeDesc}
                                        onChange={(e) => setNewFeeDesc(e.target.value)}
                                        placeholder="Short description (optional)"
                                        className="h-10 rounded-xl"
                                    />
                                    <Button type="submit" variant="outline" className="h-10 rounded-xl font-bold shrink-0">
                                        <Plus className="w-4 h-4 mr-1" /> Add Item
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            )}

            {/* ==============================================================
                TAB 3: RECORD BANK / CASH PAYMENT & OFFICIAL RECEIPT PDF
               ============================================================== */}
            {activeTab === "record_payment" && (
                <div className="space-y-5">
                    {(data?.pendingDirectPayments || []).length > 0 && (
                        <Card className="rounded-2xl border-amber-300 bg-amber-50/60 shadow-sm">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base font-extrabold text-amber-950 flex items-center gap-2">
                                    <CheckCircle2 className="w-5 h-5 text-amber-700" />
                                    Pending Direct Payment / Bank Transfer Approvals ({data.pendingDirectPayments.length})
                                </CardTitle>
                                <CardDescription className="text-xs text-amber-900/80">
                                    Students and parents who paid via Direct Bank Transfer appear here. Click Approve to confirm payment, update their bill, and auto-generate their official PDF receipt.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-0 overflow-x-auto">
                                <table className="w-full text-xs border-collapse">
                                    <thead>
                                        <tr className="bg-amber-900/90 text-white text-[10px] uppercase">
                                            <th className="px-3 py-2 text-left">Payer / Reference</th>
                                            <th className="px-3 py-2 text-left">Bank / Teller Proof</th>
                                            <th className="px-3 py-2 text-right">Amount</th>
                                            <th className="px-3 py-2 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-amber-200 bg-white">
                                        {data.pendingDirectPayments.map((p: any) => (
                                            <tr key={p.id}>
                                                <td className="px-3 py-2.5">
                                                    <div className="font-bold text-slate-900">{p.payerName}</div>
                                                    <div className="text-[11px] text-slate-500 font-mono">{p.reference} · {p.createdAt}</div>
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {p.proofSubmitted ? (
                                                        <div>
                                                            <Badge className="bg-emerald-100 text-emerald-800 text-[10px] mb-0.5">Proof Submitted</Badge>
                                                            <div className="text-slate-700">
                                                                {p.bankName || "Bank Transfer"} {p.tellerReference ? `· Ref: ${p.tellerReference}` : ""}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <Badge className="bg-amber-100 text-amber-800 text-[10px]">Awaiting Proof / Desk Confirmation</Badge>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-extrabold text-blue-900">{fmtNaira(p.amount)}</td>
                                                <td className="px-3 py-2.5 text-right">
                                                    <div className="inline-flex gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={async () => {
                                                                const res: any = await approvePendingDirectPayment(p.id);
                                                                if (res.success) {
                                                                    toast.success(res.message);
                                                                    if (res.receipts?.[0]) {
                                                                        setLastReceipt(res.receipts[0]);
                                                                        res.receipts.forEach((r: ReceiptPdfPayload) => downloadOfficialReceiptPdf(r));
                                                                    }
                                                                    loadData();
                                                                } else {
                                                                    toast.error(res.error);
                                                                }
                                                            }}
                                                            className="h-7 px-2.5 text-[11px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                                        >
                                                            Approve &amp; Issue Receipt
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={async () => {
                                                                const res = await rejectPendingDirectPayment(p.id, "Transfer not found in bank statement");
                                                                if (res.success) {
                                                                    toast.info(res.message);
                                                                    loadData();
                                                                } else toast.error(res.error);
                                                            }}
                                                            className="h-7 px-2 text-[11px] rounded-lg border-rose-300 text-rose-700 hover:bg-rose-50"
                                                        >
                                                            Reject
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </CardContent>
                        </Card>
                    )}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <Card className="lg:col-span-7 rounded-2xl border-blue-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-blue-950 flex items-center gap-2">
                                <Banknote className="w-5 h-5 text-blue-700" />
                                Record Bank / Cash Payment &amp; Issue Receipt
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Enter what the parent/student paid at the bank or bursary desk to update the bill and generate an official receipt with Outstanding Balance.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleRecordPayment} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold">Select Student Bill</Label>
                                    <select
                                        required
                                        value={payBillId}
                                        onChange={(e) => {
                                            const id = Number(e.target.value);
                                            setPayBillId(id);
                                            const found = (data?.bills || []).find((b: any) => b.id === id);
                                            if (found) setPayAmount(String(found.balance));
                                        }}
                                        className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                    >
                                        <option value={0}>-- Choose Student Bill --</option>
                                        {(data?.bills || [])
                                            .filter((b: any) => b.balance > 0)
                                            .map((b: any) => (
                                                <option key={b.id} value={b.id}>
                                                    {b.studentName} ({b.classArm}) · {b.billNumber} · Bal: {fmtNaira(b.balance)}
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                {selectedPayBill && (
                                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                                        <div>
                                            <div className="text-slate-500">Net Bill</div>
                                            <div className="font-extrabold text-slate-900">{fmtNaira(selectedPayBill.totalAmount)}</div>
                                        </div>
                                        <div>
                                            <div className="text-slate-500">Already Paid</div>
                                            <div className="font-extrabold text-emerald-700">{fmtNaira(selectedPayBill.amountPaid)}</div>
                                        </div>
                                        <div>
                                            <div className="text-slate-500">Outstanding</div>
                                            <div className="font-extrabold text-rose-700">{fmtNaira(selectedPayBill.balance)}</div>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Amount Paid Now (₦)</Label>
                                        <Input
                                            type="number"
                                            required
                                            min={1}
                                            step="0.01"
                                            value={payAmount}
                                            onChange={(e) => setPayAmount(e.target.value)}
                                            className="h-11 rounded-xl font-extrabold text-blue-950"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Payment Channel</Label>
                                        <select
                                            value={payChannel}
                                            onChange={(e) => setPayChannel(e.target.value as any)}
                                            className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                        >
                                            <option value="bank_transfer">Bank Transfer</option>
                                            <option value="bank_deposit">Bank Teller / Deposit</option>
                                            <option value="pos">POS Terminal</option>
                                            <option value="cash">Cash at Bursary</option>
                                            <option value="cheque">Bank Cheque</option>
                                        </select>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Bank Name</Label>
                                        <Input
                                            value={payBankName}
                                            onChange={(e) => setPayBankName(e.target.value)}
                                            placeholder="e.g. First Bank, GTBank, Zenith"
                                            className="h-10 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Teller / Transfer Reference</Label>
                                        <Input
                                            value={payRef}
                                            onChange={(e) => setPayRef(e.target.value)}
                                            placeholder="e.g. NIP-839201"
                                            className="h-10 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Payment Date</Label>
                                        <Input
                                            type="date"
                                            value={payDate}
                                            onChange={(e) => setPayDate(e.target.value)}
                                            className="h-10 rounded-xl"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs font-bold">Narration / Note</Label>
                                        <Input
                                            value={payNarration}
                                            onChange={(e) => setPayNarration(e.target.value)}
                                            placeholder="Optional remark"
                                            className="h-10 rounded-xl"
                                        />
                                    </div>
                                </div>

                                <Button
                                    type="submit"
                                    disabled={recordingPay}
                                    className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold gap-2"
                                >
                                    {recordingPay ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                    {recordingPay ? "Recording Payment..." : "Confirm Payment & Generate Official Receipt"}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Receipt Preview & Instant PDF Download */}
                    <Card className="lg:col-span-5 rounded-2xl border-slate-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-slate-900">
                                Official Receipt Ready
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {!lastReceipt ? (
                                <div className="py-12 text-center text-xs text-slate-500">
                                    Record a payment on the left to preview and download the official branch-branded PDF receipt showing Amount Paid and Outstanding Balance.
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="font-extrabold text-emerald-900">{lastReceipt.receiptNumber}</span>
                                            <Badge className={lastReceipt.outstandingBalance <= 0 ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}>
                                                {lastReceipt.outstandingBalance <= 0 ? "PAID IN FULL" : "PART PAYMENT"}
                                            </Badge>
                                        </div>
                                        <div className="font-bold text-slate-900 text-sm">{lastReceipt.studentName}</div>
                                        <div className="text-slate-600">{lastReceipt.schoolName} · {lastReceipt.classArm}</div>
                                        <div className="pt-2 border-t border-emerald-200 space-y-1">
                                            <div className="flex justify-between">
                                                <span>Net Bill:</span>
                                                <strong>{fmtNaira(lastReceipt.netBillAmount)}</strong>
                                            </div>
                                            <div className="flex justify-between text-emerald-800 font-bold">
                                                <span>Paid Now:</span>
                                                <span>{fmtNaira(lastReceipt.amountPaidNow)}</span>
                                            </div>
                                            <div className="flex justify-between text-rose-700 font-extrabold">
                                                <span>Outstanding Balance:</span>
                                                <span>{fmtNaira(lastReceipt.outstandingBalance)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        onClick={() => downloadOfficialReceiptPdf(lastReceipt)}
                                        className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold gap-2"
                                    >
                                        <Printer className="w-4 h-4" />
                                        Download Official Receipt PDF
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
                </div>
            )}

            {/* ==============================================================
                TAB 4: DISCOUNTS & SCHOLARSHIPS
               ============================================================== */}
            {activeTab === "discounts" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Grant Discount */}
                    <Card className="rounded-2xl border-amber-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-amber-950 flex items-center gap-2">
                                <BadgePercent className="w-5 h-5 text-amber-600" />
                                Grant Student Discount
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Give discounts on sibling, staff-child, early-bird, indigent/welfare, or merit considerations.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Student</Label>
                                <select
                                    value={discStudentId}
                                    onChange={(e) => setDiscStudentId(Number(e.target.value))}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                                >
                                    <option value={0}>-- Select Student --</option>
                                    {(data?.students || []).map((s: any) => (
                                        <option key={s.id} value={s.id}>{s.name} ({s.admissionNumber})</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Consideration Category</Label>
                                    <select
                                        value={discCategory}
                                        onChange={(e) => setDiscCategory(e.target.value)}
                                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="sibling">Sibling Discount</option>
                                        <option value="staff_child">Staff Child Discount</option>
                                        <option value="early_bird">Early-Bird Payment</option>
                                        <option value="indigent_welfare">Indigent / Welfare</option>
                                        <option value="merit">Academic Merit</option>
                                        <option value="custom">Custom Consideration</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Percentage (%) OR Fixed (₦)</Label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <Input type="number" placeholder="%" value={discPct} onChange={(e) => setDiscPct(e.target.value)} className="h-10 rounded-xl text-xs" />
                                        <Input type="number" placeholder="₦ Amt" value={discAmt} onChange={(e) => setDiscAmt(e.target.value)} className="h-10 rounded-xl text-xs" />
                                    </div>
                                </div>
                            </div>
                            <Input
                                value={discReason}
                                onChange={(e) => setDiscReason(e.target.value)}
                                placeholder="Reason / Principal approval note"
                                className="h-10 rounded-xl text-xs"
                            />
                            <Button
                                type="button"
                                onClick={async () => {
                                    if (!discStudentId) return toast.error("Select a student.");
                                    const res = await grantK12Discount({
                                        studentId: discStudentId,
                                        category: discCategory,
                                        reason: discReason,
                                        percentage: Number(discPct || 0),
                                        amount: Number(discAmt || 0),
                                    });
                                    if (res.success) {
                                        toast.success(res.message);
                                        setDiscPct("");
                                        setDiscAmt("");
                                        setDiscReason("");
                                        loadData();
                                    } else toast.error(res.error);
                                }}
                                className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold"
                            >
                                Approve &amp; Apply Discount
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Scholarships */}
                    <Card className="rounded-2xl border-indigo-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-indigo-950 flex items-center gap-2">
                                <Award className="w-5 h-5 text-indigo-600" />
                                Scholarships &amp; Tuition Waivers
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Create scholarship schemes and assign them to students.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-2.5">
                                <div className="text-xs font-extrabold text-indigo-900">1. Create Scholarship Scheme</div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <Input placeholder="Name (e.g. Founder's 100%)" value={scName} onChange={(e) => setScName(e.target.value)} className="h-9 rounded-lg bg-white text-xs" />
                                    <Input placeholder="Sponsor / Provider" value={scProvider} onChange={(e) => setScProvider(e.target.value)} className="h-9 rounded-lg bg-white text-xs" />
                                    <Input type="number" placeholder="Waiver %" value={scPct} onChange={(e) => setScPct(e.target.value)} className="h-9 rounded-lg bg-white text-xs" />
                                    <Input type="number" placeholder="OR Fixed ₦ Amount" value={scAmt} onChange={(e) => setScAmt(e.target.value)} className="h-9 rounded-lg bg-white text-xs" />
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                        const res = await createK12Scholarship({
                                            name: scName,
                                            provider: scProvider,
                                            percentage: Number(scPct || 0),
                                            amount: Number(scAmt || 0),
                                        });
                                        if (res.success) {
                                            toast.success(res.message);
                                            setScName("");
                                            setScPct("");
                                            setScAmt("");
                                            loadData();
                                        } else toast.error(res.error);
                                    }}
                                    className="bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold"
                                >
                                    Create Scholarship
                                </Button>
                            </div>

                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                                <div className="text-xs font-extrabold text-slate-900">2. Assign Scholarship to Student</div>
                                <select
                                    value={asgScStudentId}
                                    onChange={(e) => setAsgScStudentId(Number(e.target.value))}
                                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                                >
                                    <option value={0}>-- Select Student --</option>
                                    {(data?.students || []).map((s: any) => (
                                        <option key={s.id} value={s.id}>{s.name} ({s.admissionNumber})</option>
                                    ))}
                                </select>
                                <select
                                    value={asgScId}
                                    onChange={(e) => setAsgScId(Number(e.target.value))}
                                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                                >
                                    <option value={0}>-- Select Scholarship --</option>
                                    {(data?.scholarships || []).map((sc: any) => (
                                        <option key={sc.id} value={sc.id}>
                                            {sc.name} ({sc.percentage ? `${sc.percentage}%` : fmtNaira(sc.amount)})
                                        </option>
                                    ))}
                                </select>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                        if (!asgScStudentId || !asgScId) return toast.error("Select both student and scholarship.");
                                        const res = await assignK12Scholarship({
                                            studentId: asgScStudentId,
                                            scholarshipId: asgScId,
                                            sessionId: filterSessionId,
                                        });
                                        if (res.success) {
                                            toast.success(res.message);
                                            loadData();
                                        } else toast.error(res.error);
                                    }}
                                    className="bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold"
                                >
                                    Assign &amp; Apply Waiver
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ==============================================================
                TAB 5: STAFF PAYROLL & PAYSLIPS
               ============================================================== */}
            {activeTab === "payroll" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <Card className="lg:col-span-5 rounded-2xl border-slate-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-slate-900">
                                Configure Staff Salary &amp; Run Monthly Payroll
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                                <Label className="text-xs font-bold">1. Set Staff Salary Structure</Label>
                                <select
                                    value={salStaffId}
                                    onChange={(e) => {
                                        const id = Number(e.target.value);
                                        setSalStaffId(id);
                                        const st = (data?.staffList || []).find((x: any) => x.id === id);
                                        if (st) {
                                            setSalBase(String(st.basePay || ""));
                                            setSalAllow(String(st.allowances || ""));
                                            setSalDed(String(st.deductions || ""));
                                        }
                                    }}
                                    className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                                >
                                    {(data?.staffList || []).map((st: any) => (
                                        <option key={st.id} value={st.id}>
                                            {st.name} ({st.staffCode}) · Base: {fmtNaira(st.basePay)}
                                        </option>
                                    ))}
                                </select>
                                <div className="grid grid-cols-3 gap-2">
                                    <Input type="number" placeholder="Base ₦" value={salBase} onChange={(e) => setSalBase(e.target.value)} className="h-9 bg-white text-xs" />
                                    <Input type="number" placeholder="Allowances" value={salAllow} onChange={(e) => setSalAllow(e.target.value)} className="h-9 bg-white text-xs" />
                                    <Input type="number" placeholder="Deductions" value={salDed} onChange={(e) => setSalDed(e.target.value)} className="h-9 bg-white text-xs" />
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                        const res = await saveStaffSalaryConfig({
                                            staffProfileId: salStaffId,
                                            basePay: Number(salBase || 0),
                                            allowances: Number(salAllow || 0),
                                            deductions: Number(salDed || 0),
                                        });
                                        if (res.success) {
                                            toast.success(res.message);
                                            loadData();
                                        } else toast.error(res.error);
                                    }}
                                    className="w-full bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold"
                                >
                                    Save Staff Salary
                                </Button>
                            </div>

                            <div className="space-y-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                                <Label className="text-xs font-bold text-emerald-950">2. Generate Monthly Payroll Batch</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    <Input value={payrollMonth} onChange={(e) => setPayrollMonth(e.target.value)} className="h-9 bg-white text-xs font-bold" />
                                    <Input type="number" value={payrollYear} onChange={(e) => setPayrollYear(Number(e.target.value))} className="h-9 bg-white text-xs font-bold" />
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                        const res = await runMonthlyStaffPayroll(payrollMonth, payrollYear);
                                        if (res.success) {
                                            toast.success(res.message);
                                            loadData();
                                        } else toast.error(res.error);
                                    }}
                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
                                >
                                    Run {payrollMonth} {payrollYear} Payroll
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-7 rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base font-extrabold text-slate-900">Payroll Register &amp; Payslips</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase">
                                        <th className="px-3 py-2 text-left">Staff</th>
                                        <th className="px-2 py-2 text-center">Period</th>
                                        <th className="px-2 py-2 text-right">Net Pay</th>
                                        <th className="px-2 py-2 text-center">Status</th>
                                        <th className="px-3 py-2 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(data?.payrollLogs || []).map((p: any) => (
                                        <tr key={p.id}>
                                            <td className="px-3 py-2">
                                                <div className="font-bold text-slate-900">{p.staffName}</div>
                                                <div className="text-[10px] text-slate-400">{p.staffCode}</div>
                                            </td>
                                            <td className="px-2 py-2 text-center font-semibold">{p.month} {p.year}</td>
                                            <td className="px-2 py-2 text-right font-extrabold text-blue-900">{fmtNaira(p.netPay)}</td>
                                            <td className="px-2 py-2 text-center">
                                                <Badge className={p.status === "paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}>
                                                    {p.status}
                                                </Badge>
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                <div className="inline-flex gap-1.5">
                                                    {p.status !== "paid" && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={async () => {
                                                                await markPayrollPaid(p.id);
                                                                toast.success("Salary marked paid.");
                                                                loadData();
                                                            }}
                                                            className="h-7 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
                                                        >
                                                            Mark Paid
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            downloadStaffPayslipPdf({
                                                                schoolName: branchBranding?.name || "Minaret School",
                                                                staffName: p.staffName,
                                                                staffId: p.staffCode,
                                                                jobTitle: p.jobTitle,
                                                                month: p.month,
                                                                year: p.year,
                                                                basePay: p.basePay,
                                                                allowances: p.allowances,
                                                                deductions: p.deductions,
                                                                netPay: p.netPay,
                                                                status: p.status,
                                                                paidAt: p.paidAt,
                                                            })
                                                        }
                                                        className="h-7 px-2 text-[11px]"
                                                    >
                                                        Payslip PDF
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ==============================================================
                TAB 6: NON-STAFF & VENDOR PAYMENTS
               ============================================================== */}
            {activeTab === "non_staff" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <Card className="lg:col-span-5 rounded-2xl border-slate-200 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base font-extrabold text-slate-900">
                                Record Non-Staff / Vendor Payment
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Contractors, security, cleaners, diesel/fuel, book suppliers, utilities &amp; maintenance.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <select value={nsUnitId} onChange={(e) => setNsUnitId(Number(e.target.value))} className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold">
                                {(data?.units || []).map((u: any) => (
                                    <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                            </select>
                            <Input placeholder="Payee / Vendor / Contractor Name" value={nsPayee} onChange={(e) => setNsPayee(e.target.value)} className="h-10 rounded-xl text-xs" />
                            <div className="grid grid-cols-2 gap-2">
                                <select value={nsPayeeType} onChange={(e) => setNsPayeeType(e.target.value)} className="h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold">
                                    <option value="vendor">Vendor / Supplier</option>
                                    <option value="contractor">Contractor</option>
                                    <option value="non_staff">Non-Staff Casual</option>
                                    <option value="utility">Utility / Exam Body</option>
                                </select>
                                <Input placeholder="Category (e.g. Fuel, Books)" value={nsCategory} onChange={(e) => setNsCategory(e.target.value)} className="h-10 rounded-xl text-xs" />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Input type="number" placeholder="Amount (₦)" value={nsAmount} onChange={(e) => setNsAmount(e.target.value)} className="h-10 rounded-xl text-xs font-bold" />
                                <select value={nsMethod} onChange={(e) => setNsMethod(e.target.value)} className="h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold">
                                    <option value="bank_transfer">Bank Transfer</option>
                                    <option value="cash">Cash</option>
                                    <option value="cheque">Cheque</option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Input placeholder="Bank Name" value={nsBank} onChange={(e) => setNsBank(e.target.value)} className="h-10 rounded-xl text-xs" />
                                <Input placeholder="Reference No." value={nsRef} onChange={(e) => setNsRef(e.target.value)} className="h-10 rounded-xl text-xs" />
                            </div>
                            <Input placeholder="Description / Purpose" value={nsDesc} onChange={(e) => setNsDesc(e.target.value)} className="h-10 rounded-xl text-xs" />
                            <Button
                                type="button"
                                onClick={async () => {
                                    const res = await recordNonStaffPayment({
                                        unitId: nsUnitId,
                                        payeeName: nsPayee,
                                        payeeType: nsPayeeType,
                                        category: nsCategory,
                                        description: nsDesc,
                                        amount: Number(nsAmount || 0),
                                        paymentMethod: nsMethod,
                                        bankName: nsBank,
                                        reference: nsRef,
                                    });
                                    if (res.success) {
                                        toast.success(res.message);
                                        setNsPayee("");
                                        setNsAmount("");
                                        setNsDesc("");
                                        setNsRef("");
                                        loadData();
                                    } else toast.error(res.error);
                                }}
                                className="w-full h-10 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold"
                            >
                                Record Payment &amp; Create Voucher
                            </Button>
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-7 rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base font-extrabold text-slate-900">Non-Staff Payment Vouchers</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-900 text-white text-[10px] font-bold uppercase">
                                        <th className="px-3 py-2 text-left">Voucher / Payee</th>
                                        <th className="px-2 py-2 text-left">Category</th>
                                        <th className="px-2 py-2 text-right">Amount</th>
                                        <th className="px-3 py-2 text-right">PDF</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(data?.nonStaffPayments || []).map((v: any) => (
                                        <tr key={v.id}>
                                            <td className="px-3 py-2">
                                                <div className="font-bold text-slate-900">{v.payeeName}</div>
                                                <div className="text-[10px] text-slate-400 font-mono">{v.voucherNumber} · {v.branchName}</div>
                                            </td>
                                            <td className="px-2 py-2 text-slate-700">{v.category}</td>
                                            <td className="px-2 py-2 text-right font-extrabold text-rose-700">{fmtNaira(v.amount)}</td>
                                            <td className="px-3 py-2 text-right">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        downloadPaymentVoucherPdf({
                                                            schoolName: v.branchName || "Minaret School",
                                                            voucherNumber: v.voucherNumber,
                                                            payeeName: v.payeeName,
                                                            payeeType: v.payeeType,
                                                            category: v.category,
                                                            description: v.description,
                                                            amount: v.amount,
                                                            paymentMethod: v.paymentMethod,
                                                            bankName: v.bankName,
                                                            reference: v.reference,
                                                            paidAt: v.paidAt,
                                                        })
                                                    }
                                                    className="h-7 px-2 text-[11px]"
                                                >
                                                    Voucher PDF
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ==============================================================
                TAB 7: MULTI-GATEWAY PAYMENT CONFIGURATION (Paystack, Flutterwave, Remita, Monnify, Bank)
               ============================================================== */}
            {activeTab === "gateways" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {Object.values(gwEdits).map((gw: any) => (
                        <Card key={gw.provider} className="rounded-2xl border-slate-200 shadow-sm">
                            <CardHeader className="pb-3 flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                                        <CreditCard className="w-4 h-4 text-blue-700" />
                                        {gw.displayName}
                                    </CardTitle>
                                    <CardDescription className="text-[11px] uppercase font-mono">
                                        Provider: {gw.provider}
                                    </CardDescription>
                                </div>
                                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={gw.isEnabled}
                                        onChange={(e) =>
                                            setGwEdits((prev) => ({
                                                ...prev,
                                                [gw.provider]: { ...prev[gw.provider], isEnabled: e.target.checked },
                                            }))
                                        }
                                    />
                                    Enabled
                                </label>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {gw.provider === "bank_transfer" ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <Input
                                            placeholder="Bank Name"
                                            value={gw.bankName}
                                            onChange={(e) =>
                                                setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], bankName: e.target.value } }))
                                            }
                                            className="h-9 text-xs"
                                        />
                                        <Input
                                            placeholder="Account Name"
                                            value={gw.accountName}
                                            onChange={(e) =>
                                                setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], accountName: e.target.value } }))
                                            }
                                            className="h-9 text-xs"
                                        />
                                        <Input
                                            placeholder="Account Number"
                                            value={gw.accountNumber}
                                            onChange={(e) =>
                                                setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], accountNumber: e.target.value } }))
                                            }
                                            className="h-9 text-xs font-mono"
                                        />
                                    </div>
                                ) : (
                                    <>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                            <select
                                                value={gw.mode}
                                                onChange={(e) =>
                                                    setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], mode: e.target.value } }))
                                                }
                                                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold"
                                            >
                                                <option value="test">Test / Sandbox Mode</option>
                                                <option value="live">Live Production Mode</option>
                                            </select>
                                            <Input
                                                placeholder="Public Key / API Key"
                                                value={gw.publicKey}
                                                onChange={(e) =>
                                                    setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], publicKey: e.target.value } }))
                                                }
                                                className="h-9 text-xs"
                                            />
                                            <Input
                                                type="password"
                                                placeholder="Secret Key"
                                                value={gw.secretKey}
                                                onChange={(e) =>
                                                    setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], secretKey: e.target.value } }))
                                                }
                                                className="h-9 text-xs"
                                            />
                                        </div>
                                        {(gw.provider === "remita" || gw.provider === "monnify" || gw.provider === "opay") && (
                                            <div className="grid grid-cols-2 gap-2">
                                                <Input
                                                    placeholder={gw.provider === "monnify" ? "Contract Code" : "Merchant ID"}
                                                    value={gw.provider === "monnify" ? gw.contractCode : gw.merchantId}
                                                    onChange={(e) =>
                                                        setGwEdits((prev) => ({
                                                            ...prev,
                                                            [gw.provider]: {
                                                                ...prev[gw.provider],
                                                                ...(gw.provider === "monnify" ? { contractCode: e.target.value } : { merchantId: e.target.value }),
                                                            },
                                                        }))
                                                    }
                                                    className="h-9 text-xs"
                                                />
                                                {gw.provider === "remita" && (
                                                    <Input
                                                        placeholder="Service Type ID (Remita)"
                                                        value={gw.serviceTypeId}
                                                        onChange={(e) =>
                                                            setGwEdits((prev) => ({ ...prev, [gw.provider]: { ...prev[gw.provider], serviceTypeId: e.target.value } }))
                                                        }
                                                        className="h-9 text-xs"
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={async () => {
                                        const res = await savePaymentGatewayConfig({
                                            provider: gw.provider,
                                            isEnabled: gw.isEnabled,
                                            mode: gw.mode,
                                            publicKey: gw.publicKey,
                                            secretKey: gw.secretKey,
                                            merchantId: gw.merchantId,
                                            serviceTypeId: gw.serviceTypeId,
                                            contractCode: gw.contractCode,
                                            bankDetails:
                                                gw.provider === "bank_transfer"
                                                    ? { bankName: gw.bankName, accountName: gw.accountName, accountNumber: gw.accountNumber }
                                                    : undefined,
                                        });
                                        if (res.success) toast.success(res.message);
                                        else toast.error(res.error);
                                    }}
                                    className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold gap-1.5"
                                >
                                    <Settings2 className="w-3.5 h-3.5" /> Save {gw.provider.toUpperCase()} Settings
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
