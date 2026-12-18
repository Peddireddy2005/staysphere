import { LayoutGrid, Home, QrCode, Wallet, Flag, Megaphone, CircleUser, Users } from "lucide-react";
import WorkspaceLayout from "./WorkspaceLayout";

const sections = [
  { name: "My stay", links: [
    { to: "/resident/dashboard", icon: LayoutGrid, label: "Overview" },
    { to: "/resident/room", icon: Home, label: "My room" },
    { to: "/resident/payments", icon: Wallet, label: "Payments" },
    { to: "/resident/join", icon: QrCode, label: "Join a PG" },
  ] },
  { name: "Services", links: [
    { to: "/resident/complaints", icon: Flag, label: "Complaints" },
    { to: "/resident/services", icon: Users, label: "Visitors & requests" },
    { to: "/resident/announcements", icon: Megaphone, label: "Announcements" },
    { to: "/resident/profile", icon: CircleUser, label: "My profile" },
  ] },
];

export default function ResidentLayout() {
  return <WorkspaceLayout role="resident" title="Resident workspace" sections={sections} shortcuts={sections[0].links.slice(0, 3)} />;
}
