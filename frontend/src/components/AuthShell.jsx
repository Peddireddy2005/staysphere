import { Link } from "react-router-dom";
import { BedDouble, ShieldCheck, Wallet } from "lucide-react";
import Brand from "./Brand";

const points = [
  { icon: BedDouble, text: "Bed-level occupancy, QR invites and instant room allocation" },
  { icon: Wallet, text: "Rent ledger with UPI proof review and PDF receipts" },
  { icon: ShieldCheck, text: "Encrypted ID proofs, rotating refresh tokens, full audit trail" },
];

/** Split-screen frame shared by every auth page: brand panel + form panel. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-shell">
      <aside className="auth-aside" aria-hidden="true">
        <Link to="/" className="auth-aside-brand"><Brand /></Link>
        <div>
          <h2>Run your PG like a pro.<br />Live like it’s home.</h2>
          <ul>
            {points.map(({ icon: Icon, text }) => (
              <li key={text}><span><Icon size={18} /></span>{text}</li>
            ))}
          </ul>
        </div>
        <p>© {new Date().getFullYear()} StaySphere</p>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="auth-mobile-brand"><Brand /></Link>
          <h1>{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
          {footer && <p className="auth-footer">{footer}</p>}
        </div>
      </main>
    </div>
  );
}
