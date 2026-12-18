import { LayoutGrid, KeyRound, Building2 } from "lucide-react";
import WorkspaceLayout from "./WorkspaceLayout";

const sections = [
  { name: "Platform", links: [
    { to: "/admin/dashboard", icon: LayoutGrid, label: "Platform overview" },
    { to: "/admin/owners", icon: KeyRound, label: "Owners" },
    { to: "/admin/pgs", icon: Building2, label: "All PGs" },
  ] },
];

export default function AdminLayout() {
  return <WorkspaceLayout role="admin" title="Platform admin" sections={sections} />;
}
