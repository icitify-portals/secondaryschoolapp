"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    CreditCard,
    Loader2,
    Printer,
    Receipt,
    Send,
    ShieldCheck,
    Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    confirmMultiGatewayPayment,
    getReceiptForBill,
    getReceiptForTransaction,
    getStudentFeePortalData,
    initiateMultiGatewayCheckout,
    submitDirectPaymentProof,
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
    const [proofSender, setProofSender] = useState("");
    const [proofBank, setProofBank] = useState("");
    const [proofRef, setProofRef] = useState("");
    const [submittingProof, setSubmittingProof] = useState(false);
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
        if (res.gateways?.[0]) {
            setSelectedGateway((prev) =>
                res.gateways.some((g: any) => g.provider === prev) ? prev : res.gateways[0].provider
            );
        }
        const initAmts: Record<number, string> = {};
        for (const b of res.bills || []) {
            if (b.balance > 0) initAmts[b.id] = String(b.balance);
        }
        setPayAmounts(initAmts);
        if (res.student?.name && !proofSender) setProofSender(res.student.name);
        setLoading(false);
    }

    useEffect(() => {
        load();
        // Auto-verify callback from live payment gateway redirect (?ref=...&verify=1)
        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const ref = params.get("ref") || params.get("reference") || params.get("tx_ref");
            if (ref && params.get("verify") === "1") {
                confirmMultiGatewayPayment(ref).then((res: any) => {
                    if (res.success) {
                        toast.success(res.message);
                        if (res.receipts?.length) {
                            setReceipts((prev) => [...res.receipts, ...prev]);
                            res.receipts.forEach((r: ReceiptPdfPayload) => downloadOfficialReceiptPdf(r));
                        }
                        window.history.replaceState({}, "", "/student/fees");
                        load();
                    } else {
                        toast.error(res.error || "Payment verification pending.");
                    }
                });
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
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
            returnPath: "/student/fees",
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
            if (res.receipts?.length) {
                setReceipts((prev) => [...res.receipts, ...prev]);
                res.receipts.forEach((r: ReceiptPdfPayload) => downloadOfficialReceiptPdf(r));
            }
            setSandboxCheckout(null);
            load();
        } else {
            toast.error(res.error || "Verification failed.");
        }
    }

    async function handleSubmitDirectProof(e: React.FormEvent) {
        e.preventDefault();
        if (!bankInfo?.reference) return;
        setSubmittingProof(true);
        const res = await submitDirectPaymentProof({
            reference: bankInfo.reference,
            senderName: proofSender || data?.student?.name || "",
            bankName: proofBank,
            tellerReference: proofRef,
        });
        setSubmittingProof(false);
        if (res.success) {
            toast.success(res.message);
            setBankInfo(null);
            setProofBank("");
            setProofRef("");
            load();
        } else {
            toast.error(res.error || "Could not submit proof.");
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
                        School Fees &amp; Official Receipts Portal
                    </div>
                    <h1 className="text-2xl font-extrabold">{data?.student?.name}</h1>
                    <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                        Admission No: {data?.student?.admissionNumber} · Pay via Paystack, Remita, Flutterwave, OPay, or Direct Bank Transfer with instant PDF receipts.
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
                        Choose Payment Method / Gateway
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Select an online payment gateway (Paystack, Flutterwave, Remita, OPay) or Direct Bank Transfer.
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(data?.gateways || []).map((g: any) => (
                        <button
                            key={g.provider}
                            type="button"
                            onClick={() => setSelectedGateway(g.provider)}
                            className={`p-3 rounded-xl border-2 text-left transition-all ${
                                selectedGateway === g.provider
                                    ? "border-blue-700 bg-blue-50 text-blue-950 shadow-sm"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-xs uppercase">{g.provider.replace("_", " ")}</span>
                                <Badge variant="outline" className="text-[10px] uppercase">
                                    {g.provider === "bank_transfer" ? "Direct" : g.mode === "live" ? "Live" : "Instant"}
                                </Badge>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{g.displayName}</div>
                        </button>
                    ))}
                </CardContent>
            </Card>

            {/* Direct Bank Transfer Instructions + Proof Submission */}
            {bankInfo && (
                <Card className="rounded-2xl border-amber-300 bg-amber-50">
                    <CardContent className="p-5 space-y-4 text-xs text-amber-950">
                        <div className="space-y-1">
                            <div className="font-extrabold text-sm">Direct Payment / Bank Transfer Instructions</div>
                            <p>{bankInfo.message}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 font-bold bg-white/80 p-3 rounded-xl border border-amber-200">
                                <div>Bank: {bankInfo.bankDetails?.bankName || "School Bank"}</div>
                                <div>Account Name: {bankInfo.bankDetails?.accountName || "Minaret School"}</div>
                                <div>Account No: <span className="font-mono">{bankInfo.bankDetails?.accountNumber || "—"}</span></div>
                            </div>
                            <div className="font-mono font-extrabold text-blue-900 pt-1">
                                Payment Reference: {bankInfo.reference} · Amount: {fmtNaira(bankInfo.totalAmount)}
                            </div>
                        </div>

                        <form onSubmit={handleSubmitDirectProof} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-200">
                            <Input
                                required
                                placeholder="Sender / Payer Name"
                                value={proofSender}
                                onChange={(e) => setProofSender(e.target.value)}
                                className="h-9 bg-white text-xs rounded-xl"
                            />
                            <Input
                                required
                                placeholder="Bank Used (e.g. OPay, GTBank)"
                                value={proofBank}
                                onChange={(e) => setProofBank(e.target.value)}
                                className="h-9 bg-white text-xs rounded-xl"
                            />
                            <Input
                                required
                                placeholder="Transfer / Teller Reference"
                                value={proofRef}
                                onChange={(e) => setProofRef(e.target.value)}
                                className="h-9 bg-white text-xs rounded-xl"
                            />
                            <Button
                                type="submit"
                                disabled={submittingProof}
                                className="h-9 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs gap-1.5"
                            >
                                {submittingProof ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                Submit Proof to Bursar
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* Instant Gateway Checkout Confirmation */}
            {sandboxCheckout && (
                <Card className="rounded-2xl border-blue-400 bg-blue-50 shadow-lg">
                    <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 text-blue-900 font-extrabold text-sm">
                                <ShieldCheck className="w-5 h-5 text-blue-700" />
                                {sandboxCheckout.displayName} — Checkout Ready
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
                                <CheckCircle2 className="w-4 h-4" /> Complete Payment &amp; Auto-Generate Receipt
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Freshly Generated Receipts */}
            {receipts.length > 0 && (
                <Card className="rounded-2xl border-emerald-200 bg-emerald-50/70">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-extrabold text-emerald-950">Official Payment Receipts Ready</CardTitle>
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
                            No school bills have been generated for your account yet.
                        </CardContent>
                    </Card>
                ) : (
                    (data?.bills || []).map((b: any) => (
                        <Card key={b.id} className="rounded-2xl border-slate-200 shadow-sm">
                            <CardContent className="p-4 sm:p-5 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-extrabold text-slate-900 text-sm">
                                                {b.sessionName} · Term {b.term} School Bill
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

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {b.amountPaid > 0 && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={async () => {
                                                    const res: any = await getReceiptForBill(b.id);
                                                    if (res.success && res.receipt) {
                                                        downloadOfficialReceiptPdf(res.receipt);
                                                        toast.success("Official PDF receipt downloaded.");
                                                    } else {
                                                        toast.error(res.error || "Unable to download receipt.");
                                                    }
                                                }}
                                                className="h-10 rounded-xl border-emerald-300 text-emerald-700 hover:bg-emerald-50 font-bold gap-1.5 text-xs"
                                            >
                                                <Printer className="w-3.5 h-3.5" /> Receipt PDF
                                            </Button>
                                        )}
                                        {b.balance > 0 && (
                                            <>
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
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Itemized Fee Breakdown */}
                                {b.items?.length > 0 && (
                                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
                                        {b.items.map((it: any, idx: number) => (
                                            <div key={idx} className="bg-slate-50 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                                                <span className="text-slate-600 truncate">{it.name}</span>
                                                <span className="font-bold text-slate-900 shrink-0">{fmtNaira(it.amount)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))
                )}
            </div>

            {/* Persistent Payment History & Official Receipts */}
            {(data?.paymentHistory || []).length > 0 && (
                <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                            <Printer className="w-4 h-4 text-emerald-700" />
                            Payment History &amp; Official Receipts
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0 overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                            <thead>
                                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                                    <th className="px-4 py-2.5 text-left">Reference / Date</th>
                                    <th className="px-3 py-2.5 text-left">Gateway / Method</th>
                                    <th className="px-3 py-2.5 text-right">Amount</th>
                                    <th className="px-3 py-2.5 text-center">Status</th>
                                    <th className="px-4 py-2.5 text-right">Official Receipt</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.paymentHistory.map((tx: any) => (
                                    <tr key={tx.id}>
                                        <td className="px-4 py-2.5">
                                            <div className="font-mono font-bold text-slate-900">{tx.reference}</div>
                                            <div className="text-[11px] text-slate-500">{tx.createdAt}</div>
                                        </td>
                                        <td className="px-3 py-2.5 uppercase font-semibold text-slate-700">
                                            {(tx.paymentGateway || tx.paymentMethod).replace(/_/g, " ")}
                                        </td>
                                        <td className="px-3 py-2.5 text-right font-extrabold text-slate-900">{fmtNaira(tx.amount)}</td>
                                        <td className="px-3 py-2.5 text-center">
                                            {tx.status === "completed" ? (
                                                <Badge className="bg-emerald-100 text-emerald-800">CONFIRMED</Badge>
                                            ) : tx.status === "failed" ? (
                                                <Badge className="bg-rose-100 text-rose-800">FAILED</Badge>
                                            ) : (
                                                <Badge className="bg-amber-100 text-amber-800 gap-1">
                                                    <Clock className="w-3 h-3" /> {tx.proofSubmitted ? "AWAITING BURSAR" : "PENDING"}
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                            {tx.status === "completed" ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={async () => {
                                                        const res: any = await getReceiptForTransaction(tx.id);
                                                        if (res.success && res.receipt) {
                                                            downloadOfficialReceiptPdf(res.receipt);
                                                        } else {
                                                            toast.error(res.error || "Could not load receipt.");
                                                        }
                                                    }}
                                                    className="h-7 px-2.5 text-[11px] rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-1"
                                                >
                                                    <Printer className="w-3 h-3" /> Download PDF
                                                </Button>
                                            ) : (
                                                <span className="text-[11px] text-slate-400">—</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
