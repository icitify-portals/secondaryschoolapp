"use client";

import React from "react";
import { useParams, useSearchParams } from "next/navigation";
import CurriculumGradebook from "@/components/lms/CurriculumGradebook";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function SubjectEntryPage() {
    const params = useParams();
    const searchParams = useSearchParams();

    const courseId = parseInt(params.courseId as string, 10);
    const groupId = parseInt(params.groupId as string, 10);
    const sessionId = parseInt(searchParams.get("sessionId") || "0", 10);
    const term = (searchParams.get("term") || "1") as "1" | "2" | "3";

    return (
        <div className="p-8 max-w-[1600px] w-full mx-auto space-y-6">
            <div className="flex items-center gap-4">
                <Link href="/staff/dashboard">
                    <Button variant="ghost" size="icon" className="rounded-full">
                        <ArrowLeft className="w-5 h-5" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-2xl font-black text-slate-900 uppercase">
                        Curriculum Subject Grading
                    </h1>
                    <p className="text-xs text-slate-500 font-medium">
                        Scores are automatically validated and weighted using this branch&apos;s active curriculum scheme.
                    </p>
                </div>
            </div>

            <CurriculumGradebook
                courseId={courseId}
                sessionId={sessionId}
                term={term}
                groupId={groupId}
            />
        </div>
    );
}
