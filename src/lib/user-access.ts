import type {DatabaseSync} from 'node:sqlite';
export type UserRole='admin'|'cashier'|'waiter'|'kitchen'|'ai_manager';
export const userRoles:UserRole[]=['admin','cashier','waiter','kitchen','ai_manager'];
export function initUserAccess(d:DatabaseSync){
 d.exec("CREATE TABLE IF NOT EXISTS user_access(id TEXT PRIMARY KEY,role TEXT NOT NULL CHECK(role IN ('admin','cashier','waiter','kitchen','ai_manager')),name TEXT NOT NULL DEFAULT '')");
 const sql=String(d.prepare("SELECT sql FROM sqlite_master WHERE name='user_access'").get()!.sql);
 const employeeSql=String(d.prepare("SELECT sql FROM sqlite_master WHERE name='employees'").get()?.sql||'');
 const employeeUpgrade=/CHECK\s*\(\s*role\s+IN/i.test(employeeSql)&&!employeeSql.includes("'ai_manager'");
 if(sql.includes("'ai_manager'")&&!employeeUpgrade||process.env.AI_MANAGER_ROLE_MIGRATION==='0')return;
 // Extend only role constraints. Preserve every existing identity and hash.
 d.exec('SAVEPOINT ai_manager_role_upgrade');try{
  if(!sql.includes("'ai_manager'"))d.exec("CREATE TABLE user_access_ai_upgrade(id TEXT PRIMARY KEY,role TEXT NOT NULL CHECK(role IN ('admin','cashier','waiter','kitchen','ai_manager')),name TEXT NOT NULL DEFAULT '');INSERT INTO user_access_ai_upgrade SELECT id,role,name FROM user_access;DROP TABLE user_access;ALTER TABLE user_access_ai_upgrade RENAME TO user_access");
  if(employeeUpgrade)d.exec("CREATE TABLE employees_ai_upgrade(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,name TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('cashier','waiter','kitchen','ai_manager')),is_active INTEGER NOT NULL DEFAULT 1,permissions TEXT NOT NULL DEFAULT '[]' CHECK(permissions='[]'));INSERT INTO employees_ai_upgrade(id,username,name,password_hash,role,is_active,permissions) SELECT id,username,name,password_hash,role,is_active,permissions FROM employees;DROP TABLE employees;ALTER TABLE employees_ai_upgrade RENAME TO employees");
  d.exec('RELEASE ai_manager_role_upgrade');
 }catch(error){d.exec('ROLLBACK TO ai_manager_role_upgrade;RELEASE ai_manager_role_upgrade');throw error;}
}
export function userAccess(d:DatabaseSync,id:string,fallback:UserRole){
 if(!d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='user_access'").get())return {role:fallback,name:''};
 const row=d.prepare('SELECT role,name FROM user_access WHERE id=?').get(id);
 return row&&userRoles.includes(row.role as UserRole)?{role:row.role as UserRole,name:String(row.name)}:{role:fallback,name:''};
}
export function setUserAccess(d:DatabaseSync,id:string,role:UserRole,name=''){d.prepare('INSERT INTO user_access(id,role,name) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET role=excluded.role,name=excluded.name').run(id,role,name);}
