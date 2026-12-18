export default function Spinner({ size = 8 }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="animate-spin border-4 border-brand-200 border-t-brand-600 rounded-full"
      style={{ width: `${size * 4}px`, height: `${size * 4}px` }}
    />
  );
}
