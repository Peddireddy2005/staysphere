import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, BedDouble, BellRing, Building2, CheckCircle2, ClipboardList, FileBarChart,
  KeyRound, Lock, MapPin, QrCode, Search, ShieldCheck, Users, Wallet,
} from "lucide-react";
import Brand from "../components/Brand";

const stats = [
  { value: "2 ways", label: "to collect rent — UPI proof or cash" },
  { value: "Bed-level", label: "occupancy, rent and deposits" },
  { value: "AES-256", label: "encrypted resident ID proofs" },
  { value: "1 click", label: "PDF receipts and Excel reports" },
];

const features = [
  { icon: BedDouble, title: "Rooms, beds & residents", description: "Track every bed, set per-bed rent, allocate residents and handle vacate notices with a 30-day rule.", tone: "violet" },
  { icon: QrCode, title: "QR & code invites", description: "Generate a join link per room. Residents scan, finish their profile, and get allocated automatically.", tone: "peach" },
  { icon: Wallet, title: "Rent ledger & receipts", description: "Auto-generated monthly rent, partial payments, overdue reminders and branded PDF receipts.", tone: "mint" },
  { icon: ClipboardList, title: "Complaints & requests", description: "Residents raise issues with photos; owners assign staff and track them to resolution.", tone: "rose" },
  { icon: BellRing, title: "Notices & notifications", description: "Broadcast announcements and get in-app alerts for payments, visitors and requests.", tone: "violet" },
  { icon: FileBarChart, title: "Reports & audit trail", description: "Monthly revenue, occupancy and expense reports, plus an activity log for every change.", tone: "peach" },
];

const steps = [
  { title: "Add your property", text: "Create a PG, add rooms and beds, set rent and deposit per bed." },
  { title: "Invite residents", text: "Share a QR code or short code. Residents join and rent is charged — prorated if mid-month." },
  { title: "Run it from one dashboard", text: "Approve payments, resolve complaints, post notices and export reports." },
];

const owners = ["Occupancy and revenue at a glance", "UPI / cash approval queue", "Staff, expenses and inventory", "Visitor approvals and utility charges"];
const residents = ["See rent due, pay online and download receipts", "Raise complaints with photos", "Request visitors and services", "Give 30-day vacate notice in-app"];

export default function Home() {
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  function handleSearch(event) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/pgs?${new URLSearchParams({ search: query })}` : "/pgs");
  }

  return (
    <div className="landing">
      <section className="landing-hero landing-width relative">
        <div className="landing-hero-bg" aria-hidden="true" />
        <div className="landing-copy">
          <p className="landing-kicker"><Building2 size={15} /> PG &amp; hostel management platform</p>
          <h1>Manage your PG.<br /><em>Make it feel like home.</em></h1>
          <p className="landing-lede">Rooms, rent, complaints and residents — one workspace for owners, one simple app for the people who live there.</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/signup" className="btn-primary">Get started free <ArrowUpRight size={17} /></Link>
            <Link to="/pgs" className="btn-secondary">Browse PGs <ArrowRight size={16} /></Link>
          </div>
        </div>
        <div className="landing-preview">
          <div className="preview-window">
            <div className="preview-title">
              <Brand />
              <span>Dashboard preview</span>
            </div>
            <div className="preview-rent">
              <span><Wallet size={17} aria-hidden="true" /> Rent collected · sample data</span>
              <strong>&#8377;1,24,500</strong>
            </div>
            <div className="preview-metrics">
              <div><BedDouble size={19} aria-hidden="true" /><strong>82%</strong><span>Bed occupancy</span></div>
              <div><Users size={19} aria-hidden="true" /><strong>48</strong><span>Residents</span></div>
            </div>
          </div>
          <form className="landing-search" onSubmit={handleSearch} role="search" aria-label="Find a PG">
            <MapPin size={21} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <label htmlFor="home-location">Find a place to stay</label>
              <input id="home-location" placeholder="City or locality" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <button type="submit" className="btn-primary"><Search size={17} aria-hidden="true" /><span>Search</span></button>
          </form>
        </div>
      </section>

      <div className="landing-width landing-stats">
        {stats.map(({ value, label }) => (
          <div className="landing-stat" key={value}><strong>{value}</strong><span>{label}</span></div>
        ))}
      </div>

      <section className="landing-features landing-section" id="features">
        <div className="landing-width">
          <header>
            <p className="eyebrow mb-2">Features</p>
            <h2>Everything a PG needs, in one place</h2>
            <p>Built around how paying-guest accommodation actually runs — beds, not just rooms; partial rent, not just paid or unpaid.</p>
          </header>
          <div className="landing-feature-grid is-six">
            {features.map(({ icon: Icon, title, description, tone }) => (
              <article className="landing-feature" key={title}>
                <span className={`feature-icon tone-${tone}`}><Icon size={22} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-width">
          <header>
            <p className="eyebrow mb-2">How it works</p>
            <h2>Up and running in three steps</h2>
          </header>
          <div className="landing-steps">
            {steps.map(({ title, text }) => (
              <div className="landing-step" key={title}><h3>{title}</h3><p>{text}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-section pt-0">
        <div className="landing-width landing-split">
          <div className="landing-panel is-dark">
            <h3>For owners</h3>
            <ul>{owners.map((t) => <li key={t}><CheckCircle2 size={17} />{t}</li>)}</ul>
          </div>
          <div className="landing-panel">
            <h3>For residents</h3>
            <ul>{residents.map((t) => <li key={t}><CheckCircle2 size={17} />{t}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="landing-width">
        <div className="landing-cta">
          <ShieldCheck size={30} className="mx-auto mb-3 text-violet-200" aria-hidden="true" />
          <h2>Ready to simplify your PG?</h2>
          <p>Create a free account, add your first property and invite residents in minutes.</p>
          <Link to="/signup" className="btn-primary">Create your account <ArrowUpRight size={17} /></Link>
        </div>
      </section>

      <section className="landing-width landing-resident pt-0">
        <span className="feature-icon tone-violet"><KeyRound size={23} aria-hidden="true" /></span>
        <div><h2>Already staying at a PG?</h2><p>Sign in to check rent, raise a complaint or read property notices.</p></div>
        <Link to="/login" className="btn-secondary">Resident sign-in <ArrowRight size={17} /></Link>
      </section>

      <footer className="landing-footer">
        <div className="landing-width flex flex-wrap items-center justify-between gap-4">
          <Link to="/"><Brand /></Link>
          <p className="flex items-center gap-1.5"><Lock size={13} aria-hidden="true" /> Your data is encrypted in transit and ID proofs at rest · © {new Date().getFullYear()} StaySphere</p>
        </div>
      </footer>
    </div>
  );
}
