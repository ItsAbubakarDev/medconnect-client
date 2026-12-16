"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";

import { dashboardPath, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";

import { Button, ButtonLink, Container, EmptyState, PageLoading } from "./ui";

/**
 * Client-side gate for signed-in pages (the API enforces the same rules). An account that
 * hasn't entered its emailed code goes to /verify first. An account holding
 * the page's role is switched to that view (opening a doctor page shows the doctor side).
 * `allowAssistant`: doctor pages an assistant may use while working for a doctor.
 */
export function RequireRole({
  role,
  allowAssistant = false,
  children,
}: {
  role?: Role;
  allowAssistant?: boolean;
  children: ReactNode;
}) {
  const { status, session, needsVerification, setView } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Read the URL here (browser-only) rather than via usePathname(): reading URL data
    // during render would force a Suspense boundary on every dynamic route (Cache Components).
    if (status === "anonymous") {
      const here = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(here)}`);
    } else if (needsVerification) {
      const here = window.location.pathname + window.location.search;
      router.replace(`/verify?next=${encodeURIComponent(here)}`);
    }
  }, [status, needsVerification, router]);

  const assistantHere = session?.view === "assistant" && role === "doctor" && allowAssistant;
  const needsSwitch = !!(session && role && session.role !== role && session.roles.includes(role));
  const assistantBlocked = session?.view === "assistant" && role === "doctor" && !allowAssistant;

  useEffect(() => {
    if (needsSwitch && role) setView(role);
  }, [needsSwitch, role, setView]);

  if (status !== "authenticated" || !session || needsVerification || needsSwitch) return <PageLoading />;

  if (assistantBlocked) {
    return (
      <Container className="py-16">
        <EmptyState
          illustration="shield"
          title="Only the doctor can open this page"
          action={
            <>
              <ButtonLink href="/doctor">Go to the appointments</ButtonLink>
              {session.roles.includes("doctor") && (
                <Button variant="secondary" onClick={() => setView("doctor")}>
                  Switch to my doctor account
                </Button>
              )}
            </>
          }
        >
          You&apos;re working as {session.assistantFor?.doctor_name ?? "a doctor"}&apos;s assistant.
        </EmptyState>
      </Container>
    );
  }

  if (role && session.role !== role && !assistantHere) {
    return (
      <Container className="py-16">
        <EmptyState
          illustration="shield"
          title={`This page is for ${role}s`}
          action={
            <>
              <ButtonLink href={dashboardPath(session.view)}>Go to my dashboard</ButtonLink>
              {role === "doctor" && (
                <ButtonLink href="/account" variant="secondary">
                  My account
                </ButtonLink>
              )}
            </>
          }
        >
          {role === "doctor"
            ? "Your account isn't a doctor account yet. You can add the doctor role from your account page."
            : `You are signed in as a ${session.role}.`}
        </EmptyState>
      </Container>
    );
  }

  return <>{children}</>;
}
