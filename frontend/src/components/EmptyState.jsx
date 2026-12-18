import { Inbox } from "lucide-react";

export default function EmptyState({ icon: Icon = Inbox, title, subtitle, action }) {
  // `icon` used to be an emoji string; keep accepting one so existing call
  // sites keep working while new ones pass a lucide component.
  const isText = typeof Icon === "string";
  return (
    <div className="card empty-state">
      <span className="empty-icon">{isText ? <span aria-hidden="true">{Icon}</span> : <Icon size={26} aria-hidden="true" />}</span>
      <p className="empty-title">{title}</p>
      {subtitle && <p className="empty-sub">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
