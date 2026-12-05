import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useState } from "react";

export default function ActionPanel2() {
    const [hide, setHide] = useState(false);

    return (
        <div className={`bottom-10 w-full flex justify-center select-none ${hide ? "hidden" : "fixed"}`}>
            <div className="flex items-center">
                <div className="bg-black text-white px-6 py-3.75 rounded-l-[36px] rounded-r-xl flex items-center gap-7.5">
                    <div>
                        <svg width="36" height="36" fill="none" viewBox="0 0 12 12">
                            <g transform="scale(0.5)">
                                <path fillRule="evenodd" d="M12 1.85C6.394 1.85 1.85 6.394 1.85 12S6.394 22.15 12 22.15 22.15 17.606 22.15 12 17.606 1.85 12 1.85Zm1.322 7.81c-.593-.381-1.052-.677-1.426-.871-.374-.195-.7-.31-1.02-.287a1.75 1.75 0 0 0-1.277.697c-.192.257-.272.593-.31 1.013-.039.42-.039.966-.039 1.67v.236c0 .704 0 1.25.038 1.67.039.42.119.756.311 1.013.304.407.77.66 1.276.697.32.023.647-.092 1.021-.287s.833-.49 1.425-.87l.185-.12c.513-.329.913-.586 1.206-.814.295-.23.51-.453.626-.726a1.75 1.75 0 0 0 0-1.362c-.115-.273-.331-.496-.626-.726-.293-.228-.693-.485-1.206-.815z" clipRule="evenodd" fill="currentColor" />
                            </g>
                        </svg>
                    </div>

                    <div
                        className="font-pixel text-[21px]"
                        style={{ fontFamily: "'Press Start 2P', monospace" }}
                    >
                        061
                    </div>
                </div>
            </div>

            <div className="flex items-center">
                <div className="bg-black text-white px-6 py-3.75 ml-[-1.5px] rounded-r-[36px] rounded-l-xl flex items-center gap-7.5">
                    <div className="hidden">
                        <svg width="36" height="36" fill="none" viewBox="0 0 12 12">
                            <g transform="scale(0.5)">
                                <path fillRule="evenodd" d="M12 1.85C6.394 1.85 1.85 6.394 1.85 12S6.394 22.15 12 22.15 22.15 17.606 22.15 12 17.606 1.85 12 1.85Zm1.322 7.81c-.593-.381-1.052-.677-1.426-.871-.374-.195-.7-.31-1.02-.287a1.75 1.75 0 0 0-1.277.697c-.192.257-.272.593-.31 1.013-.039.42-.039.966-.039 1.67v.236c0 .704 0 1.25.038 1.67.039.42.119.756.311 1.013.304.407.77.66 1.276.697.32.023.647-.092 1.021-.287s.833-.49 1.425-.87l.185-.12c.513-.329.913-.586 1.206-.814.295-.23.51-.453.626-.726a1.75 1.75 0 0 0 0-1.362c-.115-.273-.331-.496-.626-.726-.293-.228-.693-.485-1.206-.815z" clipRule="evenodd" fill="currentColor" />
                            </g>
                        </svg>
                    </div>

                    <div className="font-pixel text-[21px] hidden">
                        061
                    </div>

                    <div>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36" height="36" color="currentColor" fill="currentColor" stroke="currentColor" strokeWidth="1.5">
                            <circle cx="12" cy="12" r="10"></circle>
                            <path stroke="black" d="M14.4 7.5L15.3153 8.67019C15.8415 9.34278 15.7447 9.54545 14.8973 9.54545L9.6 9.54545C8.13846 9.54545 8 10.3125 8 11.5909M9.6 16.5L8.68465 15.3298C8.15854 14.6572 8.25535 14.4545 9.10274 14.4545H14.4C15.8615 14.4545 16 13.6875 16 12.4091" strokeLinecap="round" strokeLinejoin="round"></path>
                        </svg>
                    </div>

                    <div>
                        <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" fill="none" viewBox="0 0 24 24">
                            <path d="M11.205 2.124a2.6 2.6 0 0 1 1.59 0c.354.114.638.309.889.517.234.196.496.452.79.74l.328.322c.306.3.35.334.387.356q.08.048.171.07c.042.011.098.018.526.022l.46.005c.411.004.777.008 1.08.036.326.03.664.092.995.262.483.249.876.642 1.125 1.125.17.33.232.67.262.994.028.304.032.67.036 1.08l.005.461c.004.428.01.484.021.526q.023.091.07.17c.023.038.058.082.357.388l.323.329c.287.293.543.555.739.79.208.25.403.534.517.888a2.6 2.6 0 0 1 0 1.59c-.114.354-.309.638-.517.889a15 15 0 0 1-.739.789l-.323.33c-.3.305-.334.35-.356.386a.6.6 0 0 0-.07.171c-.011.042-.018.098-.022.526l-.005.46c-.004.411-.008.777-.036 1.08-.03.326-.092.664-.262.995a2.6 2.6 0 0 1-1.125 1.125c-.33.17-.67.232-.994.262-.304.028-.67.032-1.08.036l-.461.005c-.428.004-.484.01-.526.021a.6.6 0 0 0-.17.07c-.038.023-.082.058-.388.357l-.329.323c-.293.287-.555.543-.79.739-.25.208-.534.403-.888.517a2.6 2.6 0 0 1-1.59 0c-.354-.114-.638-.309-.889-.517a14 14 0 0 1-.789-.739l-.33-.323c-.305-.3-.35-.334-.386-.356a.6.6 0 0 0-.171-.07c-.042-.011-.098-.018-.526-.022l-.46-.005a14 14 0 0 1-1.08-.036c-.326-.03-.664-.092-.995-.262a2.6 2.6 0 0 1-1.125-1.125c-.17-.33-.232-.67-.262-.994-.028-.304-.032-.67-.036-1.08l-.005-.461c-.004-.428-.01-.484-.021-.526a.6.6 0 0 0-.07-.17c-.023-.038-.058-.082-.357-.388l-.323-.329a14 14 0 0 1-.739-.79c-.208-.25-.403-.534-.517-.888a2.6 2.6 0 0 1 0-1.59c.114-.354.309-.638.517-.889.196-.234.452-.496.74-.79l.322-.328c.3-.306.334-.35.356-.387a.6.6 0 0 0 .07-.171c.011-.042.018-.098.022-.526l.005-.46c.004-.411.008-.777.036-1.08.03-.326.092-.664.262-.995A2.6 2.6 0 0 1 5.58 4.454c.33-.17.67-.232.994-.262.304-.028.67-.032 1.08-.036l.461-.005c.428-.004.484-.01.526-.021a.6.6 0 0 0 .17-.07c.038-.023.082-.058.388-.357l.329-.323c.293-.287.555-.543.79-.739.25-.208.534-.403.888-.517ZM12 9.9c-1.146 0-2.109.927-2.109 2.1s.963 2.1 2.11 2.1 2.108-.927 2.108-2.1S13.147 9.9 12 9.9Z" fill="currentColor" />
                        </svg>
                    </div>

                    <div>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36" height="36" color="currentColor" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                            <path d="M4 12C4 8.22876 4 6.34315 5.17157 5.17157C6.34315 4 8.22876 4 12 4C15.7712 4 17.6569 4 18.8284 5.17157C20 6.34315 20 8.22876 20 12C20 15.7712 20 17.6569 18.8284 18.8284C17.6569 20 15.7712 20 12 20C8.22876 20 6.34315 20 5.17157 18.8284C4 17.6569 4 15.7712 4 12Z"></path>
                            <path d="M9.5 2V4" strokeLinecap="round"></path>
                            <path d="M14.5 2V4" strokeLinecap="round"></path>
                            <path d="M9.5 20V22" strokeLinecap="round"></path>
                            <path d="M14.5 20V22" strokeLinecap="round"></path>
                            <path d="M13 9L9 13" stroke="black" strokeLinecap="round"></path>
                            <path d="M15 13L13 15" stroke="black" strokeLinecap="round"></path>
                            <path d="M22 14.5L20 14.5" strokeLinecap="round"></path>
                            <path d="M4 9.5L2 9.5" strokeLinecap="round"></path>
                            <path d="M4 14.5L2 14.5" strokeLinecap="round"></path>
                            <path d="M22 9.5L20 9.5" strokeLinecap="round"></path>
                        </svg>
                    </div>

                    <div>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36" height="36" color="currentColor" fill="currentcolor" strokeWidth="1.5">
                            <circle cx="12" cy="12" r="10"></circle>
                            <path d="M10.5 8C10.5 8 13.5 10.946 13.5 12C13.5 13.0541 10.5 16 10.5 16" stroke="black" strokeLinecap="round" strokeLinejoin="round"></path>
                        </svg>
                    </div>
                </div>
            </div>

            <div className="flex items-center">
                <div className="bg-black text-white size-10 rounded-full ml-[1.5px] cursor-pointer">
                    <ActionPanelButton
                        icon={<Close size={18} />}
                        onClick={() => { setHide(!hide) }}
                        tooltip="Close panel"
                        tooltipSide="right"
                        shortcut={["C"]}
                    />
                </div>
            </div>
        </div>
    );
}