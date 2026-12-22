import { jsPDF } from 'jspdf';
import type { AuditDraft, Severity } from '../types/audit';

const SEVERITY_META: Record<Severity, { label: string; rgb: [number, number, number] }> = {
  ok: { label: 'CONFORME', rgb: [22, 163, 74] },
  info: { label: 'OBSERVATION', rgb: [37, 99, 235] },
  warning: { label: 'À SURVEILLER', rgb: [217, 119, 6] },
  critical: { label: 'URGENT / CRITIQUE', rgb: [220, 38, 38] },
};

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  return 'JPEG';
}

export function generateAuditPdfBlob(draft: AuditDraft): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  // Bandeau d'en-tête + logo entreprise
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text("RAPPORT D'AUDIT DE TOITURE", margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const subtitle = draft.companyName.trim()
    ? `${draft.companyName.trim()}  •  ${draft.title}`
    : draft.title;
  doc.text(subtitle, margin, 19);

  doc.setFontSize(8.5);
  doc.text(`Édité le ${new Date().toLocaleDateString('fr-FR')}`, margin, 25.5);

  if (draft.companyLogoDataUrl) {
    try {
      const props = doc.getImageProperties(draft.companyLogoDataUrl);
      const maxW = 34;
      const maxH = 22;
      const ratio = Math.min(maxW / props.width, maxH / props.height);
      const drawW = props.width * ratio;
      const drawH = props.height * ratio;
      const logoX = pageWidth - margin - drawW;
      const logoY = (30 - drawH) / 2;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(logoX - 1.5, logoY - 1.5, drawW + 3, drawH + 3, 1.5, 1.5, 'F');
      doc.addImage(
        draft.companyLogoDataUrl,
        detectImageFormat(draft.companyLogoDataUrl),
        logoX,
        logoY,
        drawW,
        drawH
      );
    } catch {
      // Ignore un logo illisible sans bloquer la génération du PDF
    }
  }

  y = 38;

  // Bloc Client & Toiture
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 30, 2, 2, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Client : ${draft.client.fullName || 'Non renseigné'}`, margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const fullAddress = [draft.client.address, draft.client.postalCode, draft.client.city]
    .filter(Boolean)
    .join(' ');
  doc.text(`Adresse : ${fullAddress || 'Non renseignée'}`, margin + 4, y + 13);
  doc.text(
    `Contact : ${[draft.client.phone, draft.client.email].filter(Boolean).join('  •  ') || '—'}`,
    margin + 4,
    y + 19
  );
  doc.text(`Type de couverture : ${draft.roofType.trim() || 'Non précisé'}`, margin + 4, y + 25);

  y += 38;

  // Synthèse générale
  if (draft.globalSummary.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Synthèse générale & préconisations', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const summaryLines = doc.splitTextToSize(draft.globalSummary.trim(), contentWidth);
    doc.text(summaryLines, margin, y);
    y += summaryLines.length * 5 + 8;
  }

  // Liste des constats
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Constats détaillés (${draft.items.length})`, margin, y);
  y += 6;

  draft.items.forEach((item, idx) => {
    const hasPhoto = Boolean(item.photoDataUrl);
    const textColWidth = hasPhoto ? contentWidth - 74 : contentWidth - 8;
    const captionLines = doc.splitTextToSize(
      item.caption.trim() || 'Aucune observation saisie.',
      textColWidth
    );
    const textHeight = Math.max(18, captionLines.length * 4.8 + 14);
    const cardHeight = hasPhoto ? Math.max(58, textHeight + 6) : textHeight + 6;

    if (y + cardHeight > 280) {
      doc.addPage();
      y = 18;
    }

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, y, contentWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${idx + 1}. ${item.category}`, margin + 4, y + 7);

    const sev = SEVERITY_META[item.severity];
    doc.setFillColor(sev.rgb[0], sev.rgb[1], sev.rgb[2]);
    doc.roundedRect(margin + 4, y + 10, 38, 5.5, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.text(sev.label, margin + 6, y + 13.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(captionLines, margin + 4, y + 21);

    if (item.photoDataUrl) {
      try {
        const props = doc.getImageProperties(item.photoDataUrl);
        const maxW = 64;
        const maxH = cardHeight - 8;
        const ratio = Math.min(maxW / props.width, maxH / props.height);
        const drawW = props.width * ratio;
        const drawH = props.height * ratio;
        const imgX = margin + contentWidth - drawW - 4;
        const imgY = y + (cardHeight - drawH) / 2;
        doc.addImage(
          item.photoDataUrl,
          detectImageFormat(item.photoDataUrl),
          imgX,
          imgY,
          drawW,
          drawH
        );
      } catch {
        // Ignore une image corrompue sans bloquer le PDF
      }
    }

    y += cardHeight + 5;
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${p} / ${totalPages}`, pageWidth - margin - 18, 290);
  }

  return doc.output('blob');
}