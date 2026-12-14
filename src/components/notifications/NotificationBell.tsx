"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    Bell,
    CheckCheck,
    CheckCircle2,
    Info,
    AlertTriangle,
    AlertCircle,
    ArrowRight,
    ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import * as Popover from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";
import {
    getUnreadNotifications,
    markAsToasted,
    markAsRead,
    markAllAsRead,
} from "@/actions/notifications";

interface NotifItem {
    id: number;
    title: string;
    message: string;
    type: "info" | "success" | "warning" | "error";
    isRead: boolean;
    isToasted: boolean;
    link?: string | null;
    createdAt: string | Date;
}

function TypeIcon({ type }: { type: NotifItem["type"] }) {
    if (type === "success") {
        return (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
            </div>
        );
    }
    if (type === "warning") {
        return (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4" />
            </div>
        );
    }
    if (type === "error") {
        return (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                <AlertCircle className="h-4 w-4" />
            </div>
        );
    }
    return (
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
            <Info className="h-4 w-4" />
        </div>
    );
}

// Module-level shared fetch deduplication so multiple mounted NotificationBell instances
// (e.g. mobile + desktop headers) share one server request instead of firing duplicates.
let sharedNotifPromise: Promise<any> | null = null;
let sharedNotifCache: { data: NotifItem[]; fetchedAt: number } | null = null;
const NOTIF_DEDUPE_MS = 10_000;

async function fetchUnreadDeduplicated() {
    if (sharedNotifCache && Date.now() - sharedNotifCache.fetchedAt < NOTIF_DEDUPE_MS) {
        return { success: true, data: sharedNotifCache.data };
    }
    if (!sharedNotifPromise) {
        sharedNotifPromise = getUnreadNotifications()
            .then((res) => {
                if (res.success && res.data) {
                    sharedNotifCache = { data: res.data as NotifItem[], fetchedAt: Date.now() };
                }
                return res;
            })
            .finally(() => {
                sharedNotifPromise = null;
            });
    }
    return sharedNotifPromise;
}

export function NotificationBell() {
    const router = useRouter();
    const [notifications, setNotifications] = useState<NotifItem[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const isOpenRef = useRef(isOpen);
    isOpenRef.current = isOpen;

    const fetchNotifications = useCallback(async () => {
        try {
            const result = await fetchUnreadDeduplicated();
            if (result.success && result.data) {
                const items = result.data as NotifItem[];
                setNotifications(items);

                // Show Sonner toast popups for new untoasted notifications
                const untoasted = items.filter((n) => !n.isToasted);
                if (untoasted.length > 0) {
                    const idsToMark: number[] = [];

                    // Show up to 3 toasts at once to avoid flooding the screen
                    untoasted.slice(0, 3).forEach((notification) => {
                        const toastOpts: any = {
                            description: notification.message,
                            ...(notification.link
                                ? {
                                      action: {
                                          label: "Open",
                                          onClick: () => {
                                              markAsRead(notification.id);
                                              router.push(notification.link!);
                                          },
                                      },
                                  }
                                : {}),
                        };
                        if (notification.type === "error") {
                            toast.error(notification.title, toastOpts);
                        } else if (notification.type === "success") {
                            toast.success(notification.title, toastOpts);
                        } else if (notification.type === "warning") {
                            toast.warning(notification.title, toastOpts);
                        } else {
                            toast(notification.title, toastOpts);
                        }
                    });

                    untoasted.forEach((n) => idsToMark.push(n.id));
                    await markAsToasted(idsToMark);
                    if (sharedNotifCache) {
                        sharedNotifCache = {
                            fetchedAt: sharedNotifCache.fetchedAt,
                            data: sharedNotifCache.data.map((n) =>
                                idsToMark.includes(n.id) ? { ...n, isToasted: true } : n
                            ),
                        };
                    }

                    setNotifications((prev) =>
                        prev.map((n) => (idsToMark.includes(n.id) ? { ...n, isToasted: true } : n))
                    );
                }
            }
        } catch (error) {
            console.error("Error polling notifications:", error);
        }
    }, [router]);

    useEffect(() => {
        fetchNotifications();
        const intervalId = setInterval(() => {
            if (document.hidden || isOpenRef.current) return;
            fetchNotifications();
        }, 45000);
        const onVis = () => {
            if (!document.hidden) fetchNotifications();
        };
        document.addEventListener("visibilitychange", onVis);
        return () => {
            clearInterval(intervalId);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [fetchNotifications]);

    const handleMarkAsRead = async (id: number) => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        await markAsRead(id);
    };

    const handleMarkAllAsRead = async () => {
        setNotifications([]);
        await markAllAsRead();
    };

    const handleItemClick = async (notification: NotifItem) => {
        await handleMarkAsRead(notification.id);
        setIsOpen(false);
        if (notification.link) {
            router.push(notification.link);
        }
    };

    return (
        <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
            <Popover.Trigger asChild>
                <button
                    aria-label="Notifications"
                    className="relative p-2 rounded-full hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                    <Bell className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                    {notifications.length > 0 && (
                        <span className="absolute top-0.5 right-0.5 flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
                            {notifications.length > 99 ? "99+" : notifications.length}
                        </span>
                    )}
                </button>
            </Popover.Trigger>

            <Popover.Portal>
                <Popover.Content
                    className="z-50 w-[92vw] max-w-sm md:w-96 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 shadow-xl overflow-hidden"
                    align="end"
                    sideOffset={8}
                >
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
                        <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4" />
                            <h3 className="font-semibold text-sm">Notifications</h3>
                            {notifications.length > 0 && (
                                <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                                    {notifications.length} new
                                </span>
                            )}
                        </div>
                        {notifications.length > 0 && (
                            <button
                                onClick={handleMarkAllAsRead}
                                className="flex items-center gap-1 text-xs font-medium text-blue-100 hover:text-white transition-colors"
                            >
                                <CheckCheck className="w-3.5 h-3.5" />
                                Mark all read
                            </button>
                        )}
                    </div>

                    <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                        {notifications.length === 0 ? (
                            <div className="p-8 text-center">
                                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">
                                    <Bell className="h-5 w-5" />
                                </div>
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                    All caught up!
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    You have no unread notifications.
                                </p>
                            </div>
                        ) : (
                            notifications.map((notification) => (
                                <div
                                    key={notification.id}
                                    onClick={() => handleItemClick(notification)}
                                    className={cn(
                                        "flex items-start gap-3 p-3.5 hover:bg-blue-50/60 dark:hover:bg-slate-900/60 transition-colors cursor-pointer",
                                        !notification.isRead && "bg-blue-50/30 dark:bg-blue-950/20"
                                    )}
                                >
                                    <TypeIcon type={notification.type} />
                                    <div className="flex flex-col flex-1 min-w-0 gap-0.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                                {notification.title}
                                            </p>
                                            {notification.link && (
                                                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                            {notification.message}
                                        </p>
                                        <p className="text-[11px] text-slate-400 mt-1">
                                            {formatDistanceToNow(new Date(notification.createdAt), {
                                                addSuffix: true,
                                            })}
                                        </p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5">
                        <Link
                            href="/notifications"
                            onClick={() => setIsOpen(false)}
                            className="flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                            View All Notifications & History
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}
