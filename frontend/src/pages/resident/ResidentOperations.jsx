import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ClipboardList, Plus, Users } from "lucide-react";
import api from "../../services/api";

const formatDate = (value) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
const badge = (status) => ({ pending: "badge-yellow", approved: "badge-green", denied: "badge-red", checked_in: "badge-blue", checked_out: "badge-gray", rejected: "badge-red" }[status] || "badge-gray");

export default function ResidentOperations() {
  const [tab, setTab] = useState("visitors");
  const [visitors, setVisitors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [visitor, setVisitor] = useState({ name: "", phone: "", purpose: "Personal visit", visitAt: "" });
  const [request, setRequest] = useState({ type: "other", title: "", details: "" });

  const load = async () => {
    setLoading(true);
    try {
      const [v, r] = await Promise.all([api.get("/operations/visitors"), api.get("/operations/requests")]);
      setVisitors(v.data); setRequests(r.data);
    } catch (error) { toast.error(error.response?.data?.message || "Could not load your requests"); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const submit = async (event) => {
    event.preventDefault(); setSaving(true);
    try {
      if (tab === "visitors") {
        await api.post("/operations/visitors", { ...visitor, visitAt: new Date(visitor.visitAt).toISOString() });
        setVisitor({ name: "", phone: "", purpose: "Personal visit", visitAt: "" });
        toast.success("Visitor request sent to the property manager");
      } else {
        await api.post("/operations/requests", request);
        setRequest({ type: "other", title: "", details: "" });
        toast.success("Request submitted");
      }
      await load();
    } catch (error) { toast.error(error.response?.data?.message || "Could not submit"); }
    finally { setSaving(false); }
  };

  const items = tab === "visitors" ? visitors : requests;
  return <div className="max-w-4xl mx-auto">
    <div className="mb-7"><p className="eyebrow mb-2">RESIDENT SERVICES</p><h1 className="text-3xl font-bold text-slate-900">Visitors & requests</h1><p className="text-sm text-slate-500 mt-2">Register guests and send property requests to your manager.</p></div>
    <div className="flex gap-2 mb-5"><button onClick={() => setTab("visitors")} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${tab === "visitors" ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600"}`}><Users size={16}/> Visitors</button><button onClick={() => setTab("requests")} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${tab === "requests" ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600"}`}><ClipboardList size={16}/> Requests</button></div>
    <form onSubmit={submit} className="card p-5 mb-6">
      <div className="flex items-center gap-2 mb-4"><Plus size={18} className="text-brand-600"/><h2 className="font-semibold text-slate-800">{tab === "visitors" ? "Register a visitor" : "Create a request"}</h2></div>
      {tab === "visitors" ? <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs text-slate-500">Visitor name<input className="input mt-1" required value={visitor.name} onChange={(e) => setVisitor({ ...visitor, name: e.target.value })}/></label>
        <label className="text-xs text-slate-500">Phone number<input className="input mt-1" value={visitor.phone} onChange={(e) => setVisitor({ ...visitor, phone: e.target.value })}/></label>
        <label className="text-xs text-slate-500">Visit date & time<input className="input mt-1" type="datetime-local" required min={new Date().toISOString().slice(0,16)} value={visitor.visitAt} onChange={(e) => setVisitor({ ...visitor, visitAt: e.target.value })}/></label>
        <label className="text-xs text-slate-500">Purpose<input className="input mt-1" value={visitor.purpose} onChange={(e) => setVisitor({ ...visitor, purpose: e.target.value })}/></label>
      </div> : <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs text-slate-500">Request type<select className="input mt-1" value={request.type} onChange={(e) => setRequest({ ...request, type: e.target.value })}><option value="room_change">Room change</option><option value="move_out">Move out</option><option value="deposit_refund">Deposit refund</option><option value="payment_review">Payment review</option><option value="other">Other</option></select></label>
        <label className="text-xs text-slate-500">Subject<input className="input mt-1" required value={request.title} onChange={(e) => setRequest({ ...request, title: e.target.value })} placeholder="Briefly describe your request"/></label>
        <label className="text-xs text-slate-500 sm:col-span-2">Details<textarea className="input mt-1 min-h-24" value={request.details} onChange={(e) => setRequest({ ...request, details: e.target.value })}/></label>
      </div>}
      <button disabled={saving} className="btn-primary mt-4">{saving ? "Submitting…" : "Submit"}</button>
    </form>
    <div className="card overflow-hidden"><div className="p-4 border-b border-slate-100"><h2 className="font-semibold text-slate-800">Your {tab === "visitors" ? "visitors" : "requests"}</h2></div>
      {loading ? <p className="p-8 text-center text-sm text-slate-400">Loading…</p> : items.length === 0 ? <div className="p-10 text-center text-sm text-slate-400">No records yet.</div> : <div className="divide-y divide-slate-100">{items.map((item) => <div key={item._id} className="p-4 flex flex-wrap justify-between gap-3"><div><p className="font-medium text-slate-800">{item.name || item.title}</p><p className="text-sm text-slate-500 mt-1">{tab === "visitors" ? `${item.purpose || "Visit"} · ${formatDate(item.visitAt)}` : `${item.type?.replaceAll("_", " ")} · ${formatDate(item.createdAt)}`}</p>{item.reviewNote && <p className="text-xs text-slate-400 mt-1">Manager note: {item.reviewNote}</p>}</div><span className={badge(item.status)}>{String(item.status).replaceAll("_", " ")}</span></div>)}</div>}
    </div>
  </div>;
}
