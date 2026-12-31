import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath, revalidateTag } from 'next/cache'
import { getHolidayInfo } from '@/lib/holidays'

export const dynamic = 'force-dynamic'

function getYesterdayJakarta(): { date: string; dayOfWeek: string } {
  const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date())
  const yesterday = new Date(`${todayStr}T12:00:00+07:00`)
  yesterday.setDate(yesterday.getDate() - 1)

  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(yesterday)
  const dayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(yesterday)

  const dayMap: Record<string, string> = {
    Sun: '0',
    Mon: '1',
    Tue: '2',
    Wed: '3',
    Thu: '4',
    Fri: '5',
    Sat: '6',
  }

  return { date, dayOfWeek: dayMap[dayStr] ?? String(yesterday.getDay()) }
}

function getDayOfWeekFromDate(dateStr: string): string {
  const target = new Date(`${dateStr}T12:00:00+07:00`)
  const dayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(target)

  const dayMap: Record<string, string> = {
    Sun: '0',
    Mon: '1',
    Tue: '2',
    Wed: '3',
    Thu: '4',
    Fri: '5',
    Sat: '6',
  }

  return dayMap[dayStr] ?? String(target.getDay())
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
  }

  const dateParam = request.nextUrl.searchParams.get('date')
  const { date, dayOfWeek } =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? { date: dateParam, dayOfWeek: getDayOfWeekFromDate(dateParam) }
      : getYesterdayJakarta()

  const admin = createAdminClient()

  const [{ data: settings }, { data: guruProfiles, error: guruError }, { data: existingRows, error: attError }] =
    await Promise.all([
      admin.from('school_settings').select('jadwal_harian, custom_holidays').eq('id', 1).single(),
      admin.from('profiles').select('id').eq('role', 'guru'),
      admin.from('attendances').select('user_id').eq('tanggal', date),
    ])

  if (guruError || attError) {
    return NextResponse.json(
      { success: false, error: guruError?.message || attError?.message },
      { status: 500 }
    )
  }

  const holidayInfo = getHolidayInfo(date, settings)
  if (holidayInfo.isHoliday) {
    return NextResponse.json({
      success: true,
      date,
      skipped: true,
      reason: holidayInfo.reason || `Hari libur (${dayOfWeek})`,
    })
  }

  const allGuru = guruProfiles ?? []
  const existingUserIds = new Set((existingRows ?? []).map((r) => r.user_id))
  const missingTeachers = allGuru.filter((g) => !existingUserIds.has(g.id))

  if (missingTeachers.length === 0) {
    return NextResponse.json({
      success: true,
      date,
      insertedCount: 0,
      totalGuru: allGuru.length,
      message: 'Semua guru sudah memiliki catatan presensi.',
    })
  }

  const rowsToInsert = missingTeachers.map((guru) => ({
    user_id: guru.id,
    tanggal: date,
    status_kehadiran: 'Alpha',
    keterangan: 'Otomatis Alpha (tidak ada presensi)',
  }))

  const { error: insertError } = await admin.from('attendances').insert(rowsToInsert)

  if (insertError) {
    return NextResponse.json({ success: false, error: insertError.message }, { status: 500 })
  }

  revalidateTag('attendances')
  revalidatePath('/admin')
  revalidatePath('/admin/absensi')
  revalidatePath('/admin/laporan')

  return NextResponse.json({
    success: true,
    date,
    insertedCount: rowsToInsert.length,
    totalGuru: allGuru.length,
  })
}
