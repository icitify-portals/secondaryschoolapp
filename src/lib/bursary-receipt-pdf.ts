"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { fetchImageAsDataUrl, drawPdfSignatureBlock } from "@/lib/pdf-signature-helper";
import { getReceiptSignatoriesAction } from "@/actions/officers";

function naira(n: number): string {
    return `NGN ${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface ReceiptPdfPayload {
    schoolName: string;
    schoolMotto?: string;
    schoolAddress?: string;
    receiptNumber: string;
    paymentDate: string;
    studentName: string;
    admissionNumber: string;
    classArm: string;
    sessionName: string;
    term: number;
    billNumber: string;
    paymentChannel: string;
    paymentGateway?: string;
    bankName?: string;
    reference?: string;
    narration?: string;
    items: Array<{ name: string; amount: number }>;
    grossAmount: number;
    discountApplied: number;
    scholarshipApplied: number;
    netBillAmount: number;
    previouslyPaid: number;
    amountPaidNow: number;
    totalPaidToDate: number;
    outstandingBalance: number;
    issuedBy?: string;
    unitId?: number | null;
    bursarName?: string | null;
    bursarTitle?: string | null;
    bursarSignatureUrl?: string | null;
    schoolStampUrl?: string | null;
}

export async function downloadOfficialReceiptPdf(p: ReceiptPdfPayload) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const termLabel = p.term === 1 ? "1st Term" : p.term === 2 ? "2nd Term" : "3rd Term";

    // Header Banner
    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, pageW, 30, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(p.schoolName.toUpperCase(), pageW / 2, 12, { align: "center" });

    if (p.schoolMotto) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8.5);
        doc.text(p.schoolMotto, pageW / 2, 17.5, { align: "center" });
    }
    if (p.schoolAddress) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(p.schoolAddress, pageW / 2, 22.5, { align: "center" });
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 58, 138);
    doc.text("OFFICIAL BURSARY PAYMENT RECEIPT", pageW / 2, 39, { align: "center" });

    // Status Stamp
    const isPaidFull = p.outstandingBalance <= 0.01;
    doc.setFillColor(isPaidFull ? 22 : 217, isPaidFull ? 163 : 119, isPaidFull ? 74 : 6);
    doc.roundedRect(pageW - 54, 33, 40, 8, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text(isPaidFull ? "PAID IN FULL" : "PART PAYMENT", pageW - 34, 38.2, { align: "center" });

    // Student & Receipt Metadata
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    const metaRows = [
        ["Receipt No:", p.receiptNumber, "Payment Date:", p.paymentDate],
        ["Student Name:", p.studentName, "Admission No:", p.admissionNumber],
        ["Class Arm:", p.classArm || "—", "Session / Term:", `${p.sessionName} · ${termLabel}`],
        ["Bill Number:", p.billNumber, "Channel / Method:", `${p.paymentChannel}${p.paymentGateway ? ` (${p.paymentGateway})` : ""}`],
        ["Bank / Ref:", [p.bankName, p.reference].filter(Boolean).join(" / ") || "—", "Issued By:", p.issuedBy || "Bursary Office"],
    ];

    autoTable(doc, {
        startY: 45,
        body: metaRows,
        theme: "grid",
        margin: { left: 14, right: 14 },
        styles: { fontSize: 8.5, cellPadding: 2.2, lineColor: [203, 213, 225], lineWidth: 0.2 },
        columnStyles: {
            0: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 28 },
            1: { cellWidth: 63 },
            2: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 30 },
            3: { cellWidth: 61 },
        },
    });

    // Itemized Bill Breakdown
    const afterMetaY = (doc as any).lastAutoTable.finalY + 6;
    autoTable(doc, {
        startY: afterMetaY,
        head: [["S/N", "Fee Description", "Amount"]],
        body:
            p.items.length > 0
                ? p.items.map((it, idx) => [String(idx + 1), it.name, naira(it.amount)])
                : [["1", "School Fees Bill", naira(p.grossAmount)]],
        theme: "striped",
        margin: { left: 14, right: 14 },
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 8.5 },
        styles: { fontSize: 8.5, cellPadding: 2.4 },
        columnStyles: {
            0: { cellWidth: 14, halign: "center" },
            2: { cellWidth: 45, halign: "right", fontStyle: "bold" },
        },
    });

    // Financial Summary Box (Gross, Discounts, Scholarships, Paid Now, Outstanding Balance)
    const sumY = (doc as any).lastAutoTable.finalY + 6;
    const summaryRows: any[] = [
        ["Gross Bill Amount", naira(p.grossAmount)],
        ...(p.discountApplied > 0 ? [["Less: Discount Granted", `- ${naira(p.discountApplied)}`]] : []),
        ...(p.scholarshipApplied > 0 ? [["Less: Scholarship Waiver", `- ${naira(p.scholarshipApplied)}`]] : []),
        ["Net Payable Bill", naira(p.netBillAmount)],
        ["Previously Paid", naira(p.previouslyPaid)],
        ["AMOUNT PAID NOW", naira(p.amountPaidNow)],
        ["Total Paid to Date", naira(p.totalPaidToDate)],
        ["OUTSTANDING BALANCE", naira(Math.max(0, p.outstandingBalance))],
    ];

    autoTable(doc, {
        startY: sumY,
        body: summaryRows,
        theme: "grid",
        margin: { left: 82, right: 14 },
        styles: { fontSize: 9, cellPadding: 2.5, lineColor: [203, 213, 225] },
        columnStyles: {
            0: { fontStyle: "bold", fillColor: [248, 250, 252] },
            1: { halign: "right", fontStyle: "bold", cellWidth: 46 },
        },
        didParseCell: (data) => {
            const label = String(data.row.raw?.[0] || "");
            if (label === "AMOUNT PAID NOW") {
                data.cell.styles.fillColor = [220, 252, 231];
                data.cell.styles.textColor = [22, 101, 52];
            } else if (label === "OUTSTANDING BALANCE") {
                data.cell.styles.fillColor = p.outstandingBalance > 0 ? [254, 226, 226] : [219, 234, 254];
                data.cell.styles.textColor = p.outstandingBalance > 0 ? [153, 27, 27] : [30, 58, 138];
            }
        },
    });

    if (p.narration) {
        const noteY = (doc as any).lastAutoTable.finalY + 6;
        doc.setFontSize(8.5);
        doc.setFont("helvetica", "italic");
        doc.setTextColor(71, 85, 105);
        doc.text(`Narration: ${p.narration}`, 14, noteY);
    }

    // Resolve Bursar signature & per-branch Official School Stamp automatically if not provided
    let bursarName = p.bursarName || null;
    let bursarTitle = p.bursarTitle || "Bursar / Accounts Officer";
    let bursarSigUrl = p.bursarSignatureUrl ?? null;
    let stampUrl = p.schoolStampUrl ?? null;

    if (!bursarSigUrl && !stampUrl) {
        try {
            const sigs = await getReceiptSignatoriesAction(p.unitId ?? null);
            if (sigs?.bursar) {
                bursarName = bursarName || sigs.bursar.fullName;
                bursarTitle = p.bursarTitle || sigs.bursar.officeTitle || bursarTitle;
                bursarSigUrl = sigs.bursar.signatureUrl;
            }
            stampUrl = sigs?.schoolStampUrl || null;
        } catch {
            // non-blocking fallback to blank lines
        }
    }

    const [bursarSigData, stampData] = await Promise.all([
        fetchImageAsDataUrl(bursarSigUrl),
        fetchImageAsDataUrl(stampUrl),
    ]);

    // Signatures & Per-Branch Stamp
    const sigY = Math.min(270, (doc as any).lastAutoTable.finalY + 28);
    drawPdfSignatureBlock(doc, {
        x: 18,
        y: sigY,
        width: 66,
        name: bursarName,
        label: bursarTitle,
        signatureDataUrl: bursarSigData,
    });
    drawPdfSignatureBlock(doc, {
        x: 126,
        y: sigY,
        width: 66,
        name: null,
        label: "Official School Stamp & Date",
        stampDataUrl: stampData,
    });

    doc.save(`Receipt_${p.receiptNumber.replace(/[^A-Za-z0-9-_]/g, "_")}.pdf`);
}

export function downloadStaffPayslipPdf(p: {
    schoolName: string;
    staffName: string;
    staffId: string;
    jobTitle: string;
    month: string;
    year: number;
    basePay: number;
    allowances: number;
    deductions: number;
    netPay: number;
    status: string;
    paidAt?: string;
}) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, pageW, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(p.schoolName.toUpperCase(), pageW / 2, 12, { align: "center" });
    doc.setFontSize(10);
    doc.text(`STAFF SALARY PAYSLIP — ${p.month.toUpperCase()} ${p.year}`, pageW / 2, 20, { align: "center" });

    autoTable(doc, {
        startY: 34,
        body: [
            ["Staff Name", p.staffName, "Staff ID", p.staffId],
            ["Role / Title", p.jobTitle, "Pay Period", `${p.month} ${p.year}`],
            ["Payment Status", p.status.toUpperCase(), "Date Paid", p.paidAt || "Pending"],
        ],
        theme: "grid",
        margin: { left: 16, right: 16 },
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: {
            0: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 32 },
            2: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 32 },
        },
    });

    autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [["Earnings / Deductions", "Amount"]],
        body: [
            ["Basic Salary", naira(p.basePay)],
            ["Allowances (Housing, Transport, Responsibility)", naira(p.allowances)],
            ["Gross Pay", naira(p.basePay + p.allowances)],
            ["Less: Deductions (Tax, Pension, Loans)", `- ${naira(p.deductions)}`],
            ["NET PAYABLE SALARY", naira(p.netPay)],
        ],
        theme: "grid",
        margin: { left: 16, right: 16 },
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
        columnStyles: { 1: { halign: "right", fontStyle: "bold", cellWidth: 50 } },
        didParseCell: (data) => {
            if (data.row.raw?.[0] === "NET PAYABLE SALARY") {
                data.cell.styles.fillColor = [220, 252, 231];
                data.cell.styles.textColor = [22, 101, 52];
                data.cell.styles.fontStyle = "bold";
            }
        },
    });

    doc.save(`Payslip_${p.staffId}_${p.month}_${p.year}.pdf`);
}

export function downloadPaymentVoucherPdf(v: {
    schoolName: string;
    voucherNumber: string;
    payeeName: string;
    payeeType: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: string;
    bankName?: string;
    reference?: string;
    paidAt: string;
}) {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(v.schoolName.toUpperCase(), pageW / 2, 12, { align: "center" });
    doc.setFontSize(10);
    doc.text("NON-STAFF / VENDOR PAYMENT VOUCHER", pageW / 2, 20, { align: "center" });

    autoTable(doc, {
        startY: 36,
        body: [
            ["Voucher No.", v.voucherNumber, "Date", v.paidAt],
            ["Payee Name", v.payeeName, "Payee Type", v.payeeType.toUpperCase()],
            ["Expense Category", v.category, "Method", v.paymentMethod.replace("_", " ").toUpperCase()],
            ["Bank / Reference", [v.bankName, v.reference].filter(Boolean).join(" / ") || "—", "Amount Paid", naira(v.amount)],
            ["Description", v.description || "—", "", ""],
        ],
        theme: "grid",
        margin: { left: 16, right: 16 },
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: {
            0: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 34 },
            2: { fontStyle: "bold", fillColor: [241, 245, 249], cellWidth: 30 },
        },
    });

    const sigY = (doc as any).lastAutoTable.finalY + 30;
    doc.line(18, sigY, 72, sigY);
    doc.line(78, sigY, 132, sigY);
    doc.line(138, sigY, 192, sigY);
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text("Prepared By (Bursar)", 45, sigY + 5, { align: "center" });
    doc.text("Approved By (Principal)", 105, sigY + 5, { align: "center" });
    doc.text("Payee Signature", 165, sigY + 5, { align: "center" });

    doc.save(`Voucher_${v.voucherNumber}.pdf`);
}

export function downloadDebtorsExcel(
    schoolName: string,
    rows: Array<{
        billNumber: string;
        studentName: string;
        admissionNumber: string;
        classArm: string;
        branchName: string;
        totalAmount: number;
        discount: number;
        scholarship: number;
        amountPaid: number;
        balance: number;
        status: string;
    }>
) {
    const ws = XLSX.utils.json_to_sheet(
        rows.map((r, i) => ({
            "S/N": i + 1,
            "BILL NO": r.billNumber,
            "BRANCH": r.branchName,
            "CLASS ARM": r.classArm,
            "ADMISSION NO": r.admissionNumber,
            "STUDENT NAME": r.studentName,
            "NET BILL (NGN)": r.totalAmount,
            "DISCOUNT (NGN)": r.discount,
            "SCHOLARSHIP (NGN)": r.scholarship,
            "PAID (NGN)": r.amountPaid,
            "OUTSTANDING (NGN)": r.balance,
            "STATUS": r.status.toUpperCase(),
        }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Debtors_Report");
    XLSX.writeFile(wb, `${schoolName.replace(/[^A-Za-z0-9]+/g, "_")}_Debtors_List.xlsx`);
}
