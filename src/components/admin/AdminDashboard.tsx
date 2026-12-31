'use client'

import { useState } from 'react'
import { DashboardStats, HolidayInfo, Profile } from '@/lib/types'
import { setCustomHoliday } from '@/app/actions/admin'
import { formatTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar, Plus, Loader2, CalendarDays, AlertCircle, CheckCircle, Users, CheckCircle2, Clock, XCircle, UserX, TrendingUp, CalendarOff } from 'lucide-react'
import { toast } from 'sonner'

interface AttendanceItem {
  profile: Pick<Profile, 'id' | 'nama' | 'nip'>
  attendance: {
    waktu_masuk?: string
    waktu_pulang?: string
    status_masuk?: string
    status_kehadiran?: string
    keterangan?: string
  } | null
}

interface Props {
  stats: DashboardStats
  attendanceList: AttendanceItem[]
  today: string
  initialHolidayInfo?: HolidayInfo
}

export default function AdminDashboard({ stats, attendanceList, today, initialHolidayInfo }: Props) {
  const [selectedDate, setSelectedDate] = useState(today)
  const [isGenerating, setIsGenerating] = useState(false)
  const [holidayInfo, setHolidayInfo] = useState<HolidayInfo>(
    initialHolidayInfo ?? { isHoliday: false, reason: null, source: null }
  )
  const [showHolidayModal, setShowHolidayModal] = useState(false)
  const [holidayReason, setHolidayReason] = useState('')
  const [isSavingHoliday, setIsSavingHoliday] = useState(false)

  const handleSetCustomHoliday = async (markAsHoliday: boolean) => {
    setIsSavingHoliday(true)
    try {
      const reason = holidayReason.trim() || 'Hari Libur Sekolah'
      const res = await setCustomHoliday(today, markAsHoliday, reason)
      if (res.success) {
        if (markAsHoliday) {
          setHolidayInfo({ isHoliday: true, reason, source: 'custom' })
          toast.success('Hari ini ditandai sebagai hari libur')
        } else {
          setHolidayInfo({ isHoliday: false, reason: null, source: null })
          toast.success('Status libur khusus hari ini dibatalkan')
        }
        setShowHolidayModal(false)
        setHolidayReason('')
      } else {
        toast.error(res.error || 'Gagal memperbarui status libur')
      }
    } catch {
      toast.error('Terjadi kesalahan saat menyimpan status libur')
    } finally {
      setIsSavingHoliday(false)
    }
  }

  const statCards = [
    { label: 'Total Guru', value: stats.totalGuru, icon: Users, color: 'bg-blue-50 text-blue-600 border-blue-100' },
    { label: 'Tepat Waktu', value: stats.hadirTepat, icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
    { label: 'Terlambat', value: stats.terlambat, icon: Clock, color: 'bg-amber-50 text-amber-600 border-amber-100' },
    { label: 'Izin / Sakit', value: stats.izinSakit, icon: XCircle, color: 'bg-purple-50 text-purple-600 border-purple-100' },
    { label: 'Alpha', value: stats.alpha, icon: AlertCircle, color: 'bg-red-50 text-red-600 border-red-100' },
    { label: 'Belum Absen', value: stats.belumAbsen, icon: UserX, color: 'bg-gray-50 text-gray-600 border-gray-200' },
  ]

  const dateStr = new Date(selectedDate + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  })

  const getStatusBadge = (item: AttendanceItem) => {
    const att = item.attendance
    if (!att) return <Badge variant="outline" className="text-gray-500 border-gray-200">Belum Absen</Badge>
    if (att.status_kehadiran === 'Izin') return <Badge className="bg-purple-100 text-purple-700 border-purple-200">Izin</Badge>
    if (att.status_kehadiran === 'Sakit') return <Badge className="bg-blue-100 text-blue-700 border-blue-200">Sakit</Badge>
    if (att.status_kehadiran === 'Alpha') return <Badge className="bg-red-100 text-red-700 border-red-200">Alpha</Badge>
    if (att.waktu_masuk && att.status_masuk === 'Terlambat') return <Badge className="bg-red-100 text-red-700 border-red-200">Terlambat</Badge>
    if (att.waktu_masuk) return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Hadir ✓</Badge>
    return <Badge variant="outline">-</Badge>
  }

  const handleGenerateAlpha = async () => {
    setIsGenerating(true)
    try {
      const response = await fetch('/api/admin/generate-alpha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: selectedDate }),
      })
      const data = await response.json()
      if (data.success) {
        toast.success(data.message || 'Alpha berhasil digenerate', {
          description: `${data.count} guru ditandai Alpha`,
          icon: <CheckCircle className="h-5 w-5 text-green-500" />,
        })
        // Refresh the page to show updated data
        window.location.reload()
      } else {
        toast.error(data.error || 'Gagal generate alpha', {
          icon: <AlertCircle className="h-5 w-5 text-red-500" />,
        })
      }
    } catch {
      toast.error('Terjadi kesalahan', {
        icon: <AlertCircle className="h-5 w-5 text-red-500" />,
      })
    } finally {
      setIsGenerating(false)
    }
  }

  const isFutureDate = selectedDate > today

  return (
    <div className="space-y-8">
      {/* Header with Date Picker and Generate Button */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900">Dashboard Absensi</h2>
          <p className="text-gray-500 text-sm capitalize mt-1">{dateStr}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto items-start sm:items-end">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label htmlFor="date-picker" className="text-sm font-medium text-gray-700 whitespace-nowrap">
              <CalendarDays className="w-4 h-4 inline-block mr-1" /> Tanggal
            </label>
            <input
              id="date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
              max={today}
            />
          </div>
          <Button
            onClick={handleGenerateAlpha}
            disabled={isGenerating || isFutureDate || stats.belumAbsen === 0}
            className="w-full sm:w-auto"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                Generate Alpha...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 mr-2" />
                Generate Alpha
              </>
            )}
          </Button>
          {holidayInfo.source === 'custom' ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSetCustomHoliday(false)}
              disabled={isSavingHoliday}
              className="w-full sm:w-auto border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              <CalendarOff className="w-4 h-4 mr-2" />
              {isSavingHoliday ? 'Menyimpan...' : 'Batalkan Libur Hari Ini'}
            </Button>
          ) : !holidayInfo.isHoliday ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowHolidayModal(true)}
              className="w-full sm:w-auto border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <CalendarOff className="w-4 h-4 mr-2" />
              Tandai Hari Ini Libur
            </Button>
          ) : null}
          {isFutureDate && (
            <Badge variant="secondary" className="text-xs">
              <Calendar className="w-3 h-3 mr-1" />
              Tanggal masa depan
            </Badge>
          )}
          {stats.belumAbsen === 0 && !isFutureDate && (
            <Badge variant="secondary" className="text-xs text-emerald-700 bg-emerald-50 border-emerald-200">
              <CheckCircle className="w-3 h-3 mr-1" />
              Semua sudah absen
            </Badge>
          )}
        </div>
      </div>

      {/* Holiday Status Banner */}
      {holidayInfo.isHoliday && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <CalendarOff className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-900">
                Hari Ini Libur: {holidayInfo.reason || 'Hari Libur'}
              </p>
              <p className="text-xs text-amber-700">
                {holidayInfo.source === 'national'
                  ? 'Terdeteksi otomatis dari kalender libur nasional Indonesia.'
                  : holidayInfo.source === 'custom'
                  ? 'Ditandai libur khusus oleh admin. Tombol absen guru otomatis dinonaktifkan.'
                  : 'Sesuai jadwal libur mingguan sekolah.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tandai Libur Hari Ini */}
      {showHolidayModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-amber-600 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg flex items-center gap-2">
                  <CalendarOff className="w-5 h-5" /> Tandai Hari Ini Libur
                </h3>
                <p className="text-xs text-amber-100">{dateStr}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="text-amber-100 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-600 leading-relaxed">
                Jika ditandai libur, dashboard guru akan menampilkan keterangan libur dan menonaktifkan tombol scan absen serta pengajuan izin hari ini.
              </p>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1.5">
                  Keterangan Libur <span className="font-normal text-gray-400">(opsional)</span>
                </label>
                <input
                  type="text"
                  value={holidayReason}
                  onChange={(e) => setHolidayReason(e.target.value)}
                  placeholder="Contoh: Libur Kegiatan Sekolah / Cuti Bersama"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowHolidayModal(false)}
                  disabled={isSavingHoliday}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  onClick={() => handleSetCustomHoliday(true)}
                  disabled={isSavingHoliday}
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {isSavingHoliday ? 'Menyimpan...' : 'Simpan Libur Hari Ini'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className={`stat-card border ${s.color}`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${s.color}`}>
                <Icon size={20} />
              </div>
              <p className="text-3xl font-black text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500 mt-1 font-medium">{s.label}</p>
            </div>
          )
        })}
      </div>

      {/* Attendance Progress */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp size={18} className="text-emerald-600" />
          <h3 className="font-bold text-gray-900">Tingkat Kehadiran Hari Ini</h3>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-700"
              style={{ width: `${stats.totalGuru ? Math.round(((stats.hadirTepat + stats.terlambat) / stats.totalGuru) * 100) : 0}%` }}
            />
          </div>
          <span className="text-emerald-700 font-bold text-sm w-12 text-right">
            {stats.totalGuru ? Math.round(((stats.hadirTepat + stats.terlambat) / stats.totalGuru) * 100) : 0}%
          </span>
        </div>
      </div>

      {/* Live Attendance Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Status Absensi Realtime</h3>
          <span className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            Live
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider">
                <th className="text-left px-6 py-3 font-semibold">Nama Guru</th>
                <th className="text-left px-6 py-3 font-semibold">NIP</th>
                <th className="text-left px-6 py-3 font-semibold">Masuk</th>
                <th className="text-left px-6 py-3 font-semibold">Pulang</th>
                <th className="text-left px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {attendanceList.map((item) => (
                <tr key={item.profile.id} className="hover:bg-gray-50/80 transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-gray-900 text-sm">{item.profile.nama}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-500 text-sm">{item.profile.nip ?? '-'}</td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-sm text-gray-700">
                      {item.attendance?.waktu_masuk ? formatTime(item.attendance.waktu_masuk) : '—'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-sm text-gray-700">
                      {item.attendance?.waktu_pulang ? formatTime(item.attendance.waktu_pulang) : '—'}
                    </span>
                  </td>
                  <td className="px-6 py-4">{getStatusBadge(item)}</td>
                </tr>
              ))}
              {attendanceList.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400 text-sm">
                    Belum ada data guru. Tambahkan guru terlebih dahulu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
