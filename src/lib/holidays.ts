import Holidays from 'date-holidays'
import { HolidayInfo, SchoolSettings } from './types'

const idHolidays = new Holidays('ID')

function getDayOfWeekJakarta(dateStr: string): string {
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

/**
 * Checks whether a YYYY-MM-DD date is a holiday based on:
 * 1. Admin custom holidays (`school_settings.custom_holidays`)
 * 2. Indonesian national holidays (`date-holidays`)
 * 3. Weekly schedule (`school_settings.jadwal_harian`)
 */
export function getHolidayInfo(
  dateStr: string,
  settings?: Pick<SchoolSettings, 'jadwal_harian' | 'custom_holidays'> | null
): HolidayInfo {
  const customList = Array.isArray(settings?.custom_holidays) ? settings.custom_holidays : []
  const customMatch = customList.find((item) => item?.date === dateStr)
  if (customMatch) {
    return {
      isHoliday: true,
      reason: customMatch.reason || 'Hari Libur Sekolah',
      source: 'custom',
    }
  }

  const nationalList = idHolidays.isHoliday(new Date(`${dateStr}T12:00:00+07:00`))
  if (Array.isArray(nationalList) && nationalList.length > 0) {
    const publicHoliday = nationalList.find((h) => h.type === 'public') ?? nationalList[0]
    if (publicHoliday) {
      return {
        isHoliday: true,
        reason: publicHoliday.name,
        source: 'national',
      }
    }
  }

  const dayOfWeek = getDayOfWeekJakarta(dateStr)
  if (settings?.jadwal_harian?.[dayOfWeek]?.libur) {
    return {
      isHoliday: true,
      reason: 'Hari Libur Mingguan',
      source: 'jadwal',
    }
  }

  return {
    isHoliday: false,
    reason: null,
    source: null,
  }
}
