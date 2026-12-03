export type Question = {id:number; subject:string; topic:string; prompt:string; options:string[]; correctIndex:number; explanation:string; source:string; difficulty:string; legalReference?:string|null};
export type Attempt = {id:string; question:Question; selected:number; correct:boolean; confidence:string; date:string; durationMillis?:number|null};
export type StudyState = {attempts:Attempt[]; favorites:number[]; goal:number; examDate:string; startDate:string; progressive:boolean; motivationalMessages?:boolean;
 encouragementTypes?:('bible'|'motivational'|'reformed')[];
 encouragementPlaces?:Partial<Record<'home'|'before'|'after'|'goal',boolean>>};
export type Billing = {enabled:boolean; amount:number; days:number; pixKey:string; recipient:string; city:string; googleClientId:string;firebaseReady?:boolean};
export type Identity = {user:{id:string;name:string;email:string}|null;admin:boolean;access:boolean;expiresAt:number|null;pending:any;billing:Billing};
