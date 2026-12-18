import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ClipboardList, Package, ReceiptText, Users, Check, X, Plus, RefreshCw } from "lucide-react";
import api from "../../services/api";

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const date = (value) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
const statusClass = (status) => ({ pending: "badge-yellow", approved: "badge-green", denied: "badge-red", checked_in: "badge-blue", checked_out: "badge-gray", rejected: "badge-red", paid: "badge-green" }[status] || "badge-gray");

export default function OwnerOperations({ section }) {
  const [pgs, setPGs] = useState([]);
  const [pgId, setPgId] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [roomResidents, setRoomResidents] = useState([]);
  const [issueSelection, setIssueSelection] = useState({});
  const [form, setForm] = useState({ name: "", category: "Other", quantity: "1", condition: "good", amount: "", billingMonth: String(new Date().getMonth() + 1), billingYear: String(new Date().getFullYear()), splitMode: "per_room", note: "" });

  const config = useMemo(() => ({
    visitors: { title: "Visitor management", subtitle: "Review guest requests and record gate entry and exit.", icon: Users, endpoint: "visitors" },
    requests: { title: "Tenant requests", subtitle: "Review room changes, move-out and other resident requests.", icon: ClipboardList, endpoint: "requests" },
    inventory: { title: "Shared inventory", subtitle: "Track property items, availability and issued items.", icon: Package, endpoint: "inventory" },
    utilities: { title: "Utility charges", subtitle: "Record electricity, water and other property charges.", icon: ReceiptText, endpoint: "utilities" },
  })[section], [section]);

  useEffect(() => {
    api.get("/pg/owner").then(({ data }) => {
      setPGs(data);
      if (data.length) setPgId(data[0]._id);
    }).catch(() => toast.error("Could not load properties")).finally(() => setLoading(false));
  }, []);

  const loadItems = useCallback(async () => {
    if (!pgId || !config) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/operations/${config.endpoint}/${pgId}`);
      setItems(data);
    } catch (error) {
      toast.error(error.response?.data?.message || `Could not load ${config.title.toLowerCase()}`);
    } finally { setLoading(false); }
  }, [pgId, config]);
  useEffect(() => { loadItems(); }, [loadItems]);
  useEffect(() => {
    if (section !== "inventory" || !pgId) { setRoomResidents([]); return; }
    api.get(`/rooms/${pgId}`).then(({ data }) => setRoomResidents(data.flatMap((room) => (room.residents || []).map((resident) => ({ ...resident, roomNumber: room.roomNumber }))))).catch(() => setRoomResidents([]));
  }, [section, pgId]);

  const issueItem = async (item) => {
    const selected = issueSelection[item._id] || {};
    if (!selected.residentId) { toast.error("Choose a resident first"); return; }
    try {
      await api.post(`/operations/inventory/${item._id}/issue`, { residentId: selected.residentId, quantity: Number(selected.quantity || 1) });
      toast.success("Item issued"); await loadItems();
    } catch (error) { toast.error(error.response?.data?.message || "Could not issue item"); }
  };

  const returnItem = async (item, issued) => {
    try {
      await api.post(`/operations/inventory/${item._id}/return/${issued._id}`);
      toast.success("Item returned"); await loadItems();
    } catch (error) { toast.error(error.response?.data?.message || "Could not record return"); }
  };

  const updateStatus = async (id, status, endpoint = config.endpoint) => {
    try {
      const path = endpoint === "visitors" ? `/operations/visitors/${id}` : endpoint === "requests" ? `/operations/requests/${id}/review` : `/operations/utilities/${id}`;
      const { data } = await api.put(path, { status });
      setItems((current) => current.map((item) => item._id === id ? { ...item, ...data } : item));
      toast.success("Record updated");
    } catch (error) { toast.error(error.response?.data?.message || "Update failed"); }
  };

  const createItem = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (section === "inventory") {
        await api.post(`/operations/inventory/${pgId}`, { name: form.name, category: form.category, quantity: Number(form.quantity), condition: form.condition, note: form.note });
      } else {
        await api.post(`/operations/utilities/${pgId}`, { category: form.category, amount: Number(form.amount), billingMonth: Number(form.billingMonth), billingYear: Number(form.billingYear), splitMode: form.splitMode, note: form.note });
      }
      toast.success(section === "inventory" ? "Inventory item added" : "Utility charge recorded");
      setForm((current) => ({ ...current, name: "", amount: "", note: "" }));
      await loadItems();
    } catch (error) { toast.error(error.response?.data?.message || "Could not save record"); }
    finally { setSaving(false); }
  };

  if (!config) return <div className="card p-8">This operations section is not available.</div>;
  const Icon = config.icon;

  return <div className="max-w-6xl mx-auto">
    <div className="flex flex-wrap items-start justify-between gap-4 mb-7">
      <div><p className="eyebrow mb-2">PROPERTY OPERATIONS</p><h1 className="text-3xl font-bold text-slate-900">{config.title}</h1><p className="text-sm text-slate-500 mt-2">{config.subtitle}</p></div>
      <div className="flex items-center gap-2"><select className="input min-w-48" value={pgId} onChange={(e) => setPgId(e.target.value)}>{pgs.map((pg) => <option key={pg._id} value={pg._id}>{pg.name}</option>)}</select><button className="btn-secondary" onClick={loadItems} title="Refresh"><RefreshCw size={16}/></button></div>
    </div>

    {!pgs.length && !loading ? <div className="card p-10 text-center"><Icon size={34} className="mx-auto text-slate-300 mb-3"/><h2 className="font-semibold text-slate-800">Create a property first</h2><p className="text-sm text-slate-500 mt-1 mb-5">These records are attached to a PG property.</p><Link to="/owner/add-pg" className="btn-primary">Add property</Link></div> : <>
      {(section === "inventory" || section === "utilities") && <form onSubmit={createItem} className="card p-5 mb-6">
        <div className="flex items-center gap-2 mb-4"><Plus size={18} className="text-brand-600"/><h2 className="font-semibold text-slate-800">{section === "inventory" ? "Add inventory item" : "Record a utility charge"}</h2></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {section === "inventory" ? <>
            <label className="text-xs text-slate-500">Item name<input className="input mt-1" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Room key"/></label>
            <label className="text-xs text-slate-500">Category<select className="input mt-1" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{["Furniture","Appliance","Keys","Safety","Kitchen","Cleaning","Other"].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="text-xs text-slate-500">Quantity<input className="input mt-1" type="number" min="0" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })}/></label>
            <label className="text-xs text-slate-500">Condition<select className="input mt-1" value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}><option value="new">New</option><option value="good">Good</option><option value="fair">Fair</option><option value="needs_repair">Needs repair</option></select></label>
          </> : <>
            <label className="text-xs text-slate-500">Charge type<select className="input mt-1" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{["Electricity","Water","Gas","Internet","Maintenance","Other"].map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="text-xs text-slate-500">Amount (₹)<input className="input mt-1" type="number" min="0" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}/></label>
            <label className="text-xs text-slate-500">Billing month<select className="input mt-1" value={form.billingMonth} onChange={(e) => setForm({ ...form, billingMonth: e.target.value })}>{Array.from({ length: 12 }, (_, i) => <option key={i+1} value={i+1}>{new Date(2025, i).toLocaleString("en-IN", { month: "long" })}</option>)}</select></label>
            <label className="text-xs text-slate-500">Billing year<input className="input mt-1" type="number" min="2020" value={form.billingYear} onChange={(e) => setForm({ ...form, billingYear: e.target.value })}/></label>
          </>}
        </div>
        <div className="flex flex-wrap gap-3 items-end mt-3">
          {section === "utilities" && <label className="text-xs text-slate-500">Split method<select className="input mt-1" value={form.splitMode} onChange={(e) => setForm({ ...form, splitMode: e.target.value })}><option value="per_room">Per room</option><option value="per_tenant">Per tenant</option><option value="individual">Individual resident</option></select></label>}
          <label className="text-xs text-slate-500 flex-1 min-w-48">Note<input className="input mt-1" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Optional details"/></label>
          <button disabled={saving || !pgId} className="btn-primary">{saving ? "Saving…" : "Save record"}</button>
        </div>
      </form>}

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between"><div><h2 className="font-semibold text-slate-800">{config.title}</h2><p className="text-xs text-slate-400 mt-1">{items.length} records</p></div><span className="badge-blue">{pgs.find((p) => p._id === pgId)?.name || "Selected property"}</span></div>
        {loading ? <div className="p-8 text-center text-sm text-slate-400">Loading records…</div> : items.length === 0 ? <div className="p-12 text-center"><Icon size={30} className="mx-auto text-slate-300 mb-2"/><p className="font-medium text-slate-600">Nothing here yet</p><p className="text-sm text-slate-400 mt-1">New records will appear here.</p></div> : <div className="divide-y divide-slate-100">
          {items.map((item) => <div key={item._id} className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><p className="font-medium text-slate-800">{item.name || item.title || item.category || "Visitor"}</p><span className={statusClass(item.status)}>{String(item.status || "active").replaceAll("_", " ")}</span></div>
              <p className="text-sm text-slate-500 mt-1">{section === "visitors" ? `${item.resident?.name || "Resident"} · ${item.phone || "No phone"} · ${date(item.visitAt)}` : section === "requests" ? `${item.resident?.name || "Resident"} · ${item.type?.replaceAll("_", " ") || "Request"} · ${date(item.createdAt)}` : section === "inventory" ? `${item.category} · ${item.availableQuantity} available of ${item.quantity} · ${item.condition?.replaceAll("_", " ")}` : `${item.billingMonth}/${item.billingYear} · ${item.splitMode?.replaceAll("_", " ") || "Per room"} · ${money(item.amount)}`}</p>
              {item.purpose && <p className="text-xs text-slate-400 mt-1">{item.purpose}</p>}{item.details && <p className="text-xs text-slate-400 mt-1">{item.details}</p>}{item.note && <p className="text-xs text-slate-400 mt-1">{item.note}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {section === "visitors" && item.status === "pending" && <><button className="btn-primary" onClick={() => updateStatus(item._id, "approved")}><Check size={14}/> Approve</button><button className="btn-secondary" onClick={() => updateStatus(item._id, "denied")}><X size={14}/> Deny</button></>}
              {section === "visitors" && item.status === "approved" && <button className="btn-primary" onClick={() => updateStatus(item._id, "checked_in")}>Check in</button>}
              {section === "visitors" && item.status === "checked_in" && <button className="btn-secondary" onClick={() => updateStatus(item._id, "checked_out")}>Check out</button>}
              {section === "requests" && item.status === "pending" && <><button className="btn-primary" onClick={() => updateStatus(item._id, "approved")}><Check size={14}/> Approve</button><button className="btn-secondary" onClick={() => updateStatus(item._id, "rejected")}><X size={14}/> Reject</button></>}
              {section === "utilities" && item.status === "pending" && <button className="btn-secondary" onClick={() => updateStatus(item._id, "paid")}>Mark paid</button>}
              {section === "inventory" && <div className="w-full mt-2 space-y-2">
                <div className="flex flex-wrap gap-2 items-center">
                  <select className="input text-xs max-w-xs" value={issueSelection[item._id]?.residentId || ""} onChange={(e) => setIssueSelection((current) => ({ ...current, [item._id]: { ...current[item._id], residentId: e.target.value } }))}>
                    <option value="">Select resident to issue</option>{roomResidents.map((resident) => <option key={resident._id} value={resident._id}>{resident.name} · Room {resident.roomNumber}</option>)}
                  </select>
                  <input className="input text-xs w-20" type="number" min="1" max={item.availableQuantity} value={issueSelection[item._id]?.quantity || 1} onChange={(e) => setIssueSelection((current) => ({ ...current, [item._id]: { ...current[item._id], quantity: e.target.value } }))}/>
                  <button disabled={!item.availableQuantity || !roomResidents.length} className="btn-secondary text-xs" onClick={() => issueItem(item)}>Issue item</button>
                </div>
                {(item.issuedItems || []).filter((issued) => !issued.returnedAt).map((issued) => <div key={issued._id} className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg p-2"><span>{issued.resident?.name || "Resident"} · Qty {issued.quantity}</span><button className="btn-secondary text-xs" onClick={() => returnItem(item, issued)}>Mark returned</button></div>)}
              </div>}
            </div>
          </div>)}
        </div>}
      </div>
    </>}
  </div>;
}
