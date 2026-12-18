import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/utils/accessBranchScope';
export default function CollectionSignature({orderId}: {orderId: string}) {
  const [shown, setShown] = React.useState(false);
  const {data, isLoading, error} = useQuery({queryKey:['guards-signature',orderId], enabled:shown, queryFn:async () => {
    const {data,error} = await supabase.rpc('get_guards_collection_signature' as any,{p_id:orderId,p_password:accessPassword()});
    if(error) throw error;
    return data as string | null;
  }});
  return <div>{!shown ? <button type="button" className="text-primary underline text-[10px]" onClick={() => setShown(true)}>View signature</button> : isLoading ? <span>Loading signature…</span> : error ? <span>Could not load signature</span> : data ? <img src={data} alt="Collection signature" className="h-6 max-w-[60px] border rounded bg-white" /> : <span>No signature</span>}</div>;
}
