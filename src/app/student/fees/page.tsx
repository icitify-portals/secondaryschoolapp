"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
    AlertCircle,
    CheckCircle2,
    CreditCard,
    Loader2,
    Printer,
    Receipt,
    ShieldCheck,
    Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    confirmMultiGatewayPayment,
    getStudentFeePortalData,
    initiateMultiGatewayCheckout,
} from "@/actions/k12-bursary";
import { ReceiptPdfPayload, downloadOfficialReceiptPdf } from "@/lib/bursary-receipt-pdf";

function fmtNaira(n: number): string {
    return `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function StudentFeesPage() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<any>(null);
    const [selectedGateway, setSelectedGateway] = useState<string>("paystack");
    const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
    const [processingBillId, setProcessingBillId] = useState<number | null>(null);
    const [sandboxCheckout, setSandboxCheckout] = useState<any>(null);
    const [bankInfo, setBankInfo] = useState<any>(null);
    const [receipts, setReceipts] = useState<ReceiptPdfPayload[]>([]);

    async function load() {
        setLoading(true);
        const res: any = await getStudentFeePortalData();
        if (!res.success) {
            setError(res.error || "Unable to load your school fees.");
            setLoading(false);
            return;
        }
        setData(res);
        if (res.gateways?.[0]) setSelectedGateway(res.gateways[0].provider);
        const initAmts: Record<number, string> = {};
        for (const b of res.bills || []) {
            if (b.balance > 0) initAmts[b.id] = String(b.balance);
        }
        setPayAmounts(initAmts);
        setLoading(false);
    }

    useEffect(() => {
        load();
    }, []);

    async function handlePayBill(bill: any) {
        const amt = Number(payAmounts[bill.id] || bill.balance);
        if (amt <= 0) return toast.error("Enter a valid payment amount.");
        setProcessingBillId(bill.id);
        setBankInfo(null);
        const res: any = await initiateMultiGatewayCheckout({
            provider: selectedGateway as any,
            items: [{ billId: bill.id, amount: amt }],
            payerEmail: data?.student?.email,
            payerName: data?.student?.name,
        });
        setProcessingBillId(null);

        if (!res.success) return toast.error(res.error || "Payment initialization failed.");

        if (res.mode === "redirect" && res.authorizationUrl) {
            window.location.href = res.authorizationUrl;
            return;
        }
        if (res.mode === "bank_transfer") {
            setBankInfo(res);
            toast.info(res.message);
            return;
        }
        if (res.mode === "sandbox") {
            setSandboxCheckout(res);
        }
    }

    async function handleConfirmSandbox() {
        if (!sandboxCheckout?.reference) return;
        const res: any = await confirmMultiGatewayPayment(sandboxCheckout.reference);
        if (res.success) {
            toast.success(res.message);
            if (res.receipts?.length) setReceipts((prev) => [...res.receipts, ...prev]);
            setSandboxCheckout(null);
            load();
        } else {
            toast.error(res.error || "Verification failed.");
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh] text-blue-700 gap-2 font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" /> Loading Your School Fees...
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

    const totalOutstanding = (data?.bills || []).reduce((a: number, b: any) => a + b.balance, 0);

    return (
        <div className="max-w-5xl mx-auto p-3 sm:p-6 space-y-5">
            <div className="rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-800 text-white p-5 sm:p-7 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-sky-200 text-xs font-bold uppercase tracking-wider mb-1.5">
                        <Wallet className="w-3.5 h-3.5" />
                        Online Fee Payment Portal
                    </div>
                    <h1 className="text-2xl font-extrabold">{data?.student?.name}</h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                        Admission No: {data?.student?.admissionNumber} · Pay school fees securely from home.
                    </p>
                </div>
                <div className="bg-white/15 rounded-2xl px-4 py-3 text-right shrink-0">
                    <div className="text-[10px] uppercase text-sky-200 font-bold">Total Outstanding</div>
                    <div className="text-xl font-black">{fmtNaira(totalOutstanding)}</div>
                </div>
            </div>

            {/* Gateway Picker */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-blue-700" />
                        Choose Payment Gateway
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(data?.gateways || []).map((g: any) => (
                        <button
                            key={g.provider}
                            type="button"
                            onClick={() => setSelectedGateway(g.provider)}
                            className={`p-3 rounded-xl border-2 text-left transition-all ${
                                selectedGateway === g.provider
                                    ? "border-blue-700 bg-blue-50 text-blue-950"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                            }`}
                        >
                            <div className="font-extrabold text-xs uppercase">{g.provider.replace("_", " ")}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{g.displayName}</div>
                        </button>
                    ))}
                </CardContent>
            </Card>

            {/* Bank Transfer Instructions */}
            {bankInfo && (
                <Card className="rounded-2xl border-amber-300 bg-amber-50">
                    <CardContent className="p-4 space-y-2 text-xs text-amber-950">
                        <div className="font-extrabold text-sm">Direct Bank Transfer Instructions</div>
                        <p>{bankInfo.message}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-bold">
                            <div>Bank: {bankInfo.bankDetails?.bankName || "School Bank"}</div>
                            <div>Account Name: {bankInfo.bankDetails?.accountName || "Minaret School"}</div>
                            <div>Account No: {bankInfo.bankDetails?.accountNumber || "—"}</div>
                        </div>
                        <div className="font-mono font-extrabold text-blue-900">
                            Reference: {bankInfo.reference} · Amount: {fmtNaira(bankInfo.totalAmount)}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Sandbox Gateway Confirmation Modal */}
            {sandboxCheckout && (
                <Card className="rounded-2xl border-blue-400 bg-blue-50 shadow-lg">
                    <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 text-blue-900 font-extrabold text-sm">
                                <ShieldCheck className="w-5 h-5 text-blue-700" />
                                {sandboxCheckout.displayName} (Test Checkout)
                            </div>
                            <p className="text-xs text-slate-600">
                                Reference: <strong className="font-mono">{sandboxCheckout.reference}</strong> · Amount:{" "}
                                <strong>{fmtNaira(sandboxCheckout.totalAmount)}</strong>
                            </p>
                        </div>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" onClick={() => setSandboxCheckout(null)} className="rounded-xl text-xs">
                                Cancel
                            </Button>
                            <Button type="button" onClick={handleConfirmSandbox} className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold gap-1.5">
                                <CheckCircle2 className="w-4 h-4" /> Complete Payment Now
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Instant Receipts */}
            {receipts.length > 0 && (
                <Card className="rounded-2xl border-emerald-200 bg-emerald-50/70">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-extrabold text-emerald-950">Payment Receipts Ready</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2">
                        {receipts.map((r) => (
                            <Button
                                key={r.receiptNumber}
                                type="button"
                                onClick={() => downloadOfficialReceiptPdf(r)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold gap-1.5"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Download Receipt ({r.receiptNumber})
                            </Button>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Bills List */}
            <div className="space-y-3">
                {(data?.bills || []).length === 0 ? (
                    <Card className="rounded-2xl border-slate-200">
                        <CardContent className="py-12 text-center text-sm text-slate-500">
                            No bills have been generated for your account yet.
                        </CardContent>
                    </Card>
                ) : (
                    (data?.bills || []).map((b: any) => (
                        <Card key={b.id} className="rounded-2xl border-slate-200 shadow-sm">
                            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-extrabold text-slate-900 text-sm">
                                            {b.sessionName} · Term {b.term} School Fees
                                        </span>
                                        <Badge className={b.status === "paid" ? "bg-emerald-100 text-emerald-800" : b.status === "partial" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}>
                                            {b.status.toUpperCase()}
                                        </Badge>
                                    </div>
                                    <div className="text-xs text-slate-500 font-mono">
                                        {b.billNumber} · {b.branchName} {b.classArm ? `· ${b.classArm}` : ""}
                                    </div>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs pt-1">
                                        <span>Net Bill: <strong>{fmtNaira(b.totalAmount)}</strong></span>
                                        {b.discount > 0 && <span className="text-amber-700">Discount: <strong>-{fmtNaira(b.discount)}</strong></span>}
                                        {b.scholarship > 0 && <span className="text-indigo-700">Scholarship: <strong>-{fmtNaira(b.scholarship)}</strong></span>}
                                        <span className="text-emerald-700">Paid: <strong>{fmtNaira(b.amountPaid)}</strong></span>
                                        <span className="text-rose-700 font-extrabold">Balance: {fmtNaira(b.balance)}</span>
                                    </div>
                                </div>

                                {b.balance > 0 && (
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Input
                                            type="number"
                                            min={1}
                                            max={b.balance}
                                            value={payAmounts[b.id] || ""}
                                            onChange={(e) => setPayAmounts((prev) => ({ ...prev, [b.id]: e.target.value }))}
                                            className="w-32 h-10 rounded-xl font-bold text-right"
                                        />
                                        <Button
                                            type="button"
                                            disabled={processingBillId === b.id}
                                            onClick={() => handlePayBill(b)}
                                            className="h-10 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold gap-1.5"
                                        >
                                            {processingBillId === b.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
                                            Pay Now
                                        </Button>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
