import type {Question} from './types';
export function studyDay(date?: Date): string;
export function questionOfTheDay(questions: Question[], date: string): Question | null;
