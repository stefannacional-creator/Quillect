interface Props {
  title: string;
  description: string;
}

/** A signed-in page whose content has not been built yet. Replaced slice by slice (QUI-013). */
export default function PlaceholderPage({ title, description }: Props) {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-6 py-10">
      <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-ink-2">{description}</p>
    </div>
  );
}
