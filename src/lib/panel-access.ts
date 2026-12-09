import type {Operator,OperatorRole} from './employee-session.ts';

const operations=['onlineOrders','onlineReviews','pos','quick','organizations','accounts','summary'];
export function panelSections(role:OperatorRole):string[]{
 if(role==='ai_manager')return [];
 if(role==='admin')return [...operations,'menu','settings'];
 if(role==='cashier')return [...operations];
 if(role==='waiter')return ['pos'];
 if(role==='kitchen')return ['onlineOrders'];
 return role==='online_admin'?['onlineOrders','onlineReviews','settings']:['onlineOrders','onlineReviews'];
}
export function panelOperator(operator:Operator|null):Operator|null{
 if(operator?.role==='ai_manager')return {...operator,onlineAdmin:false,onlineUserId:undefined};
 if(!operator||!['cashier','waiter','kitchen'].includes(operator.role))return operator;
 return {...operator,onlineAdmin:false};
}
