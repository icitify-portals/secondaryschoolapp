"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { getBrandingSettings } from "@/actions/settings";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GraduationCap, AlertCircle, Loader2, Mail, CheckCircle2 } from "lucide-react";
import Link from "next/link";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [loading, setLoading] = useState(false);
    const [branding, setBranding] = useState<any>(null);
    const [resending, setResending] = useState(false);
    const [resendSent, setResendSent] = useState(false);
    const router = useRouter();

    useEffect(() => {
        // Fetch branding settings safely from client
        getBrandingSettings()
            .then(data => setBranding(data))
            .catch(err => console.error(err));

        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const loginId = params.get("loginId");
            if (loginId) {
                setEmail(loginId);
            }
            const noticeParam = params.get("notice");
            if (noticeParam === "password_updated") {
                setNotice("Password updated successfully. Please log in with your new password.");
            }
        }
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const result = await signIn("credentials", {
                email,
                password,
                redirect: false,
            });

            if (result?.error) {
                // Use the explicit error message if provided by auth, otherwise fallback
                const message = (result as any).code || result.error;
                if (message === "CredentialsSignin") {
                    setError("Invalid email or password");
                } else {
                    setError(message);
                }
            } else {
                router.push("/dashboard");
                router.refresh();
            }
        } catch (err) {
            setError("An error occurred. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleResendVerification = async () => {
        if (!email) return;
        setResending(true);
        setResendSent(false);
        try {
            const res = await fetch("/api/resend-verification", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            });
            const data = await res.json();
            if (res.ok) {
                setResendSent(true);
                setError("");
            } else {
                setError(data.message || "Failed to resend verification link");
            }
        } catch {
            setError("An error occurred. Please try again.");
        } finally {
            setResending(false);
        }
    };

    const isEmailVerificationError = error.includes("verify your email");

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
            <Card className="w-full max-w-md border-none shadow-xl rounded-[2rem] bg-white group overflow-hidden hover:shadow-2xl transition-all duration-300">
                <CardHeader className="text-center space-y-1 bg-slate-50/50 border-b border-slate-100 p-6">
                    <div className="flex justify-center mb-4">
                        <img 
                            src={branding?.INST_LOGO?.trim() && branding.INST_LOGO !== 'null' ? branding.INST_LOGO : "/minaret-logo-placeholder.svg"} 
                            alt={branding?.INST_NAME || "Minaret School Logo"} 
                            className="h-16 object-contain rounded-2xl" 
                            onError={(e) => { e.currentTarget.src = "/minaret-logo-placeholder.svg"; }}
                        />
                    </div>
                    <CardTitle className="text-2xl font-bold text-blue-950">Sign In</CardTitle>
                    <CardDescription>Enter your credentials to access the {branding?.INST_NAME || "Minaret School"} Portal</CardDescription>
                </CardHeader>
                <CardContent className=" p-6">
                    <form onSubmit={handleSubmit} className="space-y-4" suppressHydrationWarning>
                        {notice && (
                            <div className="p-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-sm flex gap-2 items-center">
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                                <span>{notice}</span>
                            </div>
                        )}
                        {error && (
                            <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm space-y-2">
                                <div className="flex gap-2 items-center">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{error}</span>
                                </div>
                                {isEmailVerificationError && !resendSent && (
                                    <button
                                        type="button"
                                        onClick={handleResendVerification}
                                        disabled={resending}
                                        className="flex items-center gap-1.5 text-indigo-600 hover:text-indigo-800 font-medium text-xs ml-6"
                                    >
                                        {resending ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Mail className="w-3.5 h-3.5" />
                                        )}
                                        {resending ? "Sending..." : "Resend verification link"}
                                    </button>
                                )}
                                {isEmailVerificationError && resendSent && (
                                    <p className="text-green-600 text-xs ml-6">Verification link sent. Check your inbox.</p>
                                )}
                            </div>
                        )}
                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-slate-700">Username / Email / Admission No. / Staff ID</label>
                            <input
                                type="text"
                                required
                                suppressHydrationWarning
                                className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 bg-white"
                                placeholder="Username, email, MCHS001/2026 or MCHS-TCH-001"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-slate-700">Password</label>
                            <input
                                type="password"
                                required
                                suppressHydrationWarning
                                className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 bg-white"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center justify-between text-sm">
                            <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                                <input type="checkbox" className="rounded border-slate-300 text-blue-600" />
                                Remember me
                            </label>
                            <Link href="/forgot-password" virtual-link="forgot-password" className="text-blue-600 font-semibold hover:underline">
                                Forgot Password?
                            </Link>
                        </div>
                        <Button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-blue-600 hover:bg-blue-700 py-6 rounded-xl text-lg h-auto shadow-lg shadow-blue-500/20"
                        >
                            {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Sign In"}
                        </Button>
                    </form>

                    {/* Back to Homepage Button */}
                    <div className="mt-6">
                        <Link href="/" className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl border-2 border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all font-bold text-sm text-slate-700">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            Back to Homepage
                        </Link>
                    </div>


                </CardContent>
            </Card>
        </div>
    );
}
