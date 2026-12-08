const labels={daily:'AI 日报',weekly:'AI 周报',monthly:'AI 月报',archive:'往期索引'};
export function Nameplate({which,className=''}:{which:keyof typeof labels;className?:string}){
 return <svg viewBox="0 0 320 68" className={className} aria-hidden="true"><text x="0" y="54" fill="currentColor" className="text-ink" fontFamily="system-ui,sans-serif" fontSize="60" fontWeight="850" letterSpacing="-2">{labels[which]}</text></svg>
}
