import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-4">
      <div className="text-center">
        <span className="feature-icon tone-violet mx-auto mb-4"><Compass size={22} /></span>
        <p className="eyebrow mb-2">Error 404</p>
        <h1 className="text-3xl font-extrabold text-slate-900 mb-2">This page took a wrong turn</h1>
        <p className="text-slate-500 mb-6 max-w-sm mx-auto">The page you’re looking for doesn’t exist or has moved.</p>
        <div className="flex justify-center gap-3">
          <Link to="/" className="btn-primary">Back to home</Link>
          <Link to="/pgs" className="btn-secondary">Browse PGs</Link>
        </div>
      </div>
    </div>
  );
}
