import type { ReactNode } from "react";

export interface ModalSelectChoice {
  value: string;
  desc: string;
}

export interface ModalGroupAction {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
}

export interface ModalBaseOptionContent {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeColor?: string;
  dotColor?: string;
  disabled?: boolean;
}

export interface ModalSelectContent extends ModalBaseOptionContent {
  options: ModalSelectChoice[];
  default: string;
  value?: string;
  onChange?: (value: string) => void;
  testId?: string;
}

export interface ModalToggleContent extends ModalBaseOptionContent {
  default: boolean;
  value?: boolean;
  onChange?: (value: boolean) => void;
  locked?: boolean;
}

export interface ModalNumberContent extends ModalBaseOptionContent {
  range?: [number | undefined, number | undefined];
  step?: number | "any";
  default: number | string;
  value?: number | string;
  onChange?: (value: number) => void;
  integer?: boolean;
  /** Optional checkbox toggle for number items (e.g. enabling/disabling a reward) */
  enabled?: boolean;
  onToggle?: (enabled: boolean) => void;
}

export interface ModalGroupContent {
  name: string;
  content: ModalOption[];
  actions?: ModalGroupAction[];
}

export interface ModalCustomContent {
  node: ReactNode;
}

export type ModalOption =
  | {
      id?: string;
      type: "select";
      content: ModalSelectContent;
    }
  | {
      id?: string;
      type: "number";
      content: ModalNumberContent;
    }
  | {
      id?: string;
      type: "toggle";
      content: ModalToggleContent;
    }
  | {
      id?: string;
      type: "group";
      content: ModalGroupContent;
    }
  | {
      id?: string;
      type: "custom";
      content: ModalCustomContent;
    };

export interface ModalTabDefinition {
  id?: string;
  name: string;
  options: ModalOption[];
}

export function getModalTabId(tab: ModalTabDefinition): string {
  return (
    tab.id ||
    tab.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
  );
}
