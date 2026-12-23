export const SPEND = {
  rent: 'Rent', groceries: 'Groceries', food: 'Eating out', transport: 'Transport', bills: 'Bills',
  shopping: 'Shopping', health: 'Health', fun: 'Entertainment', education: 'Education', other: 'Other spending',
} as const;
export const INCOME = { salary: 'Salary', other_income: 'Other income' } as const;
export const LABELS: Record<string, string> = { ...SPEND, ...INCOME };

export type Kind = 'in' | 'out';
export const kindOf = (category: string): Kind => (category in INCOME ? 'in' : 'out');
