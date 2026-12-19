import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ImagePlus, Paperclip, X, Loader2, Bold, Underline, IndentIncrease, IndentDecrease, Type, Palette, Link, AlignLeft, AlignCenter, AlignRight, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Notice, createNotice, updateNotice, uploadNoticeFile, sendNoticeNotifications } from '@/services/noticeService';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Toggle } from '@/components/ui/toggle';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { BELT_LEVELS_ARRAY } from '@/constants/beltLevels';

const TEXT_COLORS = [
  { label: 'Black', value: '#000000' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Orange', value: '#ea580c' },
  { label: 'Purple', value: '#9333ea' },
  { label: 'Pink', value: '#ec4899' },
  { label: 'Gray', value: '#6b7280' },
];

interface CreateEditNoticeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notice?: Notice | null | undefined;
  role: 'superadmin' | 'branch';
  branchId?: string | undefined;
  userEmail: string;
  onSaved: () => void;
}

const CreateEditNoticeDialog: React.FC<CreateEditNoticeDialogProps> = ({
  open, onOpenChange, notice, role, branchId, userEmail, onSaved,
}) => {
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [deleteOn, setDeleteOn] = useState('');
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [allBranches, setAllBranches] = useState(true);
  const [saving, setSaving] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  // Target Individuals state
  const [targetAgeMin, setTargetAgeMin] = useState<string>('');
  const [targetAgeMax, setTargetAgeMax] = useState<string>('');
  const [targetBeltLevels, setTargetBeltLevels] = useState<string[]>([]);

  // Payment option state
  const [paymentEnabled, setPaymentEnabled] = useState(false);
  const [paymentProductId, setPaymentProductId] = useState<string>('');
  const [paymentVariant, setPaymentVariant] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState<string>('');

  const execCommand = useCallback((command: string, value?: string) => {
    document.execCommand(command, false, value);
    contentRef.current?.focus();
  }, []);

  const handleFontSize = (size: string) => {
    const sizeMap: Record<string, string> = { 'small': '2', 'normal': '3', 'large': '4', 'x-large': '5' };
    execCommand('fontSize', sizeMap[size] || '3');
  };

  const { data: branches = [] } = useQuery({
    queryKey: ['branches-list-with-country'],
    queryFn: async () => {
      const { data } = await supabase.from('branches').select('id, name, country').order('name');
      return data || [];
    },
    enabled: role === 'superadmin',
  });

  // Fetch products for payment option (superadmin only)
  const { data: products = [] } = useQuery({
    queryKey: ['products-for-notice'],
    queryFn: async () => {
      const { data } = await supabase
        .from('products')
        .select('id, name, base_price, available_sizes, available_variants, requires_size')
        .eq('is_active', true)
        .order('name');
      return data || [];
    },
    enabled: role === 'superadmin',
  });

  // Get selected product details
  const selectedProduct = products.find((p: any) => p.id === paymentProductId);
  const productVariants: string[] = selectedProduct?.available_sizes || [];

  // Group branches by country
  const branchesByCountry = branches.reduce<Record<string, typeof branches>>((acc, b) => {
    const country = b.country || 'Other';
    if (!acc[country]) acc[country] = [];
    acc[country].push(b);
    return acc;
  }, {});

  const sortedCountries = Object.keys(branchesByCountry).sort((a, b) => {
    if (a === 'Other') return 1;
    if (b === 'Other') return -1;
    return a.localeCompare(b);
  });

  useEffect(() => {
    if (open) {
      if (notice) {
        setSubject(notice.subject);
        setContent(notice.content || '');
        setImagePreview(notice.image_url);
        setSelectedBranches(notice.target_branches || []);
        setAllBranches(!notice.target_branches);
        setLink(notice.link || '');
        setDeleteOn(notice.delete_on || '');
        setTargetAgeMin(notice.target_age_min?.toString() || '');
        setTargetAgeMax(notice.target_age_max?.toString() || '');
        setTargetBeltLevels(notice.target_belt_levels || []);
        setPaymentEnabled(!!notice.payment_product_id);
        setPaymentProductId(notice.payment_product_id || '');
        setPaymentVariant(notice.payment_variant || '');
        setPaymentAmount(notice.payment_amount?.toString() || '');
        setTimeout(() => {
          if (contentRef.current) contentRef.current.innerHTML = notice.content || '';
        }, 50);
      } else {
        setSubject('');
        setContent('');
        setImageFile(null);
        setImagePreview(null);
        setAttachmentFile(null);
        setLink('');
        setDeleteOn('');
        setSelectedBranches([]);
        setAllBranches(true);
        setTargetAgeMin('');
        setTargetAgeMax('');
        setTargetBeltLevels([]);
        setPaymentEnabled(false);
        setPaymentProductId('');
        setPaymentVariant('');
        setPaymentAmount('');
        setTimeout(() => {
          if (contentRef.current) contentRef.current.innerHTML = '';
        }, 50);
      }
    }
  }, [open, notice]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    if (!subject.trim()) {
      toast.error('Subject is required');
      return;
    }
    setSaving(true);
    try {
      let image_url = notice?.image_url || null;
      let attachment_url = notice?.attachment_url || null;
      let attachment_name = notice?.attachment_name || null;

      if (imageFile) {
        image_url = await uploadNoticeFile(imageFile, 'images');
      }
      if (attachmentFile) {
        attachment_url = await uploadNoticeFile(attachmentFile, 'files');
        attachment_name = attachmentFile.name;
      }

      const targetBranches = role === 'superadmin' && !allBranches ? selectedBranches : null;

      const payload: any = {
        subject: subject.trim(),
        content: content.trim() || null,
        image_url,
        attachment_url,
        attachment_name,
        link: link.trim() || null,
        delete_on: deleteOn || null,
        target_branches: targetBranches,
        created_by_email: userEmail,
        created_by_branch_id: role === 'branch' ? branchId || null : null,
        target_age_min: role === 'superadmin' && targetAgeMin ? parseInt(targetAgeMin) : null,
        target_age_max: role === 'superadmin' && targetAgeMax ? parseInt(targetAgeMax) : null,
        target_belt_levels: role === 'superadmin' && targetBeltLevels.length > 0 ? targetBeltLevels : null,
        payment_product_id: role === 'superadmin' && paymentEnabled && paymentProductId ? paymentProductId : null,
        payment_variant: role === 'superadmin' && paymentEnabled && paymentVariant ? paymentVariant : null,
        payment_amount: role === 'superadmin' && paymentEnabled && paymentAmount ? parseFloat(paymentAmount) : null,
      };

      if (notice) {
        await updateNotice(notice.id, payload);
        toast.success('Notice updated');
      } else {
        await createNotice(payload);
        toast.success('Notice created');
        sendNoticeNotifications(subject.trim(), targetBranches);
      }

      onSaved();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save notice');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{notice ? 'Edit Notice' : 'Add Notice'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Subject */}
          <div>
            <Label>Subject *</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Notice subject" />
          </div>

          {/* Image upload */}
          <div>
            <Label>Image</Label>
            {imagePreview ? (
              <div className="relative mt-1">
                <img src={imagePreview} alt="Preview" className="w-full rounded-md max-h-48 object-contain bg-muted" />
                <Button
                  variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6"
                  onClick={() => { setImageFile(null); setImagePreview(null); }}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <div
                className="mt-1 border-2 border-dashed rounded-md p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => imageInputRef.current?.click()}
              >
                <ImagePlus className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">Click to upload image</p>
              </div>
            )}
            <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelect} />
          </div>

          {/* Content with formatting toolbar */}
          <div>
            <Label>Content</Label>
            <div className="mt-1 border rounded-md overflow-hidden">
              <div className="flex items-center gap-0.5 p-1 bg-muted/50 border-b flex-wrap">
                <Select onValueChange={handleFontSize} defaultValue="normal">
                  <SelectTrigger className="h-7 w-[90px] text-xs">
                    <Type className="w-3 h-3 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small">Small</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="large">Large</SelectItem>
                    <SelectItem value="x-large">X-Large</SelectItem>
                  </SelectContent>
                </Select>
                <Separator orientation="vertical" className="h-5 mx-0.5" />
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('bold')} aria-label="Bold">
                  <Bold className="w-3.5 h-3.5" />
                </Toggle>
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('underline')} aria-label="Underline">
                  <Underline className="w-3.5 h-3.5" />
                </Toggle>
                <Separator orientation="vertical" className="h-5 mx-0.5" />
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('indent')} aria-label="Indent">
                  <IndentIncrease className="w-3.5 h-3.5" />
                </Toggle>
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('outdent')} aria-label="Outdent">
                  <IndentDecrease className="w-3.5 h-3.5" />
                </Toggle>
                <Separator orientation="vertical" className="h-5 mx-0.5" />
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('justifyLeft')} aria-label="Align Left">
                  <AlignLeft className="w-3.5 h-3.5" />
                </Toggle>
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('justifyCenter')} aria-label="Align Center">
                  <AlignCenter className="w-3.5 h-3.5" />
                </Toggle>
                <Toggle size="sm" className="h-7 w-7 p-0" onPressedChange={() => execCommand('justifyRight')} aria-label="Align Right">
                  <AlignRight className="w-3.5 h-3.5" />
                </Toggle>
                <Separator orientation="vertical" className="h-5 mx-0.5" />
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                      <Palette className="w-3.5 h-3.5" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-2" align="start">
                    <div className="grid grid-cols-4 gap-1">
                      {TEXT_COLORS.map((c) => (
                        <button
                          key={c.value}
                          className="w-6 h-6 rounded-full border border-border hover:scale-110 transition-transform"
                          style={{ backgroundColor: c.value }}
                          title={c.label}
                          onClick={() => execCommand('foreColor', c.value)}
                        />
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div
                ref={contentRef}
                contentEditable
                className="min-h-[100px] p-3 text-sm focus:outline-hidden"
                onInput={() => {
                  setContent(contentRef.current?.innerHTML || '');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const sel = window.getSelection();
                    if (sel && sel.rangeCount > 0) {
                      const range = sel.getRangeAt(0);
                      range.deleteContents();
                      const br = document.createElement('br');
                      range.insertNode(br);
                      if (!br.nextSibling || (br.nextSibling.nodeType === Node.TEXT_NODE && br.nextSibling.textContent === '')) {
                        br.after(document.createElement('br'));
                      }
                      range.setStartAfter(br);
                      range.setEndAfter(br);
                      sel.removeAllRanges();
                      sel.addRange(range);
                    }
                    setContent(contentRef.current?.innerHTML || '');
                  }
                }}
                data-placeholder="Notice content..."
                style={{ whiteSpace: 'pre-wrap' }}
              />
            </div>
          </div>

          {/* Attachment */}
          <div>
            <Label>Attachment</Label>
            <div className="mt-1 flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => attachInputRef.current?.click()}>
                <Paperclip className="w-4 h-4 mr-2" />
                {attachmentFile ? attachmentFile.name : (notice?.attachment_name || 'Choose file')}
              </Button>
              {(attachmentFile || notice?.attachment_url) && (
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setAttachmentFile(null)}>
                  <X className="w-3 h-3" />
                </Button>
              )}
            </div>
            <input ref={attachInputRef} type="file" className="hidden" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
          </div>

          {/* Link */}
          <div>
            <Label>Link</Label>
            <div className="mt-1 flex items-center gap-2">
              <Link className="w-4 h-4 text-muted-foreground shrink-0" />
              <Input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://..."
                type="url"
              />
            </div>
          </div>

          {/* Delete on date */}
          <div>
            <Label>Delete Notice On</Label>
            <Input
              type="date"
              value={deleteOn}
              onChange={(e) => setDeleteOn(e.target.value)}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">Notice will be automatically deleted on this date</p>
          </div>

          {/* Branch selector (superadmin only) */}
          {role === 'superadmin' && (
            <div>
              <Label>Target Branches</Label>
              <div className="mt-2 space-y-2">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={allBranches}
                    onCheckedChange={(checked) => {
                      setAllBranches(!!checked);
                      if (checked) setSelectedBranches([]);
                    }}
                  />
                  <span className="text-sm">All Branches</span>
                </div>
                {!allBranches && (
                  <div className="ml-6 space-y-3 max-h-40 overflow-y-auto">
                    {sortedCountries.map((country) => {
                      const countryBranchIds = branchesByCountry[country]!.map(b => b.id);
                      const allCountrySelected = countryBranchIds.every(id => selectedBranches.includes(id));
                      const someCountrySelected = countryBranchIds.some(id => selectedBranches.includes(id)) && !allCountrySelected;
                      return (
                      <div key={country}>
                        <div className="flex items-center gap-2 mb-1">
                          <Checkbox
                            checked={allCountrySelected || (someCountrySelected ? 'indeterminate' : false)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedBranches(prev => [...new Set([...prev, ...countryBranchIds])]);
                              } else {
                                setSelectedBranches(prev => prev.filter(id => !countryBranchIds.includes(id)));
                              }
                            }}
                          />
                          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{country}</span>
                        </div>
                        <div className="space-y-1 ml-6">
                          {branchesByCountry[country]!.map((b) => (
                            <div key={b.id} className="flex items-center gap-2">
                              <Checkbox
                                checked={selectedBranches.includes(b.id)}
                                onCheckedChange={(checked) => {
                                  setSelectedBranches(prev =>
                                    checked ? [...prev, b.id] : prev.filter(id => id !== b.id)
                                  );
                                }}
                              />
                              <span className="text-sm">{b.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TARGET INDIVIDUALS (Superadmin only) === */}
          {role === 'superadmin' && (
            <>
              <Separator />
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Target Individuals</Label>
                <p className="text-xs text-muted-foreground">Filter which students see this notice. Leave blank for all.</p>

                {/* Age Level */}
                <div>
                  <Label className="text-xs">Age Range</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Input
                      type="number"
                      placeholder="Min age"
                      value={targetAgeMin}
                      onChange={(e) => setTargetAgeMin(e.target.value)}
                      className="w-24"
                      min={0}
                      max={99}
                    />
                    <span className="text-xs text-muted-foreground">to</span>
                    <Input
                      type="number"
                      placeholder="Max age"
                      value={targetAgeMax}
                      onChange={(e) => setTargetAgeMax(e.target.value)}
                      className="w-24"
                      min={0}
                      max={99}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Show only to students within this age range</p>
                </div>

                {/* Belt Level */}
                <div>
                  <Label className="text-xs">Belt Levels</Label>
                  <div className="mt-1 max-h-32 overflow-y-auto border rounded-md p-2 space-y-1">
                    {BELT_LEVELS_ARRAY.map((belt) => (
                      <div key={belt} className="flex items-center gap-2">
                        <Checkbox
                          checked={targetBeltLevels.includes(belt)}
                          onCheckedChange={(checked) => {
                            setTargetBeltLevels(prev =>
                              checked ? [...prev, belt] : prev.filter(b => b !== belt)
                            );
                          }}
                        />
                        <span className="text-xs">{belt}</span>
                      </div>
                    ))}
                  </div>
                  {targetBeltLevels.length > 0 && (
                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                      <span className="text-xs text-muted-foreground">Selected:</span>
                      {targetBeltLevels.map(belt => (
                        <span key={belt} className="text-xs bg-muted px-1.5 py-0.5 rounded">{belt}</span>
                      ))}
                      <Button variant="ghost" size="sm" className="h-5 text-xs px-1" onClick={() => setTargetBeltLevels([])}>
                        Clear
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">Show only to students of selected belt levels</p>
                </div>
              </div>
            </>
          )}

          {/* === PAYMENT OPTION (Superadmin only) === */}
          {role === 'superadmin' && (
            <>
              <Separator />
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={paymentEnabled}
                    onCheckedChange={(checked) => {
                      setPaymentEnabled(!!checked);
                      if (!checked) {
                        setPaymentProductId('');
                        setPaymentVariant('');
                        setPaymentAmount('');
                      }
                    }}
                  />
                  <Label className="text-sm font-semibold cursor-pointer">Enable Payment Collection</Label>
                </div>

                {paymentEnabled && (
                  <div className="ml-6 space-y-3">
                    {/* Product Selection */}
                    <div>
                      <Label className="text-xs">Product *</Label>
                      <Select value={paymentProductId} onValueChange={(val) => {
                        setPaymentProductId(val);
                        setPaymentVariant('');
                        const prod = products.find((p: any) => p.id === val);
                        if (prod) {
                          setPaymentAmount((prod as any).base_price?.toString() || '');
                        }
                      }}>
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder="Select a product" />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p: any) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name} - ${Number(p.base_price).toFixed(2)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Variant Selection */}
                    {productVariants.length > 0 && (
                      <div>
                        <Label className="text-xs">Variant / Size</Label>
                        <Select value={paymentVariant} onValueChange={setPaymentVariant}>
                          <SelectTrigger className="mt-1">
                            <SelectValue placeholder="Select variant" />
                          </SelectTrigger>
                          <SelectContent>
                            {productVariants.map((v: string) => (
                              <SelectItem key={v} value={v}>{v}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {/* Amount */}
                    <div>
                      <Label className="text-xs">Amount ($)</Label>
                      <Input
                        type="number"
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="0.00"
                        className="mt-1"
                        min={0}
                        step="0.01"
                      />
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Students will see payment options (PayNow, Bank Transfer, Cash) and can upload proof of payment when viewing this notice.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {notice ? 'Update' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreateEditNoticeDialog;
