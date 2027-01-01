import { loose } from "@/lib/legacyTypes";
import { formatCoverage } from '@/utils/coverageWeeks';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { sortInvoiceLines } from "./invoiceLineSort";
import australiaLogo from '@/assets/certificates/au/gaonhae-logo.jpg';

import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { buildPaynowPayload } from '@/utils/paynowQr';
import { reserveInvoicePaymentReference } from '@/services/paynowService';
import { isClassLineItem } from '@/utils/invoiceLineType';

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  tax_rate: number;
  tax_amount: number;
  metadata?: {
    term_id?: string | undefined;
    grading_slot_id?: string | undefined;
    line_discount?: {
      type?: 'amount' | 'percentage' | undefined;
      value?: number | undefined;
      // Legacy keys (older invoices)
      discount_type?: 'amount' | 'percentage' | undefined;
      discount_value?: number | undefined;
    } | undefined;
    [key: string]: any;
  } | undefined;
  size_variant?: string | null | undefined;
  design?: string | null | undefined;
  term_info?: string | undefined;      // e.g., "Term 1 2026 (19 Jan - 10 Apr)"
  grading_info?: string | undefined;   // e.g., "11 Apr 2026 at 08:40"
}

export interface InvoiceTemplate {
  letterhead_url?: string | undefined;
  logo_url?: string | undefined;
  paynow_qr_url?: string | undefined;
  country?: string | undefined;
  default_notes?: string | undefined;
  footer_text?: string | undefined;
  bank_transfer_info?: string | undefined;
}

export interface InvoiceData {
  id: string;
  customer_type?: string | null | undefined;
  invoice_number: string;
  issue_date: string | null;
  due_date: string | null;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  refunded_amount?: number | undefined;
  notes: string | null;
  status: string | null;
  student?: {
    name: string;
    address?: string | null | undefined;
    phone?: string | null | undefined;
    email?: string | null | undefined;
    whatsapp?: string | null | undefined;
  } | undefined;
  items?: InvoiceItem[] | undefined;
  branch?: {
    name: string;
    address?: string | undefined;
  } | undefined;
  template?: InvoiceTemplate | undefined;
}

interface LoadedImage {
  data: string;
  width: number;
  height: number;
}

/** PayNow QR for the balance due, with its own payment ID. Null when nothing is due or PayNow is not set up. */
const balanceQr = async (invoice: InvoiceData): Promise<{ data: string; label: string } | null> => {
  if (!(Number(invoice.balance_due) > 0) || invoice.template?.country !== 'SG') return null;
  try {
    const ref = await reserveInvoicePaymentReference(invoice.id);
    if (!ref) return null;
    // No expiry: families often pay a PDF days later.
    const payload = buildPaynowPayload({ uen: ref.uen, name: ref.name, amount: Number(ref.amount), reference: ref.reference });
    return { data: await QRCode.toDataURL(payload, { width: 360, margin: 1, errorCorrectionLevel: 'M' }), label: `S$${Number(ref.amount).toFixed(2)} · ${ref.reference}` };
  } catch (e) {
    console.warn('PayNow QR for this invoice is not available', e);
    return null;
  }
};

const loadImage = (url: string, maxWidth = 300, maxHeight = 300): Promise<LoadedImage | null> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Downscale to target render size
      let w = img.width;
      let h = img.height;
      if (w > maxWidth || h > maxHeight) {
        const scale = Math.min(maxWidth / w, maxHeight / h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          data: canvas.toDataURL('image/jpeg', 0.7),
          width: w,
          height: h
        });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
};

// Symbol for the invoice currently being rendered (S$ / A$ from its branch-country template).
let currentSymbol = 'S$';
const setCurrencyFor = (invoice: { template?: { country?: string | undefined } | null | undefined }) => {
  currentSymbol = invoice.template?.country === 'AU' ? 'A$' : 'S$';
};
const formatCurrency = (amount: number): string => {
  const n = Number(amount) || 0;
  return `${n < 0 ? '-' : ''}${currentSymbol}${Math.abs(n).toFixed(2)}`;
};


const normalizeInvoiceStatus = (status: string | null | undefined): string => {
  if (!status) return 'unpaid';
  if (status === 'draft' || status === 'sent') return 'unpaid';
  if (status === 'partial') return 'partially_paid';
  return status;
};

const resolveInvoiceStatus = (invoice: InvoiceData): string => {
  const normalizedStatus = normalizeInvoiceStatus(invoice.status);

  if (['cancelled', 'refunded', 'verified', 'overdue'].includes(normalizedStatus)) {
    return normalizedStatus;
  }

  const total = Number(invoice.total_amount || 0);
  const paid = Number(invoice.amount_paid || 0);
  const rawBalance = invoice.balance_due ?? total - paid;
  const balance = Math.max(0, Number(rawBalance || 0));

  if (paid > 0 && balance > 0) return 'partially_paid';
  if (total > 0 && balance <= 0) return 'paid';

  return normalizedStatus;
};

/** Appends the saved colour/design and size to a line's description, e.g. "Uniform — Size 140". */
export const withVariantLabel = (item: InvoiceItem): InvoiceItem => {
  const md = (item.metadata || {}) as any;
  const design = String(item.design ?? md.design ?? '').trim();
  const size = String(md.size || item.size_variant || '').trim();
  const parts = [design && `Design: ${design}`, size && `Size ${size}`].filter(Boolean) as string[];
  const desc = item.description || '';
  if (!parts.length || (size && desc.includes(size) && (!design || desc.includes(design)))) return item;
  return { ...item, description: `${desc} \u2014 ${parts.join(' \u00b7 ')}` };
};

export const generateInvoicePDF = async (invoice: InvoiceData): Promise<jsPDF> => {
  if (!invoice.template?.country || !invoice.template.letterhead_url?.trim()) {
    throw new Error('The country invoice template and letterhead are required to generate this PDF');
  }
  setCurrencyFor(invoice);
  invoice = { ...invoice, items: (invoice.items || []).map(withVariantLabel) };
  const doc = new jsPDF({ compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const isExt = invoice.customer_type === 'external';
  // External invoices use a compact layout (20% less top margin, ~25% tighter gaps) to fit one page.
  const g = (n: number) => (isExt ? Math.max(3, n * 0.75) : n);
  let yPos = isExt ? 16 : 20;

  // Load and add logo with proper aspect ratio (downscaled to ~200px)
  const savedLogo = invoice.template!.logo_url ? await loadImage(invoice.template!.logo_url, 200, 200) : null;
  // The saved Australian storage object can be missing; retain branding without replacing its country letterhead.
  const logoResult = savedLogo ?? (invoice.template!.country === 'AU' ? await loadImage(australiaLogo, 200, 200) : null);
  const targetLogoHeight = 18.54; // Fixed height (18 * 1.03 = 18.54), width calculated to maintain aspect ratio
  let logoWidth = 0;
  let logoHeight = 0;
  
  if (logoResult) {
    // Calculate width to maintain aspect ratio
    const aspectRatio = logoResult.width / logoResult.height;
    logoHeight = targetLogoHeight;
    logoWidth = targetLogoHeight * aspectRatio;
    doc.addImage(logoResult.data, 'JPEG', margin, yPos, logoWidth, logoHeight, undefined, 'FAST');
  }
  
  // Render letterhead text (multi-line company info) to the right of logo
  const letterheadText = invoice.template?.letterhead_url;
  const textStartX = margin + (logoResult ? logoWidth + 5 : 0); // Offset if logo exists
  
  let letterheadLines: string[] = [];
  if (letterheadText && letterheadText.trim()) {
    // Wrap the saved letterhead within the page, beside the country logo.
    doc.setFontSize(9);
    letterheadLines = letterheadText.split('\n').flatMap(line => doc.splitTextToSize(line.trim(), Math.max(40, pageWidth - margin - textStartX)) as string[]);
    doc.setFont('helvetica', 'bold');
    
    letterheadLines.forEach((line, index) => {
      // First line bold, rest normal
      if (index > 0) {
        doc.setFont('helvetica', 'normal');
      }
      doc.text(line.trim(), textStartX, yPos + 5 + (index * 5));
    });
  }

  // Place the title below the full letterhead so neither country's long details overlap it.
  const headerHeight = Math.max(logoHeight, 5 + letterheadLines.length * 5);
  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE', pageWidth - margin, yPos + headerHeight + 10, { align: 'right' });

  yPos += headerHeight + g(17);

  // Draw a line
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += g(10);

  // Invoice details section
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Number:', margin, yPos);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.invoice_number, margin + 35, yPos);

  doc.setFont('helvetica', 'bold');
  doc.text('Issue Date:', pageWidth - margin - 60, yPos);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(invoice.issue_date), pageWidth - margin - 25, yPos);

  yPos += g(7);

  doc.setFont('helvetica', 'bold');
  doc.text('Status:', margin, yPos);
  doc.setFont('helvetica', 'normal');
  
  // Resolve status with financial-state fallback to prevent stale DB status in PDFs
  const rawStatus = resolveInvoiceStatus(invoice);
  
  const statusDisplayMap: Record<string, string> = {
    'paid': 'Paid',
    'unpaid': 'Unpaid',
    'partially_paid': 'Partially Paid',
    'overdue': 'Overdue',
    'verified': 'Paid & Verified',
    'cancelled': 'Cancelled',
    'refunded': 'Refunded',
  };
  const statusText = statusDisplayMap[rawStatus] || rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
  
  // Apply color coding
  if (rawStatus === 'paid' || rawStatus === 'verified') {
    doc.setTextColor(34, 139, 34); // Forest green
  } else if (rawStatus === 'unpaid' || rawStatus === 'overdue') {
    doc.setTextColor(220, 53, 69); // Red
  } else if (rawStatus === 'partially_paid') {
    doc.setTextColor(204, 133, 0); // Dark yellow/orange
  } else if (rawStatus === 'cancelled' || rawStatus === 'refunded') {
    doc.setTextColor(108, 117, 125); // Grey
  }
  
  doc.text(statusText, margin + 35, yPos);
  doc.setTextColor(0, 0, 0); // Reset to black

  doc.setFont('helvetica', 'bold');
  doc.text('Due Date:', pageWidth - margin - 60, yPos);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(invoice.due_date), pageWidth - margin - 25, yPos);

  yPos += g(15);

  // Bill To section
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', margin, yPos);
  yPos += g(7);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  if (invoice.student) {
    doc.text(invoice.student.name, margin, yPos);
    yPos += g(5);
    if (invoice.student.address) {
      doc.text(invoice.student.address, margin, yPos);
      yPos += g(5);
    }
    if (invoice.student.phone) {
      doc.text(`Phone: ${invoice.student.phone}`, margin, yPos);
      yPos += g(5);
    }
    if (invoice.student.email) {
      doc.text(`Email: ${invoice.student.email}`, margin, yPos);
      yPos += g(5);
    }
  }

  yPos += g(10);

  // Items table header
  const tableStartY = yPos;
  // Table header background
  doc.setFillColor(245, 245, 245);
  doc.rect(margin, yPos - (isExt ? 4.5 : 5), pageWidth - margin * 2, isExt ? 7 : 10, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  // External layout columns (right edges): Qty, Unit Price, Discount, Tax, Total
  const extCols = { qty: pageWidth - margin - 104, unit: pageWidth - margin - 80, disc: pageWidth - margin - 56, tax: pageWidth - margin - 30, total: pageWidth - margin - 2 };
  doc.text('Products/Services', margin + 2, yPos);
  if (isExt) {
    doc.text('Qty', extCols.qty, yPos, { align: 'right' });
    doc.text('Unit Price', extCols.unit, yPos, { align: 'right' });
    doc.text('Discount', extCols.disc, yPos, { align: 'right' });
    doc.text('Tax', extCols.tax, yPos, { align: 'right' });
    doc.text('Total', extCols.total, yPos, { align: 'right' });
  } else {
    doc.text('Qty', pageWidth - margin - 30, yPos, { align: 'right' });
    doc.text('Total', pageWidth - margin - 2, yPos, { align: 'right' });
  }

  yPos += isExt ? 7 : 8;

  // Table rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const printedLines = (invoice.items || []).reduce((n, it) => n + (doc.splitTextToSize(it.description, extCols.qty - 12 - margin - 2) as string[]).length, 0);
  const fitsOnePage = isExt && ((invoice.items?.length ?? 0) <= 6 || printedLines <= 12);
  if (invoice.items && invoice.items.length > 0) {
    sortInvoiceLines(invoice.items).forEach((item) => {
      // Check if we need a new page
      if (yPos > 240) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      const isRefunded = (item.metadata as any)?.refunded === true;
      if (isExt) {
        const m = item.description.match(/\s*\(less (\$)?([\d.]+)(%)?\)\s*$/);
        const clean = m ? item.description.slice(0, m.index) : item.description;
        const qty = Number(item.quantity ?? 1), unit = Number(item.unit_price ?? 0), tax = Number(item.tax_amount ?? 0), tot = Number(item.total_amount ?? 0);
        const gross = qty * unit;
        let disc = 0;
        if (m) disc = Math.min(gross, Math.round((m[1] ? Number(m[2]) : gross * Number(m[2]) / 100) * 100) / 100);
        const net = Math.round((gross - disc) * 100) / 100;
        const taxShown = tax > 0 ? tax : tot - net > 0.004 ? Math.round((tot - net) * 100) / 100
          : Number(item.tax_rate) > 0 ? Math.round((tot - tot / (1 + Number(item.tax_rate))) * 100) / 100 : 0;
        const wrapped = doc.splitTextToSize(clean, extCols.qty - 12 - margin - 2) as string[];
        if (yPos + wrapped.length * 4.5 > 270) { doc.addPage(); yPos = 20; }
        doc.text(wrapped, margin + 2, yPos);
        doc.text(String(qty), extCols.qty, yPos, { align: 'right' });
        doc.text(formatCurrency(unit), extCols.unit, yPos, { align: 'right' });
        doc.text(disc > 0 ? `-${formatCurrency(disc)}` : '-', extCols.disc, yPos, { align: 'right' });
        doc.text(formatCurrency(taxShown), extCols.tax, yPos, { align: 'right' });
        doc.text(formatCurrency(tot), extCols.total, yPos, { align: 'right' });
        yPos += 5 + (wrapped.length - 1) * 3.6;
        return;
      }
      const desc = item.description.substring(0, 80);
      const amt = formatCurrency(item.total_amount);
      if (isRefunded) doc.setTextColor(130, 130, 130);
      doc.text(desc, margin + 2, yPos);
      doc.text(amt, pageWidth - margin - 2, yPos, { align: 'right' });
      if (invoice.customer_type === 'external' || (!isClassLineItem(item) && !(item.metadata as any)?.discount_kind)) {
        doc.text(String(item.quantity ?? 1), pageWidth - margin - 30, yPos, { align: 'right' });
      }
      if (isRefunded) {
        doc.setDrawColor(130, 130, 130);
        doc.line(margin + 2, yPos - 1.2, margin + 2 + doc.getTextWidth(desc), yPos - 1.2);
        const aw = doc.getTextWidth(amt);
        doc.line(pageWidth - margin - 2 - aw, yPos - 1.2, pageWidth - margin - 2, yPos - 1.2);
        doc.setFontSize(8);
        doc.text('Refunded as credit', margin + 2, yPos + 4.5);
        doc.setTextColor(0, 0, 0);
        yPos += 4.5;
      }
      
      yPos += g(6);

      // Add grading info if available (gray, smaller text - 9pt)
      if (item.grading_info) {
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(`  Grading: ${item.grading_info}`, margin + 2, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += g(5);
      }

      // Weeks this class line pays for
      if ((item.metadata as any)?.coverage_start && (item.metadata as any)?.coverage_end && !(item.metadata as any)?.discount_kind) {
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(`  Covers: ${formatCoverage((item.metadata as any).coverage_start, (item.metadata as any).coverage_end)}`, margin + 2, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += g(5);
      }

      // Add term info if available (gray, smaller text - 9pt)
      if (item.term_info) {
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(`  ${item.term_info}`, margin + 2, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += g(5);
      }

      yPos += g(2);
    });
  } else {
    doc.text('No items', margin + 2, yPos);
    yPos += g(7);
  }

  // Draw line after items
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += g(10);

  // Totals section (aligned right)
  const totalsX = pageWidth - margin - 80;
  
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const isAustralian = invoice.template!.country === 'AU';
  const gstPct = invoice.tax_amount > 0
    ? isAustralian ? 10 : 9
    : null;
  doc.text(gstPct ? 'Subtotal (before GST):' : 'Subtotal:', totalsX, yPos);
  doc.text(formatCurrency(invoice.subtotal), pageWidth - margin - 2, yPos, { align: 'right' });
  yPos += g(6);

  // Discount sits after subtotal and before GST (GST is charged on the discounted amount).
  if (invoice.discount_amount > 0) {
    doc.text('Discount:', totalsX, yPos);
    doc.text(`-${formatCurrency(invoice.discount_amount)}`, pageWidth - margin - 2, yPos, { align: 'right' });
    yPos += g(6);
  }

  doc.text(gstPct ? `GST (${gstPct}%${isAustralian ? ' included' : ''}):` : 'GST:', totalsX, yPos);
  doc.text(formatCurrency(invoice.tax_amount), pageWidth - margin - 2, yPos, { align: 'right' });
  yPos += g(6);

  // Total line
  doc.setDrawColor(100, 100, 100);
  doc.line(totalsX - 5, yPos - 2, pageWidth - margin, yPos - 2);
  yPos += g(4);

  // Total (reduced from 11pt to 10pt)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Total:', totalsX, yPos);
  doc.text(formatCurrency(invoice.total_amount), pageWidth - margin - 2, yPos, { align: 'right' });
  yPos += g(8);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Amount Paid:', totalsX, yPos);
  doc.text(formatCurrency(invoice.amount_paid), pageWidth - margin - 2, yPos, { align: 'right' });
  yPos += g(6);

  if (Number(invoice.refunded_amount || 0) > 0) {
    doc.text('Refunded as Credit:', totalsX, yPos);
    doc.text(`-${formatCurrency(Number(invoice.refunded_amount))}`, pageWidth - margin - 2, yPos, { align: 'right' });
    yPos += g(6);
  }

  // Balance Due (increased from 10pt to 11pt)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Balance Due:', totalsX, yPos);
  doc.text(formatCurrency(invoice.balance_due), pageWidth - margin - 2, yPos, { align: 'right' });

  yPos += g(20);

  // Notes, Bank Transfer Info and PayNow QR Code section
  const paynow = await balanceQr(invoice);
  const hasQrCode = paynow || invoice.template?.paynow_qr_url;
  const hasDefaultNotes = invoice.template?.default_notes?.trim();
  const hasInvoiceNotes = invoice.notes?.trim();
  const hasBankTransferInfo = invoice.template?.bank_transfer_info?.trim();
  
  if (hasQrCode || hasDefaultNotes || hasInvoiceNotes || hasBankTransferInfo) {
    // Check if we need a new page
    if (yPos > (fitsOnePage ? 260 : 220)) {
      doc.addPage();
      yPos = 20;
    }
    
    const qrSize = 30;
    let qrData: LoadedImage | null = null;
    
    // Load QR code if available
    if (paynow) {
      qrData = { data: paynow.data, width: 360, height: 360 };
    } else if (hasQrCode) {
      qrData = await loadImage(invoice.template!.paynow_qr_url!, 168, 168);
    }
    
    // Calculate max width for notes (leave space for bank info/QR if present)
    const rightColumnWidth = 60; // Width for bank transfer info + QR
    const hasRightColumn = hasBankTransferInfo || qrData;
    const notesMaxWidth = hasRightColumn ? (pageWidth - margin * 2 - rightColumnWidth - 10) : (pageWidth - margin * 2);
    const notesStartY = yPos;
    const rightColumnX = pageWidth - margin - rightColumnWidth;
    
    // Render notes on the left
    if (hasDefaultNotes || hasInvoiceNotes) {
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('Notes:', margin, yPos);
      yPos += g(6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isExt ? 8 : 9);
      
      // Template default notes first
      if (hasDefaultNotes) {
        const splitDefaultNotes = doc.splitTextToSize(invoice.template!.default_notes!, notesMaxWidth);
        doc.text(splitDefaultNotes, margin, yPos);
        yPos += splitDefaultNotes.length * (isExt ? 3.4 : 4) + g(4);
      }
      
      // Invoice-specific notes
      if (hasInvoiceNotes) {
        const splitNotes = doc.splitTextToSize(invoice.notes!, notesMaxWidth);
        doc.text(splitNotes, margin, yPos);
        yPos += splitNotes.length * (isExt ? 3.4 : 4);
      }
    }
    
    // Render bank transfer info on the right (above QR code)
    let bankInfoEndY = notesStartY;
    if (hasBankTransferInfo) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('Bank Transfer:', rightColumnX, notesStartY);
      doc.setFont('helvetica', 'normal');
      
      const bankLines = invoice.template!.bank_transfer_info!.split('\n').flatMap(line => doc.splitTextToSize(line.trim(), rightColumnWidth) as string[]);
      let bankY = notesStartY + 5;
      bankLines.forEach((line) => {
        doc.text(line.trim(), rightColumnX, bankY);
        bankY += isExt ? 3.5 : 4;
      });
      bankInfoEndY = bankY + 2;
    }
    
    // Add QR code on the right (below bank transfer info)
    if (qrData) {
      let qrStartY = hasBankTransferInfo ? bankInfoEndY : notesStartY;
      const footerTop = doc.internal.pageSize.getHeight() - (paynow ? 36 : 22);
      let size = Math.min(qrSize, footerTop - qrStartY);
      if (size < (fitsOnePage ? 18 : 24)) {
        doc.addPage();
        qrStartY = 20;
        size = qrSize;
      }
      doc.addImage(qrData.data, paynow ? 'PNG' : 'JPEG', rightColumnX, qrStartY, size, size, undefined, 'FAST');
      if (paynow) {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text('PayNow · fixed amount', rightColumnX, qrStartY + size + 3);
        doc.text(paynow.label, rightColumnX, qrStartY + size + 6);
        doc.text('Amount valid for this copy only.', rightColumnX, qrStartY + size + 9);
        doc.text('Download a new copy after any payment.', rightColumnX, qrStartY + size + 12);
      }
      // Ensure yPos accounts for QR height if notes are shorter
      const qrEndY = qrStartY + size + (paynow ? 12 : 0);
      if (yPos < qrEndY) {
        yPos = qrEndY;
      }
    } else if (hasBankTransferInfo && yPos < bankInfoEndY) {
      yPos = bankInfoEndY;
    }
    
    yPos += g(10);
  }

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 15;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(128, 128, 128);
  const footerText = invoice.template?.footer_text?.trim() || 'Thank you for your business!';
  doc.text(footerText, pageWidth / 2, footerY, { align: 'center' });
  doc.text(`Generated on ${formatDateTime(new Date())}`, pageWidth / 2, footerY + 5, { align: 'center' });

  return doc;
};

export const downloadInvoicePDF = async (invoice: InvoiceData): Promise<void> => {
  const doc = await generateInvoicePDF(invoice);
  doc.save(`Invoice_${invoice.invoice_number}.pdf`);
};

export const getInvoicePDFBlob = async (invoice: InvoiceData): Promise<Blob> => {
  const doc = await generateInvoicePDF(invoice);
  return doc.output('blob');
};

export const getInvoicePDFBase64 = async (invoice: InvoiceData): Promise<string> => {
  const doc = await generateInvoicePDF(invoice);
  return loose(doc.output('datauristring').split(',')[1]);
};

// Phone target normalization helpers
// Strip invisible/zero-width characters and normalize Unicode before any further cleanup.
// Covers: zero-width space (U+200B), ZWNJ (U+200C), ZWJ (U+200D), BOM/word-joiner
// (U+FEFF, U+2060), non-breaking spaces (U+00A0, U+202F, U+205F), ideographic space (U+3000),
// and the soft hyphen (U+00AD).
const HIDDEN_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF\u00A0\u202F\u205F\u3000\u00AD]/g;
const stripHiddenAndTrim = (v: string): string =>
  (v ?? '').normalize('NFKC').replace(HIDDEN_CHARS_RE, '').trim();

// WhatsApp deep links require digits-only (no '+', no spaces).
export const normalizeWhatsAppTarget = (v: string): string =>
  stripHiddenAndTrim(v).replace(/\D/g, '');
// SMS scheme keeps the leading '+' for international dialing; only strip formatting chars.
const normalizeSmsTarget = (v: string): string =>
  stripHiddenAndTrim(v).replace(/[\s\-\(\)]/g, '');

/**
 * Returns true if the raw value contains at least one digit after stripping
 * hidden characters and whitespace. Use as a pre-check before opening WhatsApp.
 */
export const hasUsableMobileNumber = (v?: string | null): boolean =>
  !!v && stripHiddenAndTrim(v).replace(/\D/g, '').length > 0;

export interface SmsTermInfo {
  name?: string | undefined;
  start_date?: string | undefined;
  end_date?: string | undefined;
}

/**
 * Build the rich term-reminder message body shared by SMS and WhatsApp.
 * Includes opening (ending + upcoming term with date range), itemized list,
 * total, bank transfer details, and the Gaonhae signature.
 */
/**
 * Split invoice items into positive (real products) and discount (negative) lines.
 * Returns formatted lines for the SMS/WhatsApp body.
 */
const buildItemAndDiscountLines = (invoice: InvoiceData): string[] => {
  setCurrencyFor(invoice as any);
  const lines: string[] = [];
  const items = sortInvoiceLines(invoice.items || []);

  if (items.length === 0) {
    lines.push('No items');
  } else {
    // Positive (or zero) line items rendered normally; per-line discount (if any)
    // is rendered as a separate "Discount: -$X" line directly underneath, with
    // the item itself shown at its GROSS price (quantity × unit_price) so the
    // discount is visible and the math reads transparently.
    items
      .filter(item => (item.total_amount ?? 0) >= 0)
      .forEach(item => {
        const ld = item.metadata?.line_discount;
        const dType = (ld?.type ?? ld?.discount_type) as 'amount' | 'percentage' | undefined;
        const dValue = Number(ld?.value ?? ld?.discount_value ?? 0);
        const gross = (item.quantity ?? 0) * (item.unit_price ?? 0);

        if (dValue > 0 && gross > 0) {
          const discountAmt = dType === 'percentage' ? gross * (dValue / 100) : dValue;
          lines.push(`${item.description} \u2013 ${formatCurrency(gross)}`);
          lines.push(`Discount: -${formatCurrency(discountAmt)}`);
        } else {
          lines.push(`${item.description} \u2013 ${formatCurrency(item.total_amount)}`);
        }
      });

    // Negative line items rendered as discount lines using their description
    items
      .filter(item => (item.total_amount ?? 0) < 0)
      .forEach(item => {
        const label = item.description?.trim() || 'Discount';
        lines.push(`${label}: -${formatCurrency(Math.abs(item.total_amount))}`);
      });
  }

  // Header-level discount (manual discount on the invoice itself)
  if ((invoice.discount_amount ?? 0) > 0) {
    lines.push(`Discount: -${formatCurrency(invoice.discount_amount)}`);
  }

  return lines;
};

// Greeting based on sender's local clock
const buildGreeting = (): string => {
  const hour = new Date().getHours();
  const timeOfDay = hour >= 5 && hour < 12
    ? 'Morning'
    : hour >= 12 && hour < 18
      ? 'Afternoon'
      : 'Evening';
  return `Good ${timeOfDay},`;
};

// Term-context opening sentence (or empty if there is no usable info)
const buildTermOpening = (
  terms?: { current?: SmsTermInfo | null | undefined; next?: SmsTermInfo | null | undefined }
): string => {
  const currentName = terms?.current?.name?.trim() || 'the current term';
  const explicitNextName = terms?.next?.name?.trim();
  const deriveNextName = (cur?: string): string | null => {
    if (!cur) return null;
    const m = cur.match(/^Term\s+(\d+)\s+(\d{4})$/i);
    if (!m) return null;
    return `Term ${parseInt(m[1]!, 10) + 1} ${m[2]}`;
  };
  const nextName = explicitNextName || deriveNextName(terms?.current?.name?.trim()) || 'The next term';

  const nextStart = terms?.next?.start_date ? formatDate(terms.next.start_date) : null;
  const nextEnd = terms?.next?.end_date ? formatDate(terms.next.end_date) : null;
  const nextRange = nextStart && nextEnd ? ` and will run from ${nextStart} to ${nextEnd}` : '';

  // Dynamic "commence" phrase based on days until next term start
  const commencePhrase = ((): string => {
    const startStr = terms?.next?.start_date;
    if (!startStr) return 'will commence soon';
    const startDate = new Date(startStr);
    if (isNaN(startDate.getTime())) return 'will commence soon';
    const startMidnight = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((startMidnight.getTime() - todayMidnight.getTime()) / 86400000);
    if (days <= 0) return 'has commenced';
    if (days === 1) return 'will commence tomorrow';
    if (days >= 2 && days <= 6) return `will commence in ${days} days`;
    if (days >= 7 && days <= 13) return 'will commence next week';
    return `will commence in ${days} days`;
  })();

  return `We have now reached the end of ${currentName}. ${nextName} ${commencePhrase}${nextRange}.`;
};

export const buildTermReminderMessage = (
  invoice: InvoiceData,
  terms?: { current?: SmsTermInfo | null | undefined; next?: SmsTermInfo | null | undefined }
): string => {
  const itemsList = buildItemAndDiscountLines(invoice).join('\n');
  const bankInfo = invoice.template?.bank_transfer_info?.trim() || '(Bank transfer details not configured)';
  const opening = buildTermOpening(terms);
  const greeting = buildGreeting();
  const studentName = invoice.student?.name?.trim() || 'your child';

  return (
    `${greeting}\n\n` +
    `${opening}\n\n` +
    `Kindly arrange payment for ${studentName} before the start of the term as follows:\n\n` +
    `${itemsList}\n` +
    `Subtotal: ${formatCurrency(invoice.balance_due)}\n\n` +
    `Payment can be made via bank transfer using the details below:\n${bankInfo}\n\n` +
    `Thank you for your continued support.\n` +
    `Gaonhae Taekwondo${invoice.branch?.name ? ` ${invoice.branch.name}` : ''}`
  );
};

/**
 * Combined reminder for multiple invoices (typically siblings sharing an email).
 * Each invoice renders as its own block with items, discount lines, and a subtotal,
 * followed by a Grand Total, single bank-transfer block, and signature.
 */
export const buildCombinedReminderMessage = (
  invoices: InvoiceData[],
  terms?: { current?: SmsTermInfo | null | undefined; next?: SmsTermInfo | null | undefined }
): string => {
  const greeting = buildGreeting();
  const opening = buildTermOpening(terms);

  // Distinct student count → drives singular/plural intro
  const distinctStudentNames = new Set(
    invoices.map(inv => (inv.student?.name?.trim() || '').toLowerCase()).filter(Boolean)
  );
  const isPlural = distinctStudentNames.size > 1;
  const introLine = `Kindly arrange payment for ${isPlural ? 'your children' : 'your child'} before the start of the term:`;

  // Per-invoice blocks
  const blocks = invoices.map(inv => {
    const studentName = (inv.student?.name?.trim() || 'Student').toUpperCase();
    const lines = [`${studentName} \u2014 Invoice ${inv.invoice_number}`];
    lines.push(...buildItemAndDiscountLines(inv));
    lines.push(`Subtotal: ${formatCurrency(inv.balance_due)}`);
    return lines.join('\n');
  }).join('\n\n');

  const grandTotal = invoices.reduce((sum, inv) => sum + (inv.balance_due || 0), 0);

  // Bank transfer info from the first invoice's template (all invoices share the same branch)
  const bankInfo = invoices[0]?.template?.bank_transfer_info?.trim() || '(Bank transfer details not configured)';
  const branchName = invoices[0]?.branch?.name;

  return (
    `${greeting}\n\n` +
    `${opening}\n\n` +
    `${introLine}\n\n` +
    `${blocks}\n\n` +
    `Grand Total: ${formatCurrency(grandTotal)}\n\n` +
    `Payment can be made via bank transfer using the details below:\n${bankInfo}\n\n` +
    `Thank you for your continued support.\n` +
    `Gaonhae Taekwondo${branchName ? ` ${branchName}` : ''}`
  );
};

export const shareInvoiceViaWhatsApp = async (
  invoice: InvoiceData,
  whatsappNumber: string,
  terms?: { current?: SmsTermInfo | null | undefined; next?: SmsTermInfo | null | undefined }
): Promise<void> => {
  // Digits-only target (wa.me / whatsapp:// require no '+', no spaces, no hidden chars)
  const digits = normalizeWhatsAppTarget(whatsappNumber);
  if (!digits) {
    // Caller is expected to pre-validate; guard here too so we never open a broken link.
    throw new Error('No valid mobile number to send WhatsApp message to');
  }

  // Build the same rich term-reminder body used by SMS
  const message = buildTermReminderMessage(invoice, terms);
  const encoded = encodeURIComponent(message);

  const appUrl = `whatsapp://send?phone=${digits}&text=${encoded}`;
  const webUrl = `https://wa.me/${digits}?text=${encoded}`;

  // Try the native app scheme first; fall back to wa.me if the app does not take over.
  // On desktop browsers without a registered handler, the app URL silently fails and
  // the timeout-driven fallback opens the web link in a new tab.
  const startedAt = Date.now();
  let fellBack = false;
  const fallback = () => {
    if (fellBack) return;
    fellBack = true;
    window.open(webUrl, '_blank', 'noopener,noreferrer');
  };

  try {
    // Use location assignment so a registered protocol handler can intercept it.
    window.location.href = appUrl;
  } catch {
    fallback();
    return;
  }

  // If the page is still focused after a short delay, the app didn't open — fall back.
  window.setTimeout(() => {
    if (Date.now() - startedAt < 2500 && document.visibilityState === 'visible') {
      fallback();
    }
  }, 800);
};

export const shareInvoiceViaSMS = async (
  invoice: InvoiceData,
  phoneNumber: string,
  terms?: { current?: SmsTermInfo | null | undefined; next?: SmsTermInfo | null | undefined }
): Promise<void> => {
  // Clean the phone number (preserve leading '+' for SMS scheme)
  const cleanNumber = normalizeSmsTarget(phoneNumber);

  const message = buildTermReminderMessage(invoice, terms);

  // Open SMS app
  window.location.href = `sms:${cleanNumber}?&body=${encodeURIComponent(message)}`;
};

export const shareInvoiceOverdueReminderViaSMS = async (
  invoice: InvoiceData,
  phoneNumber: string,
  context?: { currentTerm?: SmsTermInfo | null | undefined; daysOverdue?: number | null | undefined }
): Promise<void> => {
  // Clean the phone number (preserve leading '+' for SMS scheme)
  const cleanNumber = normalizeSmsTarget(phoneNumber);

  // Build items list (en-dash separator)
  const itemsList = invoice.items && invoice.items.length > 0
    ? sortInvoiceLines(invoice.items).map(item => `${item.description} \u2013 ${formatCurrency(item.total_amount)}`).join('\n')
    : 'No items';

  // Bank transfer info
  const bankInfo = invoice.template?.bank_transfer_info?.trim() || '(Bank transfer details not configured)';

  // Term name + days overdue with graceful fallbacks
  const currentName = context?.currentTerm?.name?.trim() || 'the current term';
  const daysOverdueLabel = context?.daysOverdue && context.daysOverdue > 0
    ? `${context.daysOverdue}`
    : 'several';

  const message =
    `This is a reminder that your payment for ${currentName} is now ${daysOverdueLabel} days overdue.\n\n` +
    `Please arrange payment immediately as follows:\n\n` +
    `Items:\n${itemsList}\n\n` +
    `Total: ${formatCurrency(invoice.total_amount)}\n\n` +
    `Payment can be made via bank transfer using the details below:\n${bankInfo}\n\n` +
    `Please note that students may be barred from attending classes until the outstanding amount has been settled.\n\n` +
    `We appreciate your prompt attention to this matter.\n` +
    `Gaonhae Taekwondo (${invoice.branch?.name || 'Branch'})`;

  // Open SMS app
  window.location.href = `sms:${cleanNumber}?&body=${encodeURIComponent(message)}`;
};
