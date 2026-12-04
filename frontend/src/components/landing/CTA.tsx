import { MouseEvent } from "react";
import { navigateTo } from "../../utils/navigation";

interface CTAProps {
  onSetupClick?: () => void;
  contrast?: "default" | "high";
}

function handleSpaNav(e: MouseEvent<HTMLAnchorElement>, href: string, callback?: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  callback?.();
  navigateTo(href);
}

function ArrowSvg({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 491 793" fill="none">
      <path
        d="M13.1636 768.773C3.93826 755.712 51.1212 736.857 60.1788 729.892C119.756 699.24 178.586 666.557 233.046 627.375C298.517 575.067 399.068 447.183 369.266 359.303C340.712 384.063 216.441 433.305 187.949 399.926C172.395 381.283 185.442 356.028 199.44 340.637C240.118 294.363 339.905 267.764 375.472 332.693C453.488 256.372 481.354 140.836 473.038 34.7155C474.448 24.0339 463.785 3.61997 478.329 0.0172619C482.821 -0.274729 486.515 3.17463 486.925 7.55591C501.542 128.021 474.033 262.794 382.591 348.14C419.899 444.581 321.485 571.362 252.525 632.576C198.395 674.076 138.322 707.579 77.7968 738.796C59.3323 748.369 41.3863 758.94 24.3904 770.945C20.823 773.486 15.6056 772.365 13.1636 768.773ZM217.462 395.447C268.719 390.323 321.813 375.686 363.038 343.702C340.537 295.131 277.126 308.715 238.717 328.764C217.718 338.503 169.584 391.829 217.462 395.447Z"
        fill="currentColor"
      />
      <path
        d="M58.8351 791.854C39.9171 781.755 -0.846024 781.669 0.0133791 753.433C5.14252 742.599 6.79666 710.215 19.0098 708.372C38.3622 708.428 16.0846 745.611 15.8573 756.769C25.7674 770.098 76.2174 769.832 69.683 788.237C67.6876 792.247 62.7365 793.748 58.8351 791.854Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function CTA({ onSetupClick, contrast = "default" }: CTAProps) {
  const isHigh = contrast === "high";
  const txtCls = isHigh ? "text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" : "text-foreground/80";
  const arrCls = isHigh ? "text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" : "text-foreground/60";

  return (
    <div className="relative w-full max-w-5xl mx-auto flex flex-col items-center pt-6 pb-28">
      <div className="relative flex items-center justify-center gap-2 sm:gap-6 z-10 w-full">
        {/* Try Web */}
        <div className="relative flex flex-col items-center">
          <a
            href="/try-web"
            onClick={(e) => handleSpaNav(e, "/try-web")}
            className="inline-flex items-center text-sm sm:text-base gap-2.5 px-7 py-3 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-sm cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" color="currentColor" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M17.25 8.625V8.75M17.5 8.75C17.5 8.88807 17.3881 9 17.25 9C17.1119 9 17 8.88807 17 8.75C17 8.61193 17.1119 8.5 17.25 8.5C17.3881 8.5 17.5 8.61193 17.5 8.75Z" strokeLinecap="round" strokeLinejoin="round"></path>
              <path d="M14.75 11.125V11.25M15 11.25C15 11.3881 14.8881 11.5 14.75 11.5C14.6119 11.5 14.5 11.3881 14.5 11.25C14.5 11.1119 14.6119 11 14.75 11C14.8881 11 15 11.1119 15 11.25Z" strokeLinecap="round" strokeLinejoin="round"></path>
              <path d="M6.70656 5C6.23175 5 5.99435 5 5.68026 5.10719C5.36618 5.21437 5.25033 5.30387 5.01863 5.48285C2.35168 7.54307 0.760603 13.0769 3.22501 17.5247C3.77421 18.5159 4.8889 19 6.02209 19C7.21182 19 8.27675 18.262 8.69449 17.148L9.125 16C9.25151 15.6626 9.31476 15.494 9.41966 15.366C9.53796 15.2217 9.69427 15.1134 9.87092 15.0533C10.0276 15 10.2077 15 10.568 15H13.432C13.7923 15 13.9724 15 14.1291 15.0533C14.3057 15.1134 14.462 15.2217 14.5803 15.366C14.6852 15.494 14.7485 15.6626 14.875 16L15.3056 17.1482C15.7233 18.2621 16.7881 19 17.9777 19C19.1108 19 20.2254 18.5159 20.7746 17.5248C23.2393 13.077 21.6489 7.54311 18.9821 5.48286C18.7504 5.30388 18.6346 5.21439 18.3205 5.10719C18.0064 5 17.769 5 17.2942 5H6.70656Z"></path>
              <path d="M7.995 8V12M10 9.995L6 9.995" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>Try Web</span>
          </a>

          <div className="absolute top-12 -left-20 sm:-left-44 md:-left-56 w-52 md:w-60 pointer-events-none flex flex-col items-center mt-3 sm:mt-0">
            <ArrowSvg className={`w-14 sm:w-16 h-20 sm:h-24 ${arrCls} rotate-180 sm:self-end sm:mr-4`} />
            <span className={`text-base sm:text-xl font-handwriting ${txtCls} tracking-wide text-center leading-tight -mt-1 sm:-mt-2 select-none`}>
              plays cloned version<br />games in website
            </span>
          </div>
        </div>

        {/* Setup */}
        <div className="relative flex flex-col items-center">
          <a
            href="/setup"
            onClick={(e) => handleSpaNav(e, "/setup", onSetupClick)}
            className="inline-flex items-center gap-2.5 px-7 py-2.5 rounded-full border border-border bg-card text-foreground hover:bg-muted/50 transition-colors shadow-sm cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" color="currentColor" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M8.73047 21.499C10.0226 19.276 12.9819 19.0139 14.6673 20.7126C15.0441 21.0924 15.2325 21.2824 15.3996 21.3051C15.5667 21.3278 16.6152 20.7265 16.9874 20.5131C17.3668 20.2956 18.4187 19.6922 18.4848 19.5344C18.5509 19.3765 18.4817 19.1074 18.3433 18.5692C17.8399 16.6121 19.0606 14.5524 21.011 14.0212C21.5329 13.879 21.7938 13.8079 21.8969 13.672C22 13.5361 22 12.3409 22 11.9036C22 11.4664 22 10.2711 21.8969 10.1352C21.7938 9.9993 21.5329 9.92819 21.011 9.78607C19.0603 9.25481 17.8386 7.19517 18.3418 5.23798C18.4801 4.69968 18.5493 4.43053 18.4832 4.27271C18.4171 4.1149 17.3652 3.51159 16.9859 3.29406C16.6136 3.0806 15.5651 2.47932 15.3981 2.50204C15.231 2.52478 15.0426 2.71467 14.6657 3.09447C13.2064 4.56489 10.792 4.56495 9.33276 3.09456C8.95585 2.71477 8.76739 2.52487 8.60035 2.50215C8.4333 2.47942 7.38483 3.08071 7.0126 3.29418C6.63327 3.51172 5.58126 4.11501 5.51516 4.27285C5.44907 4.43069 5.51829 4.6998 5.65672 5.23805C6.16008 7.19518 4.9394 9.25477 2.98902 9.78605C2.46711 9.92819 2.20615 9.9993 2.10308 10.1353C2 10.2711 2 11.4664 2 11.9036C2 12.3409 2 13.5361 2.10308 13.6721C2.20617 13.808 2.467 13.879 2.98866 14.0211C2.99478 14.0228 3.00089 14.0245 3.007 14.0261"></path>
              <path d="M2.48891 18.1828C3.56891 17.1033 7.24091 13.4688 7.60091 13.0489C7.98148 12.6051 7.67291 12.0054 7.85651 10.1461C7.94535 9.24652 8.13895 8.57254 8.69291 8.071C9.35291 7.44726 9.89291 7.44726 11.7529 7.40527C13.3729 7.44726 13.5649 7.26733 13.7329 7.68716C13.8529 7.98704 13.4929 8.16696 13.0609 8.64677C12.1009 9.60637 11.5369 10.0862 11.4829 10.3861C11.0929 11.7055 12.6289 12.4852 13.4689 11.6455C13.7866 11.328 15.2569 9.84627 15.4009 9.72632C15.5089 9.63036 15.7674 9.635 15.8929 9.78629C16.0009 9.89235 16.0129 9.90624 16.0009 10.386C15.9898 10.8302 15.9948 11.4678 15.9961 12.1253C15.9979 12.9773 15.9529 13.9246 15.5929 14.4044C14.8729 15.4839 13.6729 15.5439 12.5929 15.5919C11.5729 15.6519 10.7329 15.5439 10.4689 15.7358C10.2529 15.8438 9.11291 17.0433 7.73291 18.4227L5.27291 20.8817C3.23291 22.5011 0.988911 19.9821 2.48891 18.1828Z"></path>
            </svg>
            <span>Setup</span>
          </a>

          <div className="absolute top-12 -right-20 sm:-right-44 md:-right-56 w-52 md:w-60 pointer-events-none flex flex-col items-center mt-3 sm:mt-0">
            <ArrowSvg className={`w-14 sm:w-16 h-20 sm:h-24 ${arrCls} rotate-180 scale-x-[-1] sm:self-start sm:ml-4`} />
            <span className={`text-base sm:text-xl font-handwriting ${txtCls} tracking-wide text-center leading-tight -mt-1 sm:-mt-2 select-none`}>
              plays official games<br />through automation
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
