import { useEffect, useMemo, useState } from "react";
import { PaneCard } from "../components/PaneCard";
import { PaneTabs, type PaneTabItem } from "../components/PaneTabs";
import { SkeletonBlock } from "../components/SkeletonBlock";
import type {
  ChallengeData,
  ChallengeFileItem,
  ChallengeTestResult,
  SelectedDatasetRef,
} from "../types";
import { DatasetsTab } from "./DatasetsTab";
import { ModelsTab } from "./ModelsTab";
import { TestResultsTab } from "./TestResultsTab";

export type Section3TabId = "datasets" | "models" | "test_results";

interface Section3Props {
  challenge: ChallengeData | null;
  selectedModel?: string;
  loading: boolean;
  userDatasets: ChallengeFileItem[];
  userModels: ChallengeFileItem[];
  selectedDataset: SelectedDatasetRef | null;
  loadingModelId: string | null;
  testResult: ChallengeTestResult | null;
  isTesting: boolean;
  testError: string | null;
  requestedTab?: Section3TabId;
  tabNonce?: number;
  onSelectDataset: (next: SelectedDatasetRef) => void;
  onAddDataset: () => void;
  onDeleteFile: (fileId: string, type: "dataset" | "model") => void;
  onSelectModel?: (modelId: string) => void;
  onRunTrainedModel?: (file: ChallengeFileItem) => void;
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
  userDatasets,
  userModels,
  selectedDataset,
  loadingModelId,
  testResult,
  isTesting,
  testError,
  requestedTab,
  tabNonce,
  onSelectDataset,
  onAddDataset,
  onDeleteFile,
  onSelectModel,
  onRunTrainedModel,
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

  const [activeTab, setActiveTab] = useState<Section3TabId>("datasets");

  useEffect(() => {
    if (!challenge) return;
    if (challenge.type === "reinforcement") {
      setActiveTab((cur) => (cur === "datasets" ? "models" : cur));
    }
  }, [challenge]);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, tabNonce]);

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
              <DatasetsTab
                testDatasets={challenge.test_datasets}
                userDatasets={userDatasets}
                selectedDataset={selectedDataset}
                onSelectDataset={onSelectDataset}
                onAddDataset={onAddDataset}
                onDeleteDataset={(id) => onDeleteFile(id, "dataset")}
              />
            )}
            {activeTab === "models" && (
              <ModelsTab
                challenge={challenge}
                selectedModel={selectedModel}
                userModels={userModels}
                loadingModelId={loadingModelId}
                onSelectModel={onSelectModel}
                onRunTrainedModel={onRunTrainedModel}
                onDeleteModel={(id) => onDeleteFile(id, "model")}
              />
            )}
            {activeTab === "test_results" && (
              <TestResultsTab
                result={testResult}
                isTesting={isTesting}
                error={testError}
                onPlayResult={onRunTrainedModel}
              />
            )}
          </div>
        )}
      </div>
    </PaneCard>
  );
}

export default Section3;
