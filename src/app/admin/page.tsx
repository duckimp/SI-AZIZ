import AdminDashboard from '@/components/admin/AdminDashboard'
import { getAdminDashboardData } from '@/app/actions/admin'
import { getTodayDate } from '@/lib/utils'

export const metadata = {
  title: 'Dashboard Admin | Si-Aziz',
}

export default async function AdminPage() {
  const today = getTodayDate()
  const { stats, attendanceList, holidayInfo } = await getAdminDashboardData(today)

  return (
    <AdminDashboard
      stats={stats}
      attendanceList={attendanceList}
      today={today}
      initialHolidayInfo={holidayInfo}
    />
  )
}
