import { useState } from "react";
import { Header } from "../components/Header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { CodeCard } from "../components/setup/CodeCard";
import { ManualSetupSteps } from "../components/setup/ManualSetupSteps";
import { PROMPT_SETUP_TEXT, MANUAL_STEPS } from "../components/setup/setupData";

export function Setup() {
  const [tab, setTab] = useState<string>(() => {
    return typeof window !== "undefined" && window.location.hash === "#manual" ? "manual" : "prompt";
  });

  return (
    <div className="h-dvh overflow-y-scroll scrollbar-thin scrollbar-thumb-accent-foreground bg-background text-foreground p-2 sm:px-5 sm:py-10">
      <Header />
      <main className="max-w-4xl mx-auto w-full mt-10 pb-20 flex flex-col items-center p-3">
        <Tabs value={tab} onValueChange={setTab} className="w-full flex flex-col sm:items-center">
          <TabsList className="mb-5 sm:mb-8 bg-white py-5 px-1.5">
            <TabsTrigger value="prompt" className="cursor-pointer py-1 px-5">Prompt</TabsTrigger>
            <TabsTrigger value="manual" className="cursor-pointer py-1 px-5">Manual</TabsTrigger>
          </TabsList>
          <TabsContent value="prompt" className="w-full">
            <div className="border-2 border-border rounded-xl text-card-foreground p-1 w-full shadow-xs hidden sm:block">
              <div className="bg-card rounded-xl p-6 sm:p-10">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-2">Using prompt</h2>
                <p className="text-sm text-muted-foreground mb-6">Paste this setup prompt into any agent:</p>
                <CodeCard title="Prompt" code={PROMPT_SETUP_TEXT} />
              </div>
            </div>
            <div className="sm:hidden">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-2">Using prompt</h2>
              <p className="text-sm text-muted-foreground mb-6">Paste this setup prompt into any agent:</p>
              <CodeCard title="Prompt" code={PROMPT_SETUP_TEXT} />
            </div>
          </TabsContent>
          <TabsContent value="manual" className="w-full">
            <div className="border-2 border-border rounded-xl text-card-foreground p-1 w-full shadow-xs hidden sm:block">
              <div className="bg-card rounded-xl p-6 sm:p-10">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-2">Set up your project by hand</h2>
                <p className="text-sm text-muted-foreground mb-8">Your agent can do this for you. To do it yourself, or to check what it did:</p>
                <ManualSetupSteps steps={MANUAL_STEPS} />
              </div>
            </div>
            <div className="sm:hidden">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-2">Set up your project by hand</h2>
              <p className="text-sm text-muted-foreground mb-8">Your agent can do this for you. To do it yourself, or to check what it did:</p>
              <ManualSetupSteps steps={MANUAL_STEPS} />
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
export default Setup;
