import { useEffect, useMemo, useState } from "react";
import { getDefaultModelParams } from "@/components/modules/modelLoader";
import { PaneCard } from "../components/PaneCard";
import { PaneTabs, type PaneTabItem } from "../components/PaneTabs";
import { SkeletonBlock } from "../components/SkeletonBlock";
import { TabStatusLabel } from "../components/StatusBadge";
import {
  extractAllowedVariables,
  getVisibleSolutionTabs,
  resolveChallengeModel,
  SOLUTION_TAB_LABELS,
} from "../challengeState";
import type {
  ChallengeData,
  ChallengeSolutionDraft,
  SolutionTabType,
} from "../types";
import { ActionsTab } from "./ActionsTab";
import { FeaturesTab } from "./FeaturesTab";
import { GameConfigTab } from "./GameConfigTab";
import { ParametersTab } from "./ParametersTab";
import { RewardsTab } from "./RewardsTab";
import { StatesTab } from "./StatesTab";

interface Section2Props {
  challenge: ChallengeData | null;
  draft: ChallengeSolutionDraft | null;
  loading: boolean;
  onChangeDraft: (next: ChallengeSolutionDraft) => void;
}

function Section2SkeletonBody() {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-4 px-6 py-4"
        >
          <div className="space-y-2 flex-1 max-w-md">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3.5 w-64" />
          </div>
          <SkeletonBlock className="h-8 w-28 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function Section2({
  challenge,
  draft,
  loading,
  onChangeDraft,
}: Section2Props) {
  const visibleTabs = useMemo(
    () => getVisibleSolutionTabs(challenge),
    [challenge]
  );

  const [activeTab, setActiveTab] = useState<SolutionTabType | "">("");

  useEffect(() => {
    if (visibleTabs.length === 0) {
      setActiveTab("");
      return;
    }
    if (!visibleTabs.some((t) => t.type === activeTab)) {
      setActiveTab(visibleTabs[0].type);
    }
  }, [visibleTabs, activeTab]);

  const { list: variableList, knownVars } = useMemo(
    () => extractAllowedVariables(challenge?.variables),
    [challenge?.variables]
  );

  const rewardVars = useMemo(() => {
    const scope = new Set(knownVars);
    for (const s of draft?.states ?? []) {
      if (s.enabled && s.key.trim()) scope.add(s.key.trim());
    }
    return scope;
  }, [knownVars, draft?.states]);

  const tabItems: PaneTabItem[] = useMemo(
    () =>
      visibleTabs.map((tab) => ({
        id: tab.type,
        label: SOLUTION_TAB_LABELS[tab.type] ?? tab.type,
      })),
    [visibleTabs]
  );

  const currentTabConfig =
    visibleTabs.find((t) => t.type === activeTab) ?? null;
  const isReadOnly = currentTabConfig?.status === "read_only";
  const tabOptions = Array.isArray(currentTabConfig?.options)
    ? currentTabConfig.options
    : [];

  const handleSelectModel = (modelId: string) => {
    if (!draft) return;
    const resolved = resolveChallengeModel(modelId);
    const defaults = getDefaultModelParams(resolved);
    onChangeDraft({
      ...draft,
      selectedModel: modelId,
      parameters: {
        ...defaults,
        ...draft.parameters,
      },
    });
  };

  return (
    <PaneCard className="h-full">
      <PaneTabs
        tabs={tabItems}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as SolutionTabType)}
        loading={loading}
        skeletonCount={4}
        rightSlot={
          !loading && currentTabConfig ? (
            <TabStatusLabel status={currentTabConfig.status} />
          ) : undefined
        }
      />

      {!loading && currentTabConfig?.status === "test_only" && (
        <div className="shrink-0 px-6 py-2 bg-muted/35 border-b border-border/60 text-[13px] text-muted-foreground">
          Changes in this tab apply to local test runs only.
        </div>
      )}

      {!loading && currentTabConfig?.status === "read_only" && (
        <div className="shrink-0 px-6 py-2 bg-muted/35 border-b border-border/60 text-[13px] text-muted-foreground">
          This configuration is fixed by the challenge.
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <Section2SkeletonBody />
        ) : !challenge || !draft || !currentTabConfig ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No editable solution tabs available.
          </div>
        ) : (
          <div className="h-full animate-in fade-in duration-300">
            {currentTabConfig.type === "features" && (
              <FeaturesTab
                features={draft.features}
                variables={variableList}
                knownVars={knownVars}
                readOnly={isReadOnly}
                onChange={(features) => onChangeDraft({ ...draft, features })}
              />
            )}

            {currentTabConfig.type === "states" && (
              <StatesTab
                states={draft.states}
                variables={variableList}
                knownVars={knownVars}
                readOnly={isReadOnly}
                onChange={(states) => onChangeDraft({ ...draft, states })}
              />
            )}

            {currentTabConfig.type === "rewards" && (
              <RewardsTab
                rewards={draft.rewards}
                variables={variableList}
                knownVars={rewardVars}
                readOnly={isReadOnly}
                onChange={(rewards) => onChangeDraft({ ...draft, rewards })}
              />
            )}

            {currentTabConfig.type === "actions" && (
              <ActionsTab
                options={tabOptions}
                values={draft.actions}
                readOnly={isReadOnly}
                onChange={(key, next) =>
                  onChangeDraft({
                    ...draft,
                    actions: { ...draft.actions, [key]: next },
                  })
                }
              />
            )}

            {currentTabConfig.type === "game_config" && (
              <GameConfigTab
                options={tabOptions}
                values={draft.gameConfig}
                readOnly={isReadOnly}
                onChange={(key, next) =>
                  onChangeDraft({
                    ...draft,
                    gameConfig: { ...draft.gameConfig, [key]: next },
                  })
                }
              />
            )}

            {currentTabConfig.type === "parameters" && (
              <ParametersTab
                challenge={challenge}
                options={tabOptions}
                selectedModel={draft.selectedModel}
                values={draft.parameters}
                readOnly={isReadOnly}
                onSelectModel={handleSelectModel}
                onChangeParam={(key, next) =>
                  onChangeDraft({
                    ...draft,
                    parameters: { ...draft.parameters, [key]: next },
                  })
                }
              />
            )}
          </div>
        )}
      </div>
    </PaneCard>
  );
}

export default Section2;
