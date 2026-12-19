import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { formatCurrency } from '@/utils/currencyUtils';
import type { InvoiceRefundChoice } from '@/utils/invoiceRefundChoice';

interface Props {
  idPrefix: string;
  paid: number;
  value: InvoiceRefundChoice | null;
  onChange: (choice: InvoiceRefundChoice) => void;
  currency?: string | undefined;
  disabled?: boolean | undefined;
}

/** The staff-proposed outcome for a paid invoice; nothing is preselected. */
const InvoiceRefundChoiceField: React.FC<Props> = ({ idPrefix, paid, value, onChange, currency, disabled }) => (
  <div className="space-y-2 rounded-md bg-muted p-3">
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-muted-foreground">Paid amount</span>
      <span className="font-medium">{formatCurrency(paid, currency)}</span>
    </div>
    <RadioGroup
      value={value ?? ''}
      onValueChange={(next) => onChange(next as InvoiceRefundChoice)}
      className="gap-2"
      disabled={disabled}
      aria-label="Requested refund outcome"
    >
      <div className="flex min-h-8 items-center gap-2">
        <RadioGroupItem value="credit" id={`${idPrefix}-credit`} />
        <Label htmlFor={`${idPrefix}-credit`} className="text-xs font-normal">Refund as student credits</Label>
      </div>
      <div className="flex min-h-8 items-center gap-2">
        <RadioGroupItem value="none" id={`${idPrefix}-none`} />
        <Label htmlFor={`${idPrefix}-none`} className="text-xs font-normal">Cancel &amp; no refund</Label>
      </div>
    </RadioGroup>
  </div>
);

export default InvoiceRefundChoiceField;
