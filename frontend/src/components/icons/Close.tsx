export function Close({ size=36 }: { size?: number }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill="none" viewBox="0 0 24 24">
            <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m6 18 6-6m0 0 6-6m-6 6L6 6m6 6 6 6" fill="none" />
        </svg>
    )
}