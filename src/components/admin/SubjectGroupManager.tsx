"use client";

import React, { useEffect, useState } from "react";
import {
    listSubjectGroups,
    saveSubjectGroup,
    ungroupSubject,
    recalculateGroupSubjectResults,
} from "@/actions/subject-groups";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Layers,
    Plus,
    Trash2,
    Loader2,
    RefreshCw,
    CheckCircle2,
    Pencil,
    X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Props {
    units: any[];
    sessionId: number;
    selectedUnitId?: number;
    onChanged?: () => void;
}

export default function SubjectGroupManager({
    units,
    sessionId,
    selectedUnitId,
    onChanged,
}: Props) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [recalcId, setRecalcId] = useState<number | null>(null);
    const [groups, setGroups] = useState<any[]>([]);
    const [availableChildren, setAvailableChildren] = useState<any[]>([]);

    // Form state
    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState("");
    const [code, setCode] = useState("");
    const [description, setDescription] = useState("");
    const [selectedChildren, setSelectedChildren] = useState<
        Array<{ courseId: number; weight: number }>
    >([]);
    const [pickChildId, setPickChildId] = useState<number>(0);
    const [attachUnitIds, setAttachUnitIds] = useState<number[]>([]);

    useEffect(() => {
        load();
    }, []);

    useEffect(() => {
        if (selectedUnitId) setAttachUnitIds([selectedUnitId]);
        else if (units.length > 0 && attachUnitIds.length === 0) setAttachUnitIds([units[0].id]);
    }, [selectedUnitId, units]);

    const load = async () => {
        setLoading(true);
        const res = await listSubjectGroups();
        if (res.success) {
            setGroups(res.groups);
            setAvailableChildren(res.availableChildren);
        } else {
            toast.error(res.error || "Failed to load subject groups");
        }
        setLoading(false);
    };

    const equalizeWeights = (list: Array<{ courseId: number; weight: number }>) => {
        if (list.length === 0) return [];
        const base = Math.floor((100 / list.length) * 100) / 100;
        const remainder = Math.round((100 - base * list.length) * 100) / 100;
        return list.map((item, idx) => ({
            ...item,
            weight: idx === 0 ? Math.round((base + remainder) * 100) / 100 : base,
        }));
    };

    const addChild = () => {
        if (!pickChildId) return toast.error("Select a component subject first");
        if (selectedChildren.some((c) => c.courseId === pickChildId)) {
            return toast.info("That subject is already added");
        }
        const next = equalizeWeights([...selectedChildren, { courseId: pickChildId, weight: 0 }]);
        setSelectedChildren(next);
        setPickChildId(0);
    };

    const removeChild = (courseId: number) => {
        const next = equalizeWeights(selectedChildren.filter((c) => c.courseId !== courseId));
        setSelectedChildren(next);
    };

    const updateWeight = (courseId: number, weight: number) => {
        setSelectedChildren((prev) =>
            prev.map((c) => (c.courseId === courseId ? { ...c, weight } : c))
        );
    };

    const totalWeight =
        Math.round(selectedChildren.reduce((s, c) => s + Number(c.weight || 0), 0) * 100) / 100;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const res = await saveSubjectGroup({
            parentId: editingId || undefined,
            name,
            code,
            description,
            children: selectedChildren,
            attachToUnitIds: attachUnitIds,
        });
        if (res.success) {
            toast.success(
                editingId
                    ? "Subject group updated!"
                    : `Grouped subject "${name}" created! Component scores will auto-cumulate to 100%.`
            );
            setEditingId(null);
            setName("");
            setCode("");
            setDescription("");
            setSelectedChildren([]);
            await load();
            onChanged?.();
        } else {
            toast.error(res.error || "Failed to save subject group");
        }
        setSaving(false);
    };

    const handleEdit = (g: any) => {
        setEditingId(g.id);
        setName(g.name);
        setCode(g.code);
        setDescription(g.description || "");
        setSelectedChildren(
            (g.children || []).map((c: any) => ({
                courseId: c.id,
                weight: Number(c.weight || 0),
            }))
        );
    };

    const handleUngroup = async (parentId: number, groupName: string) => {
        if (!confirm(`Ungroup "${groupName}"? Its component subjects will become standalone again.`)) return;
        const res = await ungroupSubject(parentId);
        if (res.success) {
            toast.success(`Ungrouped "${groupName}"`);
            await load();
            onChanged?.();
        } else {
            toast.error(res.error || "Failed to ungroup");
        }
    };

    const handleRecalculate = async (parentId: number, groupName: string) => {
        if (!sessionId) return toast.error("Select an academic session first");
        setRecalcId(parentId);
        const res = await recalculateGroupSubjectResults({
            parentCourseId: parentId,
            sessionId,
            unitId: selectedUnitId || undefined,
        });
        if (res.success) {
            toast.success(`Cumulated "${groupName}" to 100% for ${res.updatedCount} student(s).`);
        } else {
            toast.error(res.error || "Recalculation failed");
        }
        setRecalcId(null);
    };

    if (loading) {
        return (
            <div className="py-16 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Create / Edit Grouped Subject */}
            <Card className="lg:col-span-5 rounded-2xl border-slate-200 h-fit">
                <CardHeader>
                    <CardTitle className="text-lg font-black flex items-center gap-2">
                        <Layers className="w-5 h-5 text-indigo-600" />
                        {editingId ? "Edit Grouped Subject" : "Create Grouped Subject"}
                    </CardTitle>
                    <CardDescription>
                        Combine 2 or more subjects (e.g. <strong>National Values</strong> = Social Studies + Civic Education). Each component is graded separately out of 100% and automatically cumulated to <strong>100%</strong>.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                                <label className="text-[11px] font-bold uppercase text-slate-500">
                                    Parent Subject Name *
                                </label>
                                <Input
                                    required
                                    placeholder="e.g. National Values"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="mt-1 rounded-xl"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] font-bold uppercase text-slate-500">
                                    Code *
                                </label>
                                <Input
                                    required
                                    placeholder="NVE-JSS"
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                                    className="mt-1 rounded-xl uppercase font-mono text-xs"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-slate-500">Description</label>
                            <Input
                                placeholder="e.g. Cumulated from Social Studies & Civic Education"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="mt-1 rounded-xl text-xs"
                            />
                        </div>

                        {/* Component Subject Picker */}
                        <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100 space-y-3">
                            <div className="flex items-center justify-between">
                                <label className="text-[11px] font-black uppercase text-indigo-800">
                                    Component Subjects (Weight Total:{" "}
                                    <span
                                        className={cn(
                                            Math.abs(totalWeight - 100) <= 0.5
                                                ? "text-emerald-700"
                                                : "text-rose-600"
                                        )}
                                    >
                                        {totalWeight}%
                                    </span>
                                    )
                                </label>
                                {selectedChildren.length >= 2 && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedChildren(equalizeWeights(selectedChildren))}
                                        className="text-[10px] font-bold text-indigo-600 hover:underline"
                                    >
                                        Split Equally
                                    </button>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <select
                                    value={pickChildId}
                                    onChange={(e) => setPickChildId(Number(e.target.value))}
                                    className="flex-1 h-9 rounded-lg border border-indigo-200 px-2 text-xs font-bold bg-white"
                                >
                                    <option value={0}>Select component subject...</option>
                                    {availableChildren.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} ({c.code})
                                        </option>
                                    ))}
                                </select>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={addChild}
                                    className="bg-indigo-600 text-white rounded-lg text-xs font-bold"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </Button>
                            </div>

                            {selectedChildren.length > 0 && (
                                <div className="space-y-2">
                                    {selectedChildren.map((ch) => {
                                        const sub = availableChildren.find((a) => a.id === ch.courseId);
                                        return (
                                            <div
                                                key={ch.courseId}
                                                className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-indigo-100 text-xs"
                                            >
                                                <span className="font-bold text-slate-800 truncate">
                                                    {sub?.name || `Subject #${ch.courseId}`}{" "}
                                                    <span className="font-mono text-[10px] text-slate-400">
                                                        ({sub?.code})
                                                    </span>
                                                </span>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <Input
                                                        type="number"
                                                        min={1}
                                                        max={99}
                                                        step="0.5"
                                                        value={ch.weight}
                                                        onChange={(e) =>
                                                            updateWeight(
                                                                ch.courseId,
                                                                parseFloat(e.target.value) || 0
                                                            )
                                                        }
                                                        className="w-16 h-7 text-center font-black text-xs"
                                                    />
                                                    <span className="text-[11px] font-bold text-slate-500">%</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeChild(ch.courseId)}
                                                        className="text-slate-400 hover:text-rose-600"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="flex gap-2">
                            {editingId && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setEditingId(null);
                                        setName("");
                                        setCode("");
                                        setDescription("");
                                        setSelectedChildren([]);
                                    }}
                                    className="rounded-xl"
                                >
                                    Cancel
                                </Button>
                            )}
                            <Button
                                type="submit"
                                disabled={saving || selectedChildren.length < 2 || Math.abs(totalWeight - 100) > 0.5}
                                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl gap-2"
                            >
                                {saving ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <CheckCircle2 className="w-4 h-4" />
                                )}
                                {editingId ? "Update Subject Group" : "Save Subject Group"}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Right: Existing Grouped Subjects */}
            <Card className="lg:col-span-7 rounded-2xl border-slate-200">
                <CardHeader>
                    <CardTitle className="text-lg font-black">
                        Configured Grouped Subjects ({groups.length})
                    </CardTitle>
                    <CardDescription>
                        When teachers record scores for any component subject, the parent grouped subject is automatically cumulated to 100%.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {groups.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-sm">
                            No grouped subjects yet. Create one like <strong>National Values</strong> (Social Studies + Civic Education).
                        </div>
                    ) : (
                        groups.map((g) => (
                            <div
                                key={g.id}
                                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-black text-slate-900 text-base">{g.name}</span>
                                            <Badge className="bg-indigo-100 text-indigo-700 border-none font-mono text-[10px]">
                                                {g.code}
                                            </Badge>
                                        </div>
                                        {g.description && (
                                            <p className="text-xs text-slate-500 mt-0.5">{g.description}</p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={recalcId === g.id}
                                            onClick={() => handleRecalculate(g.id, g.name)}
                                            className="rounded-xl text-xs font-bold gap-1 bg-white"
                                        >
                                            {recalcId === g.id ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                                <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                                            )}
                                            Recalculate 100%
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            onClick={() => handleEdit(g)}
                                            title="Edit group"
                                        >
                                            <Pencil className="w-4 h-4 text-slate-500" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            onClick={() => handleUngroup(g.id, g.name)}
                                            title="Ungroup"
                                        >
                                            <Trash2 className="w-4 h-4 text-rose-500" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {(g.children || []).map((ch: any) => (
                                        <span
                                            key={ch.id}
                                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
                                        >
                                            {ch.name}
                                            <span className="text-[10px] font-mono text-slate-400">({ch.code})</span>
                                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                                {ch.weight}%
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
