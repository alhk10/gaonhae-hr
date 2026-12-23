import { createMiddleware } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
// Only attaches the signed-in app session; authority remains server-side.
export const attachPayrollAuth=createMiddleware({type:'function'}).client(async({next})=>{
 const {supabase}=await import('@/integrations/supabase/client');
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session)throw new Error('Sign in to review payroll');
 return next({headers:{Authorization:`Bearer ${data.session.access_token}`}});
}).server(async({next})=>{
 setResponseHeader('Cache-Control','private, no-store');
 return next();
});
