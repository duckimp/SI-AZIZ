import LaporanPage from '@/components/admin/LaporanPage'
import { getAllGuru, getSchoolSettings } from '@/app/actions/admin'

export const metadata = {
  title: 'Laporan Absensi | Si-Aziz Admin',
}

export default async function AdminLaporanPage() {
  const [guruList, settings] = await Promise.all([
    getAllGuru(),
    getSchoolSettings(),
  ])

  return <LaporanPage guruList={guruList} settings={settings} />
}
