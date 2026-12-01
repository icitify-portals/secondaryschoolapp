"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Printer, QrCode, ShieldCheck } from "lucide-react";

interface Props {
    studentName: string;
    admissionNumber: string;
    classNameLabel: string;
    schoolName?: string;
    qrPayload: string;
    compact?: boolean;
}

export default function StudentQrPassCard({
    studentName,
    admissionNumber,
    classNameLabel,
    schoolName = "Minaret School",
    qrPayload,
    compact = false,
}: Props) {
    const [qrDataUrl, setQrDataUrl] = useState<string>("");

    useEffect(() => {
        if (!qrPayload) return;
        QRCode.toDataURL(qrPayload, {
            width: 360,
            margin: 2,
            color: { dark: "#1e3a8a", light: "#ffffff" },
        })
            .then(setQrDataUrl)
            .catch(console.error);
    }, [qrPayload]);

    const handleDownloadPng = async () => {
        if (!qrDataUrl) return;
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 860;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Card background
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Blue header
        const grad = ctx.createLinearGradient(0, 0, 640, 170);
        grad.addColorStop(0, "#1e3a8a");
        grad.addColorStop(1, "#2563eb");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 640, 165);

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 32px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(schoolName.toUpperCase(), 320, 72);

        ctx.fillStyle = "#bfdbfe";
        ctx.font = "bold 18px Arial, sans-serif";
        ctx.fillText("OFFICIAL STUDENT E-ATTENDANCE QR PASS", 320, 112);

        // QR image
        const img = new Image();
        img.onload = () => {
            ctx.strokeStyle = "#dbeafe";
            ctx.lineWidth = 6;
            ctx.strokeRect(130, 195, 380, 380);
            ctx.drawImage(img, 140, 205, 360, 360);

            // Student metadata
            ctx.fillStyle = "#0f172a";
            ctx.font = "bold 30px Arial, sans-serif";
            ctx.fillText(studentName.toUpperCase(), 320, 635);

            ctx.fillStyle = "#1d4ed8";
            ctx.font = "bold 22px monospace";
            ctx.fillText(admissionNumber, 320, 678);

            ctx.fillStyle = "#475569";
            ctx.font = "bold 20px Arial, sans-serif";
            ctx.fillText(`CLASS: ${classNameLabel}`, 320, 718);

            // Footer strip
            ctx.fillStyle = "#eff6ff";
            ctx.fillRect(0, 775, 640, 85);
            ctx.fillStyle = "#1e40af";
            ctx.font = "bold 16px Arial, sans-serif";
            ctx.fillText("Scan at the School Gate to Clock In & Clock Out", 320, 825);

            const link = document.createElement("a");
            const safe = studentName.replace(/[^a-z0-9]+/gi, "_");
            link.download = `${safe}_QR_Pass.png`;
            link.href = canvas.toDataURL("image/png");
            link.click();
        };
        img.src = qrDataUrl;
    };

    return (
        <Card className="rounded-3xl border-2 border-blue-100 overflow-hidden shadow-md bg-white">
            <div className="bg-gradient-to-r from-blue-950 via-blue-800 to-blue-600 text-white px-5 py-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-sky-200 mb-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    E-Attendance QR Pass
                </div>
                <h3 className="text-base font-black uppercase tracking-tight">{schoolName}</h3>
            </div>

            <CardContent className={compact ? "p-4 text-center space-y-3" : "p-6 text-center space-y-4"}>
                <div className="inline-block p-3 bg-white rounded-2xl border-2 border-blue-100 shadow-inner">
                    {qrDataUrl ? (
                        <img
                            src={qrDataUrl}
                            alt={`QR Code for ${studentName}`}
                            className={compact ? "w-36 h-36 mx-auto" : "w-52 h-52 mx-auto"}
                        />
                    ) : (
                        <div className="w-40 h-40 flex items-center justify-center text-blue-300">
                            <QrCode className="w-12 h-12 animate-pulse" />
                        </div>
                    )}
                </div>

                <div>
                    <p className="text-base font-black text-slate-900 uppercase">{studentName}</p>
                    <p className="text-xs font-mono font-bold text-blue-700 mt-0.5">{admissionNumber}</p>
                    <Badge className="mt-1.5 bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                        {classNameLabel}
                    </Badge>
                </div>

                <div className="flex gap-2 pt-1 print:hidden">
                    <Button
                        type="button"
                        onClick={handleDownloadPng}
                        className="flex-1 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-xl text-xs gap-1.5"
                    >
                        <Download className="w-3.5 h-3.5" />
                        Download PNG
                    </Button>
                    {!compact && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => window.print()}
                            className="rounded-xl text-xs font-bold gap-1.5 border-blue-200 text-blue-800"
                        >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
