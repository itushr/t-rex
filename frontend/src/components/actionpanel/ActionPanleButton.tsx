import { ReactNode, useEffect } from "react";
import { Kbd } from "../ui/kbd";
import { TooltipProvider, Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

interface ActionPanelButtonProps {
    icon: ReactNode;
    onClick?: () => void;
    shortcut?: string[];
    tooltip: string;
    tooltipSide?: "left" | "right" | "top" | "bottom";
}

export function ActionPanelButton({ icon, onClick, shortcut = [], tooltip, tooltipSide = "top" }: ActionPanelButtonProps) {
    //register shortcut
    useEffect(() => {
        if (onClick === undefined) return;
        if (shortcut.length === 0) return;

        const normalize = (keys: string[]) =>
            keys.map(key => key.toLowerCase()).sort().join("+");

        const handleKeyDown = (event: KeyboardEvent) => {
            const pressed = [
                ...(event.ctrlKey ? ["ctrl"] : []),
                ...(event.shiftKey ? ["shift"] : []),
                ...(event.altKey ? ["alt"] : []),
                ...(event.metaKey ? ["meta"] : []),
                ...(!["Control", "Shift", "Alt", "Meta"].includes(event.key)
                    ? [event.key.toLowerCase()]
                    : []),
            ].sort().join("+");

            if (normalize(shortcut) === pressed) {
                const target = event.target as HTMLElement | null;
                if (
                    target &&
                    (target.tagName === "INPUT" ||
                        target.tagName === "TEXTAREA" ||
                        target.isContentEditable)
                ) {
                    return;
                }
                event.preventDefault();
                onClick();
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [shortcut, onClick]);

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <div
                        className="size-full flex justify-center items-center cursor-pointer"
                        onClick={onClick}
                    >
                        {icon}
                    </div>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide}>{tooltip} {shortcut.length > 0 && <Kbd>{shortcut}</Kbd>}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}