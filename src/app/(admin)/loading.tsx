export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-lg bg-[#F4F4F5]" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-[#F4F4F5]" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-[#E4E4E7] bg-white p-5"
          >
            <div className="h-4 w-24 rounded bg-[#F4F4F5]" />
            <div className="mt-4 h-8 w-16 rounded bg-[#FFF7ED]" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-[#E4E4E7] bg-white" />
    </div>
  );
}
