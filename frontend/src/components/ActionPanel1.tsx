import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useState } from "react";
import { Next } from "./icons/Next";
import { Play } from "./icons/Play";
import { Pause } from "./icons/Pause";
import { Sound } from "./icons/Sound";
import { NoSound } from "./icons/NoSound";
import { Camera } from "./icons/Camera";

export default function ActionPanel1() {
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
                                    icon={true ? <Pause /> : <Play />}
                                    tooltip={true ? "Pause recording" : "Resume recording"}
                                    shortcut={["C"]}
                                    onClick={() => {}}
                                />

                                <div
                                    className="font-pixel text-[21px]"
                                    style={{ fontFamily: "'Press Start 2P', monospace" }}
                                >
                                    00:00:47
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
                                    shortcut={["C"]}
                                    onClick={() => { setExpand((x) => !x) }}
                                />
                            }

                            <ActionPanelButton
                                icon={<Play />}
                                tooltip="Start gameplay"
                                shortcut={["P"]}
                                onClick={() => { }}
                            />

                            <ActionPanelButton
                                icon={true ? <Sound size={34} /> : <NoSound size={34} />}
                                tooltip={true ? "Disable Sound" : "Enable Sound"}
                                shortcut={["M"]}
                                onClick={() => { }}
                            />

                            <ActionPanelButton
                                icon={<Next />}
                                tooltip="Start training"
                                shortcut={["T"]}
                                onClick={() => {}}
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