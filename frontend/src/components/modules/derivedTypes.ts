export type DerivedValue = number | boolean | string;

export interface DerivedDiscreteCase {
  readonly when: string;
  readonly value: DerivedValue;
}

export interface DerivedDiscreteSpec {
  readonly discrete: readonly DerivedDiscreteCase[];
  readonly default: DerivedValue;
}

export type DerivedExprSpec = string | number | boolean | DerivedDiscreteSpec;
export type DerivedSpecMap = Readonly<Record<string, DerivedExprSpec>>;

export interface DerivedSpecEntry {
  readonly name: string;
  readonly expr: DerivedExprSpec;
}

export type DerivedSpecInput = DerivedSpecMap | readonly DerivedSpecEntry[];

export interface RewardRuleSpec {
  readonly event?: string;
  readonly when?: string;
  readonly points: number | string;
  readonly enabled?: boolean;
}

export type RewardPolicySpec =
  | readonly RewardRuleSpec[]
  | Readonly<Record<string, number | string | RewardRuleSpec>>;
