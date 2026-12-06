import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useState } from "react";
import { Next } from "./icons/Next";
import { Chip } from "./icons/Chip";
import { Setting } from "./icons/Setting";
import { Reload } from "./icons/Reload";
import { Play } from "./icons/Play";
import { Pause } from "./icons/Pause";

export default function ActionPanel2() {
    const [hide, setHide] = useState(false);
    const [expand, setExpand] = useState(true);

    return (
        <div className={`bottom-10 w-full flex justify-center select-none ${hide ? "hidden" : "fixed"}`}>
            {expand &&
                <div className="flex items-center">
                    <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
                        <ActionPanelButton
                            icon={<Pause />}
                            tooltip="Pause gameplay"
                            shortcut={["P"]}
                            onClick={() => setExpand(false)}
                        />

                        <div
                            className="font-pixel text-[21px]"
                            style={{ fontFamily: "'Press Start 2P', monospace" }}
                        >
                            061
                        </div>
                    </div>
                </div>
            }

            <div className="flex items-center">
                <div className={`bg-black text-white px-6 h-16 ${expand ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]" : "rounded-[36px]"} flex items-center gap-7.5`}>
                    {!expand &&
                        <ActionPanelButton
                            icon={<Play />}
                            tooltip="Start gameplay"
                            shortcut={["P"]}
                            onClick={() => setExpand(true)}
                        />
                    }

                    <ActionPanelButton
                        icon={<Reload />}
                        tooltip="Auto retry"
                        shortcut={["R"]}
                        onClick={() => alert("Auto retry")}
                    />

                    <ActionPanelButton
                        icon={<Setting />}
                        tooltip="Configuration"
                        shortcut={["C"]}
                        onClick={() => alert("Open configuration")}
                    />

                    <ActionPanelButton
                        icon={<Chip />}
                        tooltip="Visualizer"
                        shortcut={["V"]}
                        onClick={() => alert("Open visualizer")}
                    />

                    <ActionPanelButton
                        icon={<Next />}
                        tooltip="Save model"
                        shortcut={["S"]}
                        onClick={() => alert("Save model")}
                    />
                </div>
            </div>

            <div className="flex items-center">
                <div className="bg-black text-white size-10 rounded-full ml-[1.5px]">
                    <ActionPanelButton
                        icon={<Close size={18} />}
                        onClick={() => { setHide(!hide) }}
                        tooltip="Close panel"
                        tooltipSide="right"
                        shortcut={["X"]}
                    />
                </div>
            </div>
        </div>
    );
}