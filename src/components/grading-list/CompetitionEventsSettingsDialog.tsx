import { accessScrollBehavior } from '@/utils/accessMotion';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Pencil, Copy } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  getPublicCompetitionEvents,
  adminUpsertCompetitionEvent,
  adminDeleteCompetitionEvent,
  adminSetCompetitionEventActive,
  uploadIndemnityTemplate,
  getPublicCompetitionExtraLinePresets,
  adminUpsertCompetitionExtraLinePreset,
  type CompetitionEvent,
  type CompetitionExtraLine,
  type CompetitionExtraLinePreset,
} from '@/services/competitionPaymentSubmissionService';
import { Download, Upload, X } from 'lucide-react';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { parseDeadline, splitDeadline, formatDeadline } from '@/utils/competitionDeadline';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DEFAULT_INDEMNITY_CLAUSE = `The participant (or parent/legal guardian of a participant under 18 years of age) acknowledges that participation in Taekwondo activities, including competitions, involves inherent risks of injury, illness, disability, property damage, or death, and voluntarily accepts all such risks. The participant and/or parent or legal guardian releases and holds harmless Gaonhae Taekwondo, its instructors, coaches, officials, employees, volunteers, and representatives from any claim arising from participation in any Taekwondo activity and agrees to indemnify them against any resulting loss, damage, liability, or expense.

The participant and/or parent or legal guardian grants permission for photographs, video recordings, and other media of the participant taken during Taekwondo activities to be used by Gaonhae Taekwondo for promotional, educational, administrative, and social media purposes without compensation or further consent. This indemnity, release, and media consent applies regardless of the location where the activity takes place.`;

const emptyForm = () => ({
  id: null as string | null,
  name: '',
  is_active: true,
  display_order: 0,
  indemnity_clause: DEFAULT_INDEMNITY_CLAUSE,
  require_indemnity_form: false,
  require_passport: false,
  require_photo: false,
  coaching_label: '',
  coaching_amount: 0,
  coaching_pricing_mode: 'flat' as 'flat' | 'highest_category',
  coaching_required: true,
  extra_lines: [] as CompetitionExtraLine[],
  indemnity_template_url: null as string | null,
  indemnity_template_name: null as string | null,
  require_grading_card: false,
  require_one_option: false,
  tshirt_size_enabled: false,
  gst_inclusive: true,
  deadline_date: '',
  deadline_time: '',
});

const CompetitionEventsSettingsDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const qc = useQueryClient();
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const formPanelRef = useRef<HTMLDivElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);

  const handleTemplateUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingTemplate(true);
    try {
      const url = await uploadIndemnityTemplate(file);
      setForm(prev => ({
        ...prev,
        indemnity_template_url: url,
        indemnity_template_name: file.name,
      }));
      toast.success('Template uploaded');
    } catch (err: any) {
      toast.error('Upload failed', { description: err?.message || 'Unknown error' });
    } finally {
      setUploadingTemplate(false);
      if (templateInputRef.current) templateInputRef.current.value = '';
    }
  };

  const handleNewClick = () => {
    setForm(emptyForm());
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({ behavior: accessScrollBehavior(), block: 'start' });
      nameInputRef.current?.focus();
    });
  };

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['competition-events-admin'],
    queryFn: getPublicCompetitionEvents,
    enabled: open,
  });

  const { data: presets = [] } = useQuery({
    queryKey: ['competition-extra-line-presets'],
    queryFn: getPublicCompetitionExtraLinePresets,
    enabled: open,
  });

  const [newPresetOpen, setNewPresetOpen] = useState(false);
  const [newPresetTargetIdx, setNewPresetTargetIdx] = useState<number | null>(null);
  const [newPreset, setNewPreset] = useState({ name: '', default_amount: 0, requires_weight: false });
  const [savingPreset, setSavingPreset] = useState(false);

  useEffect(() => {
    if (!open) setForm(emptyForm());
  }, [open]);

  const startEdit = (e: CompetitionEvent) => {
    setForm({
      id: e.id,
      name: e.name,
      is_active: e.is_active,
      display_order: e.display_order,
      indemnity_clause: e.indemnity_clause || '',
      require_indemnity_form: e.require_indemnity_form,
      require_passport: e.require_passport,
      require_photo: e.require_photo,
      coaching_label: e.coaching_label || '',
      coaching_amount: Number(e.coaching_amount || 0),
      coaching_pricing_mode: e.coaching_pricing_mode || 'flat',
      coaching_required: e.coaching_required !== false,
      extra_lines: (e.extra_lines || []).map(l => ({
        key: l.key || crypto.randomUUID(),
        coaching_amount: l.coaching_amount,
        label: l.label,
        amount: Number(l.amount || 0),
        required: l.required === true,
        kind: (l as any).kind === 'other' ? 'other' : 'category',
      })),
      indemnity_template_url: e.indemnity_template_url ?? null,
      indemnity_template_name: e.indemnity_template_name ?? null,
      require_grading_card: e.require_grading_card === true,
      require_one_option: (e as any).require_one_option === true,
      tshirt_size_enabled: (e as any).tshirt_size_enabled === true,
      gst_inclusive: (e as any).gst_inclusive !== false,
      deadline_date: splitDeadline(e.registration_deadline).date,
      deadline_time: splitDeadline(e.registration_deadline).time,
    });
  };

  const duplicateEvent = (e: CompetitionEvent) => {
    setForm({
      id: null,
      name: `${e.name} (Copy)`,
      is_active: false,
      display_order: e.display_order,
      indemnity_clause: e.indemnity_clause || '',
      require_indemnity_form: e.require_indemnity_form,
      require_passport: e.require_passport,
      require_photo: e.require_photo,
      coaching_label: e.coaching_label || '',
      coaching_amount: Number(e.coaching_amount || 0),
      coaching_pricing_mode: e.coaching_pricing_mode || 'flat',
      coaching_required: e.coaching_required !== false,
      extra_lines: (e.extra_lines || []).map(l => ({
        key: l.key || crypto.randomUUID(),
        coaching_amount: l.coaching_amount,
        label: l.label,
        amount: Number(l.amount || 0),
        required: l.required === true,
        kind: (l as any).kind === 'other' ? 'other' : 'category',
      })),
      indemnity_template_url: e.indemnity_template_url ?? null,
      indemnity_template_name: e.indemnity_template_name ?? null,
      require_grading_card: e.require_grading_card === true,
      require_one_option: (e as any).require_one_option === true,
      tshirt_size_enabled: (e as any).tshirt_size_enabled === true,
      gst_inclusive: (e as any).gst_inclusive !== false,
      deadline_date: splitDeadline(e.registration_deadline).date,
      deadline_time: splitDeadline(e.registration_deadline).time,
    } as any);
    requestAnimationFrame(() => formPanelRef.current?.scrollIntoView({ behavior: accessScrollBehavior(), block: 'start' }));
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Event name is required'); return; }
    if (!form.coaching_label.trim()) { toast.error('Coaching item name is required'); return; }
    const deadline = parseDeadline(form.deadline_date, form.deadline_time);
    if (deadline === undefined) { toast.error('Deadline must be DD/MM/YYYY and HH:MM'); return; }
    if (form.coaching_pricing_mode === 'highest_category' &&
      (!form.extra_lines.some(l => l.kind !== 'other') || form.extra_lines.some(l => l.kind !== 'other' &&
        (l.coaching_amount == null || !Number.isFinite(l.coaching_amount) || l.coaching_amount < 0)))) {
      toast.error('Enter a coaching fee for every category'); return;
    }
    setSaving(true);
    try {
      await adminUpsertCompetitionEvent({
        id: form.id,
        name: form.name.trim(),
        is_active: form.is_active,
        display_order: form.display_order,
        indemnity_clause: form.indemnity_clause.trim() || null,
        require_indemnity_form: form.require_indemnity_form,
        require_passport: form.require_passport,
        require_photo: form.require_photo,
        coaching_label: form.coaching_label.trim(),
        coaching_amount: Number(form.coaching_amount) || 0,
        coaching_pricing_mode: form.coaching_pricing_mode,
        coaching_required: form.coaching_required,
        extra_lines: form.extra_lines
          .map(l => ({
            key: l.key || crypto.randomUUID(),
            coaching_amount: l.coaching_amount,
            label: (l.label || '').trim(),
            amount: Number(l.amount) || 0,
            required: l.required === true,
            kind: l.kind === 'other' ? 'other' as const : 'category' as const,
          }))
          .filter(l => l.label || l.amount > 0),
        indemnity_template_url: form.indemnity_template_url,
        indemnity_template_name: form.indemnity_template_name,
        require_grading_card: form.require_grading_card,
        require_one_option: form.require_one_option,
        tshirt_size_enabled: form.tshirt_size_enabled,
        gst_inclusive: form.gst_inclusive,
        registration_deadline: deadline,
      });
      toast.success(form.id ? 'Event updated' : 'Event created');
      qc.invalidateQueries({ queryKey: ['competition-events-admin'] });
      qc.invalidateQueries({ queryKey: ['public-competition-events'] });
      setForm(emptyForm());
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (e: CompetitionEvent, next: boolean) => {
    try {
      await adminSetCompetitionEventActive(e.id, next);
      qc.invalidateQueries({ queryKey: ['competition-events-admin'] });
      qc.invalidateQueries({ queryKey: ['public-competition-events'] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update');
    }
  };

  const handleDelete = async (e: CompetitionEvent) => {
    if (!window.confirm(`Delete event "${e.name}"? This cannot be undone.`)) return;
    try {
      await adminDeleteCompetitionEvent(e.id);
      toast.success('Event deleted');
      qc.invalidateQueries({ queryKey: ['competition-events-admin'] });
      qc.invalidateQueries({ queryKey: ['public-competition-events'] });
      if (form.id === e.id) setForm(emptyForm());
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete');
    }
  };

  const updateExtra = (idx: number, patch: Partial<CompetitionExtraLine>) => {
    setForm(prev => ({
      ...prev,
      extra_lines: prev.extra_lines.map((l, i) => i === idx ? { ...l, ...patch } : l),
    }));
  };

  const addExtra = (kind: 'category' | 'other' = 'category') => {
    setForm(prev => ({ ...prev, extra_lines: [...prev.extra_lines, { key: crypto.randomUUID(), label: '', amount: 0, coaching_amount: 0, kind }] }));
  };

  const removeExtra = (idx: number) => {
    setForm(prev => ({ ...prev, extra_lines: prev.extra_lines.filter((_, i) => i !== idx) }));
  };

  const signatureRequired = form.indemnity_clause.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Competition Events</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Events list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Events</h3>
              <Button size="sm" variant="outline" onClick={handleNewClick}>
                <Plus className="h-3 w-3 mr-1" /> New
              </Button>
            </div>
            {isLoading && <div className="text-xs text-muted-foreground">Loading…</div>}
            <div className="space-y-1 max-h-[60vh] overflow-y-auto">
              {events.map(e => {
                const extraCount = (e.extra_lines || []).length;
                return (
                  <div
                    key={e.id}
                    className={`flex items-center gap-2 border rounded p-2 text-sm ${form.id === e.id ? 'bg-muted/50 border-primary' : ''}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate flex items-center gap-2">
                        {e.name}
                        {!e.is_active && <Badge variant="outline" className="text-[10px]">Inactive</Badge>}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {e.coaching_pricing_mode === 'highest_category' ? 'Highest category coaching fee' : `${e.coaching_label || 'No coaching item'} · $${Number(e.coaching_amount || 0).toFixed(2)}`} {(e as any).gst_inclusive !== false ? 'incl. GST' : '+GST'}
                        {extraCount > 0 ? ` · ${extraCount} extra` : ''}
                      </div>
                      {e.registration_deadline && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          Closes {formatDeadline(e.registration_deadline)}
                        </div>
                      )}
                    </div>
                    <Switch checked={e.is_active} onCheckedChange={(v) => handleToggleActive(e, v)} />
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(e)} title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => duplicateEvent(e)} title="Duplicate">
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600" onClick={() => handleDelete(e)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
              {!isLoading && events.length === 0 && (
                <div className="text-xs text-muted-foreground border rounded p-3 text-center">
                  No events yet. Create one on the right.
                </div>
              )}
            </div>
          </div>

          {/* Edit/create form */}
          <div ref={formPanelRef} className="space-y-3 border-l md:pl-4">
            <h3 className="text-sm font-medium">{form.id ? 'Edit event' : 'New event'}</h3>

            <div className="space-y-1">
              <Label className="text-xs">Competition Name *</Label>
              <Input
                ref={nameInputRef}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Singapore Open Poomsae 2026"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Display order</Label>
                <Input
                  type="number"
                  value={form.display_order}
                  onChange={(e) => setForm({ ...form, display_order: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Active</Label>
                <div className="flex items-center h-10">
                  <Switch
                    checked={form.is_active}
                    onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Registration deadline (GMT+8, optional)</Label>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  placeholder="DD/MM/YYYY"
                  inputMode="numeric"
                  value={form.deadline_date}
                  onChange={(e) => setForm({ ...form, deadline_date: e.target.value })}
                />
                <Input
                  placeholder="23:59"
                  inputMode="numeric"
                  value={form.deadline_time}
                  onChange={(e) => setForm({ ...form, deadline_time: e.target.value })}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">After this time the event is hidden from /comps and /hello and switched to inactive.</p>
            </div>

            <div className="space-y-2 border rounded p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Coaching lines *</Label>
                {form.coaching_pricing_mode === 'highest_category' && <Button type="button" size="sm" variant="outline" onClick={() => addExtra('category')} aria-label="Add coaching line"><Plus className="h-3 w-3 mr-1" /> Add line</Button>}
              </div>
              <Label htmlFor="coaching-pricing-mode" className="text-xs">Coaching pricing</Label>
              <Select value={form.coaching_pricing_mode} onValueChange={(v) => setForm({ ...form, coaching_pricing_mode: v as 'flat' | 'highest_category' })}>
                <SelectTrigger id="coaching-pricing-mode"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="flat">Flat fee</SelectItem>
                  <SelectItem value="highest_category">Highest selected category fee</SelectItem>
                </SelectContent>
              </Select>
              {form.coaching_pricing_mode === 'highest_category' && <p className="text-xs text-muted-foreground">Only the highest coaching fee among selected categories is charged.</p>}
              <div className="grid grid-cols-[1fr_120px] gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Name</Label>
                  <Input
                    value={form.coaching_label}
                    onChange={(e) => setForm({ ...form, coaching_label: e.target.value })}
                    placeholder="e.g. Coaching Fee"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Amount</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={form.coaching_pricing_mode === 'highest_category'}
                    value={form.coaching_amount}
                    onChange={(e) => setForm({ ...form, coaching_amount: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>
              {form.coaching_pricing_mode === 'highest_category' && (
                <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">Each coaching line is linked to a category below. Set its entry fee under Categories; the customer pays only the highest selected coaching fee.</p>
                  {form.extra_lines.map((line, idx) => ({ line, idx })).filter(({ line }) => line.kind !== 'other').map(({ line, idx }) => (
                    <div key={line.key || idx} className="grid grid-cols-[minmax(0,1fr)_100px] gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`coaching-category-${idx}`} className="text-[11px] text-muted-foreground">Category</Label>
                        <Input id={`coaching-category-${idx}`} value={line.label} placeholder="Category name" onChange={e => updateExtra(idx, { label: e.target.value })} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Coaching fee</Label>
                        <Input aria-label={`${line.label || 'New category'} coaching fee`} type="number" min="0" step="0.01" value={line.coaching_amount ?? ''} onChange={e => updateExtra(idx, { coaching_amount: e.target.value === '' ? undefined : Number(e.target.value) })} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="coaching-required"
                  checked={form.coaching_required}
                  onCheckedChange={(c) => setForm({ ...form, coaching_required: c === true })}
                />
                <Label htmlFor="coaching-required" className="text-xs font-normal cursor-pointer">
                  Compulsory (auto-added, customer cannot opt out)
                </Label>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <Label htmlFor="gst-inclusive" className="text-xs font-normal cursor-pointer">GST included in prices</Label>
                <Switch id="gst-inclusive" checked={form.gst_inclusive} onCheckedChange={(c) => setForm({ ...form, gst_inclusive: c === true })} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {form.gst_inclusive ? 'Amounts entered include GST (total charged = amount entered).' : 'GST (SG 9% / AU 10%) is added on top of the amounts entered.'}
              </p>
            </div>

            {(['category', 'other'] as const).map((sectionKind) => {
              const sectionTitle = sectionKind === 'category' ? 'Categories' : 'Other';
              const emptyText = sectionKind === 'category'
                ? 'No categories.'
                : 'No other items.';
              const items = form.extra_lines
                .map((line, idx) => ({ line, idx }))
                .filter(({ line }) => (line.kind || 'category') === sectionKind);
              return (
                <div key={sectionKind} className="space-y-2 border rounded p-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">{sectionTitle}</Label>
                    <Button type="button" size="sm" variant="outline" onClick={() => addExtra(sectionKind)}>
                      <Plus className="h-3 w-3 mr-1" /> Add line
                    </Button>
                  </div>
                  {items.length === 0 && (
                    <p className="text-[11px] text-muted-foreground">{emptyText}</p>
                  )}
                  <div className="space-y-2">
                    {items.map(({ line, idx }) => (
                      <div key={idx} className="space-y-1 border rounded p-2">
                        <div className={`grid gap-2 items-end ${sectionKind === 'category' && form.coaching_pricing_mode === 'highest_category' ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'grid-cols-[1fr_120px_auto]'}`}>
                          <div className={`space-y-1 min-w-0 ${sectionKind === 'category' && form.coaching_pricing_mode === 'highest_category' ? 'col-span-3' : ''}`}>
                            <Label className="text-[11px] text-muted-foreground">Name</Label>
                            <Select
                              value={line.label || ''}
                              onValueChange={(v) => {
                                if (v === '__add_new__') {
                                  setNewPresetTargetIdx(idx);
                                  setNewPreset({ name: '', default_amount: 0, requires_weight: false });
                                  setNewPresetOpen(true);
                                  return;
                                }
                                const preset = presets.find(p => p.name === v);
                                updateExtra(idx, {
                                  label: v,
                                  amount: preset && (!line.amount || line.amount === 0) ? preset.default_amount : line.amount,
                                });
                              }}
                            >
                              <SelectTrigger><SelectValue placeholder={sectionKind === 'category' ? 'Select category' : 'Select item'} /></SelectTrigger>
                              <SelectContent>
                                {presets.map(p => (
                                  <SelectItem key={p.id} value={p.name}>
                                    {p.name}{p.requires_weight ? ' (weight)' : ''}
                                  </SelectItem>
                                ))}
                                {line.label && !presets.some(p => p.name === line.label) && (
                                  <SelectItem value={line.label}>{line.label}</SelectItem>
                                )}
                                <SelectItem value="__add_new__">+ Add new {sectionKind === 'category' ? 'category' : 'item'}…</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] text-muted-foreground">Entry fee</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              aria-label={`${line.label || "New item"} entry fee`}
                              value={line.amount}
                              onChange={(e) => updateExtra(idx, { amount: parseFloat(e.target.value) || 0 })}
                            />
                          </div>
                          <Button type="button" size="icon" variant="ghost" className="h-9 w-9 text-red-600" onClick={() => removeExtra(idx)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <div className="flex items-center gap-2 pl-1">
                          <Checkbox
                            id={`extra-required-${idx}`}
                            checked={line.required === true}
                            onCheckedChange={(c) => updateExtra(idx, { required: c === true })}
                          />
                          <Label htmlFor={`extra-required-${idx}`} className="text-[11px] font-normal cursor-pointer">
                            Compulsory (auto-added, customer cannot opt out)
                          </Label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className="space-y-2 border rounded p-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="req-one-option"
                  checked={form.require_one_option}
                  onCheckedChange={(c) => setForm({ ...form, require_one_option: c === true })}
                />
                <Label htmlFor="req-one-option" className="text-xs font-normal cursor-pointer">
                  Require at least one option (from Categories or Other)
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="ask-tshirt"
                  checked={form.tshirt_size_enabled}
                  onCheckedChange={(c) => setForm({ ...form, tshirt_size_enabled: c === true })}
                />
                <Label htmlFor="ask-tshirt" className="text-xs font-normal cursor-pointer">
                  Ask for T-shirt size (by height 100–200 cm)
                </Label>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Indemnity clause text</Label>
              <Textarea
                value={form.indemnity_clause}
                onChange={(e) => setForm({ ...form, indemnity_clause: e.target.value })}
                placeholder="Leave blank if no indemnity required. Signature is auto-required when this is filled."
                rows={4}
              />
              <p className="text-[11px] text-muted-foreground">
                {signatureRequired
                  ? 'Signature will be required on the public form.'
                  : 'No clause set — signature will not be requested.'}
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Required uploads</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="req-indemnity"
                  checked={form.require_indemnity_form}
                  onCheckedChange={(c) => setForm({ ...form, require_indemnity_form: c === true })}
                />
                <Label htmlFor="req-indemnity" className="text-xs font-normal cursor-pointer">
                  Indemnity form upload
                </Label>
              </div>
              {form.require_indemnity_form && (
                <div className="ml-6 mt-1 space-y-2 border-l-2 border-muted pl-3">
                  <Label className="text-[11px] text-muted-foreground">
                    Downloadable indemnity template (PDF)
                  </Label>
                  <input
                    ref={templateInputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => handleTemplateUpload(e.target.files?.[0] || null)}
                  />
                  {form.indemnity_template_url ? (
                    <div className="flex flex-wrap items-center gap-2 rounded border bg-muted/30 px-2 py-1.5">
                      <a
                        href={form.indemnity_template_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-primary hover:underline flex items-center gap-1 min-w-0"
                      >
                        <Download className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[180px]">
                          {form.indemnity_template_name || 'Indemnity template.pdf'}
                        </span>
                      </a>
                      <div className="flex items-center gap-1 ml-auto">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => templateInputRef.current?.click()}
                          disabled={uploadingTemplate}
                        >
                          {uploadingTemplate ? 'Uploading…' : 'Replace'}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-red-600"
                          onClick={() =>
                            setForm({
                              ...form,
                              indemnity_template_url: null,
                              indemnity_template_name: null,
                            })
                          }
                          disabled={uploadingTemplate}
                          title="Remove template"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => templateInputRef.current?.click()}
                      disabled={uploadingTemplate}
                    >
                      <Upload className="h-3 w-3 mr-1" />
                      {uploadingTemplate ? 'Uploading…' : 'Upload template PDF'}
                    </Button>
                  )}
                  <p className="text-[11px] text-muted-foreground">
                    Optional. If provided, participants will see a download button on the
                    public form so they can print, sign, and reupload.
                  </p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Checkbox
                  id="req-passport"
                  checked={form.require_passport}
                  onCheckedChange={(c) => setForm({ ...form, require_passport: c === true })}
                />
                <Label htmlFor="req-passport" className="text-xs font-normal cursor-pointer">
                  Passport upload
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="req-photo"
                  checked={form.require_photo}
                  onCheckedChange={(c) => setForm({ ...form, require_photo: c === true })}
                />
                <Label htmlFor="req-photo" className="text-xs font-normal cursor-pointer">
                  Photo upload
                </Label>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Required from Admins</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="req-grading-card"
                  checked={form.require_grading_card}
                  onCheckedChange={(c) => setForm({ ...form, require_grading_card: c === true })}
                />
                <Label htmlFor="req-grading-card" className="text-xs font-normal cursor-pointer">
                  Grading card upload
                </Label>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Admin must upload a grading card before verifying. Applies only to colour-belt participants (Foundation 1 → Black Tip).
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {form.id && (
                <Button variant="outline" onClick={() => setForm(emptyForm())} disabled={saving}>
                  Cancel
                </Button>
              )}
              <Button onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create event'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>

      <Dialog open={newPresetOpen} onOpenChange={setNewPresetOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add additional-line category</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Name</Label>
              <Input
                value={newPreset.name}
                onChange={(e) => setNewPreset({ ...newPreset, name: e.target.value })}
                placeholder="e.g. Individual Kyorugi"
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Default amount</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={newPreset.default_amount}
                onChange={(e) => setNewPreset({ ...newPreset, default_amount: parseFloat(e.target.value) || 0 })}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="new-preset-weight"
                checked={newPreset.requires_weight}
                onCheckedChange={(c) => setNewPreset({ ...newPreset, requires_weight: c === true })}
              />
              <Label htmlFor="new-preset-weight" className="text-xs font-normal cursor-pointer">
                Requires participant weight (kg)
              </Label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setNewPresetOpen(false)} disabled={savingPreset}>Cancel</Button>
              <Button
                disabled={savingPreset || !newPreset.name.trim()}
                onClick={async () => {
                  setSavingPreset(true);
                  try {
                    await adminUpsertCompetitionExtraLinePreset({
                      id: null,
                      name: newPreset.name.trim(),
                      default_amount: newPreset.default_amount,
                      requires_weight: newPreset.requires_weight,
                    });
                    await qc.invalidateQueries({ queryKey: ['competition-extra-line-presets'] });
                    if (newPresetTargetIdx !== null) {
                      updateExtra(newPresetTargetIdx, {
                        label: newPreset.name.trim(),
                        amount: newPreset.default_amount,
                      });
                    }
                    setNewPresetOpen(false);
                    setNewPresetTargetIdx(null);
                    toast.success('Category added');
                  } catch (err: any) {
                    toast.error(err?.message || 'Failed to add');
                  } finally {
                    setSavingPreset(false);
                  }
                }}
              >
                {savingPreset ? 'Saving…' : 'Add'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
};

export default CompetitionEventsSettingsDialog;
