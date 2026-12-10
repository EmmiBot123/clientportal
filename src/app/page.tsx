"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import AuthPage from "@/app/auth/page";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";

export default function HomePage() {
  const router = useRouter();
  const { user, loading, isDemoMode } = useAuth();

  useEffect(() => {
    if (!isDemoMode && !loading && user && !user.mustChangePassword) {
      router.replace(getDashboardRoute(user.role));
    }
  }, [isDemoMode, loading, user, router]);

  if (!isDemoMode && (loading || (user && !user.mustChangePassword))) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F4F7]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
      </div>
    );
  }

  return <AuthPage />;
}
