type DetailLine = {
  id: string;
  size_variant?: string | null | undefined;
  color_variant?: string | null | undefined;
  metadata?: any;
};

/** Only details that staff may change without a financial adjustment. */
export function invoiceDetailChanges(original: DetailLine[], edited: DetailLine[], slots: Record<string, string[]>) {
  return edited.flatMap(line => {
    const old = original.find(o => o.id === line.id);
    if (!old) throw new Error('Cannot add invoice lines in details-only mode');
    const change: Record<string, any> = { item_id: line.id };
    const oldMeta = old.metadata || {};
    const meta = line.metadata || {};
    const size = line.size_variant || '';
    const color = line.color_variant || meta.color_variant || meta.design || '';
    if (size !== (old.size_variant || oldMeta.size || '')) change["size"] = size;
    if (color !== (oldMeta.color_variant || oldMeta.design || '')) change["color"] = color;
    const term = meta.term_id || meta.term_ids?.[0];
    const oldTerm = oldMeta.term_id || oldMeta.term_ids?.[0];
    if (term && term !== oldTerm) change["term_id"] = term;
    if (meta.grading_slot_id && meta.grading_slot_id !== oldMeta.grading_slot_id) change["grading_slot_id"] = meta.grading_slot_id;
    if (slots[line.id] && JSON.stringify(slots[line.id]) !== JSON.stringify(oldMeta.selected_class_slots || [])) change["class_slots"] = slots[line.id];
    return Object.keys(change).length > 1 ? [change] : [];
  });
}