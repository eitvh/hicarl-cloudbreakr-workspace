"use client";

import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { ReactNode } from "react";
import { WorkspaceMenuButton } from "./workspace-shell";
import { WorkspaceBrand } from "./workspace-brand";
import { AppearanceControl } from "./appearance-control";

export function WorkspaceHeader({ children, section }: {
  children: ReactNode;
  section?: "docs" | "monitoring";
}) {
  return (
    <div className="dash-header">
      {section ? <WorkspaceBrand /> : (
        <div className="workspace-identity">
          <span className="cloudbreakr-symbol" aria-hidden="true">
            <Image src="/brand/cloudbreakr-symbol.png" alt="" width={192} height={192} priority />
          </span>
          <strong className="cloudbreakr-title">Cloudbreakr</strong>
        </div>
      )}
      <div className="workspace-header-actions">
        {children}
        {section === "monitoring" && (
          <Link className="guide-link" href="/documentation" aria-label="Documentation">
            <BookOpen size={16} /><span>Docs</span>
          </Link>
        )}
        {section && <AppearanceControl compact />}
        <WorkspaceMenuButton />
      </div>
    </div>
  );
}
