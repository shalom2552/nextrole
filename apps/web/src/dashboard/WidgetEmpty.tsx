export function WidgetEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div data-slot="widget-empty" className="flex flex-col gap-rows p-card">
      <p className="text-row-title">{title}</p>
      <p className="text-caption text-muted-foreground">{description}</p>
    </div>
  );
}
