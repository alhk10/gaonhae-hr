import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
const state=vi.hoisted(()=>({load:vi.fn(),rpc:vi.fn()}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:null,userrole:null})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:(...a:any[])=>state.rpc(...a)}}));
vi.mock('@/services/publicInvoiceService',()=>({getPublicInvoiceFull:(id:string)=>state.load(id)}));
vi.mock('@/utils/invoicePDFGenerator',()=>({getInvoicePDFBlob:async()=>new Blob(['test'])}));
vi.mock('@/services/invoiceService',()=>({deleteInvoice:vi.fn(),cancelInvoice:vi.fn(),createAccessInvoice:vi.fn()}));
vi.mock('@/components/common/PdfPagesPreview',()=>({default:()=> <div>Invoice pages</div>}));
vi.mock('./InvoicePaymentsList',()=>({default:({invoiceId}:any)=><div>Payments for {invoiceId}</div>}));
vi.mock('@/components/sales/InvoiceDialog',()=>({default:()=>null}));
vi.mock('@/components/sales/RefundAsCreditDialog',()=>({default:()=>null}));
vi.mock('@/components/sales/CreatePaymentDialog',()=>({default:()=>null}));
vi.mock('./AccessRecordPaymentDialog',()=>({default:()=>null}));
import InvoiceDetailDialog from './InvoiceDetailDialog';
const detail=(id:string,status:string)=>({id,invoice_number:'INV-'+id,status,total_amount:100,amount_paid:status==='verified'?100:0,balance_due:status==='verified'?0:100,student:{name:'STUDENT '+id},branch:{country:'Singapore'}});
beforeEach(()=>{cleanup();state.load.mockReset();state.rpc.mockReset();state.rpc.mockResolvedValue({data:{edit_pending:false,delete_pending:false}});URL.createObjectURL=vi.fn(()=> 'blob:test');URL.revokeObjectURL=vi.fn();});
describe('Invoice switching',()=>{
 it('clears the old paid invoice and delete reason while the next draft loads',async()=>{
  let next!:(v:any)=>void;state.load.mockImplementation((id:string)=>id==='A'?Promise.resolve(detail('A','verified')):new Promise(r=>{next=r;}));
  const view=render(<InvoiceDetailDialog invoiceId="A" open onOpenChange={()=>{}}/>);
  await screen.findByText('Payments for A');fireEvent.click(screen.getByRole('button',{name:/^Delete$/}));
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'old reason'}});
  view.rerender(<InvoiceDetailDialog invoiceId="B" open onOpenChange={()=>{}}/>);
  expect(screen.queryByText('Payments for A')).toBeNull();expect(screen.queryByRole('button',{name:/^Delete$/})).toBeNull();expect(screen.queryByRole('textbox')).toBeNull();
  await act(async()=>next(detail('B','draft')));await screen.findByText('Payments for B');
  fireEvent.click(screen.getByRole('button',{name:/^Delete$/}));expect(screen.getByRole('textbox')).toHaveValue('');expect(screen.getByRole('button',{name:/^Delete$/})).toBeTruthy();
 });
 it('does not allow a late old response to replace a new invoice',async()=>{
  let old!:(v:any)=>void;state.load.mockImplementation((id:string)=>id==='A'?new Promise(r=>{old=r;}):Promise.resolve(detail('B','verified')));
  const view=render(<InvoiceDetailDialog invoiceId="A" open onOpenChange={()=>{}}/>);
  view.rerender(<InvoiceDetailDialog invoiceId="B" open onOpenChange={()=>{}}/>);await screen.findByText('Payments for B');
  await act(async()=>old(detail('A','draft')));expect(screen.queryByText('Payments for A')).toBeNull();expect(screen.getByText('Payments for B')).toBeTruthy();
 });
});
