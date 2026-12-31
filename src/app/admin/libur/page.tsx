import KalenderLiburPage from '@/components/admin/KalenderLiburPage'
import { getSchoolSettings } from '@/app/actions/admin'
import { getTodayDate } from '@/lib/utils'

export const metadata = {
  title: 'Kalender Libur | Si-Aziz Admin',
}

export default async function AdminLiburPage() {
  const settings = await getSchoolSettings()
  const today = getTodayDate()

  return <KalenderLiburPage initialSettings={settings} today={today} />
}
