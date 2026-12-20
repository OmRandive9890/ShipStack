interface PageHeadingProps {
  title: string
  description: string
  eyebrow?: string
}

export function PageHeading({
  title,
  description,
  eyebrow,
}: PageHeadingProps) {
  return (
    <div>
      {eyebrow && (
        <p className="mb-2 text-[11px] font-semibold tracking-[0.12em] text-indigo-600 uppercase">
          {eyebrow}
        </p>
      )}
      <h1 className="text-2xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-[28px]">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
    </div>
  )
}
