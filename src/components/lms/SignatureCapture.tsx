"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Upload, Trash2, Check, PenTool } from "lucide-react";
import { toast } from "sonner";
import { updateOfficerSignature } from "@/actions/officers";
import { viewableAssetUrl } from "@/lib/assets";

interface Props {
    userId?: number;
    currentSignature?: string | null;
    isCurrentDigital?: boolean;
    onComplete?: (savedUrl?: string | null) => void;
    /** Optional custom save handler (used for Principal Officers without a linked userId, or Branch Stamps) */
    onSaveDataUrl?: (dataUrl: string, isDigital: boolean) => Promise<void> | void;
    submitLabel?: string;
}

export default function SignatureCapture({
    userId,
    currentSignature,
    isCurrentDigital,
    onComplete,
    onSaveDataUrl,
    submitLabel = "Save Official Signature",
}: Props) {
    const [uploadMode, setUploadMode] = useState<"upload" | "draw">(
        currentSignature && !isCurrentDigital ? "upload" : "upload"
    );
    const [preview, setPreview] = useState<string | null>(currentSignature || null);
    const [hasDrawn, setHasDrawn] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);

    useEffect(() => {
        setPreview(currentSignature || null);
    }, [currentSignature]);

    useEffect(() => {
        if (canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext("2d");
            if (ctx) {
                ctx.strokeStyle = "#0f172a";
                ctx.lineWidth = 2.8;
                ctx.lineCap = "round";
                ctx.lineJoin = "round";
            }
        }
    }, [uploadMode]);

    const getCanvasCoords = (e: React.MouseEvent | React.TouchEvent) => {
        const canvas = canvasRef.current!;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        if ("touches" in e) {
            return {
                x: (e.touches[0].clientX - rect.left) * scaleX,
                y: (e.touches[0].clientY - rect.top) * scaleY,
            };
        }
        return {
            x: ((e as React.MouseEvent).clientX - rect.left) * scaleX,
            y: ((e as React.MouseEvent).clientY - rect.top) * scaleY,
        };
    };

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext("2d");
        if (!ctx) return;
        const { x, y } = getCanvasCoords(e);
        ctx.beginPath();
        ctx.moveTo(x, y);
        setIsDrawing(true);
        setHasDrawn(true);
    };

    const stopDrawing = () => {
        setIsDrawing(false);
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawing || !canvasRef.current) return;
        const ctx = canvasRef.current.getContext("2d");
        if (!ctx) return;
        const { x, y } = getCanvasCoords(e);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const clearCanvas = () => {
        if (canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext("2d");
            if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.beginPath();
            }
        }
        setHasDrawn(false);
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) {
            toast.error("Image must be 3MB or smaller.");
            return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
            setPreview(reader.result as string);
        };
        reader.readAsDataURL(file);
    };

    const saveSignature = async () => {
        setIsSaving(true);
        try {
            let signatureData = preview;
            const isDigital = uploadMode === "draw";

            if (isDigital && canvasRef.current) {
                if (!hasDrawn) {
                    toast.error("Please draw a signature first.");
                    setIsSaving(false);
                    return;
                }
                signatureData = canvasRef.current.toDataURL("image/png");
            }

            if (!signatureData) {
                toast.error("Please upload or draw a signature first.");
                setIsSaving(false);
                return;
            }

            if (onSaveDataUrl) {
                await onSaveDataUrl(signatureData, isDigital);
                if (onComplete) onComplete(signatureData);
                return;
            }

            if (!userId) {
                toast.error("No target user specified for signature.");
                return;
            }

            const res = await updateOfficerSignature(userId, signatureData, isDigital);
            if (res.success) {
                toast.success("Signature saved and synced across documents!");
                if (onComplete) onComplete(res.signatureUrl);
            } else {
                toast.error(res.error || "Failed to update signature");
            }
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Card className="border-none shadow-none bg-transparent">
            <CardContent className="p-0 space-y-4">
                <Tabs value={uploadMode} onValueChange={(v) => setUploadMode(v as "upload" | "draw")}>
                    <TabsList className="bg-slate-100 p-1 rounded-xl w-full grid grid-cols-2">
                        <TabsTrigger value="upload" className="rounded-lg gap-2 data-[state=active]:bg-white">
                            <Upload className="w-4 h-4" /> Upload Image
                        </TabsTrigger>
                        <TabsTrigger value="draw" className="rounded-lg gap-2 data-[state=active]:bg-white">
                            <PenTool className="w-4 h-4" /> Draw Digitally
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="upload" className="space-y-3 mt-4">
                        <div className="aspect-[5/2] border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/70 flex flex-col items-center justify-center p-4 relative group hover:border-indigo-300 transition-colors">
                            {preview ? (
                                <img
                                    src={preview.startsWith("data:") ? preview : viewableAssetUrl(preview)}
                                    alt="Signature Preview"
                                    className="max-h-full max-w-full object-contain"
                                />
                            ) : (
                                <>
                                    <div className="p-3 bg-white rounded-full shadow-xs mb-2">
                                        <Upload className="w-6 h-6 text-indigo-500" />
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">Click to upload signature image</p>
                                    <p className="text-[10px] text-slate-400 uppercase font-black mt-0.5">
                                        Transparent PNG or JPG (Max 3MB)
                                    </p>
                                </>
                            )}
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/jpg,image/webp"
                                className="absolute inset-0 opacity-0 cursor-pointer"
                                onChange={handleFileUpload}
                            />
                        </div>
                        <p className="text-[11px] text-slate-500">
                            Tip: A cropped PNG with transparent or white background renders sharpest on report cards &amp; receipts.
                        </p>
                    </TabsContent>

                    <TabsContent value="draw" className="space-y-3 mt-4">
                        <div className="border-2 border-dashed border-slate-200 rounded-2xl bg-white overflow-hidden">
                            <canvas
                                ref={canvasRef}
                                width={500}
                                height={180}
                                className="w-full cursor-crosshair h-[180px] touch-none"
                                onMouseDown={startDrawing}
                                onMouseUp={stopDrawing}
                                onMouseMove={draw}
                                onMouseLeave={stopDrawing}
                                onTouchStart={startDrawing}
                                onTouchEnd={stopDrawing}
                                onTouchMove={draw}
                            />
                        </div>
                        <div className="flex justify-between items-center">
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                                Sign directly inside the box above
                            </p>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={clearCanvas}
                                className="text-rose-600 hover:text-rose-700 font-bold uppercase text-[10px]"
                            >
                                <Trash2 className="w-3 h-3 mr-1.5" /> Clear Pad
                            </Button>
                        </div>
                    </TabsContent>
                </Tabs>

                <Button
                    type="button"
                    className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-wider text-xs"
                    onClick={saveSignature}
                    disabled={isSaving}
                >
                    {isSaving ? (
                        "Uploading & Syncing..."
                    ) : (
                        <>
                            <Check className="w-4 h-4 mr-2" /> {submitLabel}
                        </>
                    )}
                </Button>
            </CardContent>
        </Card>
    );
}
