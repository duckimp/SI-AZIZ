'use client'

import { useMemo, useState } from 'react'
import { CustomHoliday, HolidayInfo, SchoolSettings } from '@/lib/types'
import { getHolidayInfo } from '@/lib/holidays'
import { setCustomHoliday } from '@/app/actions/admin'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CalendarOff, ChevronLeft, ChevronRight, Loader2, CalendarCheck2 } from 'lucide-react'
import { toast } from 'sonner'

interface Props {
  initialSettings: SchoolSettings | null
  today: string
}

const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

export default function KalenderLiburPage({ initialSettings, today }: Props) {
  const [todayYear, todayMonth] = today.split('-').map(Number)
  const [year, setYear] = useState(todayYear)
  const [month, setMonth] = useState(todayMonth) // 1..12
  const [customHolidays, setCustomHolidays] = useState<CustomHoliday[]>(
    Array.isArray(initialSettings?.custom_holidays) ? initialSettings.custom_holidays : []
  )

  // Modal state
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [selectedInfo, setSelectedInfo] = useState<HolidayInfo | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const mergedSettings = useMemo(
    () =>
      initialSettings
        ? { ...initialSettings, custom_holidays: customHolidays }
        : { jadwal_harian: null, custom_holidays: customHolidays },
    [initialSettings, customHolidays]
  )

  const monthTitle = useMemo(() => {
    const d = new Date(year, month - 1, 1)
    return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  }, [year, month])

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay() // 0..6 (Sun..Sat)
    const daysInMonth = new Date(year, month, 0).getDate()
    const cells: Array<{ dateStr: string; day: number; info: HolidayInfo } | null> = []

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null)
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const info = getHolidayInfo(dateStr, mergedSettings)
      cells.push({ dateStr, day, info })
    }

    return cells
  }, [year, month, mergedSettings])

  const monthHolidays = useMemo(() => {
    return calendarCells
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.info.isHoliday && c.info.source !== 'jadwal'))
  }, [calendarCells])

  const goToPrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1)
      setMonth(12)
    } else {
      setMonth((m) => m - 1)
    }
  }

  const goToNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1)
      setMonth(1)
    } else {
      setMonth((m) => m + 1)
    }
  }

  const goToToday = () => {
    setYear(todayYear)
    setMonth(todayMonth)
  }

  const openDateModal = (dateStr: string, info: HolidayInfo) => {
    setSelectedDate(dateStr)
    setSelectedInfo(info)
    const existingCustom = customHolidays.find((c) => c.date === dateStr)
    setReasonInput(existingCustom?.reason || '')
  }

  const handleSaveHoliday = async (markAsHoliday: boolean) => {
    if (!selectedDate) return
    setIsSaving(true)
    try {
      const reason = reasonInput.trim() || 'Hari Libur Sekolah'
      const res = await setCustomHoliday(selectedDate, markAsHoliday, reason)
      if (res.success) {
        setCustomHolidays((prev) => {
          const filtered = prev.filter((item) => item.date !== selectedDate)
          return markAsHoliday ? [...filtered, { date: selectedDate, reason }] : filtered
        })
        toast.success(
          markAsHoliday
            ? `Tanggal ${selectedDate} ditandai libur`
            : `Libur khusus tanggal ${selectedDate} dibatalkan`
        )
        setSelectedDate(null)
      } else {
        toast.error(res.error || 'Gagal menyimpan perubahan libur')
      }
    } catch {
      toast.error('Terjadi kesalahan saat menyimpan')
    } finally {
      setIsSaving(false)
    }
  }

  const getCellStyle = (info: HolidayInfo, isToday: boolean) => {
    const ring = isToday ? 'ring-2 ring-emerald-600 ring-offset-1' : ''
    if (info.source === 'custom') {
      return `bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-950 ${ring}`
    }
    if (info.source === 'national') {
      return `bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-950 ${ring}`
    }
    if (info.source === 'jadwal') {
      return `bg-gray-100 hover:bg-gray-200/70 border-gray-200 text-gray-600 ${ring}`
    }
    return `bg-white hover:bg-emerald-50/60 border-gray-200 text-gray-900 ${ring}`
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900">Kalender Hari Libur</h2>
          <p className="text-sm text-gray-500 mt-1">
            Klik tanggal mana saja untuk menandai atau membatalkan libur khusus sekolah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={goToPrevMonth} className="rounded-xl">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="min-w-[150px] text-center font-bold text-sm text-gray-800 capitalize">
            {monthTitle}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={goToNextMonth} className="rounded-xl">
            <ChevronRight className="w-4 h-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={goToToday} className="rounded-xl ml-1">
            Hari Ini
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-2 h-2 rounded-full bg-rose-500" /> Libur Nasional
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
          <span className="w-2 h-2 rounded-full bg-amber-500" /> Libur Khusus Sekolah (Admin)
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
          <span className="w-2 h-2 rounded-full bg-gray-400" /> Libur Mingguan
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-gray-700 border border-gray-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500" /> Hari Masuk
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-6">
        <div className="grid grid-cols-7 gap-2 mb-2">
          {DAY_HEADERS.map((day, idx) => (
            <div
              key={day}
              className={`text-center text-xs font-bold py-1.5 ${
                idx === 0 ? 'text-rose-600' : 'text-gray-500'
              }`}
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-20 sm:h-24 rounded-xl bg-gray-50/40" />
            }

            const isToday = cell.dateStr === today
            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => openDateModal(cell.dateStr, cell.info)}
                className={`h-20 sm:h-24 rounded-xl border p-2 flex flex-col justify-between text-left transition-all cursor-pointer ${getCellStyle(
                  cell.info,
                  isToday
                )}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs sm:text-sm font-black">{cell.day}</span>
                  {isToday && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                      Hari Ini
                    </span>
                  )}
                </div>

                {cell.info.isHoliday && (
                  <p className="text-[10px] sm:text-[11px] font-semibold leading-tight line-clamp-2">
                    {cell.info.reason}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Summary List for Selected Month */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-3">
        <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
          <CalendarOff className="w-4 h-4 text-amber-600" />
          Daftar Libur Nasional &amp; Khusus Bulan Ini ({monthHolidays.length})
        </h3>
        {monthHolidays.length === 0 ? (
          <p className="text-xs text-gray-500">
            Tidak ada libur nasional atau libur khusus sekolah pada bulan ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {monthHolidays.map((item) => (
              <button
                key={item.dateStr}
                type="button"
                onClick={() => openDateModal(item.dateStr, item.info)}
                className="p-3 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-gray-100/80 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900">
                    {new Date(`${item.dateStr}T00:00:00`).toLocaleDateString('id-ID', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                  <p className="text-xs text-gray-600 truncate">{item.info.reason}</p>
                </div>
                <Badge
                  className={
                    item.info.source === 'custom'
                      ? 'bg-amber-100 text-amber-800 border-amber-200 shrink-0'
                      : 'bg-rose-100 text-rose-700 border-rose-200 shrink-0'
                  }
                >
                  {item.info.source === 'custom' ? 'Khusus' : 'Nasional'}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Modal Edit Tanggal */}
      {selectedDate && selectedInfo && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-emerald-800 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">
                  {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('id-ID', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </h3>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Status saat ini:{' '}
                  {selectedInfo.isHoliday
                    ? `${selectedInfo.reason} (${selectedInfo.source})`
                    : 'Hari Masuk Aktif'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-emerald-200 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              {selectedInfo.source === 'national' && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">
                  Tanggal ini terdeteksi otomatis sebagai <strong>Libur Nasional ({selectedInfo.reason})</strong>. Anda tetap bisa menambahkan catatan libur khusus sekolah jika diperlukan.
                </div>
              )}

              {selectedInfo.source === 'jadwal' && (
                <div className="bg-gray-100 border border-gray-200 rounded-xl p-3 text-xs text-gray-700">
                  Tanggal ini termasuk <strong>Libur Mingguan</strong> sesuai pengaturan di menu Kelola QR Code / Jadwal.
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1.5">
                  Keterangan Libur Khusus Sekolah
                </label>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="Contoh: Libur Kegiatan / Cuti Bersama / Rapat"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedDate(null)}
                  disabled={isSaving}
                >
                  Tutup
                </Button>

                {selectedInfo.source === 'custom' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleSaveHoliday(false)}
                    disabled={isSaving}
                    className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <CalendarCheck2 className="w-4 h-4 mr-1.5" />}
                    Batalkan Libur Khusus
                  </Button>
                )}

                <Button
                  type="button"
                  onClick={() => handleSaveHoliday(true)}
                  disabled={isSaving}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <CalendarOff className="w-4 h-4 mr-1.5" />}
                  {selectedInfo.source === 'custom' ? 'Update Keterangan' : 'Jadikan Hari Libur'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
