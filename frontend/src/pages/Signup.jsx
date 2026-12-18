import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { KeyRound, Home, Loader2 } from "lucide-react";
import api from "../services/api";
import { saveSession } from "../services/authService";
import { homeFor } from "../utils/routes";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";

const ROLES = [
  { value: "resident", label: "Resident", hint: "I live in a PG", icon: Home },
  { value: "owner", label: "Owner", hint: "I manage PGs", icon: KeyRound },
];

export default function Signup() {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "resident" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/signup", form);
      saveSession(data);
      toast.success("Welcome to StaySphere!");
      navigate(homeFor(data.role));
    } catch (err) {
      const message = err.response?.data?.message || "Signup failed";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free to start — takes under a minute."
      footer={<>Already have an account? <Link to="/login">Sign in</Link></>}
    >
      {error && <div className="auth-error" role="alert">{error}</div>}

      <fieldset className="mb-4">
        <legend className="label">I am a</legend>
        <div className="grid grid-cols-2 gap-3">
          {ROLES.map(({ value, label, hint, icon: Icon }) => (
            <button key={value} type="button" aria-pressed={form.role === value}
              onClick={() => setForm({ ...form, role: value })}
              className={`role-tile ${form.role === value ? "is-selected" : ""}`}>
              <Icon size={20} /><strong>{label}</strong><span>{hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="su-name">Full name</label>
          <input id="su-name" className="input" placeholder="Ravi Kumar" required autoComplete="name"
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="su-email">Email</label>
          <input id="su-email" className="input" type="email" placeholder="you@email.com" required autoComplete="email"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="su-password">Password</label>
          <PasswordInput id="su-password" placeholder="At least 6 characters" required minLength={6} autoComplete="new-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button disabled={loading} className="btn-primary w-full justify-center">
          {loading && <Loader2 size={16} className="animate-spin" />} {loading ? "Creating…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
