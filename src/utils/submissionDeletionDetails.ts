import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { guardsOrderDisplayLines } from '@/utils/guardsOrderDisplay';
import type { SubmissionDeleteSource } from '@/services/submissionDeletionRequestService';

type Details = Record<string, any> | null | undefined;

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const date = (value: unknown): string | null => {
  const valueText = text(value);
  return valueText ? formatDate(valueText) : null;
};

const dateTime = (value: unknown): string | null => {
  const valueText = text(value);
  return valueText ? formatDateTime(valueText) : null;
};

const submittedItemLine = (item: any): string | null => {
  if (!item || typeof item !== 'object') return null;
  const name = text(item.description) || text(item.label) || text(item.product_name) || text(item.name);
  if (!name) return null;
  const qty = Number(item.qty ?? item.quantity ?? 1);
  return `${name}${Number.isFinite(qty) && qty > 1 ? ` × ${qty}` : ''}`;
};

/** Readable live transaction facts for a superadmin deletion review. */
export function submissionDeletionDetailLines(source: SubmissionDeleteSource, details: Details): string[] {
  if (!details) return [];
  const lines: string[] = [];
  const add = (label: string, value: unknown) => {
    const valueText = text(value);
    if (valueText) lines.push(`${label}: ${valueText}`);
  };

  if (source === 'grading' || source === 'grading_registration') {
    const current = text(details["current_belt"]);
    const target = text(details["target_belt"]);
    const product = text(details["product_name"]);
    if (current && target) add('Belt', `${current} → ${target}`);
    else add('Grading', product || current);
    const slotDate = date(details["grading_date"]);
    const start = text(details["start_time"])?.slice(0, 5);
    const end = text(details["end_time"])?.slice(0, 5);
    const slot = [slotDate, start ? `${start}${end ? `–${end}` : ''}` : null, text(details["slot_title"])]
      .filter(Boolean).join(' · ');
    add('Slot', slot);
    const term = text(details["term_name"]) || (details["term_year"] && details["term_number"]
      ? `${details["term_year"]} Term ${details["term_number"]}` : null);
    add('Term', term);
    add('Remark', details["remark"]);
    add('Result', details["result"]);
    return lines;
  }

  if (source === 'competition') {
    add('Event', details["event_name"]);
    add('Belt', details["current_belt"]);
    const categories = Array.isArray(details["categories"]) ? details["categories"].map(text).filter(Boolean).join(', ') : null;
    add('Categories', categories);
    add('Competition', dateTime(details["competition_at"]));
    add('Reporting', dateTime(details["reporting_at"]));
    add('Court', details["court"]);
    return lines;
  }

  if (source === 'seminar') {
    add('Event', details["event_name"]);
    add('Package', details["package_label"]);
    add('Belt', details["current_belt"]);
    const sessions = Array.isArray(details["session_dates"])
      ? details["session_dates"].map(date).filter(Boolean).join(', ') : null;
    add('Sessions', sessions);
    return lines;
  }

  if (source === 'guards') {
    const items = Array.isArray(details["items"]) ? details["items"] : [];
    return guardsOrderDisplayLines(items, details["gender"] ?? null, details["variant_selections"] ?? {}).map((line) => {
      const facts = [
        line.size ? `Size ${line.size}` : null,
        line.color ? `Colour ${line.color}` : null,
        line.gender ? `Gender ${line.gender}` : null,
        `Qty ${line.quantity}`,
        line.missing.length ? `${line.missing.join(' and ')} needed` : null,
      ].filter(Boolean).join(' · ');
      return `${line.name} · ${facts}`;
    });
  }

  if (source === 'school_fees') {
    add('Category', details["category"]);
    const items = Array.isArray(details["items"]) ? details["items"] : [];
    items.map(submittedItemLine).filter((line): line is string => !!line).forEach((line) => lines.push(line));
  }
  return lines;
}
