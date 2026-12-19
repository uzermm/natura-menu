'use client';
import {Fragment} from 'react';
import {ExternalLink,LogOut,X,type LucideIcon} from 'lucide-react';
import type {Operator} from '@/lib/employee-session';
export type SidebarLink={id:string;label:string;icon:LucideIcon};
const area=(id:string)=>id==='onlineOrders'||id==='onlineReviews'?'online':id==='settings'||id==='menu'?'settings':'cafe';
export function AdminSidebar({canCloseDay,links,active,operator,onNavigate,onLogout,openCalls,busy,onClose}:{canCloseDay?:boolean;links:readonly SidebarLink[];active:string;operator:Operator;onNavigate:(id:string)=>void;onLogout:()=>void;openCalls:number;busy:boolean;onClose?:()=>void}){
 return <div className="kitchen-sidebar-inner">
  <svg aria-hidden="true" width="0" height="0" style={{position:'absolute',pointerEvents:'none'}}><defs><filter id="natura-courier-yellow" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.95294  0 0 0 0 0.80784  0 0 0 0 0.55686  0.44444 0.44444 0.44444 0 -0.33333"/></filter></defs></svg>
  {onClose&&<button type="button" className="kitchen-menu-close" aria-label="Menüyü kapat" onClick={onClose}><X size={18}/></button>}
  <a href="/admin" className="kitchen-brand" aria-label="NaturApp">
   <img src="/icons/naturapp-leaf.svg" width={48} height={48} alt=""/>
   <span>NaturApp</span>
  </a>
  <nav aria-label="Ana menü" className="kitchen-nav">{links.map((link,index)=>{
   const count=link.id==='pos'?openCalls:0;
   return <Fragment key={link.id}>{index>0&&area(links[index-1].id)!==area(link.id)&&<span role="separator" className="kitchen-nav-divider"/>}<button data-area={area(link.id)} type="button" title={link.label} aria-label={link.id==='organizations'?link.label:undefined} aria-current={active===link.id?'page':undefined} onClick={()=>onNavigate(link.id)}>{link.id==='onlineOrders'?<img className="kitchen-courier-icon" src="/icons/online-courier.png" width={30} height={30} alt=""/>:<link.icon size={21} aria-hidden="true"/>}<span>{link.id==='organizations'?<>Organizas<wbr/>yonlar</>:link.label}</span>{count>0&&<b className="kitchen-nav-count">{count}</b>}</button></Fragment>;
  })}</nav>
  <div className="kitchen-sidebar-bottom">
   {canCloseDay&&operator.role==='admin'&&(
    <a href="/ai-manager" target="_blank" rel="noopener noreferrer" className="kitchen-menu-link" title="AI Manager (yeni sekmede açılır)">
     <ExternalLink size={17}/><span>AI Manager</span>
    </a>
   )}
   {canCloseDay&&<a href="/ai-manager/yonetim" className="kitchen-menu-link"><ExternalLink size={17}/><span>Yönetim Merkezi</span></a>}
   <a href="/menu" target="_blank" rel="noreferrer" className="kitchen-menu-link" title="Müşteri menüsünü görüntüle"><ExternalLink size={17}/><span>QR Menü</span></a>
   <button type="button" className="kitchen-logout" aria-label="Çıkış yap" title={operator.name+' · '+operator.username+' · Çıkış yap'} disabled={busy} onClick={onLogout}><LogOut size={17}/><span>Çıkış</span></button>
  </div>
 </div>;
}
