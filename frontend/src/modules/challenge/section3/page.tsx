import { useEffect, useMemo, useState } from "react";
import { PaneCard } from "../components/PaneCard";
import { PaneTabs, type PaneTabItem } from "../components/PaneTabs";
import { SkeletonBlock } from "../components/SkeletonBlock";
import type { ChallengeData } from "../types";
import { DatasetsTab } from "./DatasetsTab";
import { ModelsTab } from "./ModelsTab";
import { TestResultsTab } from "./TestResultsTab";

type Section3TabId = "datasets" | "models" | "test_results";

interface Section3Props {
  challenge: ChallengeData | null;
  selectedModel?: string;
  loading: boolean;
  onSelectModel?: (modelId: string) => void;
}

function Section3SkeletonBody() {
  return (
    <div className="px-6 py-4 space-y-4">
      <div className="flex items-center gap-2">
        <SkeletonBlock className="h-8 w-24 rounded-lg" />
        <SkeletonBlock className="h-8 w-24 rounded-lg" />
      </div>
      <div className="space-y-2.5">
        <SkeletonBlock className="h-3.5 w-20" />
        <SkeletonBlock className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function Section3({
  challenge,
  selectedModel,
  loading,
  onSelectModel,
}: Section3Props) {
  const tabs: PaneTabItem[] = useMemo(() => {
    const items: PaneTabItem[] = [];
    if (challenge?.type === "immitation") {
      items.push({ id: "datasets", label: "Datasets" });
    }
    items.push(
      { id: "models", label: "Models" },
      { id: "test_results", label: "Test Results" }
    );
    return items;
  }, [challenge?.type]);

  const [activeTab, setActiveTab] = useState<Section3TabId>("models");

  useEffect(() => {
    if (!challenge) return;
    const defaultTab: Section3TabId =
      challenge.type === "immitation" ? "datasets" : "models";
    setActiveTab((cur) => {
      if (challenge.type === "reinforcement" && cur === "datasets") {
        return "models";
      }
      return cur || defaultTab;
    });
  }, [challenge]);

  return (
    <PaneCard className="h-full">
      <PaneTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as Section3TabId)}
        loading={loading}
        skeletonCount={3}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <Section3SkeletonBody />
        ) : (
          <div className="h-full animate-in fade-in duration-300">
            {activeTab === "datasets" && challenge?.type === "immitation" && (
              <DatasetsTab testDatasets={challenge.test_datasets} />
            )}
            {activeTab === "models" && (
              <ModelsTab
                challenge={challenge}
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
              />
            )}
            {activeTab === "test_results" && <TestResultsTab />}
          </div>
        )}
      </div>
    </PaneCard>
  );
}

export default Section3;
