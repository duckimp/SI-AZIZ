import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Attendance, SchoolSettings } from '@/lib/types'
import { formatTime, getAttendanceTimeDetails, getAttendanceStatusLabel } from '@/lib/utils'



export function getReportPeriodLabel(startDate: string, endDate: string): string {
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)

  const formatMonthYear = (date: Date) => ({
    month: new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(date).toUpperCase(),
    year: date.getFullYear(),
  })

  const startLabel = formatMonthYear(start)
  const endLabel = formatMonthYear(end)

  if (startLabel.month === endLabel.month && startLabel.year === endLabel.year) {
    return `BULAN ${startLabel.month} ${startLabel.year}`
  }

  if (startLabel.year === endLabel.year) {
    return `BULAN ${startLabel.month} - ${endLabel.month} ${startLabel.year}`
  }

  return `BULAN ${startLabel.month} ${startLabel.year} - ${endLabel.month} ${endLabel.year}`
}

export function exportAttendancePdf(
  data: Attendance[],
  startDate: string,
  endDate: string,
  statusFilter: string = 'all',
  settings?: SchoolSettings | null
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const periodLabel = getReportPeriodLabel(startDate, endDate)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('REKAP ABSENSI GURU MI NUR AZIZ', pageWidth / 2, 15, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  
  // Add status filter to subtitle if not "all"
  let subtitle = periodLabel
  if (statusFilter !== 'all') {
    const statusLabels: Record<string, string> = {
      'Hadir': 'HADIR',
      'Izin': 'IZIN',
      'Sakit': 'SAKIT',
      'Alpha': 'ALPHA',
    }
    const statusLabel = statusLabels[statusFilter] || statusFilter
    subtitle = `${periodLabel} — ${statusLabel}`
  }
  
  doc.text(subtitle, pageWidth / 2, 22, { align: 'center' })

  const body = data.map(row => {
    const timeDetails = getAttendanceTimeDetails(row.tanggal, row.waktu_masuk, row.waktu_pulang, settings)
    return [
      row.tanggal,
      row.profiles?.nama ?? '-',
      row.waktu_masuk ? formatTime(row.waktu_masuk) : '-',
      timeDetails.detailMasuk,
      row.waktu_pulang ? formatTime(row.waktu_pulang) : '-',
      timeDetails.detailPulang,
      getAttendanceStatusLabel(row.status_kehadiran, row.waktu_masuk),
      row.keterangan ?? '-',
    ]
  })

  autoTable(doc, {
    startY: 28,
    head: [['Tanggal', 'Nama Guru', 'Masuk', 'Detail Masuk', 'Pulang', 'Detail Pulang', 'Status', 'Keterangan']],
    body,
    styles: { fontSize: 8.5, cellPadding: 2, overflow: 'linebreak' },
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' }, // Tanggal
      1: { cellWidth: 44 },                   // Nama Guru
      2: { cellWidth: 16, halign: 'center' }, // Masuk
      3: { cellWidth: 34, halign: 'center' }, // Detail Masuk
      4: { cellWidth: 16, halign: 'center' }, // Pulang
      5: { cellWidth: 38, halign: 'center' }, // Detail Pulang
      6: { cellWidth: 26, halign: 'center' }, // Status
      7: { cellWidth: 'auto' },               // Keterangan
    },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    margin: { left: 10, right: 10 },
    didParseCell: (dataCell) => {
      if (dataCell.section === 'body') {
        // Style Detail Masuk (kolom index 3)
        if (dataCell.column.index === 3) {
          const val = String(dataCell.cell.raw || '')
          if (val.includes('Terlambat')) {
            dataCell.cell.styles.textColor = [220, 38, 38]
            dataCell.cell.styles.fontStyle = 'bold'
          } else if (val.includes('lebih awal')) {
            dataCell.cell.styles.textColor = [5, 150, 105]
          }
        }

        // Style Detail Pulang (kolom index 5)
        if (dataCell.column.index === 5) {
          const val = String(dataCell.cell.raw || '')
          if (val.includes('lebih awal')) {
            dataCell.cell.styles.textColor = [217, 119, 6]
            dataCell.cell.styles.fontStyle = 'bold'
          } else if (val.includes('dari jadwal')) {
            dataCell.cell.styles.textColor = [5, 150, 105]
          }
        }

        // Style Status (kolom index 6)
        if (dataCell.column.index === 6) {
          const statusVal = String(dataCell.cell.raw || '')
          if (statusVal === 'Hadir') {
            dataCell.cell.styles.textColor = [5, 150, 105]
            dataCell.cell.styles.fillColor = [209, 250, 229]
            dataCell.cell.styles.fontStyle = 'bold'
          } else if (statusVal === 'Izin') {
            dataCell.cell.styles.textColor = [126, 34, 206]
            dataCell.cell.styles.fillColor = [243, 232, 255]
            dataCell.cell.styles.fontStyle = 'bold'
          } else if (statusVal === 'Sakit') {
            dataCell.cell.styles.textColor = [29, 78, 216]
            dataCell.cell.styles.fillColor = [219, 234, 254]
            dataCell.cell.styles.fontStyle = 'bold'
          } else if (statusVal === 'Alpha') {
            dataCell.cell.styles.textColor = [185, 28, 28]
            dataCell.cell.styles.fillColor = [254, 202, 202]
            dataCell.cell.styles.fontStyle = 'bold'
          }
        }
      }
    },
  })

  doc.save(`Rekap_Absensi_${startDate}_${endDate}.pdf`)
}

export interface MonthlyRecapRow {
  nama: string
  nip: string | null
  hadir: number
  tepatWaktu: number
  terlambat: number
  izin: number
  sakit: number
  alpha: number
  total: number
  persentase: number
}

export function exportMonthlyRecapPdf(
  rows: MonthlyRecapRow[],
  startDate: string,
  endDate: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const periodLabel = getReportPeriodLabel(startDate, endDate)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('REKAP PERSENTASE KEHADIRAN GURU', pageWidth / 2, 13, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`MI NUR AZIZ • ${periodLabel} (${startDate} s.d. ${endDate})`, pageWidth / 2, 19, {
    align: 'center',
  })

  // Summary totals + visual bar chart
  const totals = rows.reduce(
    (acc, r) => ({
      tepatWaktu: acc.tepatWaktu + r.tepatWaktu,
      terlambat: acc.terlambat + r.terlambat,
      izin: acc.izin + r.izin,
      sakit: acc.sakit + r.sakit,
      alpha: acc.alpha + r.alpha,
      total: acc.total + r.total,
    }),
    { tepatWaktu: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0, total: 0 }
  )

  const barX = 12
  const barY = 24
  const barW = pageWidth - 24
  const barH = 5.5

  if (totals.total > 0) {
    const segments: Array<{ count: number; color: [number, number, number]; label: string }> = [
      { count: totals.tepatWaktu, color: [16, 185, 129], label: 'Tepat Waktu' },
      { count: totals.terlambat, color: [245, 158, 11], label: 'Terlambat' },
      { count: totals.izin, color: [139, 92, 246], label: 'Izin' },
      { count: totals.sakit, color: [59, 130, 246], label: 'Sakit' },
      { count: totals.alpha, color: [239, 68, 68], label: 'Alpha' },
    ]

    let cursorX = barX
    segments.forEach((seg) => {
      if (seg.count <= 0) return
      const w = (seg.count / totals.total) * barW
      doc.setFillColor(seg.color[0], seg.color[1], seg.color[2])
      doc.rect(cursorX, barY, w, barH, 'F')
      cursorX += w
    })

    // Compact legend line
    doc.setFontSize(7.5)
    let legendX = barX
    const legendY = barY + 9.5
    segments.forEach((seg) => {
      const pct = Math.round((seg.count / totals.total) * 100)
      doc.setFillColor(seg.color[0], seg.color[1], seg.color[2])
      doc.rect(legendX, legendY - 2.3, 2.5, 2.5, 'F')
      doc.setTextColor(55, 65, 81)
      const text = `${seg.label}: ${seg.count} (${pct}%)`
      doc.text(text, legendX + 3.5, legendY)
      legendX += doc.getTextWidth(text) + 7
    })
  }

  // Fit compactly onto 1 page A4
  const body = rows.map((r, idx) => [
    String(idx + 1),
    r.nama,
    String(r.hadir),
    String(r.tepatWaktu),
    String(r.terlambat),
    String(r.izin),
    String(r.sakit),
    String(r.alpha),
    `${r.persentase}%`,
  ])

  const rowPadding = rows.length > 26 ? 1.1 : 1.7
  const fontSize = rows.length > 26 ? 7.5 : 8.2

  autoTable(doc, {
    startY: 37,
    head: [['No', 'Nama Guru', 'Hadir', 'Tepat', 'Telat', 'Izin', 'Sakit', 'Alpha', '% Hadir']],
    body,
    styles: { fontSize, cellPadding: rowPadding, overflow: 'ellipsize' },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 14, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 13, halign: 'center' },
      6: { cellWidth: 13, halign: 'center' },
      7: { cellWidth: 14, halign: 'center' },
      8: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [249, 250, 251] },
    margin: { left: 12, right: 12, bottom: 12 },
    didParseCell: (dataCell) => {
      if (dataCell.section === 'body' && dataCell.column.index === 8) {
        const pct = parseInt(String(dataCell.cell.raw || '0'), 10)
        if (pct >= 90) {
          dataCell.cell.styles.textColor = [5, 150, 105]
        } else if (pct >= 75) {
          dataCell.cell.styles.textColor = [217, 119, 6]
        } else {
          dataCell.cell.styles.textColor = [220, 38, 38]
        }
      }
    },
  })

  doc.save(`Rekap_Persentase_Kehadiran_${startDate}_${endDate}.pdf`)
}
