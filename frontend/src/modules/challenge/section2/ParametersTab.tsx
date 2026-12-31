import { isParamField } from "@/components/modules/modelLoader";
import { OptionRow } from "../components/OptionRow";
import {
  formatValueLabel,
  getAllowedModelChoices,
  getOptionAllowedValues,
  isModelOption,
  normalizeOptionKey,
  resolveChallengeModel,
} from "../challengeState";
import type { ChallengeData, SolutionOption } from "../types";

interface ParametersTabProps {
  challenge: ChallengeData;
  options: SolutionOption[];
  selectedModel: string;
  values: Record<string, unknown>;
  readOnly: boolean;
  onSelectModel: (modelId: string) => void;
  onChangeParam: (key: string, next: unknown) => void;
}

export function ParametersTab({
  challenge,
  options,
  selectedModel,
  values,
  readOnly,
  onSelectModel,
  onChangeParam,
}: ParametersTabProps) {
  const modelOption = options.find(isModelOption);
  const allowedModels = getAllowedModelChoices(challenge, modelOption);
  const showModelSelect = modelOption
    ? modelOption.show !== false
    : allowedModels.length > 0;

  const explicitOptionKeys = new Set<string>();
  const hiddenOptionKeys = new Set<string>();
  for (const opt of options) {
    const key = normalizeOptionKey(opt);
    explicitOptionKeys.add(key);
    explicitOptionKeys.add(key.toLowerCase());
    if (opt.show === false) {
      hiddenOptionKeys.add(key);
      hiddenOptionKeys.add(key.toLowerCase());
    }
  }

  const visibleExplicitParams = options.filter(
    (opt) => !isModelOption(opt) && opt.show !== false
  );

  const activeModelConfig = resolveChallengeModel(selectedModel);
  const extraModelParams = Object.entries(activeModelConfig?.params ?? {}).filter(
    ([paramKey]) =>
      !explicitOptionKeys.has(paramKey) &&
      !explicitOptionKeys.has(paramKey.toLowerCase()) &&
      !hiddenOptionKeys.has(paramKey) &&
      !hiddenOptionKeys.has(paramKey.toLowerCase())
  );

  const renderTemplateOption = (opt: SolutionOption) => {
    const key = normalizeOptionKey(opt);
    const allowed = getOptionAllowedValues(opt);
    const current = key in values ? values[key] : opt.default;

    const isBool =
      typeof current === "boolean" ||
      typeof opt.default === "boolean" ||
      (allowed.length > 0 && allowed.every((v) => typeof v === "boolean"));

    if (isBool) {
      return (
        <OptionRow
          key={key}
          kind="toggle"
          title={opt.title}
          desc={opt.desc}
          locked={opt.lock}
          readOnly={readOnly}
          checked={Boolean(current)}
          onChange={(next) => onChangeParam(key, next)}
        />
      );
    }

    if (allowed.length > 0) {
      return (
        <OptionRow
          key={key}
          kind="select"
          title={opt.title}
          desc={opt.desc}
          locked={opt.lock}
          readOnly={readOnly}
          value={current != null ? String(current) : ""}
          choices={allowed.map((v) => ({
            value: String(v),
            label: formatValueLabel(v),
          }))}
          onChange={(next) => onChangeParam(key, next)}
        />
      );
    }

    if (typeof current === "number" || typeof opt.default === "number") {
      const numVal =
        typeof current === "number" ? current : Number(opt.default ?? 0);
      return (
        <OptionRow
          key={key}
          kind="number"
          title={opt.title}
          desc={opt.desc}
          locked={opt.lock}
          readOnly={readOnly}
          value={Number.isFinite(numVal) ? numVal : 0}
          range={opt.range}
          step={opt.step}
          integer={opt.integer}
          onChange={(next) => onChangeParam(key, next)}
        />
      );
    }

    return (
      <OptionRow
        key={key}
        kind="text"
        title={opt.title}
        desc={opt.desc}
        locked={opt.lock}
        readOnly={readOnly}
        value={current != null ? String(current) : ""}
        onChange={(next) => onChangeParam(key, next)}
      />
    );
  };

  if (
    !showModelSelect &&
    visibleExplicitParams.length === 0 &&
    extraModelParams.length === 0
  ) {
    return (
      <div className="px-6 py-10 text-center text-sm text-muted-foreground">
        No configurable parameters for this challenge.
      </div>
    );
  }

  return (
    <div className="px-6 py-5 space-y-1">
      {showModelSelect && (
        <OptionRow
          kind="select"
          title={modelOption?.title ?? "Model"}
          desc={
            modelOption?.desc ??
            "Only models allowed for this challenge are shown"
          }
          locked={modelOption?.lock}
          readOnly={readOnly}
          value={selectedModel}
          placeholder="Select a model"
          choices={allowedModels.map((m) => ({
            value: m.value,
            label: m.label,
          }))}
          onChange={onSelectModel}
        />
      )}

      {visibleExplicitParams.map(renderTemplateOption)}

      {extraModelParams.length > 0 && (
        <div className="pt-4 mt-3 border-t border-border/50 space-y-1">
          <div className="pb-1 text-xs font-medium text-muted-foreground">
            {activeModelConfig?.name} hyperparameters
          </div>

          {extraModelParams.map(([paramKey, entry]) => {
            const field = isParamField(entry) ? entry : null;
            const title = field?.label ?? formatValueLabel(paramKey);
            const desc = field?.subtitle;
            const defaultVal = field ? field.default : entry;
            const current = paramKey in values ? values[paramKey] : defaultVal;
            const type =
              field?.type ??
              (typeof defaultVal === "boolean"
                ? "toggle"
                : typeof defaultVal === "number"
                  ? "number"
                  : "select");

            if (type === "toggle") {
              return (
                <OptionRow
                  key={paramKey}
                  kind="toggle"
                  title={title}
                  desc={desc}
                  readOnly={readOnly}
                  checked={Boolean(current)}
                  onChange={(next) => onChangeParam(paramKey, next)}
                />
              );
            }

            if (type === "select" && field?.options?.length) {
              return (
                <OptionRow
                  key={paramKey}
                  kind="select"
                  title={title}
                  desc={desc}
                  readOnly={readOnly}
                  value={String(current ?? defaultVal)}
                  choices={field.options.map((o) => ({
                    value: o.value,
                    label: o.desc,
                  }))}
                  onChange={(next) => onChangeParam(paramKey, next)}
                />
              );
            }

            const numVal =
              typeof current === "number" ? current : Number(defaultVal ?? 0);
            const range: [number | undefined, number | undefined] | undefined =
              field?.range ? [field.range[0], field.range[1]] : undefined;

            return (
              <OptionRow
                key={paramKey}
                kind="number"
                title={title}
                desc={desc}
                readOnly={readOnly}
                value={Number.isFinite(numVal) ? numVal : 0}
                range={range}
                step={field?.step ?? "any"}
                integer={field?.integer}
                onChange={(next) => onChangeParam(paramKey, next)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
