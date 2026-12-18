import { LayoutGrid, Building2, Wallet, Flag, Megaphone, Users, UserX, Receipt, FileBarChart, History, Settings, UserRoundCheck, Package, ClipboardList, Zap } from "lucide-react";
import WorkspaceLayout from "./WorkspaceLayout";

const sections = [
  { name: "Workspace", links: [
    { to: "/owner/dashboard", icon: LayoutGrid, label: "Overview" },
    { to: "/owner/properties", icon: Building2, label: "Properties" },
    { to: "/owner/payments", icon: Wallet, label: "Rent & payments" },
    { to: "/owner/complaints", icon: Flag, label: "Complaints" },
    { to: "/owner/announcements", icon: Megaphone, label: "Announcements" },
  ] },
  { name: "Operations", links: [
    { to: "/owner/visitors", icon: UserRoundCheck, label: "Visitors" },
    { to: "/owner/requests", icon: ClipboardList, label: "Tenant requests" },
    { to: "/owner/inventory", icon: Package, label: "Inventory" },
    { to: "/owner/utilities", icon: Zap, label: "Utility charges" },
    { to: "/owner/staff", icon: Users, label: "Staff" },
    { to: "/owner/vacated", icon: UserX, label: "Vacated residents" },
  ] },
  { name: "Management", links: [
    { to: "/owner/expenses", icon: Receipt, label: "Expenses" },
    { to: "/owner/reports", icon: FileBarChart, label: "Reports" },
    { to: "/owner/activity-logs", icon: History, label: "Activity logs" },
    { to: "/owner/settings", icon: Settings, label: "Settings" },
  ] },
];

const shortcuts = [...sections[0].links.slice(0, 2), { ...sections[0].links[2], label: "Rent" }];

export default function OwnerLayout() {
  return <WorkspaceLayout role="owner" title="Owner workspace" sections={sections} shortcuts={shortcuts} />;
}
