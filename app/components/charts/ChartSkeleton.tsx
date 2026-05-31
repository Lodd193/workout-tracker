export default function ChartSkeleton() {
  return (
    <div className="bg-[#111111] border border-[#222222] rounded-2xl p-6 animate-pulse">
      <div className="h-6 bg-[#1A1A1A] rounded w-1/3 mb-4" />
      <div className="h-4 bg-[#1A1A1A] rounded w-1/2 mb-6" />
      <div className="h-64 bg-[#1A1A1A] rounded" />
    </div>
  )
}
