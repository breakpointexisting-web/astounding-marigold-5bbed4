export function LedgerSeal() {
  return <svg className="ledger-seal" aria-hidden="true" viewBox="0 0 160 160" fill="none">
    {Array.from({length:24},(_,i)=><ellipse key={i} cx="80" cy="80" rx="72" ry="40" transform={`rotate(${i*7.5} 80 80)`}/>)}
    <circle cx="80" cy="80" r="38"/><circle cx="80" cy="80" r="33"/>
    <text x="80" y="89" textAnchor="middle">AR</text>
  </svg>;
}
