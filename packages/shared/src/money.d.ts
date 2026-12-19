export type DisplayMoneyCurrency = "NGN" | "USD";
export declare function roundDisplayPrice(amount: number, currency: DisplayMoneyCurrency): number;
export declare function roundDisplayAmount(amount: number): number;
export declare function formatDisplayMoney(amount: number, currency: string, options?: { price?: boolean }): string;
export declare function consultationCommitmentFromDisplayPrice(amount: number): number;
