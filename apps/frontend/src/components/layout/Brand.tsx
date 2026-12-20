import mark from '../../assets/shipstack-mark.svg'

interface BrandProps {
  compact?: boolean
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className="flex items-center gap-3">
      <img className="size-9 shrink-0" src={mark} alt="" />
      {!compact && (
        <span className="text-[17px] font-semibold tracking-[-0.04em] text-slate-950">
          ShipStack
        </span>
      )}
    </div>
  )
}
