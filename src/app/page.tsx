import { auth } from "@/auth";
import { getSettingByKey } from "@/actions/settings";
import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, ShieldCheck, Users, Award, ClipboardCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
    const session = await auth();
    const rawName = await getSettingByKey("portal_name");
    const instName = rawName && !rawName.toLowerCase().includes("fss") && !rawName.toLowerCase().includes("statistics")
        ? rawName
        : "Minaret School";

    return (
        <div className="min-h-screen bg-blue-50/40 selection:bg-blue-500/30">
            {/* Hero Section — Deep Royal Blue & Sky Blue Gradient */}
            <section className="relative pt-32 pb-24 overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex flex-col items-center min-h-[72vh] justify-center">
                <div className="absolute inset-0 z-0">
                    <div className="absolute inset-0 bg-[linear-gradient(to_right,#60a5fa1a_1px,transparent_1px),linear-gradient(to_bottom,#60a5fa1a_1px,transparent_1px)] bg-[size:18px_28px] [mask-image:radial-gradient(ellipse_65%_55%_at_50%_0%,#000_70%,transparent_100%)]" />
                    <div className="absolute top-0 right-1/4 w-96 h-96 bg-blue-500/25 rounded-full blur-[110px]" />
                    <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-sky-400/20 rounded-full blur-[110px]" />
                </div>

                <div className="max-w-7xl mx-auto px-4 relative z-10 w-full">
                    <div className="max-w-3xl">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-sky-200 font-semibold text-xs uppercase tracking-widest mb-8">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-300 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400" />
                            </span>
                            Nursery • Primary • Secondary Portal
                        </div>

                        <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tight leading-[0.95] mb-6">
                            Welcome to <br />
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-blue-200 to-white">
                                {instName}
                            </span>
                        </h1>

                        <p className="text-lg md:text-xl text-blue-100/85 font-medium leading-relaxed mb-10 max-w-2xl">
                            The official digital school portal for {instName} — uniting Nursery, Primary, and Secondary branches with seamless attendance, curriculum grading, assignments, and terminal report cards.
                        </p>

                        <div className="flex flex-wrap gap-4">
                            {session ? (
                                <Link
                                    href="/dashboard"
                                    className="inline-flex h-14 items-center justify-center rounded-2xl bg-blue-500 hover:bg-blue-400 px-10 text-sm font-black uppercase tracking-wider text-white transition-all shadow-xl shadow-blue-950/40"
                                >
                                    Enter Dashboard <ArrowRight className="ml-2 w-4 h-4" />
                                </Link>
                            ) : (
                                <Link
                                    href="/login"
                                    className="inline-flex h-14 items-center justify-center rounded-2xl bg-blue-500 hover:bg-blue-400 px-10 text-sm font-black uppercase tracking-wider text-white transition-all shadow-xl shadow-blue-950/40"
                                >
                                    Login to Portal <ArrowRight className="ml-2 w-4 h-4" />
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* School Branches Overview */}
            <section className="py-20 relative z-20 -mt-12">
                <div className="max-w-7xl mx-auto px-4">
                    <div className="grid md:grid-cols-3 gap-6">
                        <div className="bg-white rounded-3xl p-8 shadow-xl shadow-blue-900/5 border border-blue-100">
                            <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center mb-6 text-blue-600">
                                <BookOpen className="w-7 h-7" />
                            </div>
                            <h2 className="text-xl font-black text-blue-950 uppercase tracking-tight mb-2">
                                Minaret Nursery School
                            </h2>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Early years foundation covering Creche, Nursery 1, Nursery 2, and Kindergarten with weekly progress tracking, skills, and behavioural ratings.
                            </p>
                        </div>

                        <div className="bg-white rounded-3xl p-8 shadow-xl shadow-blue-900/5 border border-blue-100">
                            <div className="w-14 h-14 rounded-2xl bg-blue-100/70 flex items-center justify-center mb-6 text-blue-700">
                                <Users className="w-7 h-7" />
                            </div>
                            <h2 className="text-xl font-black text-blue-950 uppercase tracking-tight mb-2">
                                Minaret Primary School
                            </h2>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Primary 1 through Primary 6 structured curriculum with continuous assessment summaries, Ministry dossier reporting, and parent progress visibility.
                            </p>
                        </div>

                        <div className="bg-white rounded-3xl p-8 shadow-xl shadow-blue-900/5 border border-blue-100">
                            <div className="w-14 h-14 rounded-2xl bg-blue-600 flex items-center justify-center mb-6 text-white shadow-lg shadow-blue-600/25">
                                <GraduationCap className="w-7 h-7" />
                            </div>
                            <h2 className="text-xl font-black text-blue-950 uppercase tracking-tight mb-2">
                                {instName} (Secondary)
                            </h2>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Junior Secondary (JSS 1–3) and Senior Secondary (SSS 1–3 Science, Arts &amp; Commercial) with subject grouping, mid-term &amp; terminal report cards.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Core Portal Capabilities */}
            <section className="pb-24">
                <div className="max-w-7xl mx-auto px-4">
                    <div className="bg-gradient-to-br from-blue-900 to-blue-950 rounded-[2rem] p-10 md:p-14 text-white shadow-2xl shadow-blue-950/20">
                        <div className="max-w-2xl mb-10">
                            <p className="text-xs font-black uppercase tracking-[0.25em] text-sky-300 mb-2">
                                Built for Excellence
                            </p>
                            <h2 className="text-3xl md:text-4xl font-black tracking-tight">
                                Everything Teachers, Students &amp; Parents Need
                            </h2>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {[
                                {
                                    icon: ClipboardCheck,
                                    title: "Curriculum Grading",
                                    desc: "Automated CA & Exam totals, grades, subject grouping, and switchable rankings.",
                                },
                                {
                                    icon: Award,
                                    title: "Custom Report Cards",
                                    desc: "Nursery, Primary, Secondary, Mid-Term, and Annual printable report sheets.",
                                },
                                {
                                    icon: BookOpen,
                                    title: "Online Assignments",
                                    desc: "Teachers publish tasks, students submit online, and teachers grade with feedback.",
                                },
                                {
                                    icon: ShieldCheck,
                                    title: "Parent & Admin Access",
                                    desc: "Secure role-based access for administrators, teachers, students, and parents.",
                                },
                            ].map((item) => {
                                const Icon = item.icon;
                                return (
                                    <div
                                        key={item.title}
                                        className="rounded-2xl bg-white/5 border border-blue-400/20 p-6 space-y-3"
                                    >
                                        <div className="w-11 h-11 rounded-xl bg-blue-500/20 text-sky-300 flex items-center justify-center">
                                            <Icon className="w-5 h-5" />
                                        </div>
                                        <h3 className="font-black text-base text-white">{item.title}</h3>
                                        <p className="text-xs text-blue-100/75 leading-relaxed">{item.desc}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
