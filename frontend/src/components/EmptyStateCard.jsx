function EmptyStateCard({ title }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
      <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
      <p className="mt-2 text-sm">Content will be implemented in the next sprint.</p>
    </div>
  );
}

export default EmptyStateCard;