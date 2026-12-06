"use client";

import { toast } from "sonner";
import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users, CheckCircle, Loader2, Search, FileUp, X, FileText, ShieldAlert, QrCode, Trash2, AlertTriangle, Lock, Unlock, CreditCard, Download, BookOpen, UserPlus } from "lucide-react";
import { getDepartments } from "@/actions/departments";
import { getStudents, approveStudent, bulkImportStudents, toggleFinancialLock, togglePaymentLock, bulkTogglePaymentLock, getStudentSessionOptions, deleteStudentAccount, bulkDeleteStudentAccounts, exportStudentsAction } from "@/actions/students";
import { createK12Student, getK12OpsBootstrap } from "@/actions/k12-school-ops";
import { getStudentBills, initializeOnBehalfCheckoutAction, postOnBehalfDirectPayment } from "@/actions/bursary";
import { impersonateUser } from "@/actions/impersonation";
import { generateIdentityQRCodeAction } from "@/actions/utility-actions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { UniversalImporter } from "@/components/UniversalImporter";
import { DataTablePagination } from "@/components/DataTablePagination";
import { Suspense } from "react";
import { AccountManagementModal } from "@/components/admin/AccountManagementModal";
import { BulkPlacementModal } from "@/components/admin/BulkPlacementModal";
import Link from "next/link";
import * as xlsx from "xlsx";

import { useBranch } from "@/providers/BranchProvider";

function StudentsPageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { isK12, activeBranch } = useBranch();
    const isNurseryPrimaryBranch = Boolean(
        activeBranch &&
            (`${activeBranch.type || ""} ${activeBranch.name || ""}`.toLowerCase().includes("primary") ||
                `${activeBranch.type || ""} ${activeBranch.name || ""}`.toLowerCase().includes("nursery")) &&
            !`${activeBranch.type || ""} ${activeBranch.name || ""}`.toLowerCase().includes("secondary")
    );
    const settings = { base_currency: "\u20A6" };

    const [students, setStudents] = useState<any[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState<any[]>([]);
    const [departmentsList, setDepartmentsList] = useState<any[]>([]);
    const [programmesList, setProgrammesList] = useState<any[]>([]);
    const [unassignedCount, setUnassignedCount] = useState(0);
    const [graduationYears, setGraduationYears] = useState<number[]>([]);
    const [showImporter, setShowImporter] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [addUnits, setAddUnits] = useState<any[]>([]);
    const [addGroups, setAddGroups] = useState<any[]>([]);
    const [addingStudent, setAddingStudent] = useState(false);
    const [newStudentForm, setNewStudentForm] = useState({
        firstName: "",
        lastName: "",
        otherNames: "",
        admissionNumber: "",
        email: "",
        password: "student123",
        gender: "Male",
        unitId: "",
        groupId: "",
        guardianName: "",
        guardianPhone: "",
    });
    const [selectedUser, setSelectedUser] = useState<any | null>(null);

    const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
    const [showBulkPlacement, setShowBulkPlacement] = useState(false);

    const [qrStudent, setQrStudent] = useState<any | null>(null);
    const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
    const [qrLoading, setQrLoading] = useState(false);
    const [studentToDelete, setStudentToDelete] = useState<any | null>(null);
    const [deletePermanent, setDeletePermanent] = useState(false);
    const [deletingStudent, setDeletingStudent] = useState(false);
    const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const [exporting, setExporting] = useState(false);

    // Pay on Behalf modal state
    const [payBehalfStudent, setPayBehalfStudent] = useState<any | null>(null);
    const [payBehalfBills, setPayBehalfBills] = useState<any[]>([]);
    const [payBehalfLoading, setPayBehalfLoading] = useState(false);
    const [payBehalfSubmitting, setPayBehalfSubmitting] = useState(false);
    const [selectedBillId, setSelectedBillId] = useState<number | null>(null);
    const [payAmount, setPayAmount] = useState("");
    const [payMode, setPayMode] = useState<"gateway" | "manual">("gateway");
    const [tellerNumber, setTellerNumber] = useState("");
    const [bankName, setBankName] = useState("");
    const [gatewayResult, setGatewayResult] = useState<{ checkoutUrl?: string; rrr?: string; reference?: string } | null>(null);

    const page = parseInt(searchParams.get("page") || "1");
    const pageSize = parseInt(searchParams.get("pageSize") || "10");
    const search = searchParams.get("search") || "";
    const levelParam = searchParams.get("level");
    const level = levelParam || undefined;
    const sessionParam = searchParams.get("session") || undefined;
    const semesterParam = searchParams.get("semester") || undefined;
    const deptIdParam = searchParams.get("deptId") || undefined;
    const progIdParam = searchParams.get("programmeId") || undefined;
    const statusParam = searchParams.get("status") || "active";
    const gradYearParam = searchParams.get("gradYear") || undefined;

    const [statusCounts, setStatusCounts] = useState<{
        all: number;
        active: number;
        inactive?: number;
        applicant?: number;
        nd_graduant: number;
        hnd_graduant: number;
        suspended: number;
        pending_review: number;
    } | null>(null);

    const [searchInput, setSearchInput] = useState(search);
    const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Sync input when search query param changes externally (e.g. browser back/forward or reset)
    useEffect(() => {
        setSearchInput(search);
    }, [search]);

    // Clean up timer on unmount
    useEffect(() => {
        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, []);

    const graduantLevels = ["ND_GRADUANT", "ND_GRADUATED", "ND Graduant", "ND Graduated", "HND_GRADUANT", "HND_GRADUATED", "HND Graduant", "HND Graduated"];
    const levelIsGraduant = !!level && graduantLevels.includes(level);
    const statusOptions = [
        { value: "active", label: "Active Students" },
        { value: "all", label: "All Records" },
        { value: "unlocked", label: "Cleared (Fees Paid)" },
        { value: "suspended", label: "Suspended" },
        { value: "pending_review", label: "Pending Review" },
    ];

    const levels = isNurseryPrimaryBranch
        ? [
              { value: "1", label: "Primary 1" },
              { value: "2", label: "Primary 2" },
              { value: "3", label: "Primary 3" },
              { value: "4", label: "Primary 4" },
              { value: "5", label: "Primary 5" },
              { value: "6", label: "Primary 6" },
          ]
        : [
              { value: "7", label: "JSS 1" },
              { value: "8", label: "JSS 2" },
              { value: "9", label: "JSS 3" },
              { value: "10", label: "SSS 1" },
              { value: "11", label: "SSS 2" },
              { value: "12", label: "SSS 3" },
          ];

    const hasExplicitStatus = searchParams.has("status");
    const effectiveStatus = levelIsGraduant ? undefined : (search.trim() && !hasExplicitStatus ? "all" : statusParam);

    const fetchStudents = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getStudents({
                search,
                page,
                pageSize,
                level,
                sessionId: sessionParam,
                semester: semesterParam,
                departmentId: deptIdParam ? parseInt(deptIdParam) : undefined,
                programmeId: progIdParam ? parseInt(progIdParam) : undefined,
                status: effectiveStatus,
                graduationYear: gradYearParam
            });
            if (res.success) {
                setStudents(res.data);
                setTotalCount(res.totalCount);
            } else if (res.error) {
                toast.error(res.error);
                setStudents([]);
                setTotalCount(0);
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to load students");
            setStudents([]);
            setTotalCount(0);
        } finally {
            setLoading(false);
        }
    }, [search, page, pageSize, level, sessionParam, semesterParam, deptIdParam, progIdParam, effectiveStatus, gradYearParam]);

    useEffect(() => {
        fetchStudents();
    }, [fetchStudents]);

    useEffect(() => {
        (async () => {
            const [res, deptRes] = await Promise.all([getStudentSessionOptions(), getDepartments()]);
            if (deptRes.success) { setDepartmentsList(deptRes.data); }
            if (res.success) {
                setSessions(res.sessions);
                if ((res as any).programmes) setProgrammesList((res as any).programmes);
                setUnassignedCount(res.unassignedCount);
                setGraduationYears(res.graduationYears || []);
                if (res.statusCounts) {
                    setStatusCounts(res.statusCounts);
                }
            }
        })();
    }, []);

    const handleSearch = useCallback((value: string) => {
        const params = new URLSearchParams(searchParams.toString());
        const trimmed = value.trim();
        if (trimmed) {
            params.set("search", trimmed);
        } else {
            params.delete("search");
        }
        params.set("page", "1");
        const qs = params.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
    }, [searchParams, pathname, router]);

    const handleSearchChange = (val: string) => {
        setSearchInput(val);
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }

        // When content is erased from the search box, IMMEDIATELY load the entire data!
        if (val.trim() === "") {
            handleSearch("");
            return;
        }

        // Live debounce (350ms) so typing naturally updates search without waiting for enter
        searchTimeoutRef.current = setTimeout(() => {
            handleSearch(val);
        }, 350);
    };

    const handleClearSearch = () => {
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        setSearchInput("");
        handleSearch("");
    };

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
            handleSearch(searchInput);
        }
    };

    const hasActiveFilters = Boolean(
        search ||
        levelParam ||
        sessionParam ||
        semesterParam ||
        deptIdParam ||
        progIdParam ||
        gradYearParam ||
        (searchParams.has("status") && statusParam !== "all")
    );

    const handleResetAllFilters = () => {
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        setSearchInput("");
        router.push(pathname);
    };

    const handleLevelChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("level", value);
            if (["ND 1", "ND 2", "HND 1", "HND 2"].includes(value)) {
                params.set("status", "active");
                params.delete("gradYear");
                const targetProgType = value.startsWith("HND") ? "HND" : "ND";
                if (progIdParam) {
                    const selectedProg = programmesList.find((p) => String(p.id) === String(progIdParam));
                    if (selectedProg && selectedProg.programmeType && selectedProg.programmeType.toUpperCase() !== targetProgType.toUpperCase()) {
                        params.delete("programmeId");
                    }
                }
            } else if (graduantLevels.includes(value)) {
                params.delete("status");
            }
        } else {
            params.delete("level");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleSessionChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("session", value);
        } else {
            params.delete("session");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleDepartmentChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("deptId", value);
        } else {
            params.delete("deptId");
        }
        params.delete("programmeId");
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleProgrammeChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("programmeId", value);
        } else {
            params.delete("programmeId");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleSemesterChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("semester", value);
        } else {
            params.delete("semester");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleStatusChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value && value !== "all") {
            params.set("status", value);
        } else {
            params.delete("status");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleGradYearChange = (value: string) => {
        const params = new URLSearchParams(searchParams);
        if (value) {
            params.set("gradYear", value);
            const currentStatus = params.get("status");
            if (!["graduant", "nd_graduant", "hnd_graduant"].includes(currentStatus || "")) {
                params.set("status", "graduant");
            }
            const currentLevel = params.get("level");
            if (currentLevel && ["ND 1", "ND 2", "HND 1", "HND 2"].includes(currentLevel)) {
                params.delete("level");
            }
        } else {
            params.delete("gradYear");
        }
        params.set("page", "1");
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleApprove = async (userId: number) => {
        const matric = prompt("Enter Admission Number for this student:");
        if (!matric) return;
        const res = await approveStudent(userId, matric);
        if (res.success) fetchStudents();
    };

    const handleToggleLock = async (studentId: number, currentStatus: boolean, name: string) => {
        if (confirm(`Are you sure you want to ${currentStatus ? 'unlock' : 'lock'} the financial status for ${name}?`)) {
            const res = await toggleFinancialLock(studentId, !currentStatus);
            if (res.success) {
                fetchStudents();
            } else {
                alert(res.error);
            }
        }
    };

    const handleTogglePaymentLock = async (studentId: number, currentStatus: boolean, name: string) => {
        if (confirm(`Are you sure you want to ${currentStatus ? 'unlock' : 'lock'} payment for ${name}? When locked, the student cannot pay online, but administrators can post payments on their behalf.`)) {
            const res = await togglePaymentLock(studentId, !currentStatus);
            if (res.success) {
                fetchStudents();
            } else {
                alert(res.error || "Failed to update payment lock");
            }
        }
    };

    const handleBulkPaymentLock = async (status: boolean) => {
        if (selectedStudentIds.length === 0) return;
        const actionLabel = status ? "lock payment for" : "unlock payment for";
        if (confirm(`Are you sure you want to ${actionLabel} ${selectedStudentIds.length} selected student(s)?`)) {
            const res = await bulkTogglePaymentLock(selectedStudentIds, status);
            if (res.success) {
                setSelectedStudentIds([]);
                fetchStudents();
            } else {
                alert(res.error || "Failed to update payment locks");
            }
        }
    };

    const handleDeleteStudent = async () => {
        if (!studentToDelete) return;
        setDeletingStudent(true);
        try {
            const res = await deleteStudentAccount(studentToDelete.id, { permanent: deletePermanent });
            if (res.success) {
                setStudentToDelete(null);
                setDeletePermanent(false);
                fetchStudents();
            } else {
                alert(res.error || "Failed to delete student account");
            }
        } catch (err: any) {
            alert(err?.message || "An error occurred while deleting the student");
        } finally {
            setDeletingStudent(false);
        }
    };

    const handleBulkDeleteStudents = async () => {
        if (selectedStudentIds.length === 0) return;
        setBulkDeleting(true);
        try {
            const res = await bulkDeleteStudentAccounts(selectedStudentIds, { permanent: deletePermanent });
            if (res.success) {
                setShowBulkDeleteModal(false);
                setSelectedStudentIds([]);
                setDeletePermanent(false);
                fetchStudents();
            } else {
                alert(res.error || "Failed to delete selected students");
            }
        } catch (err: any) {
            alert(err?.message || "An error occurred during bulk deletion");
        } finally {
            setBulkDeleting(false);
        }
    };

    const handleViewQR = async (student: any) => {
        setQrStudent(student);
        setQrLoading(true);
        setQrDataUrl(null);
        try {
            // Student ID QR format: std:<matricNumber || admissionNumber || studentId>
            const idVal = student.matricNumber || student.admissionNumber || student.id;
            const res = await generateIdentityQRCodeAction(`std:${idVal}`);
            if (res.success && res.dataUrl) {
                setQrDataUrl(res.dataUrl);
            } else {
                alert(res.error || "Failed to generate ID QR");
                setQrStudent(null);
            }
        } catch (error: any) {
            alert(error.message || "An unexpected error occurred");
            setQrStudent(null);
        } finally {
            setQrLoading(false);
        }
    };

    const handleOpenPayOnBehalf = async (student: any) => {
        setPayBehalfStudent(student);
        setPayBehalfBills([]);
        setSelectedBillId(null);
        setPayAmount("");
        setPayMode("gateway");
        setTellerNumber("");
        setBankName("");
        setGatewayResult(null);
        setPayBehalfLoading(true);
        try {
            const bills = await getStudentBills(student.id);
            const list = Array.isArray(bills) ? bills : [];
            setPayBehalfBills(list);
            const firstUnpaid = list.find((b: any) => b.status !== "paid" && parseFloat(b.totalAmount || "0") > parseFloat(b.amountPaid || "0"));
            if (firstUnpaid) {
                setSelectedBillId(firstUnpaid.id);
                const outstanding = Math.max(0, parseFloat(firstUnpaid.totalAmount || "0") - parseFloat(firstUnpaid.amountPaid || "0"));
                setPayAmount(outstanding.toFixed(2));
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to load student bills");
        } finally {
            setPayBehalfLoading(false);
        }
    };

    const handlePayOnBehalfSubmit = async () => {
        if (!payBehalfStudent || !selectedBillId) {
            toast.error("Please select a bill to pay");
            return;
        }
        const amt = parseFloat(payAmount);
        if (isNaN(amt) || amt <= 0) {
            toast.error("Please enter a valid payment amount");
            return;
        }

        setPayBehalfSubmitting(true);
        setGatewayResult(null);
        try {
            if (payMode === "gateway") {
                const res = await initializeOnBehalfCheckoutAction(payBehalfStudent.id, selectedBillId, amt);
                if (!res.success) {
                    toast.error(res.error || "Failed to initialize gateway payment");
                    return;
                }
                setGatewayResult({
                    checkoutUrl: res.checkoutUrl,
                    rrr: res.rrr,
                    reference: res.reference
                });
                toast.success(res.rrr ? `Payment initialized (RRR: ${res.rrr})` : "Payment checkout initialized!");
                if (res.checkoutUrl) {
                    window.open(res.checkoutUrl, "_blank", "noopener,noreferrer");
                }
            } else {
                if (!tellerNumber.trim() || !bankName.trim()) {
                    toast.error("Please enter both Teller/Reference Number and Bank Name");
                    return;
                }
                const res = await postOnBehalfDirectPayment(payBehalfStudent.id, selectedBillId, amt, tellerNumber.trim(), bankName.trim());
                if (!res.success) {
                    toast.error(res.error || "Failed to record payment");
                    return;
                }
                toast.success(`Payment recorded successfully (Ref: ${res.reference})`);
                await handleOpenPayOnBehalf(payBehalfStudent);
                fetchStudents();
            }
        } catch (err: any) {
            toast.error(err?.message || "Payment action failed");
        } finally {
            setPayBehalfSubmitting(false);
        }
    };

    const handleExport = async (
        formatType: "csv" | "excel" = "csv",
        overrideFilters?: { level?: string; status?: string; graduationYear?: string; programmeId?: number; clearLevel?: boolean; clearGradYear?: boolean; clearProgramme?: boolean }
    ) => {
        setExporting(true);
        toast.info(`Preparing student ${formatType.toUpperCase()} export...`);
        try {
            const res = await exportStudentsAction({
                search,
                level: overrideFilters?.clearLevel ? undefined : (overrideFilters?.level ?? level),
                sessionId: sessionParam,
                semester: semesterParam,
                departmentId: deptIdParam ? parseInt(deptIdParam) : undefined,
                programmeId: overrideFilters?.clearProgramme ? undefined : (overrideFilters?.programmeId ?? (progIdParam ? parseInt(progIdParam) : undefined)),
                status: overrideFilters?.status ?? effectiveStatus,
                graduationYear: overrideFilters?.clearGradYear ? undefined : (overrideFilters?.graduationYear ?? gradYearParam)
            });

            if (!res.success || !res.csvData) {
                toast.error(res.error || "Failed to export student data");
                return;
            }

            if (formatType === "excel" && (res as any).records && (res as any).records.length > 0) {
                const ws = xlsx.utils.json_to_sheet((res as any).records);
                const wb = xlsx.utils.book_new();
                xlsx.utils.book_append_sheet(wb, ws, "Students Biodata");
                const xlsxFilename = (res.filename || "students_export.csv").replace(/\.csv$/i, ".xlsx");
                xlsx.writeFile(wb, xlsxFilename);
                toast.success(`Excel export complete! ${res.count.toLocaleString()} student records downloaded.`);
                return;
            }

            const blob = new Blob([res.csvData], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", res.filename || "students_export.csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            toast.success(`CSV export complete! ${res.count.toLocaleString()} student records downloaded.`);
        } catch (error: any) {
            console.error("Export error:", error);
            toast.error(error.message || "An error occurred during export");
        } finally {
            setExporting(false);
        }
    };

    const handleOpenAddModal = async () => {
        setShowAddModal(true);
        if (addUnits.length === 0) {
            const res = await getK12OpsBootstrap();
            if (res.success) {
                const units = res.units || [];
                const groups = res.groups || [];
                setAddUnits(units);
                setAddGroups(groups);
                const defaultUnitId = activeBranch?.id ? String(activeBranch.id) : (units[0]?.id ? String(units[0].id) : "");
                const firstGroup = groups.find((g: any) => String(g.unitId) === defaultUnitId) || groups[0];
                setNewStudentForm((prev) => ({
                    ...prev,
                    unitId: defaultUnitId,
                    groupId: firstGroup?.id ? String(firstGroup.id) : "",
                }));
            }
        }
    };

    const handleCreateStudent = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newStudentForm.firstName.trim() || !newStudentForm.lastName.trim() || !newStudentForm.unitId || !newStudentForm.groupId) {
            toast.error("First name, surname, branch, and class arm are required.");
            return;
        }
        setAddingStudent(true);
        try {
            const res = await createK12Student({
                firstName: newStudentForm.firstName.trim(),
                lastName: newStudentForm.lastName.trim(),
                otherNames: newStudentForm.otherNames.trim() || undefined,
                admissionNumber: newStudentForm.admissionNumber.trim() || undefined,
                email: newStudentForm.email.trim() || undefined,
                password: newStudentForm.password.trim() || "student123",
                gender: newStudentForm.gender,
                unitId: Number(newStudentForm.unitId),
                groupId: Number(newStudentForm.groupId),
                guardianName: newStudentForm.guardianName.trim() || undefined,
                guardianPhone: newStudentForm.guardianPhone.trim() || undefined,
            });
            if (res.success) {
                toast.success(`Student added successfully! Admission No: ${(res as any).admissionNumber || newStudentForm.admissionNumber}`);
                setShowAddModal(false);
                setNewStudentForm((prev) => ({
                    ...prev,
                    firstName: "",
                    lastName: "",
                    otherNames: "",
                    admissionNumber: "",
                    email: "",
                    guardianName: "",
                    guardianPhone: "",
                }));
                fetchStudents();
            } else {
                toast.error(res.error || "Failed to add student.");
            }
        } finally {
            setAddingStudent(false);
        }
    };

    return (
        <div className="p-8 pb-32 max-w-[1600px] w-full mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div>
                    <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Student Management</h2>
                    <p className="text-slate-500 mt-1">Add, review, update, and remove student records</p>
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">
                    <Button
                        onClick={handleOpenAddModal}
                        className="rounded-xl font-bold text-xs uppercase tracking-widest h-10 bg-blue-600 hover:bg-blue-700 text-white gap-2 shadow-sm"
                    >
                        <UserPlus className="w-4 h-4" />
                        Add Student
                    </Button>
                    <Link href="/admin/students/placement">
                        <Button
                            variant="outline"
                            className="rounded-xl font-bold text-xs uppercase tracking-widest h-10 border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 gap-2"
                        >
                            <ShieldAlert className="w-4 h-4" />
                            Placement Review
                        </Button>
                    </Link>
                    <Button
                        onClick={() => setShowImporter(!showImporter)}
                        variant="outline"
                        className="rounded-xl font-bold text-xs uppercase tracking-widest h-10 border-slate-200 bg-white gap-2"
                    >
                        {showImporter ? <X className="w-4 h-4" /> : <FileUp className="w-4 h-4" />}
                        {showImporter ? "Close Importer" : "Import Students"}
                    </Button>
                    <Button
                        onClick={() => handleExport("excel")}
                        disabled={exporting || loading}
                        variant="outline"
                        className="rounded-xl font-bold text-xs uppercase tracking-widest h-10 border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white gap-2 shadow-xs disabled:opacity-60"
                        title="Download Excel (.xlsx) spreadsheet of all students matching current filters"
                    >
                        {exporting ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Download className="w-4 h-4 text-white" />}
                        {exporting ? "Exporting..." : "Export Excel"}
                    </Button>
                    <Button
                        onClick={() => handleExport("csv")}
                        disabled={exporting || loading}
                        variant="outline"
                        className="rounded-xl font-bold text-xs uppercase tracking-widest h-10 border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 gap-2 shadow-xs disabled:opacity-60"
                        title="Download CSV spreadsheet of all students matching current filters"
                    >
                        {exporting ? <Loader2 className="w-4 h-4 animate-spin text-emerald-700" /> : <Download className="w-4 h-4 text-emerald-700" />}
                        {exporting ? "Exporting..." : "Export CSV"}
                    </Button>
                    
                    <select
                        className="px-3 h-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white shadow-sm text-xs font-bold uppercase tracking-wider text-slate-700 cursor-pointer"
                        value={levelParam || ""}
                        onChange={(e) => handleLevelChange(e.target.value)}
                    >
                        <option value="">All Classes</option>
                        {levels.map((lvl) => (
                            <option key={lvl.value} value={lvl.value}>
                                {lvl.label}
                            </option>
                        ))}
                    </select>
                    <select
                        className="px-3 h-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white shadow-sm text-xs font-bold uppercase tracking-wider text-slate-700 cursor-pointer"
                        value={statusParam}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        title="Filter by student status"
                    >
                        {statusOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.value === "all" ? "All Statuses" : `Status: ${opt.label}`}
                            </option>
                        ))}
                    </select>
                    <select
                        className="px-3 h-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white shadow-sm text-xs font-bold uppercase tracking-wider text-slate-700 cursor-pointer"
                        value={sessionParam || ""}
                        onChange={(e) => handleSessionChange(e.target.value)}
                    >
                        <option value="">All Sessions</option>
                        <option value="unassigned">
                            No Session Assigned ({unassignedCount.toLocaleString()})
                        </option>
                        {sessions.map((s) => (
                            <option key={s.id} value={s.id.toString()}>
                                {s.name}
                                {s.isCurrent ? " (Current)" : s.status === "archived" ? " (Archived)" : ""}
                                {` - ${(s.studentCount || 0).toLocaleString()}`}
                            </option>
                        ))}
                    </select>

                      <div className="relative w-full md:w-64">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                          <input
                              className="w-full pl-10 pr-16 py-2 h-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white shadow-sm text-sm"
                              placeholder="Search students..."
                              value={searchInput}
                              onChange={(e) => handleSearchChange(e.target.value)}
                              onKeyDown={handleSearchKeyDown}
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                              {searchInput && (
                                  <button
                                      type="button"
                                      onClick={handleClearSearch}
                                      className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                                      title="Clear search"
                                  >
                                      <X className="w-3.5 h-3.5" />
                                  </button>
                              )}
                              {search && (
                                  <div className="text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md pointer-events-none">
                                      {totalCount.toLocaleString()}
                                  </div>
                              )}
                          </div>
                      </div>

                      {hasActiveFilters && (
                          <Button
                              variant="outline"
                              onClick={handleResetAllFilters}
                              className="rounded-xl font-bold text-xs uppercase tracking-wider h-10 border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 gap-1.5 shadow-sm"
                              title="Reset all filters and search"
                          >
                              <X className="w-3.5 h-3.5" />
                              Reset Filters
                          </Button>
                      )}
                </div>
            </div>

            {/* Quick Status & Class Level Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2">
                {[
                    { id: "active", label: "Active Students", count: statusCounts?.active },
                    { id: "all", label: "All Records", count: statusCounts?.all },
                    { id: "suspended", label: "Suspended", count: statusCounts?.suspended },
                    { id: "pending_review", label: "Pending Review", count: statusCounts?.pending_review },
                ].map((tab) => {
                    const isSelected = (!searchParams.get("status") && tab.id === "active") || searchParams.get("status") === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => handleStatusChange(tab.id)}
                            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm ${
                                isSelected
                                    ? "bg-blue-600 text-white shadow-blue-200"
                                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            <span>{tab.label}</span>
                            {typeof tab.count === "number" && (
                                <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                                        isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                                    }`}
                                >
                                    {tab.count.toLocaleString()}
                                </span>
                            )}
                        </button>
                    );
                })}
                <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />
                {levels.map((lvl) => {
                    const isLvlSelected = levelParam === lvl.value;
                    return (
                        <button
                            key={lvl.value}
                            type="button"
                            onClick={() => handleLevelChange(isLvlSelected ? "" : lvl.value)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm ${
                                isLvlSelected
                                    ? "bg-emerald-600 text-white shadow-emerald-200"
                                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            {lvl.label}
                        </button>
                    );
                })}
            </div>

            {showImporter && (
                <div className="mb-8 animate-in fade-in slide-in-from-top-4 duration-500">
                    <UniversalImporter
                        title="Bulk Student Import"
                        description="Upload an Excel or CSV file containing student names, emails, matriculation numbers, entry modes (Full Time/Part Time), and admission years."
                        templateColumns={["name", "email", "matricNumber", "level", "programmeId", "modeOfEntry", "admissionYear"]}
                        onImport={bulkImportStudents}
                        onComplete={() => {
                            fetchStudents();
                            setShowImporter(false);
                        }}
                    />
                </div>
            )}



            <Card className="border-none shadow-sm overflow-hidden flex flex-col">
                {selectedStudentIds.length > 0 && (
                    <div className="mx-6 mt-6 mb-2 p-4 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-between">
                        <span className="text-sm font-bold text-indigo-700">{selectedStudentIds.length} student(s) selected</span>
                        <div className="flex gap-2">
                            <Button
                                onClick={() => setSelectedStudentIds([])}
                                variant="outline"
                                className="h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-wider bg-white"
                            >
                                Clear
                            </Button>
                            <Button
                                onClick={() => handleBulkPaymentLock(true)}
                                variant="outline"
                                className="h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-wider border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 gap-1.5"
                                title="Lock self-service payment for selected students"
                            >
                                <Lock className="w-3.5 h-3.5" />
                                Lock Payment
                            </Button>
                            <Button
                                onClick={() => handleBulkPaymentLock(false)}
                                variant="outline"
                                className="h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-wider border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 gap-1.5"
                                title="Unlock self-service payment for selected students"
                            >
                                <Unlock className="w-3.5 h-3.5" />
                                Unlock Payment
                            </Button>
                            <Button
                                onClick={() => setShowBulkPlacement(true)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-wider"
                            >
                                Bulk Placement
                            </Button>
                            <Button
                                onClick={() => setShowBulkDeleteModal(true)}
                                variant="outline"
                                className="h-10 px-4 rounded-xl text-xs font-bold uppercase tracking-wider border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 gap-1.5"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove Selected
                            </Button>
                        </div>
                    </div>
                )}
                <DataTablePagination
                    totalItems={totalCount}
                    pageSize={pageSize}
                    currentPage={page}
                />
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50 text-slate-500 text-xs font-bold uppercase tracking-wider">
                                <th className="px-6 py-4 w-10">
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                        checked={students.length > 0 && selectedStudentIds.length === students.length}
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setSelectedStudentIds(students.map(s => s.id));
                                            } else {
                                                setSelectedStudentIds([]);
                                            }
                                        }}
                                    />
                                </th>
                                <th className="px-6 py-4">Student</th>
                                <th className="px-6 py-4">Admission No.</th>
                                <th className="px-6 py-4">Class / Class Arm</th>
                                <th className="px-6 py-4">Session</th>
                                <th className="px-6 py-4">Class Group</th>
                                <th className="px-6 py-4">Wallet</th>
                                <th className="px-6 py-4">Fin Status</th>
                                <th className="px-4 py-4 text-center">Pay Lock</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr>
                                    <td colSpan={10} className="px-6 py-10 text-center">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-slate-400" />
                                    </td>
                                </tr>
                            ) : students.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="px-6 py-10 text-center text-slate-500">
                                        No students found.
                                    </td>
                                </tr>
                            ) : (
                                students.map((s) => (
                                    <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-6 py-4">
                                            <input
                                                type="checkbox"
                                                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                                checked={selectedStudentIds.includes(s.id)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedStudentIds(prev => [...prev, s.id]);
                                                    } else {
                                                        setSelectedStudentIds(prev => prev.filter(id => id !== s.id));
                                                    }
                                                }}
                                            />
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <Link href={`/admin/students/${s.id}`} className="text-sm font-bold text-indigo-600 hover:underline hover:text-indigo-800 transition-colors cursor-pointer">
                                                    {s.user?.name}
                                                </Link>
                                                <span className="text-xs text-slate-400">{s.user?.email}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            {s.admissionNumber || s.matricNumber ? (
                                                <span className="px-2 py-1 bg-green-50 text-green-700 rounded text-xs font-bold font-mono">
                                                    {s.admissionNumber || s.matricNumber}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-orange-500 font-medium italic">Pending Approval</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            {s.status === 'nd_graduant' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-sm">
                                                    ND Graduant
                                                </span>
                                            ) : s.status === 'nd_graduated' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-sm">
                                                    ND Graduated
                                                </span>
                                            ) : s.status === 'hnd_graduant' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-50 text-purple-800 border border-purple-200 shadow-sm">
                                                    HND Graduant
                                                </span>
                                            ) : s.status === 'hnd_graduated' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 shadow-sm">
                                                    HND Graduated
                                                </span>
                                            ) : s.status === 'suspended' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 shadow-sm">
                                                    Suspended
                                                </span>
                                            ) : s.status === 'pending_review' ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 shadow-sm">
                                                    Pending Review
                                                </span>
                                            ) : (
                                                <span className="text-sm font-bold text-slate-700">
                                                    {(() => {
                                                        if (isK12) return `Grade ${s.currentLevel}`;
                                                        const isHnd = s.matricNumber && (s.matricNumber.includes('/HND/') || s.matricNumber.startsWith('HND/') || s.matricNumber.startsWith('DPP/HND/'));
                                                        const isNd = s.matricNumber && (s.matricNumber.includes('/ND/') || s.matricNumber.startsWith('ND/') || (s.matricNumber.startsWith('DPP/ND/') && !s.matricNumber.includes('HND')));
                                                        const type = isHnd ? 'HND' : (isNd ? 'ND' : (s.programme?.programmeType || s.programmeType || ''));
                                                        const lvl = (s.currentLevel === 300 || s.currentLevel === 100 || s.currentLevel === 1) ? 1 : ((s.currentLevel === 400 || s.currentLevel === 200 || s.currentLevel === 2) ? 2 : s.currentLevel);
                                                        return `${type} ${lvl}`.trim();
                                                    })()}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            {s.currentSession ? (
                                                <div className="flex flex-col">
                                                    <span className={`text-sm font-bold ${s.currentSession.isCurrent ? 'text-emerald-600' : 'text-slate-600'}`}>
                                                        {s.currentSession.name}
                                                    </span>
                                                    {s.currentSession.isCurrent && (
                                                        <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-500">Current</span>
                                                    )}
                                                    {s.admissionSession && (
                                                        <span className="text-[10px] text-slate-400">
                                                            Admitted: {s.admissionSession.name}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400 italic">Not assigned</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-sm text-slate-600">{s.programme?.name || 'Not Assigned'}</span>
                                            {s.matricNumber && (s.matricNumber.includes('/HND/') || s.matricNumber.startsWith('HND/') || s.matricNumber.startsWith('DPP/HND/')) && (s.programme?.programmeType === 'ND' || s.programme?.name?.startsWith('OND')) && (
                                                <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800" title="Matric indicates HND programme">
                                                    Needs Sync
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-sm font-bold text-slate-700">{settings?.base_currency || "\u20A6"}{parseFloat(s.digitalWalletBalance || '0').toLocaleString()}</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleToggleLock(s.id, s.isFinanciallyLocked, s.user?.name)}
                                                className={`h-8 px-2 text-xs gap-1 rounded-lg border font-bold ${s.isFinanciallyLocked ? 'border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100' : 'border-emerald-200 text-emerald-600 bg-emerald-50 hover:bg-emerald-100'}`}
                                            >
                                                {s.isFinanciallyLocked ? 'Locked' : 'Clear'}
                                            </Button>
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleTogglePaymentLock(s.id, Boolean(s.isPaymentLocked), s.user?.name)}
                                                className={`h-7 px-2.5 text-[11px] gap-1 rounded-lg border font-bold ${s.isPaymentLocked ? 'border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100' : 'border-slate-200 text-slate-500 bg-slate-50 hover:bg-slate-100'}`}
                                                title={s.isPaymentLocked ? 'Online payment locked: student cannot pay, admin can pay' : 'Online payment allowed'}
                                            >
                                                {s.isPaymentLocked ? (
                                                    <>
                                                        <Lock className="w-3 h-3 text-amber-600" />
                                                        Locked
                                                    </>
                                                ) : (
                                                    <>
                                                        <Unlock className="w-3 h-3 text-slate-400" />
                                                        Unlocked
                                                    </>
                                                )}
                                            </Button>
                                        </td>
                                        <td className="px-6 py-4 text-right flex justify-end gap-2 items-center">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={async () => {
                                                    if (confirm(`Do you want to log in as ${s.user?.name}?`)) {
                                                        const res = await impersonateUser(s.userId);
                                                        if (res.success) {
                                                            window.location.href = "/";
                                                        } else {
                                                            alert(res.error);
                                                        }
                                                    }
                                                }}
                                                className="h-8 w-8 p-0 rounded-lg text-amber-600 hover:bg-amber-50"
                                                title="Login As Student"
                                            >
                                                <ShieldAlert className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleViewQR(s)}
                                                className="h-8 w-8 p-0 rounded-lg text-indigo-600 hover:bg-indigo-50"
                                                title="View Student QR ID"
                                            >
                                                <QrCode className="w-4 h-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setSelectedUser({ user: s.user, student: s })}
                                                className="h-8 px-3 text-xs gap-1 rounded-lg border-slate-200 text-slate-600 hover:bg-slate-100"
                                                title="Account Management"
                                            >
                                                <Users className="w-3 h-3" />
                                                Account
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => handleOpenPayOnBehalf(s)}
                                                className="h-8 px-3 text-xs gap-1 rounded-lg border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold"
                                                title="Pay or post a bill on behalf of this student"
                                            >
                                                <CreditCard className="w-3 h-3" />
                                                Pay on Behalf
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => router.push(`/admin/bursary/ledger/${s.id}`)}
                                                className="h-8 px-3 text-xs gap-1 rounded-lg border-slate-200 text-indigo-600 hover:bg-indigo-50"
                                            >
                                                <FileText className="w-3 h-3" />
                                                Ledger
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => router.push(`/admin/registration/manage?studentId=${s.id}&sessionId=6&semester=1`)}
                                                className="h-8 px-3 text-xs gap-1 rounded-lg border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold"
                                                title="Edit Registered Courses (Add or Delete)"
                                            >
                                                <BookOpen className="w-3 h-3" />
                                                Courses
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    setStudentToDelete(s);
                                                    setDeletePermanent(false);
                                                }}
                                                className="h-8 w-8 p-0 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                                title="Remove Student Account"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                            {!s.matricNumber && (
                                                <Button
                                                    onClick={() => handleApprove(s.userId)}
                                                    className="bg-green-600 hover:bg-green-700 h-8 px-3 text-xs gap-1 rounded-lg"
                                                >
                                                    <CheckCircle className="w-3 h-3" />
                                                    Approve
                                                </Button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <DataTablePagination
                    totalItems={totalCount}
                    pageSize={pageSize}
                    currentPage={page}
                />
            </Card>

            <AccountManagementModal 
                user={selectedUser?.user} 
                student={selectedUser?.student}
                onClose={() => setSelectedUser(null)}
                onUpdate={fetchStudents}
            />

            <BulkPlacementModal
                open={showBulkPlacement}
                onClose={() => setShowBulkPlacement(false)}
                selectedStudentIds={selectedStudentIds}
                sessions={sessions}
                onComplete={() => {
                    setSelectedStudentIds([]);
                    fetchStudents();
                }}
            />

            {/* Student ID QR Modal */}
            <Dialog open={!!qrStudent} onOpenChange={(open) => {
                if (!open) {
                    setQrStudent(null);
                    setQrDataUrl(null);
                }
            }}>
                <DialogContent className="border-none shadow-2xl rounded-[2.5rem] bg-white max-w-sm p-8">
                    <DialogHeader className="text-center space-y-3">
                        <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                            <QrCode className="w-6 h-6 animate-pulse" />
                        </div>
                        <DialogTitle className="text-2xl font-black uppercase italic tracking-tight text-slate-900">
                            Student QR ID
                        </DialogTitle>
                        <DialogDescription className="text-slate-400 font-medium text-xs">
                            Verify student identity using this secure QR code.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex flex-col items-center justify-center py-6 space-y-4">
                        {qrLoading ? (
                            <div className="flex flex-col items-center justify-center space-y-2 h-48">
                                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Generating ID Code...</span>
                            </div>
                        ) : qrDataUrl ? (
                            <>
                                <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100 shadow-inner">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={qrDataUrl} alt="Student QR ID Card" className="w-48 h-48 mix-blend-multiply" />
                                </div>
                                {qrStudent && (
                                    <div className="text-center space-y-1">
                                        <p className="font-black text-slate-900 uppercase italic text-sm">{qrStudent.user?.name}</p>
                                        <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest">
                                            {qrStudent.matricNumber ? `MATRIC: ${qrStudent.matricNumber}` : `ID: ${qrStudent.id}`}
                                        </p>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest italic">{qrStudent.programme?.name || "Not Assigned"}</p>
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="text-center text-rose-500 py-6 text-sm font-bold flex flex-col items-center gap-2">
                                <ShieldAlert className="w-8 h-8" />
                                Failed to generate QR code.
                            </div>
                        )}
                    </div>

                    <DialogFooter className="pt-2">
                        <Button
                            onClick={() => {
                                setQrStudent(null);
                                setQrDataUrl(null);
                            }}
                            className="w-full bg-slate-900 hover:bg-black text-white h-12 rounded-xl font-black uppercase tracking-widest text-xs transition-all shadow-xl shadow-slate-100"
                        >
                            Close
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Single Student Delete Confirmation Dialog */}
            <Dialog open={!!studentToDelete} onOpenChange={(open) => {
                if (!open) {
                    setStudentToDelete(null);
                    setDeletePermanent(false);
                }
            }}>
                <DialogContent className="border-none shadow-2xl rounded-2xl bg-white max-w-md p-6">
                    <DialogHeader className="space-y-2">
                        <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
                            <Trash2 className="w-6 h-6" />
                        </div>
                        <DialogTitle className="text-xl font-bold text-slate-900">
                            Remove Student Account
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 text-xs">
                            Are you sure you want to remove <strong className="text-slate-800">{studentToDelete?.user?.name || studentToDelete?.matricNumber}</strong>?
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-3">
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
                            <p className="font-semibold">Notice:</p>
                            <p className="mt-0.5">
                                Soft delete releases the email and matric number so they can be re-registered, while keeping audit logs intact. Permanent delete completely wipes all bills, records, and login credentials.
                            </p>
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer p-3 bg-slate-50 border border-slate-200 rounded-xl">
                            <input
                                type="checkbox"
                                checked={deletePermanent}
                                onChange={(e) => setDeletePermanent(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                            />
                            <div className="text-xs">
                                <span className="font-bold text-slate-900 block">Permanent Deletion</span>
                                <span className="text-slate-500">Purge student record and associated fee bills completely</span>
                            </div>
                        </label>
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setStudentToDelete(null);
                                setDeletePermanent(false);
                            }}
                            className="rounded-xl font-bold text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleDeleteStudent}
                            disabled={deletingStudent}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs gap-1.5"
                        >
                            {deletingStudent && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {deletePermanent ? "Permanently Delete" : "Remove Account"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Bulk Student Delete Confirmation Dialog */}
            <Dialog open={showBulkDeleteModal} onOpenChange={(open) => {
                if (!open) {
                    setShowBulkDeleteModal(false);
                    setDeletePermanent(false);
                }
            }}>
                <DialogContent className="border-none shadow-2xl rounded-2xl bg-white max-w-md p-6">
                    <DialogHeader className="space-y-2">
                        <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
                            <AlertTriangle className="w-6 h-6" />
                        </div>
                        <DialogTitle className="text-xl font-bold text-slate-900">
                            Remove Selected Students
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 text-xs">
                            You are about to remove <strong className="text-slate-900">{selectedStudentIds.length}</strong> selected student account(s).
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-3">
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
                            <p className="font-semibold">Bulk Operation Warning:</p>
                            <p className="mt-0.5">
                                This will apply to all {selectedStudentIds.length} chosen students. Make sure you have reviewed the selection carefully before proceeding.
                            </p>
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer p-3 bg-slate-50 border border-slate-200 rounded-xl">
                            <input
                                type="checkbox"
                                checked={deletePermanent}
                                onChange={(e) => setDeletePermanent(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                            />
                            <div className="text-xs">
                                <span className="font-bold text-slate-900 block">Permanent Deletion</span>
                                <span className="text-slate-500">Purge records and associated student bills completely</span>
                            </div>
                        </label>
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setShowBulkDeleteModal(false);
                                setDeletePermanent(false);
                            }}
                            className="rounded-xl font-bold text-xs"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleBulkDeleteStudents}
                            disabled={bulkDeleting}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs gap-1.5"
                        >
                            {bulkDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {deletePermanent ? `Permanently Delete (${selectedStudentIds.length})` : `Remove (${selectedStudentIds.length})`}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Pay on Behalf Modal */}
            <Dialog open={!!payBehalfStudent} onOpenChange={(open) => {
                if (!open) {
                    setPayBehalfStudent(null);
                    setGatewayResult(null);
                }
            }}>
                <DialogContent className="border-none shadow-2xl rounded-2xl bg-white max-w-lg p-6">
                    <DialogHeader className="space-y-2">
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
                            <CreditCard className="w-6 h-6" />
                        </div>
                        <DialogTitle className="text-xl font-bold text-slate-900">
                            Pay on Behalf of Student
                        </DialogTitle>
                        <DialogDescription className="text-slate-500 text-xs">
                            {payBehalfStudent?.user?.name || `${payBehalfStudent?.lastName || ""} ${payBehalfStudent?.firstName || ""}`}
                            {payBehalfStudent?.matricNumber ? ` (${payBehalfStudent.matricNumber})` : ""}
                            {payBehalfStudent?.isPaymentLocked ? " — Student self-service payment is locked." : ""}
                        </DialogDescription>
                    </DialogHeader>

                    {payBehalfLoading ? (
                        <div className="py-10 flex items-center justify-center">
                            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                        </div>
                    ) : payBehalfBills.length === 0 ? (
                        <div className="py-8 text-center text-sm text-slate-500">
                            No student bills found for this student.
                        </div>
                    ) : (
                        <div className="space-y-4 py-2">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Select Bill</label>
                                <select
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-medium bg-white"
                                    value={selectedBillId || ""}
                                    onChange={(e) => {
                                        const id = Number(e.target.value);
                                        setSelectedBillId(id);
                                        const bill = payBehalfBills.find((b: any) => b.id === id);
                                        if (bill) {
                                            const out = Math.max(0, parseFloat(bill.totalAmount || "0") - parseFloat(bill.amountPaid || "0"));
                                            setPayAmount(out.toFixed(2));
                                        }
                                    }}
                                >
                                    <option value="">-- Choose a bill --</option>
                                    {payBehalfBills.map((b: any) => {
                                        const total = parseFloat(b.totalAmount || "0");
                                        const paid = parseFloat(b.amountPaid || "0");
                                        const out = Math.max(0, total - paid);
                                        return (
                                            <option key={b.id} value={b.id} disabled={out <= 0}>
                                                {b.billNumber} ({b.session?.name || "Session"}) — Balance: ₦{out.toLocaleString()} [{b.status}]
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Amount (₦)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={payAmount}
                                    onChange={(e) => setPayAmount(e.target.value)}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-bold"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Payment Method</label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setPayMode("gateway")}
                                        className={`h-10 rounded-xl text-xs font-bold border transition-all ${payMode === "gateway" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-600 border-slate-200"}`}
                                    >
                                        Online Gateway (Remita/Paystack)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPayMode("manual")}
                                        className={`h-10 rounded-xl text-xs font-bold border transition-all ${payMode === "manual" ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600 border-slate-200"}`}
                                    >
                                        Record Bank / Teller Deposit
                                    </button>
                                </div>
                            </div>

                            {payMode === "manual" && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-slate-500">Teller / Reference No</label>
                                        <input
                                            type="text"
                                            value={tellerNumber}
                                            onChange={(e) => setTellerNumber(e.target.value)}
                                            placeholder="e.g. RRR / Teller No"
                                            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold text-slate-500">Bank / Channel</label>
                                        <input
                                            type="text"
                                            value={bankName}
                                            onChange={(e) => setBankName(e.target.value)}
                                            placeholder="e.g. Zenith Bank / Remita"
                                            className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                                        />
                                    </div>
                                </div>
                            )}

                            {gatewayResult && (
                                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                                    <p className="font-bold">Payment Checkout Initialized</p>
                                    {gatewayResult.rrr && <p>RRR: <span className="font-mono font-bold">{gatewayResult.rrr}</span></p>}
                                    {gatewayResult.reference && <p>Reference: <span className="font-mono">{gatewayResult.reference}</span></p>}
                                    {gatewayResult.checkoutUrl && (
                                        <a
                                            href={gatewayResult.checkoutUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-block mt-1 font-bold text-emerald-700 underline"
                                        >
                                            Open Payment Checkout Page &rarr;
                                        </a>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            onClick={() => setPayBehalfStudent(null)}
                            className="rounded-xl font-bold text-xs"
                        >
                            Close
                        </Button>
                        {payBehalfBills.length > 0 && (
                            <Button
                                onClick={handlePayOnBehalfSubmit}
                                disabled={payBehalfSubmitting || !selectedBillId}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs gap-1.5"
                            >
                                {payBehalfSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                {payMode === "gateway" ? "Proceed to Gateway" : "Record Payment"}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Add New Student Modal */}
            <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
                <DialogContent className="max-w-xl bg-white rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                            <UserPlus className="w-5 h-5 text-blue-600" />
                            Add New Student
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500">
                            Create a new student account directly in the database and assign them to a school branch and class arm.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCreateStudent} className="space-y-3 pt-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">First Name *</label>
                                <input
                                    type="text"
                                    required
                                    value={newStudentForm.firstName}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, firstName: e.target.value }))}
                                    placeholder="e.g. Abdullahi"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Surname *</label>
                                <input
                                    type="text"
                                    required
                                    value={newStudentForm.lastName}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, lastName: e.target.value }))}
                                    placeholder="e.g. Ibrahim"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">School Branch *</label>
                                <select
                                    required
                                    value={newStudentForm.unitId}
                                    onChange={(e) => {
                                        const uid = e.target.value;
                                        const firstG = addGroups.find((g: any) => String(g.unitId) === uid);
                                        setNewStudentForm((p) => ({ ...p, unitId: uid, groupId: firstG?.id ? String(firstG.id) : "" }));
                                    }}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                >
                                    <option value="">-- Select Branch --</option>
                                    {addUnits.map((u: any) => (
                                        <option key={u.id} value={u.id}>{u.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Class Arm *</label>
                                <select
                                    required
                                    value={newStudentForm.groupId}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, groupId: e.target.value }))}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                >
                                    <option value="">-- Select Class Arm --</option>
                                    {addGroups
                                        .filter((g: any) => !newStudentForm.unitId || String(g.unitId) === String(newStudentForm.unitId))
                                        .map((g: any) => (
                                            <option key={g.id} value={g.id}>{g.name}</option>
                                        ))}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Admission No.</label>
                                <input
                                    type="text"
                                    value={newStudentForm.admissionNumber}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, admissionNumber: e.target.value }))}
                                    placeholder="Auto if blank"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Gender</label>
                                <select
                                    value={newStudentForm.gender}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, gender: e.target.value }))}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                                >
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Default Password</label>
                                <input
                                    type="text"
                                    value={newStudentForm.password}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, password: e.target.value }))}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Email (optional)</label>
                                <input
                                    type="email"
                                    value={newStudentForm.email}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, email: e.target.value }))}
                                    placeholder="Auto-generated if blank"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Guardian Phone (optional)</label>
                                <input
                                    type="text"
                                    value={newStudentForm.guardianPhone}
                                    onChange={(e) => setNewStudentForm((p) => ({ ...p, guardianPhone: e.target.value }))}
                                    placeholder="e.g. 080..."
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} className="rounded-xl text-xs font-bold">
                                Cancel
                            </Button>
                            <Button type="submit" disabled={addingStudent} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold gap-1.5">
                                {addingStudent && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                Create Student
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function StudentsPage() {
    return (
        <Suspense fallback={<div className="p-20 flex justify-center"><Loader2 className="w-10 h-10 animate-spin text-slate-300" /></div>}>
            <StudentsPageContent />
        </Suspense>
    );
}
