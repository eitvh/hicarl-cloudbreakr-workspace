import { Activity, Camera, NotebookPen } from "lucide-react";
import { LoginPortal } from "./login-portal";
import "./login.css";

export default function LoginPage() {
  return (
    <LoginPortal>
      <h1>hicarl<b>.</b> <span className="collaboration">×</span> <em><span className="cloud-name">cloudbreakr</span>
        <svg viewBox="0 0 300 20" aria-hidden="true">
          <path d="M3 17 Q120 -7 297 10 M42 18 Q157 2 272 10" />
        </svg>
      </em>{" "}
        <span className="workspace-title">workspace</span>
      </h1>
      <ul className="workspace-tools" aria-label="Workspace tools">
        <li><Camera aria-hidden="true" />Instagram monitoring</li>
        <li><Activity aria-hidden="true" />Pipeline performance</li>
        <li><NotebookPen aria-hidden="true" />Team notes</li>
      </ul>
    </LoginPortal>
  );
}
