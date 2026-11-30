import type {Question} from './types';
export const SUBJECTS:string[];
export function validateBank(rows:unknown):Question[];
export function makePacks(rows:Question[],version:string):{id:string;data:{version:string;subject:string;index:number;count:number;questionsJSON:string}}[];
