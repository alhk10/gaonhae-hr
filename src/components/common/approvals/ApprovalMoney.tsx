/**
 * Standard money line for every approval / verification card on the
 * Superadmin dashboard and /access Summary: same labels, order and colours.
 * Only figures that are known are shown.
 */
import React from 'react';
import { approvalMoneyItems, type ApprovalMoneyInput } from '@/utils/approvalMoney';

export type ApprovalMoneyProps = ApprovalMoneyInput;

export const currencyFor = (country?: string | null) => (String(country || '').toUpperCase().startsWith('AU') ? 'A$' : 'S$');

export const ApprovalMoney: React.FC<ApprovalMoneyProps> = (props) => {
  const items = approvalMoneyItems(props);
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
      {items.map((i) => (
        <span key={i.label} className="whitespace-nowrap">
          <span className="text-muted-foreground">{i.label} </span>
          <span className={`font-medium ${i.tone || ''}`}>{i.value}</span>
        </span>
      ))}
    </div>
  );
};

export default ApprovalMoney;
