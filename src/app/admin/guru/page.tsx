import GuruManagement from '@/components/admin/GuruManagement'
import { getAllGuru } from '@/app/actions/admin'

export const metadata = {
  title: 'Manajemen Guru | Si-Aziz Admin',
}

export default async function AdminGuruPage() {
  const guruList = await getAllGuru()

  return <GuruManagement guruList={guruList} />
}
