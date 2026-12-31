'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache'
import { getHolidayInfo } from '@/lib/holidays'
import { CustomHoliday } from '@/lib/types'

// ── CACHED READERS ────────────────────────────────────────────────────────────

const getCachedAllGuru = unstable_cache(
  async () => {
    const admin = createAdminClient()
    const { data } = await admin
      .from('profiles')
      .select('*')
      .eq('role', 'guru')
      .order('nama')
    return data ?? []
  },
  ['all-guru'],
  { tags: ['guru'], revalidate: 300 }
)

const getCachedSchoolSettings = unstable_cache(
  async () => {
    const admin = createAdminClient()
    const { data } = await admin.from('school_settings').select('*').eq('id', 1).single()
    return data
  },
  ['school-settings'],
  { tags: ['school-settings'], revalidate: 300 }
)

const getCachedAttendancesByDate = unstable_cache(
  async (date: string) => {
    const admin = createAdminClient()
    const { data } = await admin
      .from('attendances')
      .select('*')
      .eq('tanggal', date)
    return data ?? []
  },
  ['attendances-by-date'],
  { tags: ['attendances'], revalidate: 60 }
)

// ── DASHBOARD ─────────────────────────────────────────────────────────────────

export async function getAdminDashboardData(date: string) {
  const [guruProfiles, attendanceRows, settings] = await Promise.all([
    getCachedAllGuru(),
    getCachedAttendancesByDate(date),
    getCachedSchoolSettings(),
  ])
  const attendanceByUser = new Map(attendanceRows.map((attendance) => [attendance.user_id, attendance]))

  const totalGuru = guruProfiles.length
  const hadirTepat = attendanceRows.filter(
    (attendance) => attendance.status_kehadiran === 'Hadir' && attendance.status_masuk === 'Tepat Waktu'
  ).length
  const terlambat = attendanceRows.filter(
    (attendance) => attendance.status_kehadiran === 'Hadir' && attendance.status_masuk === 'Terlambat'
  ).length
  const izinSakit = attendanceRows.filter(
    (attendance) => ['Izin', 'Sakit'].includes(attendance.status_kehadiran)
  ).length
  const alpha = attendanceRows.filter((attendance) => attendance.status_kehadiran === 'Alpha').length
  const belumAbsen = Math.max(totalGuru - attendanceRows.length, 0)

  const attendanceList = guruProfiles.map((profile) => ({
    profile,
    attendance: attendanceByUser.get(profile.id) ?? null,
  }))

  return {
    stats: { totalGuru, hadirTepat, terlambat, izinSakit, alpha, belumAbsen },
    attendanceList,
    holidayInfo: getHolidayInfo(date, settings),
  }
}

export async function getDashboardStats(date: string) {
  const { stats } = await getAdminDashboardData(date)
  return stats
}

export async function getTodayAttendanceList(date: string) {
  const { attendanceList } = await getAdminDashboardData(date)
  return attendanceList
}

// ── GURU CRUD ─────────────────────────────────────────────────────────────────

export async function getAllGuru() {
  return getCachedAllGuru()
}

export async function createGuru(formData: {
  nama: string
  nip: string
  email: string
  password: string
}) {
  const admin = createAdminClient()

  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    email: formData.email,
    password: formData.password,
    email_confirm: true,
    user_metadata: { nama: formData.nama, nip: formData.nip, role: 'guru' },
  })

  if (authError) return { success: false, error: authError.message }

  // Upsert profile — override trigger yang mungkin sudah insert duluan tanpa NIP
  const { error: profileError } = await admin.from('profiles').upsert({
    id: authData.user.id,
    nama: formData.nama,
    nip: formData.nip || null,
    role: 'guru',
  }, { onConflict: 'id' })

  if (profileError) return { success: false, error: profileError.message }

  revalidateTag('guru')
  revalidatePath('/admin/guru')
  return { success: true }
}

export async function updateGuru(id: string, formData: { nama: string; nip: string }) {
  const admin = createAdminClient()
  const { error } = await admin
    .from('profiles')
    .update({ nama: formData.nama, nip: formData.nip })
    .eq('id', id)

  if (error) return { success: false, error: error.message }
  revalidateTag('guru')
  revalidatePath('/admin/guru')
  return { success: true }
}

export async function deleteGuru(id: string) {
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.deleteUser(id)
  if (error) return { success: false, error: error.message }
  revalidateTag('guru')
  revalidatePath('/admin/guru')
  return { success: true }
}

export async function resetGuruPassword(id: string, newPassword: string) {
  if (!newPassword || newPassword.length < 6) {
    return { success: false, error: 'Password minimal 6 karakter.' }
  }
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.updateUserById(id, {
    password: newPassword,
  })
  if (error) return { success: false, error: error.message }
  return { success: true }
}

// ── MANUAL ATTENDANCE ─────────────────────────────────────────────────────────

export async function getAttendanceManagementData(date: string) {
  const [guruProfiles, attendanceRows] = await Promise.all([
    getCachedAllGuru(),
    getCachedAttendancesByDate(date),
  ])
  const attendanceByUser = new Map(attendanceRows.map((att) => [att.user_id, att]))

  const list = guruProfiles.map((profile) => ({
    profile,
    attendance: attendanceByUser.get(profile.id) ?? null,
  }))

  const stats = {
    totalGuru: guruProfiles.length,
    hadir: attendanceRows.filter((a) => a.status_kehadiran === 'Hadir').length,
    terlambat: attendanceRows.filter((a) => a.status_kehadiran === 'Hadir' && a.status_masuk === 'Terlambat').length,
    belumPulang: attendanceRows.filter((a) => a.status_kehadiran === 'Hadir' && a.waktu_masuk && !a.waktu_pulang).length,
    izinSakit: attendanceRows.filter((a) => ['Izin', 'Sakit'].includes(a.status_kehadiran)).length,
    alpha: attendanceRows.filter((a) => a.status_kehadiran === 'Alpha').length,
    belumAbsen: Math.max(guruProfiles.length - attendanceRows.length, 0),
  }

  return { list, stats }
}

export async function inputManualAttendance(data: {
  userId: string
  tanggal: string
  statusKehadiran: 'Izin' | 'Sakit' | 'Alpha'
  keterangan?: string
}) {
  const admin = createAdminClient()

  const { error } = await admin
    .from('attendances')
    .upsert({
      user_id: data.userId,
      tanggal: data.tanggal,
      status_kehadiran: data.statusKehadiran,
      keterangan: data.keterangan ?? '',
    }, { onConflict: 'user_id,tanggal' })

  if (error) return { success: false, error: error.message }
  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  return { success: true }
}

export async function upsertFullAttendance(data: {
  userId: string
  tanggal: string
  statusKehadiran: 'Hadir' | 'Izin' | 'Sakit' | 'Alpha'
  waktuMasuk?: string | null
  waktuPulang?: string | null
  statusMasuk?: 'Tepat Waktu' | 'Terlambat'
  keterangan?: string | null
}) {
  const admin = createAdminClient()

  const waktuMasuk = data.waktuMasuk && data.waktuMasuk.trim() ? data.waktuMasuk.trim() : null
  const waktuPulang = data.waktuPulang && data.waktuPulang.trim() ? data.waktuPulang.trim() : null

  let statusMasuk = data.statusMasuk || 'Tepat Waktu'
  if (data.statusKehadiran === 'Hadir' && waktuMasuk && !data.statusMasuk) {
    const { data: settings } = await admin.from('school_settings').select('jam_masuk').eq('id', 1).single()
    if (settings?.jam_masuk) {
      statusMasuk = waktuMasuk > settings.jam_masuk ? 'Terlambat' : 'Tepat Waktu'
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload: any = {
    user_id: data.userId,
    tanggal: data.tanggal,
    status_kehadiran: data.statusKehadiran,
    waktu_masuk: data.statusKehadiran === 'Hadir' ? waktuMasuk : null,
    waktu_pulang: data.statusKehadiran === 'Hadir' ? waktuPulang : null,
    status_masuk: data.statusKehadiran === 'Hadir' ? statusMasuk : null,
    keterangan: data.keterangan || null,
  }

  const { error } = await admin.from('attendances').upsert(payload, { onConflict: 'user_id,tanggal' })

  if (error) return { success: false, error: error.message }

  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')
  return { success: true }
}

export async function bulkFillWaktuPulang(tanggal: string, waktuPulang: string) {
  const admin = createAdminClient()

  const { data: missingRecords, error: fetchError } = await admin
    .from('attendances')
    .select('id')
    .eq('tanggal', tanggal)
    .eq('status_kehadiran', 'Hadir')
    .is('waktu_pulang', null)

  if (fetchError) return { success: false, error: fetchError.message }

  if (!missingRecords || missingRecords.length === 0) {
    return { success: true, count: 0, message: 'Tidak ada guru yang belum absen pulang.' }
  }

  const ids = missingRecords.map((r) => r.id)

  const { error: updateError } = await admin
    .from('attendances')
    .update({ waktu_pulang: waktuPulang })
    .in('id', ids)

  if (updateError) return { success: false, error: updateError.message }

  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')
  return { success: true, count: ids.length, message: `Berhasil mengisi jam pulang untuk ${ids.length} guru.` }
}

export async function bulkFillWaktuMasuk(tanggal: string, waktuMasuk: string) {
  const admin = createAdminClient()

  const [guruProfiles, { data: existingRows, error: fetchError }, settings] = await Promise.all([
    getCachedAllGuru(),
    admin.from('attendances').select('user_id').eq('tanggal', tanggal),
    getCachedSchoolSettings(),
  ])

  if (fetchError) return { success: false, error: fetchError.message }

  const existingUserIds = new Set((existingRows ?? []).map((r) => r.user_id))
  const missingTeachers = guruProfiles.filter((g) => !existingUserIds.has(g.id))

  if (missingTeachers.length === 0) {
    return { success: true, count: 0, message: 'Semua guru sudah memiliki catatan absensi pada tanggal ini.' }
  }

  let statusMasuk: 'Tepat Waktu' | 'Terlambat' = 'Tepat Waktu'
  if (settings?.jam_masuk) {
    statusMasuk = waktuMasuk > settings.jam_masuk ? 'Terlambat' : 'Tepat Waktu'
  }

  const rowsToInsert = missingTeachers.map((guru) => ({
    user_id: guru.id,
    tanggal,
    status_kehadiran: 'Hadir',
    waktu_masuk: waktuMasuk,
    status_masuk: statusMasuk,
  }))

  const { error: insertError } = await admin.from('attendances').insert(rowsToInsert)

  if (insertError) return { success: false, error: insertError.message }

  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')
  return {
    success: true,
    count: rowsToInsert.length,
    message: `Berhasil mengisi jam masuk untuk ${rowsToInsert.length} guru.`,
  }
}

export async function deleteAttendanceRecord(userId: string, tanggal: string) {
  const admin = createAdminClient()
  const { error } = await admin
    .from('attendances')
    .delete()
    .eq('user_id', userId)
    .eq('tanggal', tanggal)

  if (error) return { success: false, error: error.message }

  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')
  return { success: true }
}


// ── LAPORAN & EXPORT ──────────────────────────────────────────────────────────

export async function getAttendanceReport(
  startDate: string,
  endDate: string,
  userId?: string
) {
  const admin = createAdminClient()

  let query = admin
    .from('attendances')
    .select('*, profiles(nama, nip)')
    .gte('tanggal', startDate)
    .lte('tanggal', endDate)
    .order('tanggal', { ascending: false })

  if (userId) {
    query = query.eq('user_id', userId)
  }

  const { data } = await query
  return data ?? []
}

export async function updateAttendanceKeterangan(data: {
  id: string
  keterangan: string
}) {
  const admin = createAdminClient()

  const { error } = await admin
    .from('attendances')
    .update({ keterangan: data.keterangan })
    .eq('id', data.id)

  if (error) return { success: false, error: error.message }
  revalidateTag('attendances')
  revalidatePath('/admin/laporan')
  return { success: true }
}

// ── SCHOOL SETTINGS ────────────────────────────────────────────────────────────

export async function getSchoolSettings() {
  return getCachedSchoolSettings()
}

export async function resetQrToken(newToken: string) {
  const admin = createAdminClient()
  const { error } = await admin
    .from('school_settings')
    .update({ qr_secret_token: newToken })
    .eq('id', 1)

  if (error) return { success: false, error: error.message }
  revalidateTag('school-settings')
  revalidatePath('/admin/qr')
  return { success: true }
}

export async function updateJadwalHarian(jadwal: Record<string, { masuk: string; pulang: string; libur: boolean }>) {
  const admin = createAdminClient()
  const { error } = await admin
    .from('school_settings')
    .update({ jadwal_harian: jadwal })
    .eq('id', 1)

  if (error) return { success: false, error: error.message }
  revalidateTag('school-settings')
  revalidatePath('/admin/qr')
  return { success: true }
}

export async function setCustomHoliday(date: string, isHoliday: boolean, reason?: string) {
  const admin = createAdminClient()
  const { data: settings, error: fetchError } = await admin
    .from('school_settings')
    .select('custom_holidays')
    .eq('id', 1)
    .single()

  if (fetchError) return { success: false, error: fetchError.message }

  const existing: CustomHoliday[] = Array.isArray(settings?.custom_holidays)
    ? settings.custom_holidays
    : []

  const filtered = existing.filter((item) => item?.date !== date)
  const updated = isHoliday
    ? [...filtered, { date, reason: reason?.trim() || 'Hari Libur Sekolah' }]
    : filtered

  const { error } = await admin
    .from('school_settings')
    .update({ custom_holidays: updated })
    .eq('id', 1)

  if (error) return { success: false, error: error.message }

  revalidateTag('school-settings')
  revalidatePath('/admin')
  revalidatePath('/admin/libur')
  revalidatePath('/guru')
  return { success: true }
}

export async function exportSystemData() {
  const admin = createAdminClient()
  
  const [settingsResult, profilesResult, attendancesResult] = await Promise.all([
    admin.from('school_settings').select('*'),
    admin.from('profiles').select('*'),
    admin.from('attendances').select('*')
  ])

  if (settingsResult.error) return { success: false, error: settingsResult.error.message }
  if (profilesResult.error) return { success: false, error: profilesResult.error.message }
  if (attendancesResult.error) return { success: false, error: attendancesResult.error.message }

  return {
    success: true,
    data: {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      school_settings: settingsResult.data || [],
      profiles: profilesResult.data || [],
      attendances: attendancesResult.data || []
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function importSystemData(payload: any) {
  const admin = createAdminClient()

  if (!payload || typeof payload !== 'object') {
    return { success: false, error: 'Format payload tidak valid.' }
  }

  const { school_settings, profiles, attendances } = payload

  // Validate basic structure
  if (!Array.isArray(school_settings) || !Array.isArray(profiles) || !Array.isArray(attendances)) {
    return { success: false, error: 'Data backup tidak lengkap atau rusak.' }
  }

  // Restore school_settings
  if (school_settings.length > 0) {
    const { error: settingsError } = await admin
      .from('school_settings')
      .upsert(school_settings, { onConflict: 'id' })
    if (settingsError) return { success: false, error: `Gagal restore pengaturan: ${settingsError.message}` }
  }

  // Restore profiles (Note: might fail if referenced auth user doesn't exist)
  if (profiles.length > 0) {
    const { error: profilesError } = await admin
      .from('profiles')
      .upsert(profiles, { onConflict: 'id' })
    if (profilesError) {
      return { 
        success: false, 
        error: `Gagal restore profil guru: ${profilesError.message}. Pastikan semua akun email guru sudah terdaftar di Supabase Auth terlebih dahulu.` 
      }
    }
  }

  // Restore attendances
  if (attendances.length > 0) {
    const { error: attendancesError } = await admin
      .from('attendances')
      .upsert(attendances, { onConflict: 'id' })
    if (attendancesError) return { success: false, error: `Gagal restore absensi: ${attendancesError.message}` }
  }

  revalidateTag('guru')
  revalidateTag('school-settings')
  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/guru')
  revalidatePath('/admin/laporan')
  revalidatePath('/admin/qr')

  return { success: true }
}
