import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useEffect, useState } from "react";
import { Next } from "./icons/Next";
import { Play } from "./icons/Play";
import { Pause } from "./icons/Pause";
import { Sound } from "./icons/Sound";
import { NoSound } from "./icons/NoSound";
import { Camera } from "./icons/Camera";
import { Home } from "./icons/Home";
import { navigateTo } from "../utils/navigation";

export default function ActionPanel3() {
    const [hide, setHide] = useState(false);
    const [expand, setExpand] = useState(false);

    return (
        <>
            <div className={`bottom-10 w-full flex justify-center select-none ${hide ? "hidden" : "fixed"}`}>
                <div className="flex justify-center bg-white rounded-[36px] p-px">
                    {expand &&
                        <div className="flex items-center">
                            <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
                                <ActionPanelButton
                                    icon={true ? <Play /> : <Pause />}
                                    tooltip={true ? "Resume recording" : "Pause recording"}
                                    shortcut={["R"]}
                                    onClick={() => {}}
                                />

                                <div
                                    className="font-pixel text-[21px] flex items-center tabular-nums"
                                    style={{ fontFamily: "'Press Start 2P', monospace" }}
                                >
                                    {/* <FlipDigit char={timer.mins[0] || "0"} />
                                    <FlipDigit char={timer.mins[1] || "0"} />
                                    <span>:</span>
                                    <FlipDigit char={timer.secs[0] || "0"} />
                                    <FlipDigit char={timer.secs[1] || "0"} />
                                    <span>:{timer.ms}</span> */}
                                </div>
                            </div>
                        </div>
                    }

                    <div className="flex items-center">
                        <div className={`bg-black text-white px-6 h-16 ${expand ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]" : "rounded-[36px]"} flex items-center gap-7.5`}>
                            {!expand &&
                                <ActionPanelButton
                                    icon={<Camera />}
                                    tooltip="Start recording"
                                    shortcut={["R"]}
                                    onClick={() => {
                                        setExpand(true);
                                        //if (!isRecording) onToggleRecord?.();
                                    }}
                                />
                            }

                            <ActionPanelButton
                                icon={""}
                                tooltip={"Start gameplay"}
                                shortcut={["P"]}
                                onClick={() => {}}
                            />

                            <ActionPanelButton
                                icon={true ? <Sound size={34} /> : <NoSound size={34} />}
                                tooltip={true ? "Disable Sound" : "Enable Sound"}
                                shortcut={["M"]}
                                onClick={() => {}}
                            />

                            <ActionPanelButton
                                icon={<Next />}
                                tooltip="Visualizer"
                                shortcut={["V"]}
                                onClick={() => {}}
                            />

                            <ActionPanelButton
                                icon={<Home />}
                                tooltip="Return home"
                                shortcut={["H"]}
                                onClick={() => navigateTo("/")}
                            />
                        </div>
                    </div>
                </div>

                <div className="flex items-center">
                    <div className="bg-black text-white size-10 rounded-full ml-[1.5px] border border-white">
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
        </>
    );
}