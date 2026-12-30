import { useEffect, useState } from "react";
import { PaneCard } from "../components/PaneCard";
import { PaneTabs, type PaneTabItem } from "../components/PaneTabs";
import type { ChallengeData, ChallengeSubmissionRecord } from "../types";
import { DiscussionTab } from "./DiscussionTab";
import { LeaderboardTab } from "./LeaderboardTab";
import { ProblemTab } from "./ProblemTab";
import { Section1Footer } from "./Section1Footer";
import { SubmissionsTab } from "./SubmissionsTab";

export type Section1TabId =
  | "problem"
  | "submissions"
  | "leaderboard"
  | "discussion";

const SECTION1_TABS: PaneTabItem[] = [
  { id: "problem", label: "Challenge" },
  { id: "submissions", label: "Submissions" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "discussion", label: "Discussion" },
];

interface Section1Props {
  challenge: ChallengeData | null;
  loading: boolean;
  submissions: ChallengeSubmissionRecord[];
  requestedTab?: Section1TabId;
  tabNonce?: number;
}

export function Section1({
  challenge,
  loading,
  submissions,
  requestedTab,
  tabNonce,
}: Section1Props) {
  const [activeTab, setActiveTab] = useState<Section1TabId>("problem");

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, tabNonce]);

  return (
    <PaneCard className="h-full">
      <PaneTabs
        tabs={SECTION1_TABS}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as Section1TabId)}
        loading={loading}
        skeletonCount={4}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === "problem" && (
          <ProblemTab challenge={challenge} loading={loading} />
        )}
        {activeTab === "submissions" && (
          <SubmissionsTab submissions={submissions} />
        )}
        {activeTab === "leaderboard" && <LeaderboardTab />}
        {activeTab === "discussion" && <DiscussionTab />}
      </div>

      <Section1Footer challenge={challenge} loading={loading} />
    </PaneCard>
  );
}

export default Section1;
