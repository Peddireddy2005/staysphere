import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../../services/api";

const deriveRoomType = (capacity) => {
  const n = Number(capacity);
  if (n === 1) return "Single";
  if (n === 2) return "Double";
  if (n === 3) return "Triple";
  return "Dormitory";
};

export default function EditRoom() {
  const { pgId, roomId } = useParams();
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get(`/rooms/${pgId}`).then(({ data }) => {
      const room = data.find((r) => r._id === roomId);
      if (room) {
        setForm({
          roomNumber: room.roomNumber, capacity: room.capacity, rent: room.rent,
          depositAmount: room.depositAmount || 0,
          floor: room.floor || "", status: room.status || "available",
          occupancy: room.occupancy,
        });
      }
    });
  }, [pgId, roomId]);

  const changeCapacity = (value) => {
    const capacity = Math.max(1, Number(value) || 1);
    setForm((current) => ({
      ...current, capacity: value,
      beds: Array.from({ length: capacity }, (_, index) => current.beds?.[index] || ({ bedNumber: String(index + 1), rent: current.rent, depositAmount: current.depositAmount })),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await api.put(`/rooms/${roomId}`, { ...form, type: deriveRoomType(form.capacity) });
      toast.success("Room updated");
      navigate(`/owner/pg/${pgId}`);
    } catch (err) {
      const message = err.response?.data?.message || "Failed to update room";
      setError(message);
      toast.error(message);
    } finally { setLoading(false); }
  };

  if (!form) return <div className="flex items-center justify-center h-64"><div className="animate-spin w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full" /></div>;

  return (
    <div className="max-w-lg">
      <div className="flex items-center gap-3 mb-8">
        <Link to={`/owner/pg/${pgId}`} className="text-slate-400 hover:text-slate-600 text-sm">← Back</Link>
        <h1 className="font-heading text-2xl font-bold text-slate-900">Edit Room</h1>
      </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-5">{error}</div>}
      <form onSubmit={submit} className="card p-6 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Room Number *</label>
            <input className="input" required value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} />
          </div>
          <div>
            <label className="label">Floor</label>
            <input className="input" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Capacity *</label>
            <input className="input" type="number" required min={form.occupancy || 1} value={form.capacity} onChange={(e) => changeCapacity(e.target.value)} />
            {form.occupancy > 0 && <p className="text-xs text-slate-400 mt-1">Can't go below {form.occupancy} (current occupancy)</p>}
            {form.capacity && <p className="text-xs text-slate-400 mt-1">Will be listed as: {deriveRoomType(form.capacity)}</p>}
          </div>
          <div>
            <label className="label">Default Monthly Rent (₹) *</label>
            <input className="input" type="number" required min={0} value={form.rent} onChange={(e) => setForm({ ...form, rent: e.target.value })} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-100 p-4 space-y-3">
          <div><h2 className="font-semibold text-slate-800 text-sm">Bed-wise pricing</h2><p className="text-xs text-slate-400 mt-1">Set a different monthly rent or deposit for each bed. Existing residents keep their current payment records.</p></div>
          <div className="space-y-2">{(form.beds || []).map((bed, index) => <div key={bed.bedNumber} className="grid grid-cols-[0.6fr_1fr_1fr] gap-2 items-end"><div className="text-sm font-medium text-slate-600 pb-2">Bed {bed.bedNumber}</div><label className="text-xs text-slate-500">Rent (₹)<input className="input mt-1" type="number" min="0" value={bed.rent} onChange={(e) => setForm((current) => ({ ...current, beds: current.beds.map((item, i) => i === index ? { ...item, rent: e.target.value } : item) }))}/></label><label className="text-xs text-slate-500">Deposit (₹)<input className="input mt-1" type="number" min="0" value={bed.depositAmount} onChange={(e) => setForm((current) => ({ ...current, beds: current.beds.map((item, i) => i === index ? { ...item, depositAmount: e.target.value } : item) }))}/></label></div>)}</div>
        </div>
        <div>
          <label className="label">Security Deposit (₹) <span className="text-slate-400 normal-case font-normal">(default for newly created beds)</span></label>
          <input className="input" type="number" min={0} value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: e.target.value })} />
        </div>
        <button disabled={loading} className="btn-primary w-full justify-center">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}