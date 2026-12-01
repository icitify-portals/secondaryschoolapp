"use client";

import { LoginCredentialsCard } from "@/components/profile/LoginCredentialsCard";
import { KeyRound } from "lucide-react";

export default function AccountCredentialsPage() {
    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
            <div className="rounded-3xl bg-gradient-to-r from-blue-900 via-blue-800 to-blue-700 p-6 sm:p-8 text-white shadow-lg">
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
                        <KeyRound className="w-5 h-5 text-sky-200" />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                        Username &amp; Password Settings
                    </h1>
                </div>
                <p className="text-sm text-blue-100 max-w-2xl">
                    Personalize your login username and password to any convenient parameter you prefer. Changes take effect immediately across the Minaret School portal.
                </p>
            </div>

            <LoginCredentialsCard />
        </div>
    );
}
