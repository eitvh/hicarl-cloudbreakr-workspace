import {ThemeIcon} from "@/components/layout/theme-icon";
import {Suspense} from "react";
import {SessionWorkspace} from "@/components/layout/session-workspace";
import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/ubuntu/latin-400.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./globals.css";
import "./workspace.css";
import {WorkspaceShell} from "@/components/layout/workspace-shell";
import "./dashboard.css";
import "./surface-motion.css";
import "./workspace-theme.css";

export const metadata: Metadata = {
  icons: { icon: "/brand/hicarl.svg?v=2" },
  title: {default:"Cloudbreakr Workspace",template:"%s | Cloudbreakr Workspace"},
  description: "Work tools for pipeline monitoring, influencer discovery, and post search.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="dark h-full antialiased"
    >
      <head><script dangerouslySetInnerHTML={{__html: "(function(){try{var dark=localStorage.getItem('monitor-theme')!=='light';document.documentElement.classList.toggle('dark',dark);}catch{}})();"}}/></head>
      <body className="min-h-full flex flex-col"><ThemeIcon/><Suspense fallback={<WorkspaceShell username="">{children}</WorkspaceShell>}><SessionWorkspace>{children}</SessionWorkspace></Suspense></body>
    </html>
  );
}
