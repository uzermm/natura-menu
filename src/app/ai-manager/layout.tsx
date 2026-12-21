import type {ReactNode} from 'react';
import {redirect} from 'next/navigation';
import {closingAccess} from '@/lib/closing-access';
import {currentOperator} from '@/lib/operator';
import {AiManagerSession} from '@/components/ai-manager-session';
import {StandaloneNav} from '@/components/manager-nav';
import './style.css';

export default async function ManagerLayout({children}:{children:ReactNode}){
  const op=await currentOperator();
  if(!op)redirect('/admin/login');
  if(!['admin','ai_manager'].includes(op.role))redirect('/admin');
  return <main className="ai-manager">
    <header className="ai-header">
      <div><a href="/ai-manager" className="ai-brand">NaturApp</a>
        <h1>AI Manager {op.role==='ai_manager'&&<span>Salt Okunur</span>}</h1>
      </div>
      <AiManagerSession restricted={op.role==='ai_manager'}/>
    </header>
    <StandaloneNav finance={!!(await closingAccess())} admin={op.role==='admin'}/>
    {children}
  </main>;
}
