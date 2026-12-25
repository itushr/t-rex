import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { isParamField } from "../../components/modules/modelLoader";
import type { ModelParamEntry } from "../../components/modules/modelTypes";
import type { ModalOption } from "../../types/modalOptions";
import type { ImmitationConfigState } from "./configTypes";

export function formatConfigLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
}

export function buildModelParamOption(
  key: string,
  entry: ModelParamEntry,
  draft: ImmitationConfigState,
  onChange: (next: ImmitationConfigState) => void
): ModalOption {
  const field = isParamField(entry) ? entry : null;
  const title = field?.label ?? formatConfigLabel(key);
  const subtitle = field?.subtitle;
  const type =
    field?.type ??
    (typeof entry === "boolean" ? "toggle" : typeof entry === "number" ? "number" : "select");
  const defaultVal = field ? field.default : entry;
  const val = draft.params[key] ?? defaultVal;

  const setParam = (v: boolean | number | string) =>
    onChange({ ...draft, params: { ...draft.params, [key]: v } });

  if (type === "toggle") {
    return {
      id: `param-${key}`,
      type: "toggle",
      content: {
        title,
        subtitle,
        default: Boolean(defaultVal),
        value: Boolean(val),
        onChange: setParam,
      },
    };
  }
  if (type === "select" && field?.options?.length) {
    return {
      id: `param-${key}`,
      type: "select",
      content: {
        title,
        subtitle,
        options: [...field.options],
        default: String(defaultVal),
        value: String(val),
        onChange: setParam,
      },
    };
  }
  const range: [number | undefined, number | undefined] | undefined = field?.range
    ? [field.range[0], field.range[1]]
    : undefined;
  return {
    id: `param-${key}`,
    type: "number",
    content: {
      title,
      subtitle,
      range,
      step: field?.step ?? "any",
      integer: field?.integer,
      default: Number(defaultVal),
      value: Number(val),
      onChange: setParam,
    },
  };
}

export function buildGameSettingOptions(
  gameConfig: ModuleGameConfig | undefined,
  draft: ImmitationConfigState,
  onChange: (next: ImmitationConfigState) => void
): ModalOption[] {
  return Object.entries(gameConfig?.settings ?? {})
    .filter(([k]) => k !== "rendering")
    .map(([key, defaultVal]) => {
      const meta = gameConfig?.settingsMeta?.[key];
      const title = meta?.label ?? formatConfigLabel(key);
      const val = draft.gameSettings[key] ?? defaultVal;
      const setSetting = (v: boolean | number | string) =>
        onChange({ ...draft, gameSettings: { ...draft.gameSettings, [key]: v } });

      if (typeof defaultVal === "boolean") {
        return {
          id: `game-${key}`,
          type: "toggle" as const,
          content: {
            title,
            subtitle: meta?.subtitle,
            default: defaultVal,
            value: Boolean(val),
            onChange: setSetting,
          },
        };
      }
      const range: [number | undefined, number | undefined] | undefined = meta?.range
        ? [meta.range[0], meta.range[1]]
        : undefined;
      return {
        id: `game-${key}`,
        type: "number" as const,
        content: {
          title,
          subtitle: meta?.subtitle,
          range,
          step: meta?.step ?? "any",
          integer: meta?.integer,
          default: Number(defaultVal),
          value: Number(val),
          onChange: setSetting,
        },
      };
    });
}
