// Même série de contrats historiques que le seed PostgreSQL : un seul acompte.
export const demoBillingQueue = Array.from({length:25},(_,i)=>({
  id:"demo-bill-"+i, reference:"RES-2026-"+String(i+12).padStart(4,"0"),
  balance:6000-(i===0?1633:0),
}));
