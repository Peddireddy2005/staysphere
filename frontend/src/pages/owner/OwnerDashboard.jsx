import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowUpRight, BedDouble, Building2, CalendarDays, CalendarClock, CircleAlert,
  ClipboardList, IndianRupee, MapPin, Plus, ReceiptText, Users,
} from "lucide-react";
import api from "../../services/api";
import { getSession } from "../../services/authService";
import ConfirmModal from "../../components/ConfirmModal";
import { inr } from "../../utils/format";

const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

export default function OwnerDashboard({ propertiesOnly = false }) {
  const [pgs, setPGs] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const user = getSession();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [properties, summary] = await Promise.all([
        api.get("/pg/owner"),
        propertiesOnly ? null : api.get("/pg/owner/stats"),
      ]);
      setPGs(properties.data);
      setStats(summary?.data ?? null);
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  }, [propertiesOnly]);
  useEffect(() => { load(); }, [load]);

  const handleDelete = async () => {
    try {
      await api.delete(`/pg/${deletingId}`);
      await load();
      toast.success("PG deleted");
    } catch (err) { toast.error(err.response?.data?.message || "Failed to delete PG"); }
    finally { setDeletingId(null); }
  };

  const handleArchive = async (id) => {
    try {
      const { data } = await api.put(`/pg/${id}/archive`);
      setPGs((prev) => prev.map((p) => p._id === id ? { ...p, isArchived: data.isArchived } : p));
      toast.success(data.isArchived ? "PG archived" : "PG unarchived");
    } catch (err) { toast.error(err.response?.data?.message || "Failed"); }
  };

  const metrics = [
    { label: "Properties", value: stats?.totalPGs, icon: Building2, to: "/owner/properties", tone: "violet" },
    { label: "Residents", value: stats?.totalResidents, icon: Users, tone: "mint" },
    { label: "Rent records pending", value: stats?.pendingPayments, icon: CalendarClock, to: "/owner/payments", tone: "peach" },
    { label: "Open complaints", value: stats?.openComplaints, icon: CircleAlert, to: "/owner/complaints", tone: "rose" },
  ];
  const quickActions = [
    ["Visitors", "/owner/visitors", Users],
    ["Tenant requests", "/owner/requests", ClipboardList],
    ["Inventory", "/owner/inventory", BedDouble],
    ["Utility charges", "/owner/utilities", ReceiptText],
  ];
  const occupancy = Math.max(0, Math.min(100, stats?.occupancyPct ?? 0));
  const showValue = (value) => (loading || loadError || value == null ? "—" : value);

  return <div className="max-w-7xl mx-auto space-y-6">
    <section className="owner-heading">
      <div>
        <h1>{propertiesOnly ? "Properties" : "Property overview"}</h1>
        <p>{propertiesOnly ? "Manage your PGs, rooms and beds." : `Welcome back, ${user?.name?.trim().split(/\s+/)[0] || "Owner"}.`}</p>
      </div>
      <Link to="/owner/add-pg" className="btn-primary"><Plus size={18} aria-hidden="true" /> Add property</Link>
    </section>

    {loadError && (
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
        <p className="text-sm text-slate-700">Couldn’t load your property data.</p>
        <button type="button" className="btn-secondary" onClick={load}>Try again</button>
      </div>
    )}

    {!propertiesOnly && stats?.overdueCount > 0 && (
      <div className="alert-strip is-danger" role="status">
        <CircleAlert size={18} aria-hidden="true" />
        <span><strong>{stats.overdueCount} overdue rent {stats.overdueCount === 1 ? "payment" : "payments"}</strong> · {inr(stats.overdueAmount)} outstanding past due date</span>
        <Link to="/owner/payments">Review now</Link>
      </div>
    )}

    {!propertiesOnly && <>
      <div className="owner-snapshot" aria-busy={loading}>
        <section className="owner-hero">
          <div className="owner-hero-top">
            <h2><IndianRupee size={19} aria-hidden="true" /> Rent collected</h2>
            <span><CalendarDays size={14} aria-hidden="true" /> {monthLabel.format(new Date())}</span>
          </div>
          <p className="owner-collection">{showValue(inr(stats?.revenue ?? 0))}</p>
          <Link to="/owner/payments" className="owner-rent-link">View rent ledger <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </section>

        <section className="card owner-occupancy">
          <span className="feature-icon tone-mint"><BedDouble size={21} aria-hidden="true" /></span>
          <h2>Bed occupancy</h2>
          <p>{showValue(`${occupancy}%`)}</p>
          {stats && !loadError && <progress value={occupancy} max={100} aria-label="Occupied beds" />}
          <Link to="/owner/properties">View properties <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </section>
      </div>

      <section className="owner-metrics" aria-label="Portfolio totals" aria-busy={loading}>
        {metrics.map(({ label, value, icon: Icon, to, tone }) => {
          const content = <>
            <span className={`feature-icon tone-${tone}`}><Icon size={19} aria-hidden="true" /></span>
            <span><strong>{showValue(value)}</strong><span className="owner-metric-label">{label}</span></span>
            {to && <ArrowUpRight size={15} className="owner-metric-arrow" aria-hidden="true" />}
          </>;
          return to ? <Link key={label} to={to} className="card owner-metric">{content}</Link>
            : <div key={label} className="card owner-metric">{content}</div>;
        })}
      </section>

      <section>
        <h2 className="text-xl font-extrabold mb-3">Daily operations</h2>
        <div className="owner-actions">
          {quickActions.map(([label, href, Icon]) => (
            <Link key={href} to={href} className="card owner-action">
              <Icon size={19} aria-hidden="true" /><span>{label}</span><ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </>}

    {!loadError && <section aria-label="Property portfolio">
      <div className="flex items-center justify-between gap-3 mb-4">
        {!propertiesOnly && <h2 className="text-xl font-extrabold">Properties</h2>}
        {propertiesOnly && <span className="sr-only">Managed properties</span>}
        {!loading && <span className="ml-auto text-sm font-semibold text-slate-500">{pgs.length} {pgs.length === 1 ? "property" : "properties"}</span>}
      </div>
      {loading ? <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[1,2,3].map((x) => <div key={x} className="skeleton h-64"/>)}</div> : pgs.length === 0 ? <div className="card p-10 md:p-14 text-center"><Building2 size={36} className="mx-auto text-slate-300 mb-3"/><h3 className="text-lg font-semibold text-slate-800">No properties added yet</h3><p className="text-sm text-slate-500 mt-1 mb-5">Create your first PG to start managing rooms, residents and rent.</p><Link to="/owner/add-pg" className="btn-primary"><Plus size={16}/> Add your first property</Link></div> : <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {pgs.map((pg) => {
          const capacity = (pg.totalResidents || 0) + (pg.vacantBeds || 0);
          const occupiedPercent = capacity ? Math.round(((pg.totalResidents || 0) / capacity) * 100) : 0;
          return <article key={pg._id} className={`card overflow-hidden flex flex-col ${pg.isArchived ? "opacity-65" : ""}`}>
            <Link to={`/owner/pg/${pg._id}`} className="block group">
              {pg.images?.[0] ? <img src={pg.images[0].url} alt="" loading="lazy" className="w-full h-40 object-cover"/> : <div className="h-32 bg-gradient-to-br from-brand-50 to-slate-100 flex items-center justify-center"><Building2 size={36} className="text-brand-300"/></div>}
              <div className="p-4 pb-3"><div className="flex items-start justify-between gap-2"><h3 className="min-w-0 break-words font-semibold text-lg text-slate-900 group-hover:text-brand-700 transition">{pg.name}</h3>{pg.isArchived ? <span className="badge-gray">Archived</span> : <span className="badge-green">Active</span>}</div><p className="text-sm text-slate-500 mt-1 flex items-center gap-1"><MapPin size={13}/>{pg.locality ? `${pg.locality}, ` : ""}{pg.city}</p>
                <div className="grid grid-cols-3 gap-2 mt-4"><div><p className="text-xs text-slate-400">Residents</p><p className="font-semibold text-slate-800">{pg.totalResidents || 0}</p></div><div><p className="text-xs text-slate-400">Rooms</p><p className="font-semibold text-slate-800">{pg.totalRooms || 0}</p></div><div><p className="text-xs text-slate-400">Vacant beds</p><p className="font-semibold text-slate-800">{pg.vacantBeds || 0}</p></div></div>
                <div className="mt-4"><div className="flex justify-between text-xs mb-1"><span className="text-slate-500">Occupancy</span><strong className="text-slate-700">{occupiedPercent}%</strong></div><div className="h-1.5 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-brand-500 rounded-full" style={{ width: `${occupiedPercent}%` }}/></div></div>
              </div>
            </Link>
            <div className="mt-auto px-4 pb-4 flex flex-wrap gap-2"><Link to={`/owner/pg/${pg._id}/edit`} className="btn-secondary text-xs">Edit property</Link><button onClick={() => handleArchive(pg._id)} className="btn-secondary text-xs">{pg.isArchived ? "Unarchive" : "Archive"}</button><button onClick={() => setDeletingId(pg._id)} className="btn-danger text-xs">Delete</button></div>
          </article>;
        })}
      </div>}
    </section>}
    <ConfirmModal open={!!deletingId} title="Delete this property?" description="The property and its rooms will be permanently removed. A PG that still has residents can’t be deleted — vacate them first, or archive it instead." confirmLabel="Delete property" onCancel={() => setDeletingId(null)} onConfirm={handleDelete}/>
  </div>;
}
