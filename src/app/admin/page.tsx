import {closingAccess} from '@/lib/closing-access';
import {currentOperator} from '@/lib/operator';
import { redirect } from 'next/navigation';
import { getCategories,getSettings,getCalls } from '@/lib/db';
import AdminPanel from '@/components/admin-panel';
export const dynamic='force-dynamic';
export const metadata={title:'Yönetim | NaturApp',robots:{index:false,follow:false}};
export default async function AdminPage(){const operator=await currentOperator();if(!operator)redirect('/admin/login');if(operator.role==='ai_manager')redirect('/ai-manager');return <AdminPanel canCloseDay={(await closingAccess())==='owner'} operator={operator} initial={{categories:operator.role==='kitchen'?[]:getCategories(true),settings:getSettings(),calls:operator.role.startsWith('online')?[]:getCalls()}}/>;}
