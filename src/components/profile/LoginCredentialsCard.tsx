"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    AtSign,
    CheckCircle2,
    Eye,
    EyeOff,
    KeyRound,
    Loader2,
    Save,
    ShieldCheck,
    AlertCircle,
} from "lucide-react";
import {
    getMyLoginCredentials,
    updateMyPassword,
    updateMyUsername,
} from "@/actions/account-credentials";
import { toast } from "sonner";

export function LoginCredentialsCard() {
    const [loading, setLoading] = useState(true);
    const [account, setAccount] = useState<{
        name: string;
        email: string;
        username: string;
        role: string;
        phone: string;
    } | null>(null);

    // Username state
    const [usernameInput, setUsernameInput] = useState("");
    const [savingUsername, setSavingUsername] = useState(false);
    const [usernameMsg, setUsernameMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

    // Password state
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

    useEffect(() => {
        let mounted = true;
        getMyLoginCredentials().then((res) => {
            if (!mounted) return;
            if (res.success && res.data) {
                setAccount(res.data);
                setUsernameInput(res.data.username || "");
            }
            setLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, []);

    async function handleSaveUsername() {
        setUsernameMsg(null);
        const trimmed = usernameInput.trim();
        if (trimmed.length < 3) {
            setUsernameMsg({ type: "error", text: "Username must be at least 3 characters." });
            return;
        }
        setSavingUsername(true);
        const res = await updateMyUsername(trimmed);
        setSavingUsername(false);

        if (res.success) {
            setAccount((prev) => (prev ? { ...prev, username: res.username || trimmed } : prev));
            setUsernameMsg({ type: "success", text: res.message || "Username updated!" });
            toast.success(res.message || "Username updated!");
        } else {
            setUsernameMsg({ type: "error", text: res.error || "Failed to update username." });
            toast.error(res.error || "Failed to update username.");
        }
    }

    async function handleSavePassword() {
        setPasswordMsg(null);
        if (!currentPassword) {
            setPasswordMsg({ type: "error", text: "Please enter your current password." });
            return;
        }
        if (newPassword.trim().length < 4) {
            setPasswordMsg({ type: "error", text: "New password must be at least 4 characters." });
            return;
        }
        if (newPassword.trim() !== confirmPassword.trim()) {
            setPasswordMsg({ type: "error", text: "New password and confirmation do not match." });
            return;
        }

        setSavingPassword(true);
        const res = await updateMyPassword(currentPassword, newPassword.trim());
        setSavingPassword(false);

        if (res.success) {
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPasswordMsg({ type: "success", text: res.message || "Password updated!" });
            toast.success(res.message || "Password updated!");
        } else {
            setPasswordMsg({ type: "error", text: res.error || "Failed to update password." });
            toast.error(res.error || "Failed to update password.");
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-10 text-blue-700 gap-2 text-sm font-medium">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading account login settings...
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Current Account Summary */}
            {account && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
                            <ShieldCheck className="w-4 h-4 text-blue-600" />
                            <span>Signed in as {account.name}</span>
                        </div>
                        <p className="text-xs text-blue-800/80">
                            Email: <span className="font-semibold">{account.email}</span>
                            {" · "}
                            Custom Username:{" "}
                            <span className="font-semibold">
                                {account.username ? account.username : "Not set yet"}
                            </span>
                        </p>
                    </div>
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-blue-600 text-white self-start sm:self-center">
                        {account.role}
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Change Username Card */}
                <Card className="border-slate-200 shadow-sm rounded-2xl">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <AtSign className="w-4 h-4 text-blue-600" />
                            Change Login Username
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                            Pick any convenient username (name, nickname, phone number, or custom handle — no spaces). You can log in with this username, your email, or your school ID.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="custom-username" className="text-xs font-semibold text-slate-700">
                                Preferred Username
                            </Label>
                            <Input
                                id="custom-username"
                                type="text"
                                value={usernameInput}
                                onChange={(e) => setUsernameInput(e.target.value)}
                                placeholder="e.g. bilikis, mr_adio, 08012345678, abdullah26"
                                className="h-11 rounded-xl"
                                maxLength={60}
                            />
                            <p className="text-[11px] text-slate-500">
                                Minimum 3 characters, no spaces. Must be unique across the portal.
                            </p>
                        </div>

                        {usernameMsg && (
                            <div
                                className={`flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
                                    usernameMsg.type === "success"
                                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                        : "bg-red-50 text-red-800 border border-red-200"
                                }`}
                            >
                                {usernameMsg.type === "success" ? (
                                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                                ) : (
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                                )}
                                <span>{usernameMsg.text}</span>
                            </div>
                        )}

                        <Button
                            type="button"
                            onClick={handleSaveUsername}
                            disabled={savingUsername}
                            className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold gap-2"
                        >
                            {savingUsername ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Save className="w-4 h-4" />
                            )}
                            {savingUsername ? "Saving Username..." : "Save New Username"}
                        </Button>
                    </CardContent>
                </Card>

                {/* Change Password Card */}
                <Card className="border-slate-200 shadow-sm rounded-2xl">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-blue-600" />
                            Change Password
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-500">
                            Set any convenient password you can easily remember (minimum 4 characters).
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="current-pwd" className="text-xs font-semibold text-slate-700">
                                Current Password
                            </Label>
                            <div className="relative">
                                <Input
                                    id="current-pwd"
                                    type={showCurrent ? "text" : "password"}
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Enter your current password"
                                    className="h-11 rounded-xl pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowCurrent((v) => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    aria-label="Toggle current password visibility"
                                >
                                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="new-pwd" className="text-xs font-semibold text-slate-700">
                                New Password
                            </Label>
                            <div className="relative">
                                <Input
                                    id="new-pwd"
                                    type={showNew ? "text" : "password"}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Enter any convenient new password (4+ chars)"
                                    className="h-11 rounded-xl pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowNew((v) => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    aria-label="Toggle new password visibility"
                                >
                                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="confirm-pwd" className="text-xs font-semibold text-slate-700">
                                Confirm New Password
                            </Label>
                            <Input
                                id="confirm-pwd"
                                type={showNew ? "text" : "password"}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Re-enter your new password"
                                className="h-11 rounded-xl"
                            />
                        </div>

                        {passwordMsg && (
                            <div
                                className={`flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
                                    passwordMsg.type === "success"
                                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                        : "bg-red-50 text-red-800 border border-red-200"
                                }`}
                            >
                                {passwordMsg.type === "success" ? (
                                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                                ) : (
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                                )}
                                <span>{passwordMsg.text}</span>
                            </div>
                        )}

                        <Button
                            type="button"
                            onClick={handleSavePassword}
                            disabled={savingPassword}
                            className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold gap-2"
                        >
                            {savingPassword ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <KeyRound className="w-4 h-4" />
                            )}
                            {savingPassword ? "Updating Password..." : "Update Password"}
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
