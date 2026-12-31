import QrManagement from '@/components/admin/QrManagement'
import { getSchoolSettings } from '@/app/actions/admin'

export const metadata = {
  title: 'Kelola QR Code | Si-Aziz Admin',
}

export default async function AdminQrPage() {
  const settings = await getSchoolSettings()

  return <QrManagement settings={settings} />
}
