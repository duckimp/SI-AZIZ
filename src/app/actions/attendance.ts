'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { getAttendanceStatus, getTodayDate, getCurrentTime, getTodayDayOfWeek } from '@/lib/utils'
import { getHolidayInfo } from '@/lib/holidays'

export async function scanAttendance(qrToken: string, distance: number) {
  const supabase = createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Tidak terautentikasi.' }

  // Validate QR token
  const { data: settings } = await supabase
    .from('school_settings')
    .select('*')
    .eq('id', 1)
    .single()

  if (!settings) return { success: false, message: 'Pengaturan sekolah tidak ditemukan.' }
  if (settings.qr_secret_token !== qrToken) {
    return { success: false, message: 'QR Code tidak valid atau sudah kadaluarsa!' }
  }

  const today = getTodayDate()
  const currentTime = getCurrentTime()

  // Tentukan jam masuk & pulang berdasarkan hari ini (Asia/Jakarta timezone)
  const dayOfWeek = getTodayDayOfWeek()
  const jadwal = settings.jadwal_harian?.[dayOfWeek]
  const jamMasukHari = jadwal?.masuk ? jadwal.masuk + ':00' : settings.jam_masuk
  const holidayInfo = getHolidayInfo(today, settings)

  if (holidayInfo.isHoliday) {
    return {
      success: false,
      message: `Hari ini adalah hari libur${holidayInfo.reason ? ` (${holidayInfo.reason})` : ''}.`,
    }
  }

  // Check existing attendance for today
  const { data: existing } = await supabase
    .from('attendances')
    .select('*')
    .eq('user_id', user.id)
    .eq('tanggal', today)
    .single()

  if (existing) {
    if (!existing.waktu_pulang && existing.waktu_masuk) {
      // Record pulang
      const { data: updated, error } = await supabase
        .from('attendances')
        .update({
          waktu_pulang: currentTime,
          distance_pulang_meters: distance,
        })
        .eq('id', existing.id)
        .select()
        .single()

      if (error) return { success: false, message: `Error: ${error.message}` }

      revalidateTag('attendances')
      revalidatePath('/guru')
      return {
        success: true,
        scanType: 'pulang',
        message: `Absen Pulang berhasil! Jam ${currentTime.slice(0, 5)}`,
        attendance: updated,
      }
    } else if (existing.waktu_pulang) {
      return { success: false, message: 'Anda sudah selesai absen hari ini.' }
    }
  }

  // Record masuk
  const status = getAttendanceStatus(currentTime, jamMasukHari)
  const { data: newAttendance, error } = await supabase
    .from('attendances')
    .insert({
      user_id: user.id,
      tanggal: today,
      waktu_masuk: currentTime,
      status_masuk: status,
      status_kehadiran: 'Hadir',
      distance_masuk_meters: distance,
    })
    .select()
    .single()

  if (error) return { success: false, message: `Error: ${error.message}` }

  revalidateTag('attendances')
  revalidatePath('/guru')
  return {
    success: true,
    scanType: 'masuk',
    message: `Absen Masuk berhasil! ${status === 'Terlambat' ? '⚠️ Terlambat' : '✓ Tepat Waktu'}`,
    attendance: newAttendance,
  }
}

export async function getMyTodayAttendance() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const today = getTodayDate()
  const { data } = await supabase
    .from('attendances')
    .select('*')
    .eq('user_id', user.id)
    .eq('tanggal', today)
    .single()

  return data
}

export async function submitGuruAbsence(data: {
  statusKehadiran: 'Izin' | 'Sakit'
  keterangan?: string
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { success: false, message: 'Tidak terautentikasi.' }

  const today = getTodayDate()

  const [{ data: settings }, { data: existing }] = await Promise.all([
    supabase.from('school_settings').select('jadwal_harian, custom_holidays').eq('id', 1).single(),
    supabase
      .from('attendances')
      .select('id, status_kehadiran')
      .eq('user_id', user.id)
      .eq('tanggal', today)
      .maybeSingle(),
  ])

  const holidayInfo = getHolidayInfo(today, settings)
  if (holidayInfo.isHoliday) {
    return {
      success: false,
      message: `Hari ini adalah hari libur${holidayInfo.reason ? ` (${holidayInfo.reason})` : ''}.`,
    }
  }

  if (existing) {
    return {
      success: false,
      message: `Anda sudah tercatat (${existing.status_kehadiran}) hari ini.`,
    }
  }

  const { data: inserted, error } = await supabase
    .from('attendances')
    .insert({
      user_id: user.id,
      tanggal: today,
      status_kehadiran: data.statusKehadiran,
      keterangan: data.keterangan?.trim() || null,
      waktu_masuk: null,
      waktu_pulang: null,
      status_masuk: null,
    })
    .select()
    .single()

  if (error) return { success: false, message: `Error: ${error.message}` }

  revalidateTag('attendances')
  revalidatePath('/guru')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')

  return {
    success: true,
    attendance: inserted,
    message: `Pengajuan ${data.statusKehadiran} hari ini berhasil dicatat.`,
  }
}

export async function getMyMonthlyAttendance(monthPrefix?: string) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const defaultMonth = getTodayDate().slice(0, 7)
  const targetMonth = monthPrefix && /^\d{4}-\d{2}$/.test(monthPrefix) ? monthPrefix : defaultMonth
  const [yearStr, monthStr] = targetMonth.split('-')
  const lastDay = new Date(Number(yearStr), Number(monthStr), 0).getDate()

  const startDate = `${targetMonth}-01`
  const endDate = `${targetMonth}-${String(lastDay).padStart(2, '0')}`

  const { data } = await supabase
    .from('attendances')
    .select('*')
    .eq('user_id', user.id)
    .gte('tanggal', startDate)
    .lte('tanggal', endDate)
    .order('tanggal', { ascending: false })

  return data ?? []
}
