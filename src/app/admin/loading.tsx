export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header / Summary cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-3"
          >
            <div className="h-3.5 w-24 bg-gray-200 rounded" />
            <div className="h-8 w-16 bg-gray-200 rounded" />
            <div className="h-3 w-32 bg-gray-100 rounded" />
          </div>
        ))}
      </div>

      {/* Main table / content card skeleton */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-48 bg-gray-200 rounded" />
          <div className="h-9 w-36 bg-gray-200 rounded-xl" />
        </div>
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="h-11 w-full bg-gray-100 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  )
}
