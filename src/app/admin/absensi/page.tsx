import AbsensiManagement from '@/components/admin/AbsensiManagement'
import { getAttendanceManagementData } from '@/app/actions/admin'
import { getTodayDate } from '@/lib/utils'

export const metadata = {
  title: 'Manajemen Absensi | Si-Aziz Admin',
}

interface PageProps {
  searchParams?: { date?: string }
}

export default async function AdminAbsensiPage({ searchParams }: PageProps) {
  const today = getTodayDate()
  const date = searchParams?.date || today

  const { list, stats } = await getAttendanceManagementData(date)

  return <AbsensiManagement initialDate={date} initialList={list} initialStats={stats} />
}
