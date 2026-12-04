import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";

export const authConfig = {
    pages: {
        signIn: "/login",
    },
    session: { strategy: "jwt" },
    callbacks: {
        async jwt({ token, user, trigger, session }) {
            if (user) {
                token.role = (user as any).role;
                token.id = user.id;
                token.status = (user as any).status;
                token.roles = (user as any).roles;
                token.permissions = (user as any).permissions;
                token.schoolPortalId = (user as any).schoolPortalId;
                token.requiresPasswordChange = (user as any).requiresPasswordChange;
                token.twoFactorPending = (user as any).twoFactorPending;
                if ((user as any).matricNumber) {
                    token.matricNumber = (user as any).matricNumber;
                }
            }
            if (trigger === "update" && session) {
                if (session.twoFactorVerified !== undefined) {
                    token.twoFactorPending = !session.twoFactorVerified;
                }
                const rpc = session.requiresPasswordChange !== undefined ? session.requiresPasswordChange : session.user?.requiresPasswordChange;
                if (rpc !== undefined) {
                    token.requiresPasswordChange = rpc;
                }
                if (session.matricNumber !== undefined) {
                    token.matricNumber = session.matricNumber;
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                (session.user as any).role = token.role;
                (session.user as any).id = token.id;
                (session.user as any).status = token.status;
                (session.user as any).roles = token.roles;
                (session.user as any).permissions = token.permissions;
                (session.user as any).schoolPortalId = token.schoolPortalId;
                (session.user as any).requiresPasswordChange = token.requiresPasswordChange;
                (session.user as any).twoFactorPending = token.twoFactorPending;
                (session.user as any).matricNumber = token.matricNumber;
            }
            return session;
        },
        authorized({ auth, request: { nextUrl } }) {
            const isLoggedIn = !!auth?.user;
            const isLoginPage = nextUrl.pathname === "/login";
            const isRegisterPage = nextUrl.pathname === "/register";
            const isAdmissionPage = nextUrl.pathname.startsWith("/admission");
            const isJobsPage = nextUrl.pathname.startsWith("/jobs");
            const isAdminPage = nextUrl.pathname.startsWith("/admin");
            const isTwoFactorPage = nextUrl.pathname === "/login/2fa";

            // SECURITY FIX: Only allow specific public API endpoints without authentication.
            // The old blanket `isApiPage` bypass exposed ALL /api routes publicly.
            const isPublicApiRoute = 
                nextUrl.pathname === "/api/auth/callback/google" ||
                nextUrl.pathname === "/api/auth/callback/microsoft-entra-id" ||
                nextUrl.pathname.startsWith("/api/auth/") ||     // NextAuth's own routes
                nextUrl.pathname === "/api/webhooks/remita" ||   // Remita payment webhook
                nextUrl.pathname === "/api/healthz" ||           // Health check
                nextUrl.pathname === "/api/push";                // Push notification subscription (pre-auth)

            const isPublicPage = 
                nextUrl.pathname === "/notices" || nextUrl.pathname.startsWith("/notices/") ||
                nextUrl.pathname === "/forgot-password" ||
                nextUrl.pathname.startsWith("/reset-password") ||
                nextUrl.pathname === "/student-lookup" ||
                nextUrl.pathname === "/find-account" ||
                nextUrl.pathname === "/find-account" ||
                nextUrl.pathname.startsWith("/alumni/certificate") ||
                nextUrl.pathname.startsWith("/transcript-application") ||
                nextUrl.pathname.startsWith("/verify");
            // Allow public API routes and public pages
            if (isPublicApiRoute || isJobsPage || isAdmissionPage || isPublicPage) return true;

            // If user is logged in, check if 2FA verification is pending
            // Temporarily disabled 2FA to facilitate rapid student login and course registration
            const twoFactorPending = false; // (auth?.user as any)?.twoFactorPending;

            if (isLoggedIn && twoFactorPending && !isTwoFactorPage) {
                return Response.redirect(new URL("/login/2fa", nextUrl));
            }

            // Forced Password Change flag check
            const requiresPasswordChange = Boolean((auth?.user as any)?.requiresPasswordChange);
            const isChangePasswordPage = nextUrl.pathname === "/change-password";

            // Handle login/register pages
            if (isLoginPage || isRegisterPage) {
                // If already logged in, redirect to 2FA page if pending, else dashboard
                if (isLoggedIn) {
                    if (requiresPasswordChange) {
                        // Do not redirect to /dashboard (which redirects back to /change-password).
                        // Allow access to /login so the user can re-authenticate or sign out cleanly.
                        return true;
                    }
                    if (twoFactorPending) {
                        return Response.redirect(new URL("/login/2fa", nextUrl));
                    }
                    return Response.redirect(new URL("/dashboard", nextUrl));
                }
                // Allow access to login/register when not logged in
                return true;
            }

            // Require authentication for all other pages
            if (!isLoggedIn) return false;

            if (isTwoFactorPage) {
                // If on 2FA page but not pending 2FA, redirect to dashboard
                if (!twoFactorPending) {
                    return Response.redirect(new URL("/dashboard", nextUrl));
                }
                return true;
            }

            if (requiresPasswordChange && !isChangePasswordPage) {
                return Response.redirect(new URL("/change-password", nextUrl));
            }
            if (!requiresPasswordChange && isChangePasswordPage) {
                return Response.redirect(new URL("/dashboard", nextUrl));
            }

            // Check role permissions for admin pages
            const userRole = (auth?.user as any)?.role?.toLowerCase();
            const allowedAdminPaths = ["/admin/academics", "/admin/students", "/admin/hr", "/admin/exams-records", "/admin/k12/reports", "/admin/k12/broadsheet", "/admin/e-attendance"]; // Paths staff can access
            
            const userPermissions = (auth?.user as any)?.permissions || [];
            const userRoles = (auth?.user as any)?.roles || [];
            const hasCmsAccess = userPermissions.some((p: string) => p.startsWith("cms.")) || userRoles.includes("CMS Manager");
            const isRegistrar = userRole === 'registrar' || userRoles.includes('registrar') || userRoles.includes('Registrar');
            const isAdmissionOfficer = userRole === 'admission_officer' || userRole === 'admission officer' || userRoles.includes('admission_officer') || userRoles.includes('Admission Officer');
            const isRecordOfficer = userRole === 'record_officer' || userRole === 'record officer' || userRole === 'recordofficer' || userRoles.includes('record_officer') || userRoles.includes('Record Officer') || userRoles.includes('record officer') || userRoles.includes('Result Officer');
            const isBursar = userRole === 'bursar' || userRole === 'bursary' || userRoles.includes('bursar') || userRoles.includes('Bursar');
            const isIctManager = userRole === 'ict_manager' || userRole === 'ictmanager' || userRoles.includes('ICT Manager') || userRoles.includes('ict_manager') || userRoles.includes('ict manager');

            // Strict Student Isolation: students can ONLY access student-related modules (never /admin, /staff, /super-admin, /bursar, /parent)
            if (userRole === 'student' || userRole === 'applicant' || userRole === 'fresher') {
                if (
                    nextUrl.pathname.startsWith("/admin") ||
                    nextUrl.pathname.startsWith("/staff") ||
                    nextUrl.pathname.startsWith("/super-admin") ||
                    nextUrl.pathname.startsWith("/bursar") ||
                    nextUrl.pathname.startsWith("/parent")
                ) {
                    return Response.redirect(new URL("/dashboard", nextUrl));
                }
            }

            if (isAdminPage) {
                if (userRole === 'admin' || userRole === 'superadmin' || userRole === 'dvc' || userRole === 'icitify_dev' || isRegistrar || isIctManager) return true;

                // Permission-scoped access: checked BEFORE role rules to enforce strict path restrictions
                const hasResultModulePermission = userPermissions.includes("result_module.manage");
                if ((hasResultModulePermission || isRecordOfficer) && !isRegistrar) {
                    if (
                        nextUrl.pathname === "/admin/dashboard" ||
                        nextUrl.pathname.startsWith("/admin/result-module") ||
                        nextUrl.pathname.startsWith("/admin/exams-records") ||
                        nextUrl.pathname.startsWith("/admin/students") ||
                        nextUrl.pathname.startsWith("/admin/student-resolutions") ||
                        nextUrl.pathname.startsWith("/admin/health/medical-records") ||
                        nextUrl.pathname.startsWith("/admin/registration") ||
                        nextUrl.pathname.startsWith("/admin/cohorts") ||
                        nextUrl.pathname.startsWith("/admin/identity") ||
                        nextUrl.pathname.startsWith("/admin/ict") ||
                        nextUrl.pathname.startsWith("/admin/registrar/matriculation") ||
                        nextUrl.pathname.startsWith("/admin/data") ||
                        nextUrl.pathname.startsWith("/admin/users") ||
                        nextUrl.pathname.startsWith("/admin/communications") ||
                        nextUrl.pathname.startsWith("/admin/announcements") ||
                        nextUrl.pathname.startsWith("/admin/profile")
                    ) return true;
                    return Response.redirect(new URL("/admin/result-module", nextUrl));
                }

                const hasCbtPermission = userPermissions.includes("cbt.manage") || userPermissions.includes("lms.quizzes.manage") || userRoles.includes("CBT Manager");
                if (hasCbtPermission && !isRegistrar) {
                    if (
                        nextUrl.pathname === "/admin/dashboard" ||
                        nextUrl.pathname.startsWith("/admin/cbt") ||
                        nextUrl.pathname.startsWith("/admin/communications") ||
                        nextUrl.pathname.startsWith("/admin/announcements") ||
                        nextUrl.pathname.startsWith("/admin/profile")
                    ) return true;
                    return Response.redirect(new URL("/admin/cbt", nextUrl));
                }

                if (nextUrl.pathname.startsWith("/admin/cms") && hasCmsAccess) return true;

                if (isBursar && !isRegistrar && !['admin', 'superadmin', 'dvc', 'icitify_dev'].includes(userRole)) {
                    const userEmail = ((auth?.user as any)?.email || "").toString().toLowerCase();
                    const canBursarAccessStudents =
                        userEmail === "bursar@fssibadan.edu.ng" ||
                        userPermissions.includes("students.view") ||
                        userPermissions.includes("students.manage") ||
                        userPermissions.includes("admin.students.manage");
                    if (
                        nextUrl.pathname.startsWith("/admin/bursary") || 
                        nextUrl.pathname.startsWith("/admin/k12/bursary") ||
                        nextUrl.pathname.startsWith("/admin/accounting") ||
                        nextUrl.pathname.startsWith("/admin/profile") ||
                        nextUrl.pathname.startsWith("/profile") ||
                        nextUrl.pathname.startsWith("/account") ||
                        nextUrl.pathname.startsWith("/change-password") ||
                        (canBursarAccessStudents && (
                            nextUrl.pathname.startsWith("/admin/students") ||
                            nextUrl.pathname.startsWith("/admin/student-resolutions")
                        ))
                    ) return true;
                    return Response.redirect(new URL("/admin/bursary", nextUrl));
                }

                if (isRegistrar && (
                    nextUrl.pathname === "/admin/dashboard" || 
                    nextUrl.pathname.startsWith("/admin/admission") || 
                    nextUrl.pathname.startsWith("/admin/admissions") || 
                    nextUrl.pathname.startsWith("/admin/academics") || 
                    nextUrl.pathname.startsWith("/admin/academic") || 
                    nextUrl.pathname.startsWith("/admin/courses") || 
                    nextUrl.pathname.startsWith("/admin/faculties") || 
                    nextUrl.pathname.startsWith("/admin/departments") || 
                    nextUrl.pathname.startsWith("/admin/programmes") || 
                    nextUrl.pathname.startsWith("/admin/curriculum") || 
                    nextUrl.pathname.startsWith("/admin/calendar") || 
                    nextUrl.pathname.startsWith("/admin/quality-assurance") || 
                    nextUrl.pathname.startsWith("/admin/registration") || 
                    nextUrl.pathname.startsWith("/admin/cbt") || 
                    nextUrl.pathname.startsWith("/admin/students") || 
                    nextUrl.pathname.startsWith("/admin/exams-records") || 
                    nextUrl.pathname.startsWith("/admin/registrar") || 
                    nextUrl.pathname.startsWith("/admin/promotion") || 
                    nextUrl.pathname.startsWith("/admin/siwes") || 
                    nextUrl.pathname.startsWith("/admin/communications") || 
                    nextUrl.pathname.startsWith("/admin/announcements") || 
                    nextUrl.pathname.startsWith("/admin/result-module")
                )) return true;

                if (isAdmissionOfficer && (
                    nextUrl.pathname === "/admin/dashboard" || 
                    nextUrl.pathname.startsWith("/admin/admission") || 
                    nextUrl.pathname.startsWith("/admin/admissions") || 
                    nextUrl.pathname.startsWith("/admin/students") || 
                    nextUrl.pathname.startsWith("/admin/communications") || 
                    nextUrl.pathname.startsWith("/admin/announcements") || 
                    nextUrl.pathname.startsWith("/admin/faculties") || 
                    nextUrl.pathname.startsWith("/admin/departments") || 
                    nextUrl.pathname.startsWith("/admin/programmes")
                )) return true;

                if (userRoles.includes('SIWES Coordinator') && (
                    nextUrl.pathname === "/admin/dashboard" || 
                    nextUrl.pathname.startsWith("/admin/siwes") || 
                    nextUrl.pathname.startsWith("/admin/communications") || 
                    nextUrl.pathname.startsWith("/admin/announcements") || 
                    nextUrl.pathname.startsWith("/admin/profile")
                )) return true;

                if (userRole === 'librarian' && (nextUrl.pathname === "/admin/dashboard" || nextUrl.pathname.startsWith("/admin/library") || nextUrl.pathname.startsWith("/admin/journal") || nextUrl.pathname.startsWith("/admin/communications") || nextUrl.pathname.startsWith("/admin/announcements"))) return true;
                if (userRole === 'hod' && (nextUrl.pathname === "/admin/dashboard" || nextUrl.pathname.startsWith("/admin/hod") || nextUrl.pathname.startsWith("/admin/academics") || nextUrl.pathname.startsWith("/admin/academic") || nextUrl.pathname.startsWith("/admin/students") || nextUrl.pathname.startsWith("/admin/hr") || nextUrl.pathname.startsWith("/admin/communications") || nextUrl.pathname.startsWith("/admin/announcements"))) return true;
                if (userRole === 'dean' && (nextUrl.pathname === "/admin/dashboard" || nextUrl.pathname.startsWith("/admin/dean") || nextUrl.pathname.startsWith("/admin/academics") || nextUrl.pathname.startsWith("/admin/academic") || nextUrl.pathname.startsWith("/admin/students") || nextUrl.pathname.startsWith("/admin/hr") || nextUrl.pathname.startsWith("/admin/communications") || nextUrl.pathname.startsWith("/admin/announcements"))) return true;
                if (userRole === 'staff' && (allowedAdminPaths.some(p => nextUrl.pathname.startsWith(p)) || nextUrl.pathname.startsWith("/admin/communications") || nextUrl.pathname.startsWith("/admin/announcements"))) return true;

                return Response.redirect(new URL("/dashboard", nextUrl));
            }

            if (nextUrl.pathname.startsWith("/parent")) {
                if (userRole === 'parent' || userRole === 'admin' || userRole === 'superadmin') return true;
                return Response.redirect(new URL("/dashboard", nextUrl));
            }

            return true;
        },
    },
    providers: [], // Add providers in auth.ts as they might be Node-dependent
} satisfies NextAuthConfig;
