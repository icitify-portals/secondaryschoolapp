"use client";

import type { jsPDF } from "jspdf";
import { viewableAssetUrl } from "@/lib/assets";

const imageCache = new Map<string, string | null>();

/**
 * Loads an image URL (e.g. `/uploads/signatures/...`) in the browser and converts
 * it to a PNG Data URL that `jsPDF.addImage()` can embed reliably.
 */
export async function fetchImageAsDataUrl(rawUrl?: string | null): Promise<string | null> {
    if (!rawUrl || !rawUrl.trim()) return null;
    const resolved = rawUrl.startsWith("data:image/") ? rawUrl : viewableAssetUrl(rawUrl);
    if (!resolved) return null;
    if (resolved.startsWith("data:image/")) return resolved;

    if (imageCache.has(resolved)) {
        return imageCache.get(resolved) || null;
    }

    try {
        const res = await fetch(resolved, { credentials: "same-origin" });
        if (!res.ok) {
            imageCache.set(resolved, null);
            return null;
        }
        const blob = await res.blob();
        const dataUrl = await new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
        imageCache.set(resolved, dataUrl);
        return dataUrl;
    } catch {
        imageCache.set(resolved, null);
        return null;
    }
}

export interface PdfSignatureBlockOptions {
    x: number;
    y: number;
    width: number;
    label: string;
    name?: string | null;
    signatureDataUrl?: string | null;
    stampDataUrl?: string | null;
}

/**
 * Draws a crisp signature line with optional uploaded signature image, printed
 * officer name, role label, and optional per-branch school stamp.
 */
export function drawPdfSignatureBlock(doc: jsPDF, opts: PdfSignatureBlockOptions) {
    const centerX = opts.x + opts.width / 2;

    if (opts.signatureDataUrl) {
        try {
            const format = opts.signatureDataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG";
            const imgW = Math.min(34, opts.width - 8);
            const imgH = 12;
            doc.addImage(opts.signatureDataUrl, format, centerX - imgW / 2, opts.y - imgH - 1.2, imgW, imgH, undefined, "FAST");
        } catch {
            // graceful fallback to blank line
        }
    }

    if (opts.stampDataUrl) {
        try {
            const format = opts.stampDataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG";
            const stampSize = 18;
            doc.addImage(opts.stampDataUrl, format, opts.x + opts.width - stampSize + 2, opts.y - stampSize + 2, stampSize, stampSize, undefined, "FAST");
        } catch {
            // ignore stamp render errors
        }
    }

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(opts.x, opts.y, opts.x + opts.width, opts.y);

    let textY = opts.y + 3.8;
    if (opts.name) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(opts.name, centerX, textY, { align: "center" });
        textY += 3.6;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(opts.label, centerX, textY, { align: "center" });
}
